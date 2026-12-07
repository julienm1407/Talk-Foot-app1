-- Jauge d'ambiance tribune : journal FX + snapshot partagé (live 2 min + cumul match).

create table if not exists public.match_tribune_fx (
  id uuid primary key default gen_random_uuid(),
  match_id text not null,
  user_id uuid not null,
  camp text not null check (camp in ('home', 'away', 'neutral')),
  kind text not null check (kind in ('clap', 'tifo', 'chant', 'but')),
  created_at timestamptz not null default now()
);

create index if not exists match_tribune_fx_match_created_idx
  on public.match_tribune_fx (match_id, created_at desc);

create index if not exists match_tribune_fx_user_match_created_idx
  on public.match_tribune_fx (match_id, user_id, created_at desc);

create table if not exists public.match_tribune_ambiance (
  match_id text primary key,
  live_home_score integer not null default 0,
  live_away_score integer not null default 0,
  live_home_active integer not null default 0,
  live_away_active integer not null default 0,
  live_home_pct integer,
  live_away_pct integer,
  live_but_home integer not null default 0,
  live_but_away integer not null default 0,
  match_home_score integer not null default 0,
  match_away_score integer not null default 0,
  match_home_active integer not null default 0,
  match_away_active integer not null default 0,
  match_home_pct integer,
  match_away_pct integer,
  last_live_home_pct integer,
  last_live_away_pct integer,
  updated_at timestamptz not null default now()
);

alter table public.match_tribune_fx enable row level security;
alter table public.match_tribune_ambiance enable row level security;

drop policy if exists match_tribune_fx_select_public on public.match_tribune_fx;
create policy match_tribune_fx_select_public
  on public.match_tribune_fx for select to anon, authenticated using (true);

drop policy if exists match_tribune_ambiance_select_public on public.match_tribune_ambiance;
create policy match_tribune_ambiance_select_public
  on public.match_tribune_ambiance for select to anon, authenticated using (true);

grant select on public.match_tribune_fx to anon, authenticated;
grant select on public.match_tribune_ambiance to anon, authenticated;

alter table public.match_tribune_fx replica identity full;
alter table public.match_tribune_ambiance replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'match_tribune_fx'
  ) then
    alter publication supabase_realtime add table public.match_tribune_fx;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'match_tribune_ambiance'
  ) then
    alter publication supabase_realtime add table public.match_tribune_ambiance;
  end if;
end $$;

create or replace function public.refresh_match_tribune_ambiance(p_match_id text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_live_home int := 0;
  v_live_away int := 0;
  v_live_home_u int := 0;
  v_live_away_u int := 0;
  v_match_home int := 0;
  v_match_away int := 0;
  v_match_home_u int := 0;
  v_match_away_u int := 0;
  v_but_home int := 0;
  v_but_away int := 0;
  v_live_home_pct int;
  v_live_away_pct int;
  v_match_home_pct int;
  v_match_away_pct int;
  v_enough boolean;
  v_match_enough boolean;
  rec public.match_tribune_ambiance;
begin
  if p_match_id is null or length(trim(p_match_id)) = 0 then
    raise exception 'match_id required';
  end if;

  with u as (
    select user_id, camp, count(*)::int as n
    from public.match_tribune_fx
    where match_id = p_match_id
      and camp in ('home', 'away')
      and created_at > now() - interval '2 minutes'
    group by user_id, camp
  ),
  pick as (
    select distinct on (user_id) user_id, camp, least(5, n)::int as pts
    from u
    order by user_id, n desc, camp
  )
  select
    coalesce(sum(pts) filter (where camp = 'home'), 0),
    coalesce(sum(pts) filter (where camp = 'away'), 0),
    count(*) filter (where camp = 'home'),
    count(*) filter (where camp = 'away')
  into v_live_home, v_live_away, v_live_home_u, v_live_away_u
  from pick;

  with u as (
    select
      user_id,
      camp,
      to_timestamp(floor(extract(epoch from created_at) / 120.0) * 120.0) as bucket,
      count(*)::int as n
    from public.match_tribune_fx
    where match_id = p_match_id
      and camp in ('home', 'away')
    group by user_id, camp, bucket
  ),
  pick as (
    select distinct on (user_id, bucket) user_id, bucket, camp, least(5, n)::int as pts
    from u
    order by user_id, bucket, n desc, camp
  )
  select
    coalesce(sum(pts) filter (where camp = 'home'), 0),
    coalesce(sum(pts) filter (where camp = 'away'), 0),
    count(distinct user_id) filter (where camp = 'home'),
    count(distinct user_id) filter (where camp = 'away')
  into v_match_home, v_match_away, v_match_home_u, v_match_away_u
  from pick;

  select
    count(*) filter (where camp = 'home'),
    count(*) filter (where camp = 'away')
  into v_but_home, v_but_away
  from public.match_tribune_fx
  where match_id = p_match_id
    and kind = 'but'
    and camp in ('home', 'away')
    and created_at > now() - interval '60 seconds';

  v_enough := (v_live_home_u + v_live_away_u) >= 3 and (v_live_home + v_live_away) > 0;
  if v_enough then
    v_live_home_pct := round(100.0 * v_live_home / (v_live_home + v_live_away))::int;
    v_live_away_pct := 100 - v_live_home_pct;
  else
    v_live_home_pct := null;
    v_live_away_pct := null;
  end if;

  v_match_enough := (v_match_home_u + v_match_away_u) >= 3 and (v_match_home + v_match_away) > 0;
  if v_match_enough then
    v_match_home_pct := round(100.0 * v_match_home / (v_match_home + v_match_away))::int;
    v_match_away_pct := 100 - v_match_home_pct;
  else
    v_match_home_pct := null;
    v_match_away_pct := null;
  end if;

  insert into public.match_tribune_ambiance as t (
    match_id,
    live_home_score, live_away_score, live_home_active, live_away_active,
    live_home_pct, live_away_pct, live_but_home, live_but_away,
    match_home_score, match_away_score, match_home_active, match_away_active,
    match_home_pct, match_away_pct,
    last_live_home_pct, last_live_away_pct,
    updated_at
  ) values (
    p_match_id,
    v_live_home, v_live_away, v_live_home_u, v_live_away_u,
    v_live_home_pct, v_live_away_pct, v_but_home, v_but_away,
    v_match_home, v_match_away, v_match_home_u, v_match_away_u,
    v_match_home_pct, v_match_away_pct,
    v_live_home_pct, v_live_away_pct,
    now()
  )
  on conflict (match_id) do update set
    live_home_score = excluded.live_home_score,
    live_away_score = excluded.live_away_score,
    live_home_active = excluded.live_home_active,
    live_away_active = excluded.live_away_active,
    live_home_pct = excluded.live_home_pct,
    live_away_pct = excluded.live_away_pct,
    live_but_home = excluded.live_but_home,
    live_but_away = excluded.live_but_away,
    match_home_score = excluded.match_home_score,
    match_away_score = excluded.match_away_score,
    match_home_active = excluded.match_home_active,
    match_away_active = excluded.match_away_active,
    match_home_pct = excluded.match_home_pct,
    match_away_pct = excluded.match_away_pct,
    last_live_home_pct = coalesce(excluded.live_home_pct, t.last_live_home_pct),
    last_live_away_pct = coalesce(excluded.live_away_pct, t.last_live_away_pct),
    updated_at = now()
  returning * into rec;

  return to_jsonb(rec);
end;
$$;

create or replace function public.get_match_tribune_ambiance(p_match_id text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  return public.refresh_match_tribune_ambiance(p_match_id);
end;
$$;

create or replace function public.record_match_tribune_fx(
  p_match_id text,
  p_camp text,
  p_kind text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid;
  last_at timestamptz;
  snap jsonb;
begin
  uid := auth.uid();
  if uid is null then
    return jsonb_build_object('ok', false, 'reason', 'auth');
  end if;
  if p_match_id is null or length(trim(p_match_id)) = 0 then
    return jsonb_build_object('ok', false, 'reason', 'match');
  end if;
  if p_camp is null or p_camp not in ('home', 'away', 'neutral') then
    return jsonb_build_object('ok', false, 'reason', 'camp');
  end if;
  if p_kind is null or p_kind not in ('clap', 'tifo', 'chant', 'but') then
    return jsonb_build_object('ok', false, 'reason', 'kind');
  end if;
  if p_kind = 'but' and p_camp = 'neutral' then
    return jsonb_build_object('ok', false, 'reason', 'camp');
  end if;

  select created_at into last_at
  from public.match_tribune_fx
  where match_id = p_match_id and user_id = uid
  order by created_at desc
  limit 1;

  if last_at is not null and last_at > now() - interval '3 seconds' then
    snap := public.refresh_match_tribune_ambiance(p_match_id);
    return jsonb_build_object('ok', false, 'reason', 'cooldown', 'snapshot', snap);
  end if;

  insert into public.match_tribune_fx (match_id, user_id, camp, kind)
  values (p_match_id, uid, p_camp, p_kind);

  snap := public.refresh_match_tribune_ambiance(p_match_id);
  return jsonb_build_object('ok', true, 'snapshot', snap);
end;
$$;

revoke all on function public.refresh_match_tribune_ambiance(text) from public;
revoke all on function public.get_match_tribune_ambiance(text) from public;
revoke all on function public.record_match_tribune_fx(text, text, text) from public;
grant execute on function public.refresh_match_tribune_ambiance(text) to anon, authenticated;
grant execute on function public.get_match_tribune_ambiance(text) to anon, authenticated;
grant execute on function public.record_match_tribune_fx(text, text, text) to anon, authenticated;

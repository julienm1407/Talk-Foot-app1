-- Classement du mini-jeu « Qui porte ce maillot ? », mode Du jour uniquement.
-- Écriture réservée au service role (API /api/jeu-rank). Lecture via RPC publique.

create table if not exists public.jeu_daily_scores (
  actor_key text not null,
  day_no integer not null check (day_no >= 0),
  attempts smallint not null check (attempts between 1 and 6),
  won boolean not null,
  points smallint not null check (points between 0 and 6),
  display_name text not null,
  finished_at timestamptz not null default now(),
  primary key (actor_key, day_no)
);

create index if not exists jeu_daily_scores_day_rank_idx
  on public.jeu_daily_scores (day_no, points desc, finished_at asc);

alter table public.jeu_daily_scores enable row level security;

revoke all on table public.jeu_daily_scores from public, anon, authenticated;

create or replace function public.jeu_today_day_no()
returns integer
language sql
stable
as $$
  select greatest(
    0,
    (timezone('Europe/Paris', now())::date - date '2026-12-28')
  )::integer;
$$;

create or replace function public.get_jeu_leaderboard(
  p_period text default 'day',
  p_limit integer default 30
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_period text := lower(coalesce(nullif(trim(p_period), ''), 'day'));
  v_limit integer := greatest(1, least(coalesce(p_limit, 30), 50));
  v_today integer := public.jeu_today_day_no();
  v_today_date date := date '2026-12-28' + v_today;
  v_from integer;
  v_rows jsonb;
begin
  if v_period not in ('day', 'week', 'month') then
    v_period := 'day';
  end if;

  if v_period = 'day' then
    v_from := v_today;
  elsif v_period = 'week' then
    v_from := greatest(0, v_today - (extract(isodow from v_today_date)::integer - 1));
  else
    v_from := greatest(0, v_today - (extract(day from v_today_date)::integer - 1));
  end if;

  if v_period = 'day' then
    select coalesce(jsonb_agg(row_to_json(ranked)::jsonb order by ranked.rank), '[]'::jsonb)
    into v_rows
    from (
      select
        rank() over (order by s.points desc, s.finished_at asc)::integer as rank,
        s.display_name,
        s.points,
        s.attempts,
        s.won,
        1 as days
      from public.jeu_daily_scores s
      where s.day_no = v_today
      order by s.points desc, s.finished_at asc
      limit v_limit
    ) ranked;
  else
    select coalesce(jsonb_agg(row_to_json(ranked)::jsonb order by ranked.rank), '[]'::jsonb)
    into v_rows
    from (
      select
        rank() over (order by agg.points desc, agg.days desc, agg.last_finished asc)::integer as rank,
        agg.display_name,
        agg.points,
        null::integer as attempts,
        null::boolean as won,
        agg.days
      from (
        select
          s.actor_key,
          (array_agg(s.display_name order by s.finished_at desc))[1] as display_name,
          sum(s.points)::integer as points,
          count(*)::integer as days,
          max(s.finished_at) as last_finished
        from public.jeu_daily_scores s
        where s.day_no between v_from and v_today
        group by s.actor_key
      ) agg
      order by agg.points desc, agg.days desc, agg.last_finished asc
      limit v_limit
    ) ranked;
  end if;

  return jsonb_build_object(
    'ok', true,
    'period', v_period,
    'dayNo', v_today,
    'rows', coalesce(v_rows, '[]'::jsonb)
  );
end;
$$;

revoke all on function public.jeu_today_day_no() from public;
revoke all on function public.get_jeu_leaderboard(text, integer) from public;
grant execute on function public.get_jeu_leaderboard(text, integer) to anon, authenticated;

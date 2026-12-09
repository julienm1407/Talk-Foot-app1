-- Setup complet votes débats (prod n’avait pas encore debate_votes).
-- IDs client autorisés (d-motd-*, d-*, d-admin-pin) : pas de FK vers public.debates.

create table if not exists public.debate_votes (
  id uuid primary key default gen_random_uuid(),
  debate_id text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  option_index smallint not null check (option_index >= 0 and option_index <= 2),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (debate_id, user_id)
);

-- Si une ancienne version existait avec FK vers debates, on la retire.
alter table public.debate_votes
  drop constraint if exists debate_votes_debate_id_fkey;

create index if not exists debate_votes_debate_id_idx on public.debate_votes (debate_id);

alter table public.debate_votes enable row level security;

drop policy if exists "debate_votes_select_all" on public.debate_votes;
create policy "debate_votes_select_all"
  on public.debate_votes for select
  using (true);

drop policy if exists "debate_votes_upsert_own" on public.debate_votes;
create policy "debate_votes_upsert_own"
  on public.debate_votes for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and (auth.jwt() ->> 'is_anonymous') is distinct from 'true'
  );

drop policy if exists "debate_votes_update_own" on public.debate_votes;
create policy "debate_votes_update_own"
  on public.debate_votes for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create or replace function public.cast_debate_vote(
  p_debate_id text,
  p_option_index int
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_counts int[];
  v_picked smallint;
  v_debate text := trim(coalesce(p_debate_id, ''));
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  if length(v_debate) = 0 then
    raise exception 'invalid_debate';
  end if;
  if p_option_index is null or p_option_index < 0 or p_option_index > 2 then
    raise exception 'invalid_option';
  end if;

  insert into public.debate_votes (debate_id, user_id, option_index)
  values (v_debate, v_uid, p_option_index::smallint)
  on conflict (debate_id, user_id) do update
    set option_index = excluded.option_index,
        updated_at = now();

  select
    array[
      count(*) filter (where option_index = 0),
      count(*) filter (where option_index = 1),
      count(*) filter (where option_index = 2)
    ]::int[],
    (
      select option_index
      from public.debate_votes
      where debate_id = v_debate and user_id = v_uid
      limit 1
    )
  into v_counts, v_picked
  from public.debate_votes
  where debate_id = v_debate;

  return jsonb_build_object(
    'picked', coalesce(v_picked, p_option_index),
    'counts', coalesce(v_counts, array[0, 0, 0]::int[])
  );
end;
$$;

create or replace function public.get_debate_vote_stats(p_debate_id text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_counts int[];
  v_picked smallint;
  v_debate text := trim(coalesce(p_debate_id, ''));
begin
  if length(v_debate) = 0 then
    raise exception 'invalid_debate';
  end if;

  select
    array[
      count(*) filter (where option_index = 0),
      count(*) filter (where option_index = 1),
      count(*) filter (where option_index = 2)
    ]::int[]
  into v_counts
  from public.debate_votes
  where debate_id = v_debate;

  if v_uid is not null then
    select option_index into v_picked
    from public.debate_votes
    where debate_id = v_debate and user_id = v_uid
    limit 1;
  end if;

  return jsonb_build_object(
    'picked', v_picked,
    'counts', coalesce(v_counts, array[0, 0, 0]::int[])
  );
end;
$$;

grant execute on function public.cast_debate_vote(text, int) to authenticated;
grant execute on function public.get_debate_vote_stats(text) to anon, authenticated;

do $$
begin
  alter publication supabase_realtime add table public.debate_votes;
exception
  when duplicate_object then null;
  when others then null;
end $$;

alter table public.debate_votes replica identity full;

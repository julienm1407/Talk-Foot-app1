-- Votes débats : chaque compte OU invité anonyme peut voter / changer son vote.
-- UNIQUE (debate_id, user_id) déjà en place — on autorise is_anonymous = true.

drop policy if exists "debate_votes_upsert_own" on public.debate_votes;
create policy "debate_votes_upsert_own"
  on public.debate_votes for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "debate_votes_update_own" on public.debate_votes;
create policy "debate_votes_update_own"
  on public.debate_votes for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- RPC : bloque uniquement l’absence de session (invité anonyme OK).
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

grant execute on function public.cast_debate_vote(text, int) to authenticated;
grant execute on function public.get_debate_vote_stats(text) to anon, authenticated;

comment on function public.cast_debate_vote is
  'Upsert vote débat par auth.uid() (compte réel ou invité anonyme). UNIQUE (debate_id, user_id).';

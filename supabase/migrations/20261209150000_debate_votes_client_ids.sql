-- Votes débats : accepter les IDs client (d-motd-*, d-*, d-admin-pin)
-- sans exiger une ligne dans public.debates (sinon cast_debate_vote → debate_not_found
-- et le client retombait en localStorage non synchronisé).

alter table public.debate_votes
  drop constraint if exists debate_votes_debate_id_fkey;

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
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  if p_debate_id is null or length(trim(p_debate_id)) = 0 then
    raise exception 'invalid_debate';
  end if;
  if p_option_index is null or p_option_index < 0 or p_option_index > 2 then
    raise exception 'invalid_option';
  end if;

  insert into public.debate_votes (debate_id, user_id, option_index)
  values (trim(p_debate_id), v_uid, p_option_index::smallint)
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
      where debate_id = trim(p_debate_id) and user_id = v_uid
      limit 1
    )
  into v_counts, v_picked
  from public.debate_votes
  where debate_id = trim(p_debate_id);

  return jsonb_build_object(
    'picked', coalesce(v_picked, p_option_index),
    'counts', coalesce(v_counts, array[0, 0, 0]::int[])
  );
end;
$$;

grant execute on function public.cast_debate_vote(text, int) to authenticated;

alter table public.debate_votes replica identity full;

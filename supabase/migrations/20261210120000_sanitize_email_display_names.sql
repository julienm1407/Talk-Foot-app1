-- Ne jamais exposer une adresse e-mail comme pseudo public.

create or replace function public.talkfoot_safe_display_name(p_name text, p_seed text default null)
returns text
language plpgsql
immutable
as $$
declare
  v_raw text := trim(coalesce(p_name, ''));
  v_local text;
  v_digits int;
  v_seed text := coalesce(nullif(trim(p_seed), ''), v_raw, 'fan');
begin
  if v_raw = '' then
    v_digits := 1000 + (abs(hashtext(v_seed)) % 9000);
    return 'Supporter' || v_digits::text;
  end if;
  if position('@' in v_raw) = 0 then
    return v_raw;
  end if;
  v_local := split_part(v_raw, '@', 1);
  v_local := regexp_replace(v_local, '[^a-zA-Z0-9._-]', '', 'g');
  v_local := left(v_local, 12);
  v_digits := 1000 + (abs(hashtext(v_seed || v_local)) % 9000);
  if length(v_local) >= 3 then
    return left(v_local || v_digits::text, 18);
  end if;
  return 'Supporter' || v_digits::text;
end;
$$;

update public.profiles
set display_name = public.talkfoot_safe_display_name(display_name, coalesce(clerk_id, id::text))
where display_name is not null
  and position('@' in display_name) > 0;

create or replace function public.get_bettor_leaderboard(p_limit integer default 50)
returns table (
  user_id text,
  display_name text,
  score integer,
  wins integer,
  total_bets integer
)
language sql
stable
security definer
set search_path = public
as $$
  with bet_rows as (
    select
      coalesce(nullif(trim(p.clerk_id), ''), p.id::text) as user_id,
      public.talkfoot_safe_display_name(
        coalesce(nullif(trim(p.display_name), ''), 'Parieur'),
        coalesce(nullif(trim(p.clerk_id), ''), p.id::text)
      ) as display_name,
      b.elem as bet
    from public.profiles p
    cross join lateral jsonb_array_elements(
      case
        when jsonb_typeof(p.app_state -> 'bets') = 'array' then p.app_state -> 'bets'
        else '[]'::jsonb
      end
    ) as b(elem)
    where b.elem is not null and jsonb_typeof(b.elem) = 'object'
  ),
  agg as (
    select
      user_id,
      max(display_name) as display_name,
      count(*)::integer as total_bets,
      count(*) filter (where bet ->> 'status' = 'won')::integer as wins,
      coalesce(
        sum(
          case
            when bet ->> 'status' = 'won' then
              coalesce(
                nullif(bet ->> 'payout', '')::numeric,
                nullif(bet ->> 'stake', '')::numeric * nullif(bet ->> 'odds', '')::numeric,
                0
              )
            else 0
          end
        ),
        0
      )::integer as score
    from bet_rows
    where bet ->> 'status' in ('won', 'lost', 'open', 'cancelled')
    group by user_id
    having count(*) filter (where bet ->> 'status' in ('won', 'lost', 'open')) >= 1
  )
  select user_id, display_name, score, wins, total_bets
  from agg
  order by score desc, wins desc, total_bets desc, display_name asc
  limit greatest(1, least(coalesce(p_limit, 50), 250));
$$;

revoke all on function public.get_bettor_leaderboard(integer) from public;
grant execute on function public.get_bettor_leaderboard(integer) to anon, authenticated;

-- Rattache les tribunes Coupe de France saisies à la main (m-cdf-*) aux fixtures SportMonks.
-- Paires alignées sur src/data/cdf32esFixtures.ts (CDF_MANUAL_CHANNEL_ALIASES).

do $$
declare
  r record;
begin
  create temp table cdf_channel_alias (
    old_id text primary key,
    new_id text not null
  ) on commit drop;

  insert into cdf_channel_alias (old_id, new_id) values
    ('m-cdf-oberlauterbach-strasbourg', 'm-sm-19912745'),
    ('m-cdf-versailles-nantes', 'm-sm-19912752'),
    ('m-cdf-bayonne-angers', 'm-sm-19912727'),
    ('m-cdf-stadbordelais-lorient', 'm-sm-19912749'),
    ('m-cdf-clermont-redstar', 'm-sm-19912733'),
    ('m-cdf-nice-toulouse', 'm-sm-19912744'),
    ('m-cdf-pontarlier-stetienne', 'm-sm-19912736'),
    ('m-cdf-ulis-stouen', 'm-sm-19912753'),
    ('m-cdf-chambly-epinal', 'm-sm-19912739'),
    ('m-cdf-reims-rouen', 'm-sm-19912729'),
    ('m-cdf-montpellier-tamponnaise', 'm-sm-19912725'),
    ('m-cdf-nimes-cannes', 'm-sm-19912734'),
    ('m-cdf-limonest-annecy', 'm-sm-19912732'),
    ('m-cdf-stpryve-orleans', 'm-sm-19912751'),
    ('m-cdf-lannion-lemans', 'm-sm-19912737'),
    ('m-cdf-cosne-auxerre', 'm-sm-19912740'),
    ('m-cdf-stpauljarez-troyes', 'm-sm-19912722'),
    ('m-cdf-chateaubriant-brest', 'm-sm-19912742'),
    ('m-cdf-racingclubfrance-lehavre', 'm-sm-19912723'),
    ('m-cdf-milizac-psg', 'm-sm-19912743'),
    ('m-cdf-castanet-om', 'm-sm-19912747'),
    ('m-cdf-sable-rennes', 'm-sm-19912724'),
    ('m-cdf-lyon-nancy', 'm-sm-19912726'),
    ('m-cdf-valenciennes-lille', 'm-sm-19912748'),
    ('m-cdf-parisfc-sochaux', 'm-sm-19912741'),
    ('m-cdf-riviera-monaco', 'm-sm-19912728'),
    ('m-cdf-fleury-concarneau', 'm-sm-19912746'),
    ('m-cdf-thaon-quevilly', 'm-sm-19912738'),
    ('m-cdf-endoume-bourg', 'm-sm-19912730'),
    ('m-cdf-saintomer-besancon', 'm-sm-19912735'),
    ('m-cdf-bressuire-anglet', 'm-sm-19912731'),
    ('m-cdf-lens-reipertswiller', 'm-sm-19912750');

  if to_regclass('public.live_match_messages') is not null then
    update public.live_match_messages m
      set match_id = a.new_id
      from cdf_channel_alias a
      where m.match_id = a.old_id;
  end if;

  if to_regclass('public.live_match_message_likes') is not null then
    update public.live_match_message_likes m
      set match_id = a.new_id
      from cdf_channel_alias a
      where m.match_id = a.old_id;
  end if;

  if to_regclass('public.live_match_reactions') is not null then
    update public.live_match_reactions m
      set match_id = a.new_id
      from cdf_channel_alias a
      where m.match_id = a.old_id;
  end if;

  if to_regclass('public.match_tribune_fx') is not null then
    update public.match_tribune_fx m
      set match_id = a.new_id
      from cdf_channel_alias a
      where m.match_id = a.old_id;
  end if;

  if to_regclass('public.tribune_official_posts') is not null then
    update public.tribune_official_posts m
      set match_id = a.new_id
      from cdf_channel_alias a
      where m.match_id = a.old_id;
  end if;

  if to_regclass('public.prono_shares') is not null then
    update public.prono_shares m
      set match_id = a.new_id
      from cdf_channel_alias a
      where m.match_id = a.old_id;
  end if;

  if to_regclass('public.chat_send_errors') is not null then
    update public.chat_send_errors m
      set match_id = a.new_id
      from cdf_channel_alias a
      where m.match_id = a.old_id;
  end if;

  if to_regclass('public.tribune_polls') is not null then
    update public.tribune_polls p
      set match_id = a.new_id
      from cdf_channel_alias a
      where p.match_id = a.old_id
        and not exists (
          select 1 from public.tribune_polls x
          where x.match_id = a.new_id and x.trigger_key = p.trigger_key
        );
    delete from public.tribune_polls p
      using cdf_channel_alias a
      where p.match_id = a.old_id;
  end if;

  if to_regclass('public.match_prono_tally') is not null then
    insert into public.match_prono_tally (match_id, home, draw, away)
    select a.new_id, t.home, t.draw, t.away
    from public.match_prono_tally t
    join cdf_channel_alias a on t.match_id = a.old_id
    on conflict (match_id) do update set
      home = public.match_prono_tally.home + excluded.home,
      draw = public.match_prono_tally.draw + excluded.draw,
      away = public.match_prono_tally.away + excluded.away,
      updated_at = now();
    delete from public.match_prono_tally t
      using cdf_channel_alias a
      where t.match_id = a.old_id;
  end if;

  if to_regclass('public.match_bet_1x2_counts') is not null then
    insert into public.match_bet_1x2_counts (match_id, selection, bet_count)
    select a.new_id, t.selection, t.bet_count
    from public.match_bet_1x2_counts t
    join cdf_channel_alias a on t.match_id = a.old_id
    on conflict (match_id, selection) do update set
      bet_count = public.match_bet_1x2_counts.bet_count + excluded.bet_count;
    delete from public.match_bet_1x2_counts t
      using cdf_channel_alias a
      where t.match_id = a.old_id;
  end if;

  if to_regclass('public.match_tifo_pixels') is not null then
    update public.match_tifo_pixels p
      set match_id = a.new_id
      from cdf_channel_alias a
      where p.match_id = a.old_id
        and not exists (
          select 1 from public.match_tifo_pixels x
          where x.match_id = a.new_id and x.x = p.x and x.y = p.y
        );
    delete from public.match_tifo_pixels p
      using cdf_channel_alias a
      where p.match_id = a.old_id;
  end if;

  if to_regclass('public.match_tifo_pixel_usage') is not null then
    update public.match_tifo_pixel_usage p
      set match_id = a.new_id
      from cdf_channel_alias a
      where p.match_id = a.old_id
        and not exists (
          select 1 from public.match_tifo_pixel_usage x
          where x.user_id = p.user_id and x.match_id = a.new_id and x.usage_date = p.usage_date
        );
    delete from public.match_tifo_pixel_usage p
      using cdf_channel_alias a
      where p.match_id = a.old_id;
  end if;

  if to_regclass('public.match_tifo_pixel_bonus_claims') is not null then
    update public.match_tifo_pixel_bonus_claims p
      set match_id = a.new_id
      from cdf_channel_alias a
      where p.match_id = a.old_id
        and not exists (
          select 1 from public.match_tifo_pixel_bonus_claims x
          where x.user_id = p.user_id
            and x.group_id = p.group_id
            and x.match_id = a.new_id
            and x.usage_date = p.usage_date
            and x.bonus_kind = p.bonus_kind
        );
    delete from public.match_tifo_pixel_bonus_claims p
      using cdf_channel_alias a
      where p.match_id = a.old_id;
  end if;

  if to_regclass('public.match_tribune_ambiance') is not null then
    delete from public.match_tribune_ambiance m
      using cdf_channel_alias a
      where m.match_id = a.old_id;
  end if;

  if to_regclass('public.match_kickoff_watches') is not null then
    update public.match_kickoff_watches w
      set match_id = a.new_id,
          href = replace(w.href, a.old_id, a.new_id)
      from cdf_channel_alias a
      where w.match_id = a.old_id
        and not exists (
          select 1 from public.match_kickoff_watches x
          where x.user_id = w.user_id and x.match_id = a.new_id
        );
    delete from public.match_kickoff_watches w
      using cdf_channel_alias a
      where w.match_id = a.old_id;
  end if;

  if to_regclass('public.match_kickoff_push_log') is not null then
    update public.match_kickoff_push_log w
      set match_id = a.new_id
      from cdf_channel_alias a
      where w.match_id = a.old_id
        and not exists (
          select 1 from public.match_kickoff_push_log x
          where x.user_id = w.user_id and x.match_id = a.new_id and x.kind = w.kind
        );
    delete from public.match_kickoff_push_log w
      using cdf_channel_alias a
      where w.match_id = a.old_id;
  end if;

  if to_regclass('public.profiles') is not null then
    perform set_config('talkfoot.allow_app_state_write', '1', true);
    for r in select old_id, new_id from cdf_channel_alias loop
      update public.profiles
        set app_state = replace(app_state::text, r.old_id, r.new_id)::jsonb
        where app_state::text like '%' || r.old_id || '%';
    end loop;
  end if;
end $$;

-- Masquage CSAM en base, blocage centralisé (RLS), alertes admin.
-- Idempotent : peut être relancé dans l’éditeur SQL.

-- ---------------------------------------------------------------------------
-- Colonnes de visibilité
-- ---------------------------------------------------------------------------

alter table public.live_match_messages
  add column if not exists moderation_status text not null default 'visible';

alter table public.live_match_messages drop constraint if exists live_match_messages_moderation_status_check;
alter table public.live_match_messages
  add constraint live_match_messages_moderation_status_check
  check (moderation_status in ('visible', 'pending_review', 'removed'));

alter table public.supporter_group_channel_messages
  add column if not exists moderation_status text not null default 'visible';

alter table public.supporter_group_channel_messages drop constraint if exists supporter_group_channel_messages_moderation_status_check;
alter table public.supporter_group_channel_messages
  add constraint supporter_group_channel_messages_moderation_status_check
  check (moderation_status in ('visible', 'pending_review', 'removed'));

alter table public.private_messages
  add column if not exists moderation_status text not null default 'visible';

alter table public.private_messages drop constraint if exists private_messages_moderation_status_check;
alter table public.private_messages
  add constraint private_messages_moderation_status_check
  check (moderation_status in ('visible', 'pending_review', 'removed'));

alter table public.article_comments
  add column if not exists moderation_status text not null default 'visible';

alter table public.article_comments drop constraint if exists article_comments_moderation_status_check;
alter table public.article_comments
  add constraint article_comments_moderation_status_check
  check (moderation_status in ('visible', 'pending_review', 'removed'));

alter table public.debates
  add column if not exists moderation_status text not null default 'visible';

alter table public.debates drop constraint if exists debates_moderation_status_check;
alter table public.debates
  add constraint debates_moderation_status_check
  check (moderation_status in ('visible', 'pending_review', 'removed'));

-- Profil : moderation_status reste le ban (active/banned/suspended).
-- content_visibility masque pseudo, avatar et photo.
alter table public.profiles
  add column if not exists content_visibility text not null default 'visible';

alter table public.profiles drop constraint if exists profiles_content_visibility_check;
alter table public.profiles
  add constraint profiles_content_visibility_check
  check (content_visibility in ('visible', 'pending_review', 'removed'));

alter table public.admin_alerts
  add column if not exists target_type text,
  add column if not exists target_id text,
  add column if not exists reported_user_id text,
  add column if not exists reporter_id text,
  add column if not exists link_path text,
  add column if not exists content_preview text;

create unique index if not exists admin_alerts_report_id_uidx
  on public.admin_alerts (report_id)
  where report_id is not null;

-- ---------------------------------------------------------------------------
-- Fonctions centrales (un seul endroit pour le blocage et la visibilité)
-- ---------------------------------------------------------------------------

create or replace function public.talkfoot_blocked_by_viewer(p_author_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    auth.uid() is not null
    and nullif(trim(coalesce(p_author_id, '')), '') is not null
    and exists (
      select 1
      from public.user_blocks b
      left join public.profiles p on p.id::text = b.blocked_id
      where b.blocker_id = auth.uid()::text
        and (
          b.blocked_id = trim(p_author_id)
          or coalesce(p.clerk_id, '') = trim(p_author_id)
        )
    );
$$;

revoke all on function public.talkfoot_blocked_by_viewer(text) from public;
grant execute on function public.talkfoot_blocked_by_viewer(text) to anon, authenticated;

create or replace function public.talkfoot_actor_is_banned()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.moderation_status = 'banned'
  );
$$;

revoke all on function public.talkfoot_actor_is_banned() from public;
grant execute on function public.talkfoot_actor_is_banned() to authenticated;

create or replace function public.talkfoot_dm_send_blocked(p_thread_key text, p_sender uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_a text;
  v_b text;
  v_other text;
begin
  if p_sender is null then
    return true;
  end if;
  if public.talkfoot_actor_is_banned() then
    return true;
  end if;
  if split_part(coalesce(p_thread_key, ''), ':', 1) is distinct from 'p2p' then
    return false;
  end if;
  v_a := split_part(p_thread_key, ':', 2);
  v_b := split_part(p_thread_key, ':', 3);
  if v_a = p_sender::text then
    v_other := v_b;
  else
    v_other := v_a;
  end if;
  if nullif(v_other, '') is null then
    return false;
  end if;
  return exists (
    select 1
    from public.user_blocks b
    where (b.blocker_id = p_sender::text and b.blocked_id = v_other)
       or (b.blocker_id = v_other and b.blocked_id = p_sender::text)
  );
end;
$$;

revoke all on function public.talkfoot_dm_send_blocked(text, uuid) from public;
grant execute on function public.talkfoot_dm_send_blocked(text, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- RLS : lecture = visible ET non bloqué, sauf admin
-- ---------------------------------------------------------------------------

drop policy if exists "live_match_messages_select_authenticated" on public.live_match_messages;
drop policy if exists "live_match_messages_select_public" on public.live_match_messages;
drop policy if exists "live_match_messages_select_admin" on public.live_match_messages;

create policy "live_match_messages_select_public"
  on public.live_match_messages for select
  to anon, authenticated
  using (
    coalesce(moderation_status, 'visible') = 'visible'
    and not public.talkfoot_blocked_by_viewer(user_id::text)
  );

create policy "live_match_messages_select_admin"
  on public.live_match_messages for select
  to authenticated
  using (public.talkfoot_is_admin_actor());

drop policy if exists "live_match_messages_insert_own" on public.live_match_messages;
create policy "live_match_messages_insert_own"
  on public.live_match_messages for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and not public.talkfoot_actor_is_banned()
  );

drop policy if exists "supporter_group_channel_messages_select" on public.supporter_group_channel_messages;
drop policy if exists "supporter_group_channel_messages_select_admin" on public.supporter_group_channel_messages;

create policy "supporter_group_channel_messages_select"
  on public.supporter_group_channel_messages for select
  to authenticated
  using (
    coalesce(moderation_status, 'visible') = 'visible'
    and not public.talkfoot_blocked_by_viewer(user_id::text)
    and (
      exists (
        select 1 from public.supporter_group_members m
        where m.group_id = supporter_group_channel_messages.group_id
          and m.user_id = auth.uid()
      )
      or exists (
        select 1 from public.supporter_groups g
        where g.id = supporter_group_channel_messages.group_id
          and g.group_kind = 'public'
      )
      or (
        channel_id = 'general'
        and coalesce(metadata->>'tf_public_debate', '') = 'true'
      )
    )
  );

create policy "supporter_group_channel_messages_select_admin"
  on public.supporter_group_channel_messages for select
  to authenticated
  using (public.talkfoot_is_admin_actor());

drop policy if exists "supporter_group_channel_messages_insert" on public.supporter_group_channel_messages;
create policy "supporter_group_channel_messages_insert"
  on public.supporter_group_channel_messages for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and not public.talkfoot_actor_is_banned()
    and (
      exists (
        select 1 from public.supporter_group_members m
        where m.group_id = supporter_group_channel_messages.group_id
          and m.user_id = auth.uid()
      )
      or exists (
        select 1 from public.supporter_groups g
        where g.id = supporter_group_channel_messages.group_id
          and g.group_kind = 'public'
      )
      or (
        channel_id = 'general'
        and coalesce(metadata->>'tf_public_debate', '') = 'true'
      )
    )
  );

drop policy if exists "private_messages_select" on public.private_messages;
drop policy if exists "private_messages_select_admin" on public.private_messages;

create policy "private_messages_select"
  on public.private_messages for select
  to authenticated
  using (
    coalesce(moderation_status, 'visible') = 'visible'
    and not public.talkfoot_blocked_by_viewer(sender_id::text)
    and (
      thread_key = 'coach:' || auth.uid()::text
      or (
        split_part(thread_key, ':', 1) = 'p2p'
        and split_part(thread_key, ':', 2)::uuid = auth.uid()
      )
      or (
        split_part(thread_key, ':', 1) = 'p2p'
        and split_part(thread_key, ':', 3)::uuid = auth.uid()
      )
    )
  );

create policy "private_messages_select_admin"
  on public.private_messages for select
  to authenticated
  using (public.talkfoot_is_admin_actor());

drop policy if exists "private_messages_insert" on public.private_messages;
create policy "private_messages_insert"
  on public.private_messages for insert
  to authenticated
  with check (
    sender_id = auth.uid()
    and not public.talkfoot_dm_send_blocked(thread_key, auth.uid())
    and (
      thread_key = 'coach:' || auth.uid()::text
      or (
        split_part(thread_key, ':', 1) = 'p2p'
        and (
          split_part(thread_key, ':', 2)::uuid = auth.uid()
          or split_part(thread_key, ':', 3)::uuid = auth.uid()
        )
      )
    )
  );

drop policy if exists "article_comments_public_read_published" on public.article_comments;
drop policy if exists "article_comments_admin_read" on public.article_comments;

create policy "article_comments_public_read_published"
  on public.article_comments for select
  to anon, authenticated
  using (
    status = 'published'
    and coalesce(moderation_status, 'visible') = 'visible'
    and not public.talkfoot_blocked_by_viewer(coalesce(user_id, ''))
  );

create policy "article_comments_admin_read"
  on public.article_comments for select
  to authenticated
  using (public.talkfoot_is_admin_actor());

drop policy if exists "debates_select_published" on public.debates;
drop policy if exists "debates_select_admin" on public.debates;

create policy "debates_select_published"
  on public.debates for select
  to anon, authenticated
  using (
    status = 'published'
    and coalesce(moderation_status, 'visible') = 'visible'
  );

create policy "debates_select_admin"
  on public.debates for select
  to authenticated
  using (public.talkfoot_is_admin_actor());

-- ---------------------------------------------------------------------------
-- Vue débats : exclut les débats et messages masqués
-- ---------------------------------------------------------------------------

drop view if exists public.debates_with_stats;

create view public.debates_with_stats as
select
  d.id,
  d.group_id,
  d.title,
  d.excerpt,
  d.accent,
  d.salon_access,
  d.hero_image_url,
  d.trending,
  d.featured_rank,
  d.status,
  d.created_at,
  coalesce(s.messages_count, 0)::int as messages_count,
  coalesce(s.participants_count, 0)::int as participants_count,
  coalesce(s.messages_24h, 0)::int as messages_24h
from public.debates d
left join (
  select
    nullif(trim(metadata->>'debate_id'), '') as debate_id,
    count(*)::int as messages_count,
    count(distinct user_id)::int as participants_count,
    count(*) filter (where created_at > now() - interval '24 hours')::int as messages_24h
  from public.supporter_group_channel_messages
  where channel_id = 'general'
    and metadata ? 'debate_id'
    and nullif(trim(metadata->>'debate_id'), '') is not null
    and (
      coalesce(moderation_status, 'visible') = 'visible'
      or public.talkfoot_is_admin_actor()
    )
  group by nullif(trim(metadata->>'debate_id'), '')
) s on s.debate_id = d.id
where d.status = 'published'
  and (
    coalesce(d.moderation_status, 'visible') = 'visible'
    or public.talkfoot_is_admin_actor()
  );

grant select on public.debates_with_stats to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Profil public : pseudo / avatar / photo masqués
-- ---------------------------------------------------------------------------

create or replace function public.get_talkfoot_public_profiles(p_actor_keys text[])
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_key text;
  v_profile public.profiles%rowtype;
  v_modular jsonb;
  v_clerk_modular jsonb;
  v_clerk_name text;
  v_clerk_photo text;
  v_photo text;
  v_display_name text;
  v_sub jsonb;
  v_tier text;
  v_cdm_beta boolean;
  v_held boolean;
  v_items jsonb := '[]'::jsonb;
  v_count integer := 0;
begin
  if p_actor_keys is null or cardinality(p_actor_keys) = 0 then
    return jsonb_build_object('ok', true, 'profiles', '[]'::jsonb);
  end if;

  if auth.uid() is null and not public.talkfoot_is_service_role() then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;

  for v_key in
    select distinct nullif(trim(k), '')
    from unnest(p_actor_keys) as k
    where nullif(trim(k), '') is not null
    limit 100
  loop
    v_profile := public.resolve_talkfoot_profile(v_key);
    if v_profile.id is null then
      continue;
    end if;

    v_modular := coalesce(v_profile.app_state, '{}'::jsonb) -> 'profile' -> 'modularAvatar';
    if not public.talkfoot_modular_avatar_has_data(v_modular) then
      v_modular := null;
    end if;

    v_photo := public.talkfoot_profile_photo_data_url(coalesce(v_profile.app_state, '{}'::jsonb));

    select
      nullif(trim(p_clerk.display_name), ''),
      coalesce(p_clerk.app_state, '{}'::jsonb) -> 'profile' -> 'modularAvatar',
      public.talkfoot_profile_photo_data_url(coalesce(p_clerk.app_state, '{}'::jsonb))
    into v_clerk_name, v_clerk_modular, v_clerk_photo
    from public.talkfoot_actor_sessions s
    join public.profiles p_clerk on p_clerk.clerk_id = s.actor_key
    where s.supabase_user_id = v_profile.id
    limit 1;

    if not public.talkfoot_modular_avatar_has_data(v_clerk_modular) then
      v_clerk_modular := null;
    end if;

    if v_clerk_modular is not null then
      v_modular := v_clerk_modular;
    end if;

    if v_photo is null then
      v_photo := v_clerk_photo;
    end if;

    v_display_name := nullif(trim(v_profile.display_name), '');
    if v_display_name is null
      or lower(v_display_name) in ('supporter', 'parieur')
    then
      v_display_name := v_clerk_name;
    end if;
    if v_display_name is null then
      v_display_name := coalesce(nullif(trim(v_profile.display_name), ''), 'Supporter');
    end if;

    v_held := coalesce(v_profile.content_visibility, 'visible') <> 'visible'
      or coalesce(v_profile.moderation_status, 'active') = 'banned';
    if v_held and not public.talkfoot_is_admin_actor() then
      v_display_name := 'Profil masqué';
      v_modular := null;
      v_photo := null;
    end if;

    v_sub := coalesce(v_profile.app_state -> 'subscription', '{}'::jsonb);
    v_tier := coalesce(v_sub ->> 'tier', 'freemium');
    if v_tier not in ('freemium', 'supporter_plus', 'ambassador') then
      v_tier := 'freemium';
    end if;
    if nullif(v_sub ->> 'activeUntil', '') is not null
      and (v_sub ->> 'activeUntil')::timestamptz < now()
    then
      v_tier := 'freemium';
    end if;

    v_cdm_beta := coalesce((v_profile.app_state -> 'profile' ->> 'cdmBetaParticipant')::boolean, false);

    v_items := v_items || jsonb_build_array(
      jsonb_build_object(
        'actor_key', v_key,
        'profile_id', v_profile.id,
        'display_name', v_display_name,
        'modular_avatar', v_modular,
        'profile_photo_data_url', v_photo,
        'subscription_tier', v_tier,
        'cdm_beta_participant', v_cdm_beta,
        'content_held', v_held
      )
    );
    v_count := v_count + 1;
  end loop;

  return jsonb_build_object('ok', true, 'profiles', v_items);
exception
  when others then
    return jsonb_build_object(
      'ok', false,
      'error', coalesce(sqlerrm, 'public_profiles_failed')
    );
end;
$$;

-- ---------------------------------------------------------------------------
-- Application du masquage à l’insertion d’un signalement CSAM
-- ---------------------------------------------------------------------------

create or replace function public.talkfoot_apply_csam_hold_from_report(p_report public.user_reports)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_type text := coalesce(nullif(trim(p_report.target_type), ''), 'user');
  v_target text := nullif(trim(coalesce(p_report.target_id, p_report.reported_user_id)), '');
  v_uuid uuid;
  v_preview text;
  v_link text;
  v_user text := nullif(trim(p_report.reported_user_id), '');
  v_slug text;
  v_match text;
  v_group text;
begin
  if v_target is null and v_type not in ('problem', 'other') then
    v_type := 'problem';
  end if;

  if v_target ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    v_uuid := v_target::uuid;
  end if;

  if v_type = 'message' and v_uuid is not null then
    select left(body, 500), match_id, user_id::text
      into v_preview, v_match, v_user
    from public.live_match_messages
    where id = v_uuid;
    if found then
      update public.live_match_messages
        set moderation_status = 'pending_review'
        where id = v_uuid;
      v_link := '/channel/' || v_match;
    else
      select left(body, 500), group_id, user_id::text
        into v_preview, v_group, v_user
      from public.supporter_group_channel_messages
      where id = v_uuid;
      if found then
        update public.supporter_group_channel_messages
          set moderation_status = 'pending_review'
          where id = v_uuid;
        v_link := '/group/' || v_group;
      else
        select left(body, 500), sender_id::text
          into v_preview, v_user
        from public.private_messages
        where id = v_uuid;
        if found then
          update public.private_messages
            set moderation_status = 'pending_review'
            where id = v_uuid;
          v_link := null;
          v_preview := coalesce(v_preview, '') || E'\n(message privé)';
        end if;
      end if;
    end if;
  elsif v_type = 'comment' and v_uuid is not null then
    select left(c.body, 500), c.user_id, a.slug
      into v_preview, v_user, v_slug
    from public.article_comments c
    left join public.articles a on a.id = c.article_id
    where c.id = v_uuid;
    update public.article_comments
      set moderation_status = 'pending_review',
          status = 'hidden'
      where id = v_uuid;
    if v_slug is not null then
      v_link := '/article/' || v_slug;
    end if;
  elsif v_type = 'debate' and v_target is not null then
    select left(title, 200) into v_preview from public.debates where id = v_target;
    update public.debates
      set moderation_status = 'pending_review'
      where id = v_target;
    update public.supporter_group_channel_messages
      set moderation_status = 'pending_review'
      where coalesce(metadata->>'debate_id', '') = v_target;
    v_link := '/debate/' || v_target;
  elsif v_type in ('user', 'profile') or (v_type = 'message' and v_uuid is null) then
    v_user := coalesce(v_user, v_target);
    update public.profiles
      set content_visibility = 'pending_review'
      where id::text = v_user
         or clerk_id = v_user;
    select left(display_name, 200) into v_preview
    from public.profiles
    where id::text = v_user or clerk_id = v_user
    limit 1;
    v_link := '/user/' || v_user;
    v_preview := 'Profil : ' || coalesce(v_preview, v_user);
  end if;

  if v_target is not null then
    insert into public.content_moderation_holds (target_type, target_id, report_id, reason, released_at)
    values (
      case when v_type in ('problem', 'profile') then 'other' when v_type = 'user' then 'user' else v_type end,
      v_target,
      p_report.id,
      'csam_hold',
      null
    )
    on conflict (target_type, target_id) do update
      set report_id = excluded.report_id,
          reason = 'csam_hold',
          released_at = null;
  end if;

  if not exists (
    select 1 from public.admin_alerts a where a.report_id = p_report.id
  ) then
    insert into public.admin_alerts (
      kind, title, body, report_id, target_type, target_id,
      reported_user_id, reporter_id, link_path, content_preview
    )
    values (
      'csam_report',
      'Signalement CSAM / mineur — action immédiate',
      concat_ws(E'\n',
        'Motif: ' || coalesce(p_report.reason, 'Contenu sexuel / impliquant un mineur'),
        'Cible: ' || v_type || coalesce(' ' || v_target, ''),
        case when v_user is not null then 'Auteur: ' || v_user else null end,
        'Signaleur: ' || p_report.reporter_id || case when p_report.reporter_is_anonymous then ' (anonyme)' else '' end,
        case when p_report.details is not null then 'Détails: ' || p_report.details else null end,
        case when v_preview is not null then 'Extrait: ' || v_preview else null end,
        case when v_link is not null then 'Lien: ' || v_link else null end
      ),
      p_report.id,
      v_type,
      v_target,
      coalesce(v_user, p_report.reported_user_id),
      p_report.reporter_id,
      v_link,
      v_preview
    );
  end if;
end;
$$;

revoke all on function public.talkfoot_apply_csam_hold_from_report(public.user_reports) from public;

create or replace function public.talkfoot_on_user_report_csam()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(new.is_csam, false) then
    begin
      perform public.talkfoot_apply_csam_hold_from_report(new);
    exception
      when others then
        raise warning 'csam hold failed for report %: %', new.id, sqlerrm;
    end;
  end if;
  return new;
end;
$$;

drop trigger if exists user_reports_csam_hold on public.user_reports;
create trigger user_reports_csam_hold
  after insert on public.user_reports
  for each row
  execute procedure public.talkfoot_on_user_report_csam();

-- ---------------------------------------------------------------------------
-- Actions admin : restaurer / supprimer / bannir / marquer traité
-- ---------------------------------------------------------------------------

create or replace function public.talkfoot_admin_resolve_alert(
  p_alert_id uuid,
  p_action text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_alert public.admin_alerts%rowtype;
  v_uuid uuid;
  v_user text;
begin
  if not public.talkfoot_is_admin_actor() then
    return jsonb_build_object('ok', false, 'error', 'admin_required');
  end if;
  if p_action not in ('restore', 'remove', 'ban', 'done') then
    return jsonb_build_object('ok', false, 'error', 'unknown_action');
  end if;

  select * into v_alert from public.admin_alerts where id = p_alert_id;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'alert_not_found');
  end if;

  v_user := nullif(trim(v_alert.reported_user_id), '');
  if v_alert.target_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    v_uuid := v_alert.target_id::uuid;
  end if;

  if p_action = 'restore' then
    if v_alert.target_type = 'message' and v_uuid is not null then
      update public.live_match_messages set moderation_status = 'visible' where id = v_uuid;
      update public.supporter_group_channel_messages set moderation_status = 'visible' where id = v_uuid;
      update public.private_messages set moderation_status = 'visible' where id = v_uuid;
    elsif v_alert.target_type = 'comment' and v_uuid is not null then
      update public.article_comments
        set moderation_status = 'visible', status = 'published'
        where id = v_uuid;
    elsif v_alert.target_type = 'debate' and v_alert.target_id is not null then
      update public.debates set moderation_status = 'visible' where id = v_alert.target_id;
      update public.supporter_group_channel_messages
        set moderation_status = 'visible'
        where coalesce(metadata->>'debate_id', '') = v_alert.target_id
          and moderation_status = 'pending_review';
    elsif v_alert.target_type in ('user', 'profile') and v_user is not null then
      update public.profiles
        set content_visibility = 'visible'
        where id::text = v_user or clerk_id = v_user;
    end if;
    update public.content_moderation_holds
      set released_at = now()
      where target_id = v_alert.target_id
        and released_at is null;
  elsif p_action = 'remove' then
    if v_alert.target_type = 'message' and v_uuid is not null then
      delete from public.live_match_messages where id = v_uuid;
      delete from public.supporter_group_channel_messages where id = v_uuid;
      delete from public.private_messages where id = v_uuid;
    elsif v_alert.target_type = 'comment' and v_uuid is not null then
      delete from public.article_comments where id = v_uuid;
    elsif v_alert.target_type = 'debate' and v_alert.target_id is not null then
      delete from public.supporter_group_channel_messages
        where coalesce(metadata->>'debate_id', '') = v_alert.target_id;
      delete from public.debates where id = v_alert.target_id;
    elsif v_alert.target_type in ('user', 'profile') and v_user is not null then
      update public.profiles
        set content_visibility = 'removed'
        where id::text = v_user or clerk_id = v_user;
    end if;
  elsif p_action = 'ban' then
    if v_user is null then
      return jsonb_build_object('ok', false, 'error', 'no_user_to_ban');
    end if;
    update public.profiles
      set moderation_status = 'banned',
          content_visibility = case
            when content_visibility = 'visible' then 'removed'
            else content_visibility
          end
      where id::text = v_user or clerk_id = v_user;
  end if;

  update public.admin_alerts set read_at = now() where id = p_alert_id and read_at is null;

  if v_alert.report_id is not null then
    update public.user_reports
      set status = case when p_action = 'done' or p_action = 'restore' then 'reviewed' else 'reviewed' end
      where id = v_alert.report_id;
  end if;

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.talkfoot_admin_resolve_alert(uuid, text) from public;
grant execute on function public.talkfoot_admin_resolve_alert(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- E-mail : no-op tant que private.csam_alert_settings n’est pas rempli.
-- La clé Resend reste dans les secrets de l’Edge Function, pas ici.
-- ---------------------------------------------------------------------------

create extension if not exists pg_net;

create schema if not exists private;

create table if not exists private.csam_alert_settings (
  id int primary key default 1 check (id = 1),
  function_url text,
  webhook_secret text
);

revoke all on schema private from public, anon, authenticated;
revoke all on table private.csam_alert_settings from public, anon, authenticated;

create or replace function public.talkfoot_email_csam_alert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_url text;
  v_secret text;
begin
  if new.kind is distinct from 'csam_report' then
    return new;
  end if;
  begin
    select function_url, webhook_secret
      into v_url, v_secret
    from private.csam_alert_settings
    where id = 1;
  exception
    when undefined_table then
      return new;
  end;
  if nullif(trim(coalesce(v_url, '')), '') is null
     or nullif(trim(coalesce(v_secret, '')), '') is null then
    return new;
  end if;
  begin
    perform net.http_post(
      url := v_url,
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-talkfoot-webhook-secret', v_secret
      ),
      body := jsonb_build_object(
        'type', 'INSERT',
        'table', 'admin_alerts',
        'record', jsonb_build_object(
          'id', new.id,
          'kind', new.kind,
          'title', new.title,
          'body', new.body
        )
      )
    );
  exception
    when undefined_function or invalid_schema_name then
      raise warning 'pg_net indisponible, alerte % stockée sans e-mail', new.id;
  end;
  return new;
end;
$$;

drop trigger if exists admin_alerts_csam_email on public.admin_alerts;
create trigger admin_alerts_csam_email
  after insert on public.admin_alerts
  for each row
  execute procedure public.talkfoot_email_csam_alert();

-- Conformité Google Play / Apple : signalements enrichis, masquage CSAM, blocage utilisateur.

alter table public.user_reports
  add column if not exists target_type text not null default 'user',
  add column if not exists target_id text,
  add column if not exists reason_code text,
  add column if not exists is_csam boolean not null default false,
  add column if not exists content_hidden boolean not null default false,
  add column if not exists admin_notified_at timestamptz,
  add column if not exists reporter_is_anonymous boolean not null default false;

alter table public.user_reports drop constraint if exists user_reports_target_type_check;
alter table public.user_reports
  add constraint user_reports_target_type_check
  check (target_type in ('user', 'message', 'comment', 'debate', 'problem', 'other'));

-- Autoriser signalement « problème app » sans reported_user_id (nullable pour problem).
alter table public.user_reports alter column reported_user_id drop not null;

alter table public.user_reports drop constraint if exists user_reports_not_self;
alter table public.user_reports
  add constraint user_reports_not_self
  check (
    reported_user_id is null
    or reporter_id is distinct from reported_user_id
  );

create index if not exists user_reports_csam_open_idx
  on public.user_reports (created_at desc)
  where is_csam = true and status = 'open';

-- Contenu masqué en attendant modération (CSAM / mineur).
create table if not exists public.content_moderation_holds (
  id uuid primary key default gen_random_uuid(),
  target_type text not null check (target_type in ('user', 'message', 'comment', 'debate', 'other')),
  target_id text not null,
  report_id uuid references public.user_reports (id) on delete set null,
  reason text not null default 'csam_hold',
  created_at timestamptz not null default now(),
  released_at timestamptz,
  unique (target_type, target_id)
);

create index if not exists content_moderation_holds_active_idx
  on public.content_moderation_holds (target_type, target_id)
  where released_at is null;

alter table public.content_moderation_holds enable row level security;

drop policy if exists "content_holds_authenticated_read" on public.content_moderation_holds;
create policy "content_holds_authenticated_read"
  on public.content_moderation_holds for select
  to authenticated
  using (true);

drop policy if exists "content_holds_admin_all" on public.content_moderation_holds;
drop policy if exists "content_holds_admin_write" on public.content_moderation_holds;
create policy "content_holds_admin_write"
  on public.content_moderation_holds for all
  to authenticated
  using (public.talkfoot_is_admin_actor())
  with check (public.talkfoot_is_admin_actor());

-- Insert hold via reporter path (authenticated, including anonymous sessions).
drop policy if exists "content_holds_authenticated_insert" on public.content_moderation_holds;
create policy "content_holds_authenticated_insert"
  on public.content_moderation_holds for insert
  to authenticated
  with check (true);

grant select, insert on public.content_moderation_holds to authenticated;
grant update, delete on public.content_moderation_holds to authenticated;

-- Blocage utilisateur (ne plus voir ses messages).
create table if not exists public.user_blocks (
  blocker_id text not null,
  blocked_id text not null,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint user_blocks_not_self check (blocker_id <> blocked_id)
);

create index if not exists user_blocks_blocker_idx on public.user_blocks (blocker_id);

alter table public.user_blocks enable row level security;

drop policy if exists "user_blocks_own_select" on public.user_blocks;
create policy "user_blocks_own_select"
  on public.user_blocks for select
  to authenticated
  using (blocker_id = auth.uid()::text);

drop policy if exists "user_blocks_own_insert" on public.user_blocks;
create policy "user_blocks_own_insert"
  on public.user_blocks for insert
  to authenticated
  with check (blocker_id = auth.uid()::text);

drop policy if exists "user_blocks_own_delete" on public.user_blocks;
create policy "user_blocks_own_delete"
  on public.user_blocks for delete
  to authenticated
  using (blocker_id = auth.uid()::text);

grant select, insert, delete on public.user_blocks to authenticated;

-- Ban admin (profil).
alter table public.profiles
  add column if not exists moderation_status text not null default 'active';

alter table public.profiles drop constraint if exists profiles_moderation_status_check;
alter table public.profiles
  add constraint profiles_moderation_status_check
  check (moderation_status in ('active', 'banned', 'suspended'));

-- Alerte admin CSAM (file d’attente in-app ; e-mail via outil externe / cron si besoin).
create table if not exists public.admin_alerts (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'csam_report',
  title text not null,
  body text,
  report_id uuid references public.user_reports (id) on delete set null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);

alter table public.admin_alerts enable row level security;

drop policy if exists "admin_alerts_admin_all" on public.admin_alerts;
create policy "admin_alerts_admin_all"
  on public.admin_alerts for all
  to authenticated
  using (public.talkfoot_is_admin_actor())
  with check (public.talkfoot_is_admin_actor());

drop policy if exists "admin_alerts_authenticated_insert" on public.admin_alerts;
create policy "admin_alerts_authenticated_insert"
  on public.admin_alerts for insert
  to authenticated
  with check (true);

grant select, insert, update on public.admin_alerts to authenticated;

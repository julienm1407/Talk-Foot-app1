-- Chat invité : INSERT messages live + journal des échecs d’envoi (session / JWT / RLS).
-- Anonymous users = rôle authenticated + claim is_anonymous=true → la policy insert_own les couvre.

-- Invité anonyme = rôle authenticated (JWT is_anonymous). Sans GRANT INSERT → 42501.
grant select, insert on public.live_match_messages to authenticated;

drop policy if exists "live_match_messages_insert_own" on public.live_match_messages;
create policy "live_match_messages_insert_own"
  on public.live_match_messages for insert
  to authenticated
  with check (auth.uid() = user_id);

-- Table de diagnostic (combien d’invités bloqués)
create table if not exists public.chat_send_errors (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  match_id text,
  error_code text,
  error_message text,
  is_anonymous boolean not null default true,
  path text,
  user_id uuid references auth.users (id) on delete set null,
  metadata jsonb not null default '{}'::jsonb
);

create index if not exists chat_send_errors_created_at_idx
  on public.chat_send_errors (created_at desc);

create index if not exists chat_send_errors_code_created_idx
  on public.chat_send_errors (error_code, created_at desc);

alter table public.chat_send_errors enable row level security;

-- Lecture réservée service_role / dashboard (pas de policy select pour anon/authenticated)

create or replace function public.log_chat_send_error(
  p_match_id text default null,
  p_error_code text default null,
  p_error_message text default null,
  p_is_anonymous boolean default true,
  p_path text default null,
  p_metadata jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.chat_send_errors (
    match_id,
    error_code,
    error_message,
    is_anonymous,
    path,
    user_id,
    metadata
  ) values (
    nullif(trim(coalesce(p_match_id, '')), ''),
    left(nullif(trim(coalesce(p_error_code, '')), ''), 120),
    left(nullif(trim(coalesce(p_error_message, '')), ''), 500),
    coalesce(p_is_anonymous, true),
    left(nullif(trim(coalesce(p_path, '')), ''), 240),
    auth.uid(),
    coalesce(p_metadata, '{}'::jsonb)
  );
end;
$$;

revoke all on function public.log_chat_send_error(text, text, text, boolean, text, jsonb) from public;
grant execute on function public.log_chat_send_error(text, text, text, boolean, text, jsonb) to anon, authenticated;

comment on function public.log_chat_send_error is
  'Journalise un échec d’envoi de message chat (invité ou compte) pour suivi ops.';

comment on table public.chat_send_errors is
  'Échecs d’envoi chat (session expirée, JWT, RLS…). Remplir via log_chat_send_error.';

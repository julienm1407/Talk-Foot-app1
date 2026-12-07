-- Config store : versions minimales + « Nouveautés » (modifiable sans republier l’app).
create table if not exists public.app_update_config (
  id smallint primary key default 1 check (id = 1),
  min_version_android text not null default '0',
  min_version_ios text not null default '0',
  whats_new_title text not null default 'Nouveautés',
  whats_new_items jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

insert into public.app_update_config (id)
values (1)
on conflict (id) do nothing;

alter table public.app_update_config enable row level security;

drop policy if exists "app_update_config_public_read" on public.app_update_config;
create policy "app_update_config_public_read"
  on public.app_update_config for select
  to anon, authenticated
  using (true);

drop policy if exists "app_update_config_admin_update" on public.app_update_config;
create policy "app_update_config_admin_update"
  on public.app_update_config for update
  to authenticated
  using (
    exists (
      select 1
      from public.admin_users au
      where lower(au.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    )
  )
  with check (
    exists (
      select 1
      from public.admin_users au
      where lower(au.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    )
  );

create or replace function public.touch_app_update_config()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  new.id = 1;
  return new;
end;
$$;

drop trigger if exists trg_app_update_config_touch on public.app_update_config;
create trigger trg_app_update_config_touch
before update on public.app_update_config
for each row
execute function public.touch_app_update_config();

-- ===========================================================================
-- 0025 · Phone notifications for admins (2026-11-29)
--
-- Each phone or computer that switches notifications on in the admin app is
-- one row here (its Web Push address and keys, made by the browser). The
-- order-push Edge Function reads them with the service key and sends a
-- notification for every new website order and every "I've paid".
--
-- Only admins can add or remove their own; nobody can read them through the
-- API (the function uses the service key). Safe to run more than once.
-- Run after 0024.
-- ===========================================================================

do $$ begin
  if to_regclass('public.audit_log') is null then raise exception 'run 0024 first'; end if;
end $$;

create table if not exists public.push_subscriptions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  endpoint      text not null unique,          -- the browser maker's push address for this device
  p256dh        text not null,                 -- the device's public key (base64url)
  auth          text not null,                 -- the device's secret (base64url)
  language      text not null default 'en' check (language in ('en', 'he')),
  device        text,                          -- "iPhone", "Android", "Windows", for the settings list
  created_at    timestamptz not null default now(),
  last_sent_at  timestamptz
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;
grant all on public.push_subscriptions to service_role;

-- Switch notifications on for this device (or move it to whoever is logged in now)
create or replace function public.admin_save_push(p_endpoint text, p_p256dh text, p_auth text, p_language text, p_device text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN' using errcode = '42501'; end if;
  if p_endpoint !~ '^https://' or length(p_endpoint) > 1000 then raise exception 'INVALID_INPUT:endpoint'; end if;
  if coalesce(p_p256dh, '') !~ '^[A-Za-z0-9_-]{80,100}$' or coalesce(p_auth, '') !~ '^[A-Za-z0-9_-]{16,30}$' then raise exception 'INVALID_INPUT:keys'; end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, language, device)
  values ((select auth.uid()), p_endpoint, p_p256dh, p_auth, case when p_language = 'he' then 'he' else 'en' end, left(p_device, 40))
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
    language = excluded.language, device = excluded.device;
end;
$$;

-- Switch them off for this device, or (null) for all your devices: "log out everywhere"
create or replace function public.admin_remove_push(p_endpoint text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN' using errcode = '42501'; end if;
  delete from public.push_subscriptions
  where user_id = (select auth.uid()) and (p_endpoint is null or endpoint = p_endpoint);
end;
$$;

-- Your own devices, for the settings screen (no keys)
create or replace function public.admin_my_push()
returns table (endpoint text, device text, language text, created_at timestamptz, last_sent_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select s.endpoint, s.device, s.language, s.created_at, s.last_sent_at
  from public.push_subscriptions s
  where public.is_admin() and s.user_id = (select auth.uid())
  order by s.created_at;
$$;

revoke all on function public.admin_save_push(text, text, text, text, text) from public, anon;
revoke all on function public.admin_remove_push(text) from public, anon;
revoke all on function public.admin_my_push() from public, anon;
grant execute on function public.admin_save_push(text, text, text, text, text) to authenticated, service_role;
grant execute on function public.admin_remove_push(text) to authenticated, service_role;
grant execute on function public.admin_my_push() to authenticated, service_role;

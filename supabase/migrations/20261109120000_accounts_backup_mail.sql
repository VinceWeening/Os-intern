-- 1. Accounts from the app. Supabase Auth itself is changed only by the
--    admin-users Edge Function; the database decides who may ask for it and
--    keeps the audit trail. No password or secret is ever stored here.
-- 2. A backup e-mail address for reviewed closings, set by an administrator.
-- 3. A log of every backup e-mail attempt per closing.

alter table public.access_events drop constraint access_events_entity_type_check;
alter table public.access_events add constraint access_events_entity_type_check
 check(entity_type in ('user','role','form','settings'));

-- Asked by the Edge Function with the caller's own token: an active
-- administrator with a verified authenticator (aal2), like every admin RPC.
create function public.admin_may_manage_accounts() returns boolean
language sql security invoker set search_path='' as $$ select private.is_admin(); $$;

create function private.admin_log_account_event(p_user uuid,p_action text,p_reason text) returns void
language plpgsql volatile security definer set search_path='' as $$
declare login text;
begin
 perform private.lock_access_management();
 if p_user is null or p_action is null or p_action not in ('account_created','password_set')
  or p_reason is null or length(trim(p_reason)) not between 3 and 500 then
  raise exception 'INVALID_INPUT' using errcode='22023'; end if;
 select u.email::text into login from auth.users u where u.id=p_user;
 if not found then raise exception 'USER_NOT_FOUND' using errcode='22023'; end if;
 insert into public.access_events(actor_id,entity_type,entity_id,reason,before_values,after_values)
 values(auth.uid(),'user',p_user,trim(p_reason),null,jsonb_build_object('account',p_action,'login',login));
end;
$$;
create function public.admin_log_account_event(p_user uuid,p_action text,p_reason text) returns void
language sql security invoker set search_path='' as $$ select private.admin_log_account_event(p_user,p_action,p_reason); $$;

-- One settings row. Readable for administrators only; reviewers get the
-- address through cash_backup_target when they actually send a backup.
create table public.backup_settings (
  id boolean primary key default true check (id),
  email text not null default '' check (length(email)<=254 and (email='' or email~'^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')),
  enabled boolean not null default false,
  version integer not null default 1 check (version>0),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id),
  constraint enabled_needs_address check (not enabled or email<>'')
);
insert into public.backup_settings(id) values (true);
alter table public.backup_settings enable row level security;
revoke all on public.backup_settings from anon,authenticated;
grant select on public.backup_settings to authenticated;
create policy backup_settings_read on public.backup_settings for select to authenticated using ((select private.is_admin()));

create function private.admin_save_backup_settings(p_email text,p_enabled boolean,p_expected_version integer,p_reason text) returns void
language plpgsql volatile security definer set search_path='' as $$
declare old public.backup_settings; address text;
begin
 perform private.lock_access_management();
 address=trim(coalesce(p_email,''));
 if p_enabled is null or p_expected_version is null or p_reason is null or length(trim(p_reason)) not between 3 and 500
  or length(address)>254 or (address<>'' and address!~'^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')
  or (p_enabled and address='') then
  raise exception 'INVALID_INPUT' using errcode='22023'; end if;
 select * into old from public.backup_settings where id for update;
 if old.version<>p_expected_version then raise exception 'VERSION_CONFLICT' using errcode='PT409'; end if;
 update public.backup_settings set email=address,enabled=p_enabled,version=version+1,updated_at=now(),updated_by=auth.uid() where id;
 insert into public.access_events(actor_id,entity_type,entity_id,reason,before_values,after_values)
 values(auth.uid(),'settings','50000000-0000-0000-0000-000000000001',trim(p_reason),
  jsonb_build_object('backup_email',old.email,'enabled',old.enabled),
  jsonb_build_object('backup_email',address,'enabled',p_enabled));
end;
$$;
create function public.admin_save_backup_settings(p_email text,p_enabled boolean,p_expected_version integer,p_reason text) returns void
language sql security invoker set search_path='' as $$ select private.admin_save_backup_settings(p_email,p_enabled,p_expected_version,p_reason); $$;

-- The address a reviewer's backup goes to, or null when backups are off.
create function private.cash_backup_target(p_closing uuid) returns text
language plpgsql stable security definer set search_path='' as $$
declare s public.backup_settings;
begin
 if p_closing is null or not private.has_permission('cash.review') or not private.can_read_closing(p_closing) then
  raise exception 'CASH_FORBIDDEN' using errcode='42501'; end if;
 select * into s from public.backup_settings where id;
 if not found or not s.enabled or s.email='' then return null; end if;
 return s.email;
end;
$$;
create function public.cash_backup_target(p_closing uuid) returns text
language sql security invoker set search_path='' as $$ select private.cash_backup_target(p_closing); $$;

create table public.cash_closing_backups (
  id uuid primary key default gen_random_uuid(),
  closing_id uuid not null references public.cash_closings(id) on delete restrict,
  closing_version integer not null,
  recipient text not null check (length(recipient) between 3 and 254),
  status text not null check (status in ('sent','failed')),
  error_code text check (error_code is null or length(error_code)<=60),
  actor_id uuid not null references public.profiles(id),
  occurred_at timestamptz not null default now(),
  constraint failed_has_code check ((status='sent' and error_code is null) or (status='failed' and error_code is not null))
);
create index cash_closing_backups_recent on public.cash_closing_backups(closing_id,occurred_at desc);
alter table public.cash_closing_backups enable row level security;
revoke all on public.cash_closing_backups from anon,authenticated;
grant select on public.cash_closing_backups to authenticated;
create policy cash_closing_backups_read on public.cash_closing_backups for select to authenticated
 using (private.has_permission('cash.review') and private.can_read_closing(closing_id));

-- Only a reviewed closing gets a backup; the attempt is recorded for its
-- current version, also when sending failed.
create function private.record_cash_backup(p_closing uuid,p_recipient text,p_sent boolean,p_error text) returns void
language plpgsql volatile security definer set search_path='' as $$
declare c public.cash_closings;
begin
 if p_closing is null or not private.has_permission('cash.review') or not private.can_read_closing(p_closing) then
  raise exception 'CASH_FORBIDDEN' using errcode='42501'; end if;
 if p_sent is null or p_recipient is null or length(trim(p_recipient)) not between 3 and 254
  or (not p_sent and (p_error is null or length(p_error) not between 1 and 60)) then
  raise exception 'INVALID_INPUT' using errcode='22023'; end if;
 select * into c from public.cash_closings where id=p_closing;
 if c.status<>'reviewed' then raise exception 'NOT_REVIEWED' using errcode='22023'; end if;
 insert into public.cash_closing_backups(closing_id,closing_version,recipient,status,error_code,actor_id)
 values(p_closing,c.version,trim(p_recipient),case when p_sent then 'sent' else 'failed' end,
  case when p_sent then null else p_error end,auth.uid());
end;
$$;
create function public.record_cash_backup(p_closing uuid,p_recipient text,p_sent boolean,p_error text default null) returns void
language sql security invoker set search_path='' as $$ select private.record_cash_backup(p_closing,p_recipient,p_sent,p_error); $$;

revoke all on function private.admin_log_account_event(uuid,text,text),private.admin_save_backup_settings(text,boolean,integer,text),
 private.cash_backup_target(uuid),private.record_cash_backup(uuid,text,boolean,text) from public,anon,authenticated;
grant execute on function private.admin_log_account_event(uuid,text,text),private.admin_save_backup_settings(text,boolean,integer,text),
 private.cash_backup_target(uuid),private.record_cash_backup(uuid,text,boolean,text) to authenticated;
revoke all on function public.admin_may_manage_accounts(),public.admin_log_account_event(uuid,text,text),
 public.admin_save_backup_settings(text,boolean,integer,text),public.cash_backup_target(uuid),
 public.record_cash_backup(uuid,text,boolean,text) from public,anon,authenticated;
grant execute on function public.admin_may_manage_accounts(),public.admin_log_account_event(uuid,text,text),
 public.admin_save_backup_settings(text,boolean,integer,text),public.cash_backup_target(uuid),
 public.record_cash_backup(uuid,text,boolean,text) to authenticated;

-- Medewerkers toevoegen zonder beheerder te zijn (verzoek Vince, 9 nov 2026).
-- A role with 'users.create' may create accounts, but only:
--  * with a role that is not an administrator role,
--  * whose permissions the creator holds too (the shared-cash-computer flag
--    is an identity, not a power, and is therefore allowed),
--  * with "all locations" only when the creator has all locations,
--  * for locations the creator may access.
-- Changing existing users, passwords and roles stays with administrators.

alter table public.app_roles drop constraint known_permissions;
alter table public.app_roles add constraint known_permissions check(permissions <@ array['cash.open','cash.submit','cash.read_own','cash.read_all','cash.archive','cash.review','cash.reopen','cash.reports','cash.shared_account','day.open','day.edit','users.create']::text[]);

create function private.has_all_locations() returns boolean
language sql stable security definer set search_path='' as $$
 select private.is_enabled_staff() and exists(select 1 from public.profiles p join public.app_roles r on r.id=p.access_role_id
  where p.id=(select auth.uid()) and (r.is_admin or r.all_locations));
$$;

create function private.may_create_accounts() returns boolean
language sql stable security definer set search_path='' as $$
 select private.is_admin() or private.has_permission('users.create');
$$;

-- May the caller give this role and these locations to a new account?
create function private.may_assign_new(p_role uuid,p_locations uuid[]) returns boolean
language sql stable security definer set search_path='' as $$
 select private.is_admin() or (private.has_permission('users.create')
  and p_locations is not null and array_position(p_locations,null) is null
  and exists(select 1 from public.app_roles r where r.id=p_role and not r.is_admin
   and not exists(select 1 from unnest(r.permissions) x where x<>'cash.shared_account' and not private.has_permission(x))
   and (not r.all_locations or private.has_all_locations()))
  and not exists(select 1 from unnest(p_locations) l
   where not exists(select 1 from public.locations o where o.id=l) or not private.can_access_location(l)));
$$;

-- Same lock as all access management; authority is rechecked after waiting.
create function private.lock_account_creation() returns void
language plpgsql volatile security definer set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(731001);
 if not private.may_create_accounts() then raise exception 'CREATE_FORBIDDEN' using errcode='42501'; end if;
end;
$$;

-- A creator may log 'account_created' only for a brand-new account: no
-- profile yet and never managed before. Passwords stay admin-only.
create or replace function private.admin_log_account_event(p_user uuid,p_action text,p_reason text) returns void
language plpgsql volatile security definer set search_path='' as $$
declare login text;
begin
 if p_action='account_created' then perform private.lock_account_creation();
 else perform private.lock_access_management(); end if;
 if p_user is null or p_action is null or p_action not in ('account_created','password_set')
  or p_reason is null or length(trim(p_reason)) not between 3 and 500 then
  raise exception 'INVALID_INPUT' using errcode='22023'; end if;
 select u.email::text into login from auth.users u where u.id=p_user;
 if not found then raise exception 'USER_NOT_FOUND' using errcode='22023'; end if;
 if not private.is_admin() and (exists(select 1 from public.profiles where id=p_user)
  or exists(select 1 from public.access_events where entity_type='user' and entity_id=p_user)) then
  raise exception 'CREATE_FORBIDDEN' using errcode='42501'; end if;
 insert into public.access_events(actor_id,entity_type,entity_id,reason,before_values,after_values)
 values(auth.uid(),'user',p_user,trim(p_reason),null,jsonb_build_object('account',p_action,'login',login));
end;
$$;

-- Role and locations for an account the caller just created themselves.
create function private.staff_create_profile(p_id uuid,p_name text,p_role_id uuid,p_location_ids uuid[],p_reason text) returns void
language plpgsql volatile security definer set search_path='' as $$
declare new_locations uuid[];
begin
 perform private.lock_account_creation();
 if p_id is null or p_name is null or length(trim(p_name)) not between 1 and 120 or p_role_id is null
  or p_location_ids is null or array_position(p_location_ids,null) is not null
  or p_reason is null or length(trim(p_reason)) not between 3 and 500 then
  raise exception 'INVALID_INPUT' using errcode='22023'; end if;
 if not private.may_assign_new(p_role_id,p_location_ids) then raise exception 'ROLE_FORBIDDEN' using errcode='42501'; end if;
 if exists(select 1 from public.profiles where id=p_id) then raise exception 'ALREADY_SET_UP' using errcode='22023'; end if;
 if not exists(select 1 from public.access_events where entity_type='user' and entity_id=p_id and actor_id=(select auth.uid())
  and after_values->>'account'='account_created') then raise exception 'NOT_CREATED_BY_YOU' using errcode='42501'; end if;
 select coalesce(array_agg(distinct x order by x),'{}'::uuid[]) into new_locations from unnest(p_location_ids) x;
 insert into public.profiles(id,full_name,access_role_id,active,management_version) values(p_id,trim(p_name),p_role_id,true,1);
 insert into public.location_memberships(user_id,location_id) select p_id,x from unnest(new_locations) x;
 insert into public.access_events(actor_id,entity_type,entity_id,reason,before_values,after_values)
 values(auth.uid(),'user',p_id,trim(p_reason),null,
  jsonb_build_object('profile',(select to_jsonb(p) from public.profiles p where p.id=p_id),'location_ids',new_locations));
end;
$$;

create function public.may_create_accounts() returns boolean
language sql security invoker set search_path='' as $$ select private.may_create_accounts(); $$;
create function public.staff_may_assign(p_role_id uuid,p_location_ids uuid[]) returns boolean
language sql security invoker set search_path='' as $$ select private.may_assign_new(p_role_id,p_location_ids); $$;
create function public.staff_create_profile(p_id uuid,p_name text,p_role_id uuid,p_location_ids uuid[],p_reason text) returns void
language sql security invoker set search_path='' as $$ select private.staff_create_profile(p_id,p_name,p_role_id,p_location_ids,p_reason); $$;

revoke all on function private.has_all_locations(),private.may_create_accounts(),private.may_assign_new(uuid,uuid[]),
 private.lock_account_creation(),private.staff_create_profile(uuid,text,uuid,uuid[],text) from public,anon,authenticated;
grant execute on function private.has_all_locations(),private.may_create_accounts(),private.may_assign_new(uuid,uuid[]),
 private.lock_account_creation(),private.staff_create_profile(uuid,text,uuid,uuid[],text) to authenticated;
revoke all on function public.may_create_accounts(),public.staff_may_assign(uuid,uuid[]),
 public.staff_create_profile(uuid,text,uuid,uuid[],text) from public,anon,authenticated;
grant execute on function public.may_create_accounts(),public.staff_may_assign(uuid,uuid[]),
 public.staff_create_profile(uuid,text,uuid,uuid[],text) to authenticated;

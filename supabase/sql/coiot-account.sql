-- Apply after user-settings.sql and supporter-access.sql.
begin;

-- Reserve the name even if the owner changes their own display name.
alter table public.profiles drop constraint if exists profiles_reserved_coiot;
alter table public.profiles add constraint profiles_reserved_coiot check (
  id = '88c12d80-cdc8-44cf-a174-a75c63bb5936'::uuid
  or lower(regexp_replace(normalize(username, NFKC), '^[[:space:]]+|[[:space:]]+$', '', 'g')) <> 'coiot'
);

create or replace function public.supporter_status_for(target_user uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  member_email text; active_until timestamptz; last_until timestamptz;
  indefinite boolean; history boolean; activated boolean; legacy boolean;
begin
  select lower(btrim(email)) into member_email from auth.users
    where id = target_user and email_confirmed_at is not null;
  select enabled into activated from public.supporter_access_config where singleton;
  -- Pin the exception to both the Auth account and its confirmed address.
  if target_user = '88c12d80-cdc8-44cf-a174-a75c63bb5936'::uuid
    and sha256(convert_to(member_email,'UTF8')) =
      decode('5285f97c44e205f404308ad85ed0d3c0a4e16c0d9785ae4dc4ffbc86b9dc1cf1','hex') then
    return jsonb_build_object('enabled',coalesce(activated,false),'allowed',true,
      'status','active','site_owner',true,'expires_at',null,'server_now',now());
  end if;
  select coalesce(can_edit,false) into legacy from public.profiles where id = target_user;
  with periods as (
    select expires_at, revoked_at from public.supporter_payments where email = member_email
    union all
    select expires_at, revoked_at from public.supporter_grants
      where user_id = target_user or email = member_email
  ) select max(expires_at) filter(where revoked_at is null), max(expires_at),
      coalesce(bool_or(expires_at is null and revoked_at is null),false), count(*) > 0
    into active_until,last_until,indefinite,history from periods;
  return jsonb_build_object(
    'enabled',coalesce(activated,false),
    'allowed',indefinite or coalesce(active_until > now(),false) or (not coalesce(activated,false) and coalesce(legacy,false)),
    'status',case when indefinite or coalesce(active_until > now(),false) or (not coalesce(activated,false) and coalesce(legacy,false)) then 'active'
      when history then 'expired' else 'none' end,
    'expires_at',case when indefinite then null else active_until end,
    'server_now',now()
  );
end $$;
revoke all on function public.supporter_status_for(uuid) from public,anon,authenticated;
grant execute on function public.supporter_status_for(uuid) to service_role;

-- Refresh the compatibility flag used during the first profile read.
update public.profiles set can_edit = true
where id = '88c12d80-cdc8-44cf-a174-a75c63bb5936' and can_edit is distinct from true
  and (public.supporter_status_for(id)->>'site_owner')::boolean;

commit;

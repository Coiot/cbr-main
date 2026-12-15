-- Season 5 Community Awards. Applying this file never opens or resets voting.
begin;
create schema if not exists s5_awards;
revoke all on schema s5_awards from public, anon, authenticated;

create table if not exists s5_awards.event (
  singleton boolean primary key default true check (singleton),
  opened_at timestamptz,
  closes_at timestamptz,
  catalog jsonb,
  final_results jsonb
);
insert into s5_awards.event default values on conflict do nothing;
create table if not exists s5_awards.ballots (
  voter uuid not null references auth.users(id) on delete cascade,
  category text not null,
  choices text[] not null check (cardinality(choices) between 1 and 3),
  primary key (voter, category)
);
alter table s5_awards.event enable row level security;
alter table s5_awards.ballots enable row level security;
revoke all on all tables in schema s5_awards from public, anon, authenticated;

-- The same confirmed owner identity as coiot-account.sql. Never trust a profile
-- name, a role in user_metadata or an address supplied by the client.
create or replace function s5_awards.owner() returns boolean
language sql stable security invoker set search_path = '' as $$
  select exists(select from auth.users where id = auth.uid()
    and id = '88c12d80-cdc8-44cf-a174-a75c63bb5936'::uuid and email_confirmed_at is not null
    and sha256(convert_to(lower(btrim(email)), 'UTF8')) =
      decode('5285f97c44e205f404308ad85ed0d3c0a4e16c0d9785ae4dc4ffbc86b9dc1cf1','hex'))
$$;

-- Return aggregates only. Equal medal counts share the same place.
create or replace function s5_awards.count_medals() returns jsonb
language sql stable security invoker set search_path = '' as $$
  with counts as (
    select category, candidate, sum(4 - pos) as points,
      count(*) filter (where pos = 1) as gold,
      count(*) filter (where pos = 2) as silver,
      count(*) filter (where pos = 3) as bronze
    from s5_awards.ballots cross join lateral unnest(choices) with ordinality as pick(candidate, pos)
    group by category, candidate
  ), places as (
    select *, rank() over (partition by category order by points desc, gold desc, silver desc) as place
    from counts
  ), totals as (
    select category, jsonb_agg(to_jsonb(p) - 'category' order by place, candidate) as standings
    from places p group by category
  )
  select jsonb_build_object('voters', (select count(distinct voter) from s5_awards.ballots),
    'categories', coalesce(jsonb_object_agg(category, standings), '{}'::jsonb)) from totals
$$;
revoke all on all functions in schema s5_awards from public, anon, authenticated;

-- The home banner only needs the public schedule.
create or replace function public.s5_awards_status() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('phase', case when opened_at is null then 'pending'
    when closes_at <= statement_timestamp() then 'closed' else 'open' end,
    'closes_at', closes_at) from s5_awards.event
$$;

create or replace function public.s5_awards_page() returns jsonb
language sql stable security definer set search_path = '' as $$
  select public.s5_awards_status() || jsonb_build_object(
    'owner', s5_awards.owner(), 'catalog', catalog, 'account', auth.uid(),
    'mine', coalesce((select jsonb_object_agg(category, choices) from s5_awards.ballots
      where voter = auth.uid()), '{}'::jsonb))
  from s5_awards.event
$$;

create or replace function public.s5_awards_open(p_catalog jsonb, p_closes_at timestamptz default null)
returns void language plpgsql security definer set search_path = '' as $$
declare item record;
begin
  if not s5_awards.owner() then raise insufficient_privilege; end if;
  if p_closes_at is not null and (not isfinite(p_closes_at) or p_closes_at <= clock_timestamp()) then
    raise exception 'Choose a future closing time.';
  end if;
  -- Freeze all nominees at launch. Searches and list positions never determine vote IDs.
  if jsonb_typeof(p_catalog->'types') is distinct from 'object'
    or jsonb_typeof(p_catalog->'nominees') is distinct from 'object'
    or (select count(*) from jsonb_object_keys(p_catalog->'types')) <> 20
    or p_catalog#>>'{types,moment}' is distinct from 'moment'
    or p_catalog#>>'{types,story}' is distinct from 'story'
    or p_catalog#>>'{types,rivalry}' is distinct from 'rivalry'
    or p_catalog#>>'{types,encore}' is distinct from 'civ'
    or (select count(*) from jsonb_object_keys(p_catalog#>'{nominees,civ}')) <> 61 then
    raise exception 'Incomplete awards catalog.';
  end if;
  for item in select * from jsonb_each_text(p_catalog->'types') loop
    if item.key !~ '^[a-z-]+$' or item.value not in ('civ','episode','voice','moment','story','rivalry')
      or jsonb_typeof(p_catalog->'nominees'->item.value) is distinct from 'object'
      or p_catalog->'nominees'->item.value = '{}'::jsonb then
      raise exception 'Missing nominees.';
    end if;
  end loop;
  update s5_awards.event set catalog = p_catalog, opened_at = clock_timestamp(), closes_at = p_closes_at
    where opened_at is null;
  if not found then raise exception 'Voting has already started.'; end if;
end $$;

create or replace function public.s5_awards_vote(p_account uuid, p_category text, p_choices text[], p_previous text[])
returns void language plpgsql security definer set search_path = '' as $$
declare
  member uuid := auth.uid();
  event s5_awards.event%rowtype;
  options jsonb;
  previous text[];
begin
  if member is null or member is distinct from p_account or not exists (
    select from auth.users where id = member and not coalesce(is_anonymous, false)
  ) then raise insufficient_privilege; end if;
  -- Serialize concurrent edits by the same reader. Closing waits for accepted
  -- casts, while other readers can still submit in parallel.
  perform pg_advisory_xact_lock(hashtextextended('s5-awards:' || member::text, 0));
  select * into strict event from s5_awards.event for share;
  if event.opened_at is null or event.closes_at <= clock_timestamp() then
    raise exception 'Voting is not open.';
  end if;
  options := event.catalog->'nominees'->(event.catalog->'types'->>p_category);
  if options is null or p_choices is null or cardinality(p_choices) > 3
    or array_ndims(p_choices) > 1
    or (select count(distinct id) from unnest(p_choices) as e(id) where options ? id) <> cardinality(p_choices)
    then raise exception 'Invalid award ranking.'; end if;
  select choices into previous from s5_awards.ballots where voter = member and category = p_category;
  if coalesce(previous, '{}') is distinct from p_previous then
    raise exception 'This vote changed on another device. Reload your ballot.';
  end if;
  if cardinality(p_choices) = 0 then
    delete from s5_awards.ballots where voter = member and category = p_category;
  else
    insert into s5_awards.ballots(voter,category,choices) values (member,p_category,p_choices)
      on conflict(voter,category) do update set choices = excluded.choices;
  end if;
end $$;

create or replace function public.s5_awards_close() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not s5_awards.owner() then raise insufficient_privilege; end if;
  perform 1 from s5_awards.event where opened_at is not null for update;
  if not found then raise exception 'Voting has not opened.'; end if;
  update s5_awards.event set closes_at = least(closes_at, clock_timestamp()),
    final_results = s5_awards.count_medals() where final_results is null;
end $$;

create or replace function public.s5_awards_results() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare event s5_awards.event%rowtype;
begin
  select * into strict event from s5_awards.event;
  if event.opened_at is null or event.closes_at is null or event.closes_at > clock_timestamp() then
    if not s5_awards.owner() then raise insufficient_privilege; end if;
    return s5_awards.count_medals();
  end if;
  -- For a scheduled finish the first results request freezes the final count.
  -- Taking the exclusive lock first lets all in-flight ballot writes finish.
  if event.final_results is null then
    perform 1 from s5_awards.event for update;
    update s5_awards.event set final_results = s5_awards.count_medals() where final_results is null;
    select * into strict event from s5_awards.event;
  end if;
  return event.final_results;
end $$;

revoke all on function public.s5_awards_status(), public.s5_awards_page(), public.s5_awards_open(jsonb,timestamptz),
  public.s5_awards_vote(uuid,text,text[],text[]), public.s5_awards_close(), public.s5_awards_results() from public, anon, authenticated;
grant execute on function public.s5_awards_status(), public.s5_awards_page(), public.s5_awards_results() to anon, authenticated;
grant execute on function public.s5_awards_open(jsonb,timestamptz), public.s5_awards_vote(uuid,text,text[],text[]),
  public.s5_awards_close() to authenticated;
notify pgrst, 'reload schema';
commit;

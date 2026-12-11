-- Regional candidate positions are permanent ballot IDs. Use a new region ID
-- when replacing a roster after voting has started.
begin;
create table if not exists public.season_vote_regions (
  id text primary key,
  election text not null,
  number integer not null check (number > 0),
  name text not null,
  seats integer not null check (seats > 0),
  candidates jsonb not null check (jsonb_typeof(candidates) = 'array'
    and jsonb_array_length(candidates) between seats and 100),
  accepting_votes boolean not null default false,
  unique (election, number)
);

create table if not exists public.season_vote_weeks (
  election text not null,
  week_number integer not null check (week_number > 0),
  name text not null,
  active boolean not null default false,
  primary key (election, week_number)
);
alter table public.season_vote_weeks add column if not exists closes_at timestamptz;
create unique index if not exists season_vote_one_active_week on public.season_vote_weeks(election) where active;
alter table public.season_vote_regions add column if not exists week_number integer;
do $$ begin
  if not exists (select from pg_constraint where conrelid = 'public.season_vote_regions'::regclass
    and conname = 'season_vote_region_week') then
    alter table public.season_vote_regions add constraint season_vote_region_week
      foreign key (election, week_number) references public.season_vote_weeks(election, week_number);
  end if;
end $$;

create table if not exists public.season_vote_submissions (
  account_id uuid not null references auth.users(id) on delete cascade,
  election text not null,
  week_number integer not null,
  primary key (account_id, election, week_number),
  foreign key (election, week_number) references public.season_vote_weeks(election, week_number)
);
alter table public.season_vote_submissions add column if not exists submitted_at timestamptz;
alter table public.season_vote_submissions alter column submitted_at set default clock_timestamp();
create index if not exists season_vote_submissions_by_week on public.season_vote_submissions(election,week_number);
alter table public.season_vote_weeks enable row level security;
alter table public.season_vote_submissions enable row level security;
revoke all on public.season_vote_weeks, public.season_vote_submissions from public, anon, authenticated;
grant select on public.season_vote_weeks to anon, authenticated;
grant select on public.season_vote_submissions to authenticated;

create table if not exists public.season_vote_ballots (
  region_id text not null references public.season_vote_regions(id),
  account_id uuid not null references auth.users(id) on delete cascade,
  ranking integer[] not null,
  primary key (account_id, region_id)
);
create index if not exists season_vote_ballots_by_region on public.season_vote_ballots(region_id);

-- Anonymous changes to first-choice totals, serialized by the regional revision row.
-- Earlier ballots are reconstructed as an opening balance.
create table if not exists public.season_vote_arrivals (
  id bigint generated always as identity primary key,
  region_id text not null references public.season_vote_regions(id),
  previous_choice integer,
  next_choice integer,
  check (previous_choice is distinct from next_choice)
);
create index if not exists season_vote_arrivals_by_region on public.season_vote_arrivals(region_id,id);
alter table public.season_vote_arrivals enable row level security;
revoke all on public.season_vote_arrivals from public, anon, authenticated;

-- Synthetic ballots are weighted rankings with no account or voter identity.
create table if not exists public.season_vote_samples (
  region_id text not null references public.season_vote_regions(id),
  ranking integer[] not null,
  weight integer not null check (weight > 0),
  primary key (region_id, ranking)
);

-- Realtime publishes only these invalidations. Ballot contents stay private.
create table if not exists public.season_vote_updates (
  region_id text primary key references public.season_vote_regions(id),
  revision bigint not null
);
alter table public.season_vote_regions enable row level security;
alter table public.season_vote_ballots enable row level security;
alter table public.season_vote_samples enable row level security;
alter table public.season_vote_updates enable row level security;
revoke all on public.season_vote_regions, public.season_vote_ballots,
  public.season_vote_samples, public.season_vote_updates from public, anon, authenticated;
grant select on public.season_vote_regions to anon, authenticated;
grant select on public.season_vote_ballots, public.season_vote_updates to authenticated;

create or replace function public.is_season_vote_admin() returns boolean
language sql stable security invoker set search_path = '' as $$
  select coalesce(auth.uid() = '88c12d80-cdc8-44cf-a174-a75c63bb5936'::uuid, false)
$$;
revoke all on function public.is_season_vote_admin() from public, anon, authenticated;
grant execute on function public.is_season_vote_admin() to authenticated;

-- Keep private election IDs in sync with adminOnly in src/shared/votingSeasons.mjs.
create or replace function public.can_read_season_vote(p_election text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_election <> 's6' or public.is_season_vote_admin()
$$;
revoke all on function public.can_read_season_vote(text) from public, anon, authenticated;
grant execute on function public.can_read_season_vote(text) to anon, authenticated;

drop policy if exists "Read voting schedule" on public.season_vote_weeks;
create policy "Read voting schedule" on public.season_vote_weeks for select to anon, authenticated
  using (public.can_read_season_vote(election));
drop policy if exists "Read own submissions" on public.season_vote_submissions;
create policy "Read own submissions" on public.season_vote_submissions for select to authenticated
  using (account_id = (select auth.uid()) and public.can_read_season_vote(election));
drop policy if exists "Read regional ballots" on public.season_vote_regions;
create policy "Read regional ballots" on public.season_vote_regions for select to anon, authenticated
  using (public.can_read_season_vote(election));
drop policy if exists "Read own ranking" on public.season_vote_ballots;
create policy "Read own ranking" on public.season_vote_ballots for select to authenticated
  using (account_id = (select auth.uid()) and exists (select from public.season_vote_regions r where r.id=season_vote_ballots.region_id));
drop policy if exists "Watch regional results" on public.season_vote_updates;
create policy "Watch regional results" on public.season_vote_updates for select to authenticated using ((select public.is_season_vote_admin()));

create or replace function public.season_vote_eligible_at() returns timestamptz
language sql stable security definer set search_path = '' as $$
  select u.email_confirmed_at + interval '24 hours'
  from auth.users u where u.id = (select auth.uid())
$$;
revoke all on function public.season_vote_eligible_at() from public, anon, authenticated;
grant execute on function public.season_vote_eligible_at() to authenticated;

-- One snapshot keeps a receipt and the rankings written by its cast together.
create or replace function public.season_vote_ballot_history(p_election text) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'eligible_at', public.season_vote_eligible_at(),
    'server_now', statement_timestamp(),
    'receipts', coalesce((select jsonb_agg(jsonb_build_object('week_number', s.week_number, 'submitted_at', s.submitted_at))
      from public.season_vote_submissions s where s.account_id = (select auth.uid()) and s.election = p_election), '[]'::jsonb),
    'ballots', coalesce((select jsonb_agg(jsonb_build_object('region_id', b.region_id, 'ranking', b.ranking))
      from public.season_vote_ballots b join public.season_vote_regions r on r.id = b.region_id
      where b.account_id = (select auth.uid()) and r.election = p_election), '[]'::jsonb)
  )
$$;
revoke all on function public.season_vote_ballot_history(text) from public, anon, authenticated;
grant execute on function public.season_vote_ballot_history(text) to authenticated;

drop function if exists public.save_season_vote(text, integer[]);
create or replace function public.cast_season_vote_week(p_election text, p_week integer, p_rankings jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  voter uuid := auth.uid();
  eligible_at timestamptz := public.season_vote_eligible_at();
  region public.season_vote_regions;
  choices jsonb;
  roster_size integer;
  region_count integer := 0;
begin
  if not public.can_read_season_vote(p_election) then
    raise exception 'This election is available to voting administrators only.' using errcode = '42501';
  end if;
  if eligible_at is null then
    raise exception 'Sign in with a verified account to vote.' using errcode = '42501';
  end if;
  if eligible_at > clock_timestamp() then
    raise exception 'You can cast a ballot 24 hours after verifying your email.' using errcode = '42501';
  end if;
  perform 1 from public.season_vote_weeks where election=p_election and week_number=p_week and active
    and (closes_at is null or closes_at > clock_timestamp()) for share;
  if not found then raise exception 'This voting week is closed.'; end if;
  if jsonb_typeof(p_rankings) is distinct from 'object' then raise exception 'Invalid weekly ballot.'; end if;

  -- The unique receipt serializes concurrent submissions. Any invalid region rolls back the entire cast.
  insert into public.season_vote_submissions(account_id,election,week_number) values(voter,p_election,p_week);
  for region in select * from public.season_vote_regions
    where election=p_election and week_number=p_week order by id for share loop
    if not region.accepting_votes then raise exception 'This voting week is closed.'; end if;
    region_count := region_count + 1;
    choices := p_rankings->region.id;
    roster_size := jsonb_array_length(region.candidates);
    if jsonb_typeof(choices) is distinct from 'array' then raise exception 'Rank or skip every region.'; end if;
    if choices <> '[]'::jsonb and (jsonb_array_length(choices) <> roster_size or
      not choices @> to_jsonb(array(select generate_series(1, roster_size)))) then
      raise exception 'Rank every candidate exactly once.';
    end if;
    -- Older trial ballots were counted individually before weekly submissions existed.
    insert into public.season_vote_ballots as b (region_id,account_id,ranking)
      values (region.id,voter,array(select value::integer from jsonb_array_elements(choices)))
      on conflict (account_id,region_id) do update set ranking=excluded.ranking
        where b.ranking is distinct from excluded.ranking;
  end loop;
  if region_count=0 or region_count <> (select count(*) from jsonb_object_keys(p_rankings)) then
    raise exception 'Submit only the regions in this voting week.';
  end if;
end $$;
revoke all on function public.cast_season_vote_week(text,integer,jsonb) from public, anon, authenticated;
grant execute on function public.cast_season_vote_week(text,integer,jsonb) to authenticated;

create or replace function public.notify_season_vote_update() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  region_key text := coalesce(new.region_id, old.region_id);
  roster_size integer;
  previous_choice integer;
  next_choice integer;
begin
  insert into public.season_vote_updates as u (region_id, revision)
    values (region_key, 1)
    on conflict (region_id) do update set revision = u.revision + 1;
  select jsonb_array_length(candidates) into roster_size from public.season_vote_regions where id=region_key;
  if tg_op <> 'INSERT' and cardinality(old.ranking)=roster_size then previous_choice := old.ranking[1]; end if;
  if tg_op <> 'DELETE' and cardinality(new.ranking)=roster_size then next_choice := new.ranking[1]; end if;
  if previous_choice is distinct from next_choice then
    insert into public.season_vote_arrivals(region_id,previous_choice,next_choice)
      values(region_key,previous_choice,next_choice);
  end if;
  return null;
end $$;
revoke all on function public.notify_season_vote_update() from public, anon, authenticated;
drop trigger if exists season_vote_changed on public.season_vote_ballots;
create trigger season_vote_changed after insert or update or delete on public.season_vote_ballots
  for each row execute function public.notify_season_vote_update();

create or replace function public.season_vote_results(p_region text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_season_vote_admin() then
    raise exception 'Results are restricted to Coiot.' using errcode = '42501';
  end if;
  return (
    with votes as (
      select ranking, count(*)::integer as accounts, 0 as samples
        from public.season_vote_ballots b join public.season_vote_regions r on r.id = b.region_id
        where region_id = p_region and cardinality(ranking) = jsonb_array_length(r.candidates) group by ranking
      union all
      select ranking, 0, weight from public.season_vote_samples where region_id = p_region
    ), grouped as (
      select ranking, sum(accounts + samples) as weight, sum(samples) as samples
        from votes group by ranking
    )
    select jsonb_build_object('samples', coalesce(sum(samples), 0), 'ballots',
      coalesce(jsonb_agg(jsonb_build_object('ranking', ranking, 'weight', weight)), '[]'::jsonb))
      from grouped
  );
end $$;
revoke all on function public.season_vote_results(text) from public, anon, authenticated;
grant execute on function public.season_vote_results(text) to authenticated;

do $$ begin
  if not exists (select from pg_publication_tables where pubname = 'supabase_realtime'
    and schemaname = 'public' and tablename = 'season_vote_updates') then
    alter publication supabase_realtime add table public.season_vote_updates;
  end if;
end $$;
create table if not exists public.season_vote_releases (
  region_id text primary key references public.season_vote_regions(id),
  released_at timestamptz not null default now(),
  replay jsonb not null
);
alter table public.season_vote_releases add column if not exists source_revision bigint;
alter table public.season_vote_releases enable row level security;
revoke all on public.season_vote_releases from public, anon, authenticated;
grant select (region_id, released_at, replay) on public.season_vote_releases to anon, authenticated;
drop policy if exists "Watch released votes" on public.season_vote_releases;
create policy "Watch released votes" on public.season_vote_releases for select to anon, authenticated
  using (exists (select from public.season_vote_regions r where r.id=season_vote_releases.region_id));

create or replace function public.season_vote_week_status(p_election text, p_week integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_season_vote_admin() then
    raise exception 'Voting status is restricted to Coiot.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'submissions', (select count(*) from public.season_vote_submissions
      where election=p_election and week_number=p_week),
    'regions', coalesce((
      select jsonb_object_agg(r.id, jsonb_build_object(
        'revision', coalesce(u.revision,0)::text, 'sourceRevision', p.source_revision::text, 'releasedAt', p.released_at
      ))
      from public.season_vote_regions r
      left join public.season_vote_updates u on u.region_id=r.id
      left join public.season_vote_releases p on p.region_id=r.id
      where r.election=p_election and r.week_number=p_week
    ), '{}'::jsonb)
  );
end $$;
revoke all on function public.season_vote_week_status(text,integer) from public, anon, authenticated;
grant execute on function public.season_vote_week_status(text,integer) to authenticated;

create or replace function public.season_vote_reveal_source(p_region text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_season_vote_admin() then
    raise exception 'Results are restricted to Coiot.' using errcode = '42501';
  end if;
  return public.season_vote_results(p_region) || jsonb_build_object(
    'revision', coalesce((select revision from public.season_vote_updates where region_id=p_region),0),
    'arrivals', coalesce((select jsonb_agg(jsonb_build_array(previous_choice,next_choice) order by id)
      from public.season_vote_arrivals where region_id=p_region), '[]'::jsonb),
    'sampleFirst', coalesce((select jsonb_object_agg(first_choice, n) from
      (select ranking[1] as first_choice, sum(weight) as n from public.season_vote_samples
       where region_id=p_region group by ranking[1]) s), '{}'::jsonb)
  );
end $$;

create or replace function public.release_season_vote_reveal(p_region text, p_revision bigint, p_replay jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_season_vote_admin() then
    raise exception 'Only Coiot can release a result.' using errcode = '42501';
  end if;
  perform 1 from public.season_vote_regions where id=p_region for update;
  if not found or p_revision is distinct from coalesce((select revision from public.season_vote_updates where region_id=p_region),0) then
    raise exception 'Voting changed. Refresh the preview before releasing.';
  end if;
  if p_replay->>'version' is distinct from '1' or p_replay->>'regionId' is distinct from p_region
    or not coalesce((p_replay->>'total')::int > 0 and jsonb_array_length(p_replay->'frames') > 0, false) then
    raise exception 'Invalid reveal.';
  end if;
  insert into public.season_vote_releases(region_id,replay,source_revision) values (p_region,p_replay,p_revision)
    on conflict(region_id) do update set replay=excluded.replay,released_at=now(),source_revision=excluded.source_revision;
end $$;
revoke all on function public.season_vote_reveal_source(text), public.release_season_vote_reveal(text,bigint,jsonb)
  from public, anon, authenticated;
grant execute on function public.season_vote_reveal_source(text), public.release_season_vote_reveal(text,bigint,jsonb)
  to authenticated;
notify pgrst, 'reload schema';
commit;

-- Apply the schema and trial seed first. All fixture data is rolled back.
begin;
create function pg_temp.check_vote(ok boolean, msg text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception '%', msg; end if; end $$;
select pg_temp.check_vote((select count(*)=55 and sum(seats)=61 and count(week_number)=55
  from public.season_vote_regions where election='s5-trial'), 'Incomplete trial schedule');
select pg_temp.check_vote(not exists(select from public.season_vote_samples s join public.season_vote_regions r
  on r.id=s.region_id where r.election='s5-trial'), 'Generated ballots still included in trial counts');
insert into public.season_vote_weeks(election,week_number,name,active) values ('test',1,'First',true),('test',2,'Second',false);
insert into public.season_vote_regions (id,election,number,name,seats,candidates,accepting_votes,week_number) values
  ('test-a','test',1,'A',1,'[{},{}]',true,1),('test-b','test',2,'B',1,'[{},{}]',true,1),
  ('test-c','test',3,'C',1,'[{},{}]',true,2);
insert into auth.users(id,email,email_confirmed_at) values
  ('00000000-0000-4000-8000-000000000391','vote-fixture-a@cbr.test',clock_timestamp() - interval '24 hours'),
  ('00000000-0000-4000-8000-000000000392','vote-fixture-b@cbr.test',null),
  ('00000000-0000-4000-8000-000000000393','vote-fixture-c@cbr.test',clock_timestamp() - interval '23 hours 59 minutes');

set local role anon;
select pg_temp.check_vote(not has_function_privilege(current_user,'public.cast_season_vote_week(text,integer,jsonb)','execute')
  and not has_function_privilege(current_user,'public.season_vote_ballot_history(text)','execute')
  and not has_function_privilege(current_user,'public.season_vote_eligible_at()','execute')
  and not has_function_privilege(current_user,'public.season_vote_reveal_source(text)','execute')
  and not has_function_privilege(current_user,'public.season_vote_results(text)','execute')
  and not has_function_privilege(current_user,'public.season_vote_week_status(text,integer)','execute')
  and not has_function_privilege(current_user,'public.release_season_vote_reveal(text,bigint,jsonb)','execute')
  and not has_table_privilege(current_user,'public.season_vote_ballots','select')
  and not has_table_privilege(current_user,'public.season_vote_submissions','select'), 'Anonymous access too broad');

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000393',true);
select pg_temp.check_vote(public.season_vote_eligible_at() > clock_timestamp()
  and (public.season_vote_ballot_history('test')->>'eligible_at')::timestamptz = public.season_vote_eligible_at(),
  'Cooling-off time is missing from ballot history');
do $$ begin
  begin perform public.cast_season_vote_week('test',1,'{"test-a":[2,1],"test-b":[]}');
    raise exception 'Newly verified account cast early' using errcode='22000';
  exception when insufficient_privilege then null; end;
end $$;
select pg_temp.check_vote(not exists(select from public.season_vote_ballots)
  and not exists(select from public.season_vote_submissions), 'An early attempt wrote a ballot');
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000391',true);
select pg_temp.check_vote(public.season_vote_eligible_at() <= clock_timestamp(), 'Account still ineligible after 24 hours');
select pg_temp.check_vote(to_regprocedure('public.save_season_vote(text,integer[])') is null, 'Regional write endpoint still present');
select pg_temp.check_vote(not exists(select from information_schema.role_table_grants
  where grantee in ('PUBLIC','authenticated','anon') and table_schema='public'
    and table_name like 'season_vote_%' and privilege_type <> 'SELECT'), 'Client write grants too broad');
select pg_temp.check_vote(not has_table_privilege(current_user,'public.season_vote_samples','select')
  and not has_table_privilege(current_user,'public.season_vote_arrivals','select'), 'Private result inputs readable');
do $$ declare attempt jsonb; begin
  foreach attempt in array array[
    '{}','{"test-a":[1,2]}','{"test-a":[1,2],"test-c":[1,2]}','{"test-a":[1,2],"test-b":[2,1],"extra":[]}',
    '{"test-a":[2,1],"test-b":[1,1]}','{"test-a":[1],"test-b":[1,2]}','{"test-a":[1,3],"test-b":[1,2]}',
    '{"test-a":["1",2],"test-b":[1,2]}','{"test-a":[[1],2],"test-b":[1,2]}'
  ]::jsonb[] loop
    begin perform public.cast_season_vote_week('test',1,attempt);
      raise exception 'Invalid ballot accepted' using errcode='22000';
    exception when raise_exception then null; end;
  end loop;
  begin perform public.cast_season_vote_week('test',2,'{"test-c":[1,2]}');
    raise exception 'Inactive week accepted' using errcode='22000';
  exception when raise_exception then null; end;
end $$;
select pg_temp.check_vote(not exists(select from public.season_vote_ballots)
  and not exists(select from public.season_vote_submissions), 'Partial write survived');
reset role;
update public.season_vote_weeks set closes_at=clock_timestamp() where election='test' and week_number=1;
set local role authenticated;
do $$ begin
  begin perform public.cast_season_vote_week('test',1,'{"test-a":[2,1],"test-b":[]}');
    raise exception 'Expired week accepted' using errcode='22000';
  exception when raise_exception then null; end;
end $$;
select pg_temp.check_vote(not exists(select from public.season_vote_submissions), 'Expired attempt locked the ballot');
reset role;
update public.season_vote_weeks set closes_at=clock_timestamp()+interval '1 day' where election='test' and week_number=1;
set local role authenticated;
select public.cast_season_vote_week('test',1,'{"test-a":[2,1],"test-b":[]}');
do $$ begin
  begin perform public.cast_season_vote_week('test',1,'{"test-a":[1,2],"test-b":[1,2]}');
    raise exception 'Second submission accepted';
  exception when unique_violation then null; end;
  begin perform public.season_vote_reveal_source('test-a'); raise exception 'Private preview accessible';
  exception when insufficient_privilege then null; end;
  begin perform public.release_season_vote_reveal('test-a',1,'{}'); raise exception 'Voter released replay';
  exception when insufficient_privilege then null; end;
  begin perform public.season_vote_results('test-a'); raise exception 'Voter accessed counts';
  exception when insufficient_privilege then null; end;
  begin perform public.season_vote_week_status('test',1); raise exception 'Voter accessed week status';
  exception when insufficient_privilege then null; end;
end $$;
select pg_temp.check_vote(not exists(select from public.season_vote_updates), 'Voter sees realtime signals');
reset role;
update public.season_vote_weeks set active=false where election='test' and week_number=1;
update public.season_vote_weeks set active=true where election='test' and week_number=2;
set local role authenticated;
select pg_temp.check_vote((select count(*)=2 from public.season_vote_ballots)
  and (select ranking=array[2,1] from public.season_vote_ballots where region_id='test-a')
  and (select cardinality(ranking)=0 from public.season_vote_ballots where region_id='test-b')
  and (select count(*)=1 from public.season_vote_submissions), 'Cast ballot unavailable after week closed');
select pg_temp.check_vote(
  (public.season_vote_ballot_history('test')#>>'{receipts,0,submitted_at}')::timestamptz
    between transaction_timestamp() and clock_timestamp()
  and (public.season_vote_ballot_history('test')->'ballots') @> '[{"region_id":"test-a","ranking":[2,1]},{"region_id":"test-b","ranking":[]}]',
  'The receipt and original cast rankings are unavailable');
select pg_temp.check_vote(public.season_vote_ballot_history('another-election') - array['eligible_at','server_now'] = '{"ballots":[],"receipts":[]}'::jsonb,
  'Ballot history leaked across elections');
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000392',true);
select pg_temp.check_vote(not exists(select from public.season_vote_ballots)
  and not exists(select from public.season_vote_submissions), 'Another voter sees private votes');
select pg_temp.check_vote(public.season_vote_ballot_history('test') - array['eligible_at','server_now'] = '{"ballots":[],"receipts":[]}'::jsonb
  and public.season_vote_eligible_at() is null,
  'Ballot history leaked across accounts');
do $$ begin
  begin perform public.cast_season_vote_week('test',2,'{"test-c":[1,2]}'); raise exception 'Unverified account accepted';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','88c12d80-cdc8-44cf-a174-a75c63bb5936',true);
select pg_temp.check_vote(public.season_vote_results('test-b') = '{"samples":0,"ballots":[]}'::jsonb
  and public.season_vote_reveal_source('test-b')->'arrivals' = '[]'::jsonb, 'Blank counted as a vote');
select pg_temp.check_vote(public.season_vote_results('test-a') =
  '{"samples":0,"ballots":[{"ranking":[2,1],"weight":1}]}'::jsonb, 'Incorrect admin count');
select pg_temp.check_vote((public.season_vote_reveal_source('test-a')->'arrivals')='[[null,2]]'::jsonb, 'Incorrect arrival history');
do $$ begin
  begin perform public.release_season_vote_reveal('test-a',0,'{}');
    raise exception 'Stale preview released' using errcode='22000';
  exception when raise_exception then null; end;
end $$;
select public.release_season_vote_reveal('test-a',1,
  '{"version":1,"regionId":"test-a","total":1,"frames":[{"counts":{"2":1}}]}');
select pg_temp.check_vote(public.season_vote_week_status('test',1)->>'submissions' = '1'
  and public.season_vote_week_status('test',2)->>'submissions' = '0'
  and public.season_vote_week_status('test',1)#>>'{regions,test-a,sourceRevision}' = '1'
  and public.season_vote_week_status('test',1)#>>'{regions,test-a,revision}' = '1'
  and public.season_vote_week_status('test',1)#>'{regions,test-c}' is null, 'Incorrect week dashboard snapshot');
reset role;
update public.season_vote_ballots set ranking=array[1,2] where region_id='test-a';
set local role authenticated;
select pg_temp.check_vote(public.season_vote_week_status('test',1)#>>'{regions,test-a,revision}' = '2'
  and public.season_vote_week_status('test',1)#>>'{regions,test-a,sourceRevision}' = '1', 'New votes overwrote the release revision');
reset role;
-- Test visibility even after the private workspace has a roster and a release.
insert into public.season_vote_weeks(election,week_number,name) values ('s6',919,'Private test');
insert into public.season_vote_regions (id,election,number,name,seats,candidates,accepting_votes,week_number)
values ('s6-private-test','s6',919,'Private test',1,'[{},{}]',true,919);
insert into public.season_vote_submissions(account_id,election,week_number)
values ('00000000-0000-4000-8000-000000000391','s6',919);
insert into public.season_vote_ballots(account_id,region_id,ranking)
values ('00000000-0000-4000-8000-000000000391','s6-private-test',array[2,1]);
insert into public.season_vote_releases(region_id,replay)
values ('s6-private-test','{"version":1,"regionId":"s6-private-test","frames":[{"elected":[2]}]}');

set local role anon;
select set_config('request.jwt.claim.sub','',true);
select pg_temp.check_vote((select replay->>'regionId' = 'test-a' from public.season_vote_releases where region_id='test-a')
  and not has_column_privilege(current_user,'public.season_vote_releases','source_revision','select'), 'Public release permissions are incorrect');
select pg_temp.check_vote(not exists(select from public.season_vote_weeks where election='s6')
  and not exists(select from public.season_vote_regions where election='s6')
  and not exists(select region_id from public.season_vote_releases where region_id='s6-private-test'), 'Private election visible to guests');

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000391',true);
select pg_temp.check_vote(not exists(select from public.season_vote_weeks where election='s6')
  and not exists(select from public.season_vote_regions where election='s6')
  and not exists(select region_id from public.season_vote_releases where region_id='s6-private-test')
  and public.season_vote_ballot_history('s6') - array['eligible_at','server_now'] = '{"ballots":[],"receipts":[]}'::jsonb,
  'Private election visible to a non-admin');
do $$ begin
  begin perform public.cast_season_vote_week('s6',919,'{"s6-private-test":[1,2]}');
    raise exception 'Non-admin cast a private ballot' using errcode='22000';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','88c12d80-cdc8-44cf-a174-a75c63bb5936',true);
select pg_temp.check_vote(exists(select from public.season_vote_weeks where election='s6' and week_number=919)
  and exists(select from public.season_vote_regions where id='s6-private-test')
  and exists(select region_id from public.season_vote_releases where region_id='s6-private-test')
  and public.season_vote_week_status('s6',919)->>'submissions' = '1', 'Voting admin cannot see private workspace data');
rollback;

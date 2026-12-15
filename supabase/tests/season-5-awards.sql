-- Run on a disposable local Supabase project after season-5-awards.sql.
-- This transaction uses a local test owner and leaves the previous event intact.
begin;
create function pg_temp.check_award(ok boolean, msg text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception '%', msg; end if; end $$;
create function pg_temp.denied(stmt text, expected text default '42501') returns void language plpgsql as $$
begin
  begin execute stmt;
  exception when others then
    if sqlstate = expected then return; end if;
    raise;
  end;
  raise exception 'Unexpected success: %', stmt;
end $$;

-- Stand in for the verified owner without depending on any hosted account.
create or replace function s5_awards.owner() returns boolean
language sql stable security invoker set search_path = '' as $$
  select coalesce(auth.uid()='00000000-0000-4000-8000-000000000950'::uuid,false)
$$;
truncate s5_awards.ballots;
update s5_awards.event set opened_at=null, closes_at=null, catalog=null, final_results=null;
insert into auth.users(id,email,email_confirmed_at) values
  ('00000000-0000-4000-8000-000000000951','award-a@example.test',now()),
  ('00000000-0000-4000-8000-000000000952','award-b@example.test',now());
set local role anon;
select pg_temp.check_award((public.s5_awards_status()->>'phase')='pending', 'Unexpected initial phase');
select pg_temp.check_award(not has_schema_privilege(current_user,'s5_awards','usage'), 'Exposed private schema');
select pg_temp.denied('select public.s5_awards_results()');
select pg_temp.denied('select public.s5_awards_close()');
select pg_temp.denied('select public.s5_awards_open(null,null)');
select pg_temp.denied('select public.s5_awards_vote(null,null,null,null)');

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000950',true);
select public.s5_awards_open(jsonb_build_object(
  'types',(select jsonb_object_agg(chr(96+i),'civ') from generate_series(1,16) i) || '{"moment":"moment","story":"story","rivalry":"rivalry","encore":"civ"}'::jsonb,
  'nominees', jsonb_build_object(
    'moment','{"moment-1":{},"moment-2":{}}'::jsonb,
    'story','{"story-a":{}}'::jsonb,
    'rivalry','{"n1-vs-n2":{}}'::jsonb,
    'civ',(select jsonb_object_agg('n' || i,'{}'::jsonb) from generate_series(1,61) i))
), now() + interval '1 day');
select pg_temp.check_award((public.s5_awards_status()->>'phase')='open','Did not open');

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000951',true);
select pg_temp.denied('select * from s5_awards.ballots');
select pg_temp.denied('select s5_awards.count_medals()');
select pg_temp.denied('select public.s5_awards_results()');
select pg_temp.denied('select public.s5_awards_close()');
select pg_temp.denied('select public.s5_awards_open(null,null)');
select pg_temp.denied($q$select public.s5_awards_vote('00000000-0000-4000-8000-000000000952','a','{n1}','{}')$q$);
select pg_temp.denied($q$select public.s5_awards_vote(auth.uid(),'invalid','{n1}','{}')$q$,'P0001');
select pg_temp.denied($q$select public.s5_awards_vote(auth.uid(),'a','{n1,n1}','{}')$q$,'P0001');
select pg_temp.denied($q$select public.s5_awards_vote(auth.uid(),'a','{n1,n2,n3,n4}','{}')$q$,'P0001');
select pg_temp.denied($q$select public.s5_awards_vote(auth.uid(),'a','{n62}','{}')$q$,'P0001');
select pg_temp.denied($q$select public.s5_awards_vote(auth.uid(),'moment','{n1}','{}')$q$,'P0001');
select public.s5_awards_vote(auth.uid(),'moment','{moment-2,moment-1}','{}');
select pg_temp.check_award(public.s5_awards_page()#>>'{mine,moment,0}'='moment-2','Moment ballot missing');
select public.s5_awards_vote(auth.uid(),'a','{n2,n1}','{}');
select pg_temp.denied($q$select public.s5_awards_vote(auth.uid(),'a','{n3}','{}')$q$,'P0001');
select public.s5_awards_vote(auth.uid(),'a','{n1,n2,n3}','{n2,n1}');
select public.s5_awards_vote(auth.uid(),'b','{n2}','{}');
select public.s5_awards_vote(auth.uid(),'b','{}','{n2}');
select pg_temp.check_award(public.s5_awards_page()->'mine' = '{"a":["n1","n2","n3"],"moment":["moment-2","moment-1"]}'::jsonb,'Edit or withdrawal failed');

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000952',true);
select pg_temp.check_award(public.s5_awards_page()->'mine' = '{}'::jsonb and
  not (public.s5_awards_page() ? 'results'), 'Ballot leaked to another account');
select pg_temp.denied($q$select public.s5_awards_vote(auth.uid(),'story','{moment-1}','{}')$q$,'P0001');
select pg_temp.denied($q$select public.s5_awards_vote(auth.uid(),'rivalry','{n1,n2}','{}')$q$,'P0001');
select pg_temp.denied($q$select public.s5_awards_vote(auth.uid(),'encore','{n1-vs-n2}','{}')$q$,'P0001');
select public.s5_awards_vote(auth.uid(),'story','{story-a}','{}');
select public.s5_awards_vote(auth.uid(),'rivalry','{n1-vs-n2}','{}');
select public.s5_awards_vote(auth.uid(),'encore','{n61}','{}');
select public.s5_awards_vote(auth.uid(),'a','{n2,n1}','{}');
select pg_temp.denied('select public.s5_awards_results()');
set local role anon;
select set_config('request.jwt.claim.sub','',true);
select pg_temp.denied('select public.s5_awards_results()');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000950',true);
select pg_temp.check_award(public.s5_awards_results()->>'voters' = '2' and
  public.s5_awards_results()#>>'{categories,a,0,points}'='5' and
  public.s5_awards_results()#>>'{categories,a,1,place}'='1' and
  public.s5_awards_results()#>>'{categories,a,2,points}'='1','Invalid medal counts or joint winners');
savepoint test_close;
select public.s5_awards_close();
set local role anon;
select set_config('request.jwt.claim.sub','',true);
select pg_temp.check_award(public.s5_awards_status()->>'phase'='closed' and
  public.s5_awards_results()->>'voters'='2' and
  public.s5_awards_results()#>>'{categories,story,0,candidate}'='story-a' and
  public.s5_awards_results()#>>'{categories,rivalry,0,candidate}'='n1-vs-n2' and
  public.s5_awards_results()#>>'{categories,encore,0,candidate}'='n61' and
  public.s5_awards_results()#>>'{categories,moment,0,candidate}'='moment-2','Public results unavailable after manual close');
rollback to savepoint test_close;
reset role;
update s5_awards.event set closes_at=clock_timestamp() - interval '1 minute';
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000952',true);
select pg_temp.denied($q$select public.s5_awards_vote(auth.uid(),'a','{n3}','{n2,n1}')$q$,'P0001');
set local role anon;
select set_config('request.jwt.claim.sub','',true);
select pg_temp.check_award(public.s5_awards_status()->>'phase'='closed' and
  public.s5_awards_results()->>'voters'='2','Public results unavailable after deadline');
rollback;

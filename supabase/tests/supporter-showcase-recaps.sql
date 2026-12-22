-- Run after supporter-showcase-recaps.sql in a disposable test database.
begin;
create function pg_temp.check_recap(ok boolean, message text) returns void language plpgsql as $$
begin
  if ok is distinct from true then raise exception '%',message; end if;
end $$;
create function pg_temp.reject_recap(query text, expected_state text) returns void language plpgsql as $$
begin
  begin
    execute query;
  exception when others then
    if sqlstate=expected_state then return; end if;
    raise;
  end;
  raise exception 'Expected SQLSTATE % for %',expected_state,query;
end $$;

insert into auth.users(id,email,email_confirmed_at) values
  ('00000000-0000-4000-8000-000000000097','showcase-recap@cbr.test',now()),
  ('00000000-0000-4000-8000-000000000098','showcase-recap-other@cbr.test',now());
insert into public.profiles(id,email,username) values
  ('00000000-0000-4000-8000-000000000097','showcase-recap@cbr.test','Recap reader')
  on conflict(id) do update set username=excluded.username;
insert into public.user_settings(user_id,settings) values
  ('00000000-0000-4000-8000-000000000097','{"favoriteCiv":"Babylon"}');
insert into public.album_reactions(user_id,page_path,scene_number,reaction_key) values
  ('00000000-0000-4000-8000-000000000097','/albums/s5/Episode34/',5,'star');
insert into public.supporter_grants(grant_key,email,source,expires_at,note) values
  ('showcase-recap-test','showcase-recap@cbr.test','import',now()+interval '1 day','Local test');
update public.supporter_access_config set enabled=true where singleton;

set local role service_role;
select public.save_showcase_prediction_record('00000000-0000-4000-8000-000000000097',
  '{"season":5,"through":34,"played":5,"correct":3,"voids":1}','2026-01-02T00:00:00Z');
select public.save_showcase_prediction_record('00000000-0000-4000-8000-000000000097',
  '{"season":5,"through":33,"played":4,"correct":2,"voids":1}','2026-01-01T00:00:00Z');

set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000097';
select pg_temp.reject_recap('select * from public.showcase_prediction_records','42501');
select pg_temp.reject_recap($q$select public.save_showcase_prediction_record(auth.uid(),
  '{"season":5,"through":34,"played":5,"correct":5,"voids":0}',now())$q$,'42501');
select pg_temp.check_recap(public.get_my_showcase_recap()->'predictions'->>'correct'='3','Stale summary replaced a later one');
select pg_temp.reject_recap($q$select public.set_supporter_showcase_recap('/albums/s5/Episode34/',6)$q$,'22023');
select set_config('recap.showcase_id',public.set_supporter_showcase_recap('/albums/s5/Episode34/',5)->'showcase'->>'id',true);
select pg_temp.check_recap(public.get_my_showcase_recap()->'pinned'->>'civ'='Babylon','Pinned card did not use account favourite');
select pg_temp.check_recap(public.get_supporter_showcase_recap(current_setting('recap.showcase_id')::uuid)->>'scene_number'='5','Owner preview lost chosen scene');

set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000098';
select pg_temp.check_recap(public.get_my_showcase_recap()->'predictions'='null'::jsonb,'Other reader could see private scores');
select pg_temp.check_recap(public.get_supporter_showcase_recap(current_setting('recap.showcase_id')::uuid) is null,'Private card leaked to another reader');
select pg_temp.reject_recap($q$select public.set_supporter_showcase_recap('/albums/s5/Episode34/',5)$q$,'42501');

set local role anon;
set local request.jwt.claim.sub='';
select pg_temp.check_recap(public.get_supporter_showcase_recap(current_setting('recap.showcase_id')::uuid) is null,'Pinning automatically published a draft');
select pg_temp.reject_recap('select public.get_my_showcase_recap()','42501');

set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000097';
update public.supporter_showcases set published=true where id=current_setting('recap.showcase_id')::uuid;
set local role service_role;
select public.save_showcase_prediction_record('00000000-0000-4000-8000-000000000097',
  '{"season":5,"through":35,"played":6,"correct":4,"voids":1}','2026-01-03T00:00:00Z');

set local role anon;
set local request.jwt.claim.sub='';
select pg_temp.check_recap(public.get_supporter_showcase_recap(current_setting('recap.showcase_id')::uuid)->'prediction_record'->>'correct'='3','Publishing omitted the pin or exposed a newer private record');

reset role;
update public.supporter_grants set expires_at=now()-interval '1 second' where grant_key='showcase-recap-test';
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000097';
select pg_temp.reject_recap($q$select public.set_supporter_showcase_recap('/albums/s5/Episode34/',5)$q$,'42501');
select public.set_supporter_showcase_recap();
select pg_temp.check_recap(public.get_supporter_showcase_recap(current_setting('recap.showcase_id')::uuid) is null,'Expired owner could not remove the pin');
select 'Showcase recap role checks passed' as result;
rollback;

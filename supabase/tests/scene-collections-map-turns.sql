-- Run in a disposable database after the collection and official map migrations.
begin;
create function pg_temp.check_turn_collection(ok boolean, message text) returns void language plpgsql as $$
begin
  if ok is distinct from true then raise exception '%',message; end if;
end $$;
create function pg_temp.reject_turn_collection(query text, expected_state text) returns void language plpgsql as $$
begin
  begin
    execute query;
  exception when others then
    if sqlstate=expected_state then return; end if;
    raise;
  end;
  raise exception 'Expected SQLSTATE % for %',expected_state,query;
end $$;

insert into auth.users(id,email,email_confirmed_at)
values ('00000000-0000-4000-8000-000000000091','collection-map@cbr.test',now());
insert into public.profiles(id,email,username) values
 ('00000000-0000-4000-8000-000000000091','collection-map@cbr.test','Map curator')
 on conflict(id) do update set username=excluded.username;
insert into public.supporter_grants(grant_key,email,source,expires_at,note)
values ('collection-map-test','collection-map@cbr.test','import',now()+interval '1 day','Local test');
update public.supporter_access_config set enabled=true where singleton;

insert into public.map_releases(id,history,first_turn,last_turn,bookmarks,published_at)
values (repeat('e',64),'1b2e60b1-2312-4cb1-aab0-0e6a7d965bd2',0,30,'[{"episode":"1","turn":30}]',now());
update public.map_release_control set active_release=repeat('e',64),enabled=true where map_id='s5';

set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000091';
select set_config('collection.map_id',public.change_scene_collection('save',p_draft:=
  '{"title":"Borders","scenes":[{"path":"/albums/pr/s5pr0/","number":1,"note":"Before settling"}]}')->>'id',true);
select set_config('collection.turn_ref','{"type":"map","history":"1b2e60b1-2312-4cb1-aab0-0e6a7d965bd2","turn":0,"note":"Opening position"}',true);

select public.change_scene_collection('add',current_setting('collection.map_id')::uuid,
  p_scenes:=jsonb_build_array(current_setting('collection.turn_ref')::jsonb));
select public.change_scene_collection('add',current_setting('collection.map_id')::uuid,
  p_scenes:=jsonb_build_array(current_setting('collection.turn_ref')::jsonb - 'note'));
select pg_temp.check_turn_collection((select jsonb_array_length(scenes)=2 and scenes->1->>'note'='Opening position'
  from public.scene_collections where id=current_setting('collection.map_id')::uuid),'Retry duplicated a turn or erased its note');

select pg_temp.reject_turn_collection($q$select public.change_scene_collection('add',current_setting('collection.map_id')::uuid,
  p_scenes:='[{"type":"map","history":"1b2e60b1-2312-4cb1-aab0-0e6a7d965bd2","turn":31}]')$q$,'22023');
select pg_temp.reject_turn_collection($q$select public.change_scene_collection('add',current_setting('collection.map_id')::uuid,
  p_scenes:='[{"type":"map","history":"009e7104-216e-47b4-8e36-74e910e721fd","turn":0}]')$q$,'22023');

select public.change_scene_collection('save',id,revision,jsonb_build_object('title','Borders','published',true,
  'scenes',jsonb_build_array(scenes->1 || '{"note":"First capital"}'::jsonb,scenes->0)))
  from public.scene_collections where id=current_setting('collection.map_id')::uuid;
set local role anon;
select pg_temp.check_turn_collection(public.get_scene_collection(current_setting('collection.map_id')::uuid)->'scenes'->0 =
  (current_setting('collection.turn_ref')::jsonb || '{"note":"First capital"}'::jsonb),'Public reader lost the reordered map turn');

reset role;
update public.supporter_grants set expires_at=now()-interval '1 second' where grant_key='collection-map-test';
set local role authenticated;
select pg_temp.reject_turn_collection($q$select public.change_scene_collection('add',current_setting('collection.map_id')::uuid,
  p_scenes:='[{"type":"map","history":"1b2e60b1-2312-4cb1-aab0-0e6a7d965bd2","turn":1}]')$q$,'42501');
select 'Mixed collection role checks passed' as result;
rollback;

-- Apply after scene-collections-power-rankings.sql and map-official-timeline.sql.
begin;

-- The existing `scenes` array keeps its ordering and scene reference format.
-- A map entry identifies a turn in a particular published game history.
create or replace function public.valid_collection_scenes(scenes jsonb)
returns boolean language plpgsql immutable set search_path='' as $$
declare entry jsonb;
begin
  if jsonb_typeof(scenes) is distinct from 'array' or jsonb_array_length(scenes)>100 then
    return false;
  end if;
  for entry in select value from jsonb_array_elements(scenes) loop
    if jsonb_typeof(entry) is distinct from 'object' then return false; end if;
    if entry ? 'note' and (jsonb_typeof(entry->'note') is distinct from 'string' or length(entry->>'note')>400) then
      return false;
    end if;
    if entry->>'type'='map' then
      if coalesce(entry->>'history','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        or jsonb_typeof(entry->'turn') is distinct from 'number'
        or coalesce(entry->>'turn','') !~ '^(0|[1-9][0-9]{0,4}|100000)$'
        or exists(select 1 from jsonb_object_keys(entry) as key where key not in ('type','history','turn','note')) then
        return false;
      end if;
    elsif coalesce(entry->>'path','') !~ '^/albums/(s[0-9]+/[A-Za-z0-9._-]+|pr/s[0-9]+pr[0-9]+)/$'
      or jsonb_typeof(entry->'number') is distinct from 'number'
      or coalesce(entry->>'number','') !~ '^[1-9][0-9]{0,4}$'
      or exists(select 1 from jsonb_object_keys(entry) as key where key not in ('path','number','note')) then
      return false;
    end if;
  end loop;
  return jsonb_array_length(scenes)=(select count(distinct value - 'note') from jsonb_array_elements(scenes));
end $$;

-- All owner mutations serialize per account, including limits and concurrent scene additions.
-- Saves use revisions so an old editor cannot silently overwrite another tab's changes.
create or replace function public.change_scene_collection(p_action text,p_id uuid default null,p_revision integer default null,p_draft jsonb default '{}',p_scenes jsonb default '[]')
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); c public.scene_collections; item jsonb; previous_entries jsonb:='[]';
begin
  if uid is null then raise exception 'Sign in to manage collections.' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('scene-collections:'||uid::text,0));
  if p_id is not null then
    select * into c from public.scene_collections where id=p_id and user_id=uid for update;
    if not found then raise exception 'Collection unavailable.' using errcode='P0002'; end if;
    previous_entries:=c.scenes;
  end if;
  if p_action='delete' and p_id is not null then
    delete from public.scene_collections where id=c.id; return jsonb_build_object('id',c.id);
  elsif p_action='private' and p_id is not null then
    update public.scene_collections set published=false,featured=false,revision=revision+1,updated_at=now() where id=c.id returning * into c;
    return to_jsonb(c)-'user_id';
  end if;
  if not coalesce((public.supporter_status_for(uid)->>'allowed')::boolean,false) then
    raise exception 'Current supporter access is required.' using errcode='42501';
  end if;
  if p_action not in ('save','add') or p_action is null then raise exception 'Unknown action.' using errcode='22023'; end if;
  if p_id is null then
    if (select count(*) from public.scene_collections where user_id=uid)>=20 then raise exception 'Collection limit reached.' using errcode='23514'; end if;
    c.user_id:=uid; c.title:=btrim(p_draft->>'title'); c.description:=''; c.scenes:='[]'; c.published:=false; c.featured:=false;
  elsif p_action='save' and p_revision is distinct from c.revision then
    raise exception 'This collection changed in another tab.' using errcode='40001';
  end if;
  if p_action='save' then
    c.title:=btrim(p_draft->>'title'); c.description:=btrim(coalesce(p_draft->>'description',''));
    c.scenes:=coalesce(p_draft->'scenes','[]'); c.published:=coalesce((p_draft->>'published')::boolean,false);
    c.featured:=coalesce((p_draft->>'featured')::boolean,false) and c.published;
  else
    if not public.valid_collection_scenes(p_scenes) then raise exception 'Invalid collection entries.' using errcode='23514'; end if;
    for item in select value from jsonb_array_elements(p_scenes) loop
      if not c.scenes @> jsonb_build_array(item - 'note') then
        c.scenes:=c.scenes||jsonb_build_array(item);
      end if;
    end loop;
  end if;
  if not public.valid_collection_scenes(c.scenes) then
    raise exception 'Invalid collection entries.' using errcode='23514';
  end if;
  -- Lock the publication while adding a reference, as map contributions do.
  -- Existing references can still be moved or removed after a map rollback.
  for item in select value from jsonb_array_elements(c.scenes)
    where value->>'type'='map' and not previous_entries @> jsonb_build_array(value - 'note')
  loop
    perform 1
      from public.map_release_control control
      join public.map_releases release on release.id=control.active_release
      where control.enabled and release.published_at is not null
        and release.history=(item->>'history')::uuid
        and (item->>'turn')::integer between release.first_turn and release.last_turn
      for share of control;
    if not found then raise exception 'This map turn is not published.' using errcode='22023'; end if;
  end loop;
  if c.featured and (select count(*) from public.scene_collections where user_id=uid and featured and id is distinct from p_id)>=3 then
    raise exception 'Choose up to three featured collections.' using errcode='23514';
  end if;
  if p_id is null then
    insert into public.scene_collections(user_id,title,description,scenes,published,featured)
      values(uid,c.title,c.description,c.scenes,c.published,c.featured) returning * into c;
  else
    update public.scene_collections set title=c.title,description=c.description,scenes=c.scenes,published=c.published,featured=c.featured,
      revision=revision+1,updated_at=now() where id=p_id returning * into c;
  end if;
  return to_jsonb(c)-'user_id';
end $$;
revoke all on function public.change_scene_collection(text,uuid,integer,jsonb,jsonb) from public;
grant execute on function public.change_scene_collection(text,uuid,integer,jsonb,jsonb) to authenticated;

notify pgrst,'reload schema';
commit;

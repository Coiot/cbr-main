-- Apply after the supporter showcase migrations.
begin;

create table if not exists public.showcase_prediction_records (
  user_id uuid not null references auth.users(id) on delete cascade,
  season integer not null check (season between 1 and 999),
  through_episode numeric not null check (through_episode between 1 and 9999),
  played integer not null check (played between 0 and 100000),
  correct integer not null check (correct between 0 and played),
  voids integer not null check (voids between 0 and 100000),
  sampled_at timestamptz not null,
  primary key (user_id, season),
  check (played + voids > 0)
);

create table if not exists public.supporter_showcase_recaps (
  showcase_id uuid primary key references public.supporter_showcases(id) on delete cascade,
  civ text not null check (length(btrim(civ)) between 1 and 80),
  scene_path text not null check (scene_path ~ '^/albums/(s[0-9]+/[A-Za-z0-9._-]+|pr/s[0-9]+pr[0-9]+)/$'),
  scene_number integer not null check (scene_number between 1 and 99999),
  prediction_record jsonb
);

alter table public.showcase_prediction_records enable row level security;
alter table public.supporter_showcase_recaps enable row level security;
revoke all on public.showcase_prediction_records,public.supporter_showcase_recaps from public,anon,authenticated,service_role;

-- Only the Exchange server can project a settled count into this table.
create or replace function public.save_showcase_prediction_record(p_user_id uuid,p_record jsonb,p_sampled_at timestamptz)
returns jsonb language plpgsql security definer set search_path='' as $$
declare season_number integer := (p_record->>'season')::integer;
begin
  insert into public.showcase_prediction_records(user_id,season,through_episode,played,correct,voids,sampled_at)
  values (p_user_id,season_number,(p_record->>'through')::numeric,(p_record->>'played')::integer,
    (p_record->>'correct')::integer,(p_record->>'voids')::integer,p_sampled_at)
  on conflict (user_id,season) do update
    set through_episode=excluded.through_episode,played=excluded.played,correct=excluded.correct,
      voids=excluded.voids,sampled_at=excluded.sampled_at
    where public.showcase_prediction_records.sampled_at<=excluded.sampled_at;
  return (select to_jsonb(s)-'user_id'-'sampled_at' from public.showcase_prediction_records s
    where s.user_id=p_user_id order by s.season desc limit 1);
end $$;
revoke all on function public.save_showcase_prediction_record(uuid,jsonb,timestamptz) from public,anon,authenticated;
grant execute on function public.save_showcase_prediction_record(uuid,jsonb,timestamptz) to service_role;

create or replace function public.get_supporter_showcase_recap(p_showcase_id uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  select to_jsonb(r)-'showcase_id'
  from public.supporter_showcase_recaps r
  join public.supporter_showcases s on s.id=r.showcase_id
  where s.id=p_showcase_id and (s.published or s.user_id=auth.uid());
$$;
revoke all on function public.get_supporter_showcase_recap(uuid) from public;
grant execute on function public.get_supporter_showcase_recap(uuid) to anon,authenticated;

create or replace function public.get_my_showcase_recap()
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'allowed',coalesce((public.supporter_status_for(auth.uid())->>'allowed')::boolean,false),
    'pinned',(select to_jsonb(r)-'showcase_id' from public.supporter_showcase_recaps r
      join public.supporter_showcases s on s.id=r.showcase_id where s.user_id=auth.uid()),
    'predictions',(select to_jsonb(p)-'user_id'-'sampled_at' from public.showcase_prediction_records p
      where p.user_id=auth.uid() order by p.season desc limit 1))
  where auth.uid() is not null;
$$;
revoke all on function public.get_my_showcase_recap() from public,anon;
grant execute on function public.get_my_showcase_recap() to authenticated;

create or replace function public.set_supporter_showcase_recap(p_scene_path text default null,p_scene_number integer default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  uid uuid := auth.uid();
  target public.supporter_showcases;
  favourite text;
  scores jsonb;
  saved public.supporter_showcase_recaps;
begin
  if uid is null then raise exception 'Sign in to edit your recap.' using errcode='42501'; end if;
  if p_scene_path is null and p_scene_number is null then
    delete from public.supporter_showcase_recaps r using public.supporter_showcases s
      where r.showcase_id=s.id and s.user_id=uid;
    return jsonb_build_object('recap',null);
  end if;
  if not coalesce((public.supporter_status_for(uid)->>'allowed')::boolean,false) then
    raise exception 'Current supporter access is required.' using errcode='42501';
  end if;
  select nullif(btrim(settings->>'favoriteCiv'),'') into favourite from public.user_settings where user_id=uid;
  if favourite is null or length(favourite)>80 then
    raise exception 'Choose a favourite civilization in account preferences.' using errcode='22023';
  end if;
  if coalesce(p_scene_path,'') !~ '^/albums/(s[0-9]+/[A-Za-z0-9._-]+|pr/s[0-9]+pr[0-9]+)/$'
    or p_scene_number is null or p_scene_number not between 1 and 99999
    or not exists(select 1 from public.album_reactions r where r.user_id=uid
      and r.scene_number=p_scene_number and rtrim(r.page_path,'/')=rtrim(p_scene_path,'/')
      and lower(regexp_replace(r.reaction_key,'[ _-]','','g')) in ('star','heart')) then
    raise exception 'Choose a starred or hearted scene for your recap.' using errcode='22023';
  end if;

  insert into public.supporter_showcases(user_id) values (uid) on conflict (user_id) do nothing;
  select * into strict target from public.supporter_showcases where user_id=uid for update;
  select to_jsonb(p)-'user_id'-'sampled_at' into scores from public.showcase_prediction_records p
    where p.user_id=uid order by p.season desc limit 1;
  insert into public.supporter_showcase_recaps(showcase_id,civ,scene_path,scene_number,prediction_record)
  values (target.id,favourite,p_scene_path,p_scene_number,scores)
  on conflict (showcase_id) do update
    set civ=excluded.civ,scene_path=excluded.scene_path,scene_number=excluded.scene_number,
      prediction_record=excluded.prediction_record
  returning * into saved;
  return jsonb_build_object('showcase',to_jsonb(target)-'user_id','recap',to_jsonb(saved)-'showcase_id');
end $$;
revoke all on function public.set_supporter_showcase_recap(text,integer) from public,anon;
grant execute on function public.set_supporter_showcase_recap(text,integer) to authenticated;

notify pgrst,'reload schema';
commit;

create table admins(user_id uuid primary key references auth.users on delete cascade);
create function is_admin() returns boolean language sql stable security definer set search_path=public as
$$ select exists(select 1 from admins where user_id=auth.uid()) $$;

create table universities(id uuid primary key default gen_random_uuid(), name text not null unique);
create table colleges(id uuid primary key default gen_random_uuid(), university_id uuid not null references universities, short_name text not null, unique(university_id,short_name));
create table streams(id uuid primary key default gen_random_uuid(), name text not null unique);
create table regulations(id uuid primary key default gen_random_uuid(), university_id uuid not null references universities, name text not null, unique(university_id,name));
create table curricula(id uuid primary key default gen_random_uuid(), regulation_id uuid not null references regulations, stream_id uuid not null references streams, semester int not null check(semester between 1 and 8), status text not null default 'draft' check(status in('draft','published','archived')), deleted_at timestamptz, unique(regulation_id,stream_id,semester));
create table subjects(id uuid primary key default gen_random_uuid(), curriculum_id uuid not null references curricula on delete restrict, code text, name text not null, position int not null default 0, status text not null default 'draft' check(status in('draft','published','archived')), deleted_at timestamptz, origin_id uuid);
create table modules(id uuid primary key default gen_random_uuid(), subject_id uuid not null references subjects on delete restrict, name text not null, position int not null default 0, status text not null default 'draft' check(status in('draft','published','archived')), deleted_at timestamptz, origin_id uuid);
create table topics(id uuid primary key default gen_random_uuid(), module_id uuid not null references modules on delete restrict, name text not null, position int not null default 0, status text not null default 'draft' check(status in('draft','published','archived')), deleted_at timestamptz, origin_id uuid);
create table resources(id uuid primary key default gen_random_uuid(), kind text not null check(kind in('note','lecture','pyq','formula','guide')), title text not null, body_md text, url text, meta jsonb not null default '{}', status text not null default 'draft' check(status in('draft','published','archived')), deleted_at timestamptz);
create table resource_topics(resource_id uuid references resources on delete cascade, topic_id uuid references topics on delete restrict, primary key(resource_id,topic_id));

create table profiles(id uuid primary key references auth.users on delete cascade, username text unique not null, display_name text, college_id uuid references colleges, curriculum_id uuid references curricula);
create table progress(user_id uuid not null default auth.uid() references auth.users on delete cascade, topic_id uuid not null references topics on delete restrict, completed_at timestamptz not null default now(), primary key(user_id,topic_id));
create table xp_events(user_id uuid not null references auth.users on delete cascade, kind text not null, ref_id uuid not null, points int not null, created_at timestamptz not null default now(), primary key(user_id,kind,ref_id));
create table feature_flags(key text primary key, enabled boolean not null default false);
create table settings(key text primary key, value jsonb not null);
create table audit_log(id bigint generated always as identity primary key, actor uuid, table_name text, action text, row_data jsonb, at timestamptz not null default now());

insert into settings values('xp_topic','10'),('site_name','"Covered"');
insert into feature_flags values('leaderboards',false),('social',false),('xp',true);

-- XP is awarded once per topic, even after untick and retick
create function award_xp() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if exists(select 1 from feature_flags where key='xp' and enabled) then
    insert into xp_events(user_id,kind,ref_id,points)
    select new.user_id,'topic',new.topic_id,(value#>>'{}')::int from settings where key='xp_topic'
    on conflict do nothing;
  end if;
  return new;
end $$;
create trigger progress_xp after insert on progress for each row execute function award_xp();

create function audit() returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into audit_log(actor,table_name,action,row_data)
  values(auth.uid(),tg_table_name,tg_op,case when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end);
  return null;
end $$;

do $$ declare t text; begin
  foreach t in array array['admins','universities','colleges','streams','regulations','curricula','subjects','modules','topics','resources','resource_topics','profiles','progress','xp_events','feature_flags','settings','audit_log'] loop
    execute format('alter table %I enable row level security',t);
  end loop;
  foreach t in array array['universities','colleges','streams','regulations','curricula','subjects','modules','topics','resources','resource_topics','feature_flags','settings'] loop
    execute format('create policy admin_all on %I for all using(is_admin()) with check(is_admin())',t);
    execute format('create trigger audit after insert or update or delete on %I for each row execute function audit()',t);
  end loop;
  foreach t in array array['universities','colleges','streams','regulations','feature_flags','settings'] loop
    execute format('create policy read_all on %I for select using(true)',t);
  end loop;
end $$;

-- drafts and archived items stay hidden, along with everything under them
create policy read_pub on curricula for select using(status='published' and deleted_at is null);
create policy read_pub on subjects for select using(status='published' and deleted_at is null and exists(select 1 from curricula c where c.id=curriculum_id));
create policy read_pub on modules for select using(status='published' and deleted_at is null and exists(select 1 from subjects s where s.id=subject_id));
create policy read_pub on topics for select using(status='published' and deleted_at is null and exists(select 1 from modules m where m.id=module_id));
create policy read_pub on resources for select using(status='published' and deleted_at is null);
create policy read_pub on resource_topics for select using(exists(select 1 from resources r where r.id=resource_id) and exists(select 1 from topics t where t.id=topic_id));

create policy own on profiles for all using(id=auth.uid()) with check(id=auth.uid());
create policy own_read on progress for select using(user_id=auth.uid());
create policy own_add on progress for insert with check(user_id=auth.uid() and exists(select 1 from topics t where t.id=topic_id));
create policy own_remove on progress for delete using(user_id=auth.uid());
create policy own_read on xp_events for select using(user_id=auth.uid());
create policy admin_read on audit_log for select using(is_admin());

create view subject_progress with (security_invoker=true) as
select s.id subject_id, s.curriculum_id, s.name, count(t.id) total, count(p.topic_id) done
from subjects s
join modules m on m.subject_id=s.id and m.status='published' and m.deleted_at is null
join topics t on t.module_id=m.id and t.status='published' and t.deleted_at is null
left join progress p on p.topic_id=t.id and p.user_id=auth.uid()
where s.status='published' and s.deleted_at is null
group by s.id;

-- copy a syllabus to a new regulation as drafts; old progress is untouched
create function duplicate_curriculum(src uuid, new_reg uuid) returns uuid language plpgsql as $$
declare c uuid; s record; m record; sid uuid; mid uuid;
begin
  if not is_admin() then raise exception 'admin only'; end if;
  insert into curricula(regulation_id,stream_id,semester) select new_reg,stream_id,semester from curricula where id=src returning id into c;
  for s in select * from subjects where curriculum_id=src and deleted_at is null loop
    insert into subjects(curriculum_id,code,name,position,origin_id) values(c,s.code,s.name,s.position,s.id) returning id into sid;
    for m in select * from modules where subject_id=s.id and deleted_at is null loop
      insert into modules(subject_id,name,position,origin_id) values(sid,m.name,m.position,m.id) returning id into mid;
      insert into topics(module_id,name,position,origin_id) select mid,name,position,id from topics where module_id=m.id and deleted_at is null;
    end loop;
  end loop;
  return c;
end $$;

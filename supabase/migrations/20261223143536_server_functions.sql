-- Atrium: how the app's server loads and saves records.
-- Run this whole file once, after the first two files in this folder. It works with or without the first details.
-- It adds columns and functions. No record is removed.
--
-- Only the server, with the secret key, may call the functions at the end. They check the person and campus again.

-- 1. Every change gets a number ------------------------------------------------
-- The server keeps what it has loaded and asks only for what changed since.
-- Changes are saved one at a time, so a lower number is never saved after a higher one.

create sequence private.change_number;
create sequence private.entry_number;

do $$
declare
  name text;
begin
  for name in select tablename from pg_catalog.pg_tables where schemaname = 'public' loop
    -- The defaults number the records that are already there. After that the trigger does it.
    execute format('alter table public.%I add column change_no bigint not null default nextval(''private.change_number'')', name);
    execute format('alter table public.%I add column entry_no bigint not null default nextval(''private.entry_number'')', name);
    execute format('alter table public.%I alter column change_no set default 0, alter column entry_no set default 0', name);
    if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = name and column_name = 'campus_id') then
      execute format('create index on public.%I (campus_id, change_no)', name);
    else
      execute format('create index on public.%I (change_no)', name);
    end if;
  end loop;
end
$$;

-- What was removed, or left a campus, so the server forgets it too. It holds ids only.
create table private.removed_records (
  version bigint primary key,
  table_name text not null,
  record_id uuid not null,
  campus_id uuid
);
create index on private.removed_records (table_name, version);

create function private.number_change() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  old_campus uuid;
begin
  perform pg_catalog.pg_advisory_xact_lock(7261001);
  if tg_op = 'INSERT' then
    new.entry_no := nextval('private.entry_number');
  else
    old_campus := (to_jsonb(old) ->> 'campus_id')::uuid;
    if tg_op = 'DELETE' or old_campus is distinct from (to_jsonb(new) ->> 'campus_id')::uuid then
      insert into private.removed_records (version, table_name, record_id, campus_id)
      values (nextval('private.change_number'), tg_table_name, old.id, old_campus);
    end if;
    if tg_op = 'DELETE' then
      return old;
    end if;
    new.entry_no := old.entry_no;
  end if;
  new.change_no := nextval('private.change_number');
  return new;
end
$$;

do $$
declare
  name text;
begin
  for name in select tablename from pg_catalog.pg_tables where schemaname = 'public' loop
    execute format('create trigger number_change before insert or update or delete on public.%I for each row execute function private.number_change()', name);
  end loop;
end
$$;

-- These three belong to another record, which the server loads whole. A change here counts as a change there.
create function private.touch_parent() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  link jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
begin
  execute format('update public.%I set change_no = 0 where id = $1', tg_argv[0]) using (link ->> tg_argv[1])::uuid;
  return null;
end
$$;
create trigger touch_parent after insert or update or delete on public.announcement_campuses for each row execute function private.touch_parent('announcements', 'announcement_id');
create trigger touch_parent after insert or update or delete on public.service_post_classes for each row execute function private.touch_parent('service_posts', 'post_id');
create trigger touch_parent after insert or update or delete on public.family_pins for each row execute function private.touch_parent('families', 'family_id');

-- 2. Stamps and the audit log --------------------------------------------------
-- The server says who made each change and writes a clearer line in the log, so the database does not add a second one.
-- Changes made any other way are stamped and logged as before.

create function private.is_server_change() returns boolean
language sql stable set search_path = ''
as $$ select auth.uid() is null and coalesce(current_setting('atrium.server_change', true), '') = 'on' $$;

create or replace function private.stamp() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    new.id := old.id;
    new.created_at := old.created_at;
    new.created_by := old.created_by;
  end if;
  if private.is_server_change() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.created_by := private.my_staff_id();
  end if;
  new.updated_at := now();
  return new;
end
$$;

do $$
declare
  item record;
begin
  for item in
    select t.tgrelid::regclass as place, pg_catalog.pg_get_triggerdef(t.oid) as definition
    from pg_catalog.pg_trigger as t
    join pg_catalog.pg_class as c on c.oid = t.tgrelid
    where t.tgname = 'audit' and c.relnamespace = 'public'::regnamespace
  loop
    execute format('drop trigger audit on %s', item.place);
    execute replace(item.definition, 'FOR EACH ROW EXECUTE', 'FOR EACH ROW WHEN (NOT private.is_server_change()) EXECUTE');
  end loop;
end
$$;

-- 3. Schedules -----------------------------------------------------------------
-- The order of the classes in a row, and room to move a class between rows in one change.

alter table public.service_post_classes add column position integer not null default 0;
alter table public.service_post_classes drop constraint service_post_classes_service_id_class_id_key;
alter table public.service_post_classes add constraint service_post_classes_service_id_class_id_key unique (service_id, class_id) deferrable initially immediate;

-- 4. Loading -------------------------------------------------------------------

create function private.has_campus(name text) returns boolean
language sql stable set search_path = ''
as $$
  select exists (
    select 1 from pg_catalog.pg_attribute as a
    where a.attrelid = pg_catalog.to_regclass(format('public.%I', name)) and a.attname = 'campus_id' and not a.attisdropped
  )
$$;

-- Which records of a table belong to a campus. $2 is the campus.
-- Children who moved away are counted in the old campus's registers, so they are included, without their details (see below).
-- Of the audit log, the app only ever looks at the last few days.
create function private.place_rule(name text, campus uuid) returns text
language sql stable set search_path = ''
as $$
  select case when campus is not null and private.has_campus(name) then
      'and (t.campus_id = $2 or t.campus_id is null'
      || case name when 'children' then ' or exists (select 1 from public.child_attendance as a where a.child_id = t.id and a.campus_id = $2)' else '' end
      || ')'
    else '' end
    || case name when 'audit_logs' then ' and t.created_at > now() - interval ''7 days''' else '' end
$$;

-- Everyone but a head admin stays in their own campus. No person means the server itself, for example while someone signs in.
create function private.assert_place(staff uuid, campus uuid) returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if staff is not null and not exists (
    select 1 from public.staff_profiles as person
    where person.id = staff and person.status = 'active' and (person.role = 'church_admin' or person.campus_id = campus)
  ) then
    raise exception 'This person may not work in that campus.' using errcode = '42501';
  end if;
end
$$;

-- "known" is the tables wanted, each with the last change number the server has. All answers come from one moment.
create function public.atrium_load(staff uuid, campus uuid, known jsonb) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  name text;
  since bigint;
  place text;
  extra text;
  changed jsonb;
  gone jsonb;
  last_change bigint;
  answer jsonb := '{}';
begin
  perform private.assert_place(staff, campus);
  for name, since in select item.key, item.value::bigint from jsonb_each_text(known) as item loop
    if not exists (select 1 from pg_catalog.pg_tables where schemaname = 'public' and tablename = name) then
      raise exception 'Unknown table.' using errcode = '42P01';
    end if;
    place := private.place_rule(name, campus);
    extra := case name
      when 'children' then
        $q$|| case when t.campus_id <> $2 then
             '{"first_name": "", "last_name": "", "other_name": null, "preferred_name": null, "date_of_birth": null, "photo_file_id": null,
               "class_override_reason": null, "home_address": null, "school": null}'::jsonb
           else '{}' end$q$
      when 'announcements' then
        $q$|| jsonb_build_object('campus_ids', coalesce((select jsonb_agg(l.campus_id order by l.entry_no) from public.announcement_campuses as l where l.announcement_id = t.id), '[]'))$q$
      when 'service_posts' then
        $q$|| jsonb_build_object('class_ids', coalesce((select jsonb_agg(l.class_id order by l.position, l.entry_no) from public.service_post_classes as l where l.post_id = t.id), '[]'))$q$
      when 'families' then
        $q$|| coalesce((select jsonb_build_object('pin_hash', p.pin_hash, 'pin_failed_count', p.failed_count, 'pin_locked_until', p.locked_until) from public.family_pins as p where p.family_id = t.id),
                       '{"pin_hash": null, "pin_failed_count": 0, "pin_locked_until": null}')$q$
      else '' end;
    execute format('select coalesce(jsonb_agg(to_jsonb(t) %s), ''[]''), max(t.change_no) from public.%I as t where t.change_no > $1 %s', extra, name, place)
      into changed, last_change using since, campus;
    -- With nothing known yet there is nothing to forget, but the latest number still counts.
    select case when since = 0 then '[]' else coalesce(jsonb_agg(r.record_id), '[]') end, greatest(since, last_change, max(r.version))
      into gone, last_change
    from private.removed_records as r
    where r.table_name = name and r.version > since
      and (campus is null or r.campus_id = campus or r.campus_id is null);
    answer := answer || jsonb_build_object(name, jsonb_build_object('changed', changed, 'gone', gone, 'last', last_change));
  end loop;
  return answer;
end
$$;

-- 5. Saving --------------------------------------------------------------------
-- Saves all the changes or none. When something the server relied on has changed since it looked, it saves nothing
-- and says so. The server then looks again and decides again.

create function public.atrium_save(staff uuid, campus uuid, known jsonb, changes jsonb) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  name text;
  since bigint;
  place text;
  stale boolean;
  is_head boolean;
  change jsonb;
  fields jsonb;
  record_id uuid;
  columns text;
  found_row jsonb;
begin
  perform pg_catalog.pg_advisory_xact_lock(7261001);
  perform private.assert_place(staff, campus);
  is_head := staff is null or exists (select 1 from public.staff_profiles as person where person.id = staff and person.role = 'church_admin');

  for name, since in select item.key, item.value::bigint from jsonb_each_text(known) as item loop
    place := private.place_rule(name, campus);
    execute format('select exists (select 1 from public.%I as t where t.change_no > $1 %s)', name, place) into stale using since, campus;
    if stale or exists (
      select 1 from private.removed_records as r
      where r.table_name = name and r.version > since and (campus is null or r.campus_id = campus or r.campus_id is null)
    ) then
      return '{"saved": false}';
    end if;
  end loop;

  perform set_config('atrium.server_change', 'on', true);
  set constraints all deferred;

  for change in select item.value from jsonb_array_elements(changes) with ordinality as item (value, nth) order by item.nth loop
    name := change ->> 'table';
    fields := coalesce(change -> 'fields', '{}');
    record_id := (change ->> 'id')::uuid;
    if name in ('family_pins', 'announcement_campuses', 'service_post_classes')
      or not exists (select 1 from pg_catalog.pg_tables where schemaname = 'public' and tablename = name) then
      raise exception 'Unknown table.' using errcode = '42P01';
    end if;

    -- The campus is checked as the record is now, and as it will be.
    if not is_head then
      if name in ('classes', 'overall_reports') or (name = 'campuses' and (change ->> 'kind' <> 'update' or record_id is distinct from campus)) then
        raise exception 'Only a head admin may change this.' using errcode = '42501';
      end if;
      if private.has_campus(name) then
        if change ->> 'kind' <> 'insert' then
          execute format('select to_jsonb(t) from public.%I as t where t.id = $1', name) into found_row using record_id;
          if (found_row ->> 'campus_id')::uuid is distinct from campus then
            raise exception 'That record belongs to another campus.' using errcode = '42501';
          end if;
        end if;
        if (change ->> 'kind' = 'insert' or fields ? 'campus_id') and (fields ->> 'campus_id')::uuid is distinct from campus then
          raise exception 'That record belongs to another campus.' using errcode = '42501';
        end if;
      end if;
    end if;

    if change ->> 'kind' = 'delete' then
      -- A child who once moved here has attendance in the old campus, which this person cannot see. It goes too.
      if name = 'children' then
        delete from public.check_ins as c where c.child_id = record_id;
        delete from public.child_attendance as a where a.child_id = record_id;
      elsif name = 'families' then
        delete from public.pickup_codes as p where p.family_id = record_id;
      end if;
      execute format('delete from public.%I where id = $1', name) using record_id;
      continue;
    end if;

    select string_agg(format('%I', a.attname), ', ') into columns
    from pg_catalog.pg_attribute as a
    where a.attrelid = pg_catalog.to_regclass(format('public.%I', name)) and a.attnum > 0 and not a.attisdropped
      and fields ? a.attname::text and a.attname not in ('change_no', 'entry_no');
    if change ->> 'kind' = 'insert' then
      execute format('insert into public.%1$I (%2$s) select %2$s from jsonb_populate_record(null::public.%1$I, $1)', name, columns) using fields;
    elsif columns is not null then
      execute format('update public.%1$I set (%2$s) = (select %2$s from jsonb_populate_record(null::public.%1$I, $1)) where id = $2', name, columns)
        using fields, record_id;
    end if;

    if name = 'announcements' and fields ? 'campus_ids' then
      delete from public.announcement_campuses as l where l.announcement_id = record_id;
      insert into public.announcement_campuses (announcement_id, campus_id)
      select record_id, item.value::uuid from jsonb_array_elements_text(fields -> 'campus_ids') as item;
    elsif name = 'service_posts' and fields ? 'class_ids' then
      delete from public.service_post_classes as l where l.post_id = record_id;
      insert into public.service_post_classes (campus_id, service_id, post_id, class_id, position)
      select post.campus_id, post.service_id, post.id, item.value::uuid, item.nth
      from public.service_posts as post, jsonb_array_elements_text(fields -> 'class_ids') with ordinality as item (value, nth)
      where post.id = record_id;
    elsif name = 'families' and fields ->> 'pin_hash' is not null then
      insert into public.family_pins (campus_id, family_id, pin_hash, failed_count, locked_until)
      select family.campus_id, family.id, fields ->> 'pin_hash', coalesce((fields ->> 'pin_failed_count')::integer, 0), (fields ->> 'pin_locked_until')::timestamptz
      from public.families as family where family.id = record_id
      on conflict (family_id) do update set pin_hash = excluded.pin_hash, failed_count = excluded.failed_count, locked_until = excluded.locked_until;
    elsif name = 'families' and fields ? 'pin_failed_count' then
      update public.family_pins as p
      set failed_count = (fields ->> 'pin_failed_count')::integer,
          locked_until = case when fields ? 'pin_locked_until' then (fields ->> 'pin_locked_until')::timestamptz else p.locked_until end
      where p.family_id = record_id;
    end if;
  end loop;

  set constraints all immediate;
  perform set_config('atrium.server_change', '', true);
  return '{"saved": true}';
end
$$;

-- Finds the login for an email address, so a password link can be used again if the first try stopped halfway.
create function public.atrium_login_id(address text) returns uuid
language sql stable security definer set search_path = ''
as $$ select login.id from auth.users as login where lower(login.email) = lower(address) limit 1 $$;

-- 6. Access --------------------------------------------------------------------

revoke all on function public.atrium_load(uuid, uuid, jsonb), public.atrium_save(uuid, uuid, jsonb, jsonb), public.atrium_login_id(text) from public, anon, authenticated;
grant execute on function public.atrium_load(uuid, uuid, jsonb), public.atrium_save(uuid, uuid, jsonb, jsonb), public.atrium_login_id(text) to service_role;
revoke all on all functions in schema private from public;
-- The log checks above run for whoever makes the change.
grant execute on function private.is_server_change() to authenticated, service_role;
revoke all on all tables in schema private from public, anon, authenticated;

-- 7. Files ---------------------------------------------------------------------
-- One private place for photos and lesson files. Only the server can reach it.

insert into storage.buckets (id, name, public, file_size_limit)
values ('files', 'files', false, 5242880)
on conflict (id) do nothing;

-- Tells the API about the new functions.
notify pgrst, 'reload schema';

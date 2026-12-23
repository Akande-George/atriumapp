-- Atrium: the database keeps three more of the app's own rules.
-- Run this whole file once, after the tables file. It works with or without the first details.
-- It changes rules only. No records are touched.

-- 1. Announcements ------------------------------------------------------------
-- A worker sees one only on its days, and only when it is for them. Leaders see their whole list.

create function private.my_today() returns date
language sql stable security definer set search_path = ''
as $$ select (now() at time zone campus.timezone)::date from public.campuses as campus where campus.id = private.staff_campus() $$;

-- True for all workers, or for a class or block where this person has a duty at a service that is still open.
create function private.is_for_me(audience text, wanted_block uuid, wanted_class uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select case
    when audience = 'workers' then true
    when audience not in ('class', 'block') then false
    else exists (
      select 1
      from public.workers as worker
      join public.service_duties as duty on duty.worker_id = worker.id
      join public.services as service on service.id = duty.service_id and service.status = 'open'
      join public.service_posts as post on post.id = duty.post_id
      left join public.service_post_classes as link on link.post_id = post.id
      left join public.campus_class_blocks as place on place.campus_id = post.campus_id and place.class_id = link.class_id
      where worker.staff_id = private.my_staff_id()
        and worker.status = 'active'
        and worker.campus_id = private.staff_campus()
        and case when audience = 'class' then link.class_id = wanted_class
                 when post.kind = 'class' then place.block_id = wanted_block
                 else post.block_id = wanted_block end
    )
  end
$$;

drop policy "select" on public.announcements;
create policy "select" on public.announcements for select to authenticated using (
  (select private.is_head())
  or campus_id = (select private.admin_campus())
  or (campus_id is null and not archived and (select private.admin_campus()) is not null and private.reaches_my_campus(id))
  or (
    not is_draft
    and not archived
    and publish_on <= (select private.my_today())
    and (expires_on is null or expires_on >= (select private.my_today()))
    and (campus_id = (select private.staff_campus()) or (campus_id is null and private.reaches_my_campus(id)))
    and private.is_for_me(audience, block_id, class_id)
  )
);

-- 2. Who wrote it --------------------------------------------------------------
-- The database fills in the name from the sign-in. Nobody can type someone else's.

create function private.sign_name() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  my_name text := (private.me()).full_name;
begin
  -- No one is signed in when the server or the SQL editor makes the change, so the given name stays.
  if my_name is not null then
    new := jsonb_populate_record(new, jsonb_build_object(tg_argv[0], my_name));
  end if;
  return new;
end
$$;

create trigger sign_name before insert on public.consents for each row execute function private.sign_name('recorded_by_name');
create trigger sign_name before insert or update on public.class_reports for each row execute function private.sign_name('saved_by_name');
create trigger sign_name before insert on public.service_reports for each row execute function private.sign_name('prepared_by_name');
create trigger sign_name before insert on public.overall_reports for each row execute function private.sign_name('prepared_by_name');

revoke insert (recorded_by_name) on public.consents from authenticated;
revoke insert (saved_by_name), update (saved_by_name) on public.class_reports from authenticated;
revoke insert (prepared_by_name), update (prepared_by_name) on public.service_reports from authenticated;
revoke insert (prepared_by_name), update (prepared_by_name) on public.overall_reports from authenticated;

-- 3. Closed services -----------------------------------------------------------
-- A closed service and its schedule stay as they were. Its report starts only once it is closed.

create function private.service_has_status(service uuid, wanted text) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.services as found where found.id = service and found.status = wanted) $$;

create function private.keep_service_date() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from public.child_attendance as mark where mark.service_id = new.id) then
    raise exception 'The register has been started, so the date cannot change.' using errcode = '23514';
  end if;
  return new;
end
$$;
create trigger keep_date before update on public.services for each row when (old.date is distinct from new.date) execute function private.keep_service_date();

revoke all on all functions in schema private from public;
grant execute on function private.my_today(), private.is_for_me(text, uuid, uuid), private.service_has_status(uuid, text) to authenticated, service_role;

alter policy "update" on public.services using (status = 'open' and ((select private.is_head()) or campus_id = (select private.admin_campus())));

alter policy "insert" on public.service_posts with check (((select private.is_head()) or campus_id = (select private.admin_campus())) and private.service_has_status(service_id, 'open'));
alter policy "update" on public.service_posts using (((select private.is_head()) or campus_id = (select private.admin_campus())) and private.service_has_status(service_id, 'open')) with check (((select private.is_head()) or campus_id = (select private.admin_campus())) and private.service_has_status(service_id, 'open'));
alter policy "delete" on public.service_posts using (((select private.is_head()) or campus_id = (select private.admin_campus())) and private.service_has_status(service_id, 'open'));

alter policy "insert" on public.service_post_classes with check (((select private.is_head()) or campus_id = (select private.admin_campus())) and private.service_has_status(service_id, 'open'));
alter policy "update" on public.service_post_classes using (((select private.is_head()) or campus_id = (select private.admin_campus())) and private.service_has_status(service_id, 'open')) with check (((select private.is_head()) or campus_id = (select private.admin_campus())) and private.service_has_status(service_id, 'open'));
alter policy "delete" on public.service_post_classes using (((select private.is_head()) or campus_id = (select private.admin_campus())) and private.service_has_status(service_id, 'open'));

alter policy "insert" on public.service_duties with check (((select private.is_head()) or campus_id = (select private.admin_campus())) and private.service_has_status(service_id, 'open'));
alter policy "update" on public.service_duties using (((select private.is_head()) or campus_id = (select private.admin_campus())) and private.service_has_status(service_id, 'open')) with check (((select private.is_head()) or campus_id = (select private.admin_campus())) and private.service_has_status(service_id, 'open'));
alter policy "delete" on public.service_duties using (((select private.is_head()) or campus_id = (select private.admin_campus())) and private.service_has_status(service_id, 'open'));

alter policy "insert" on public.service_schedules with check (((select private.is_head()) or campus_id = (select private.admin_campus())) and private.service_has_status(service_id, 'open'));
alter policy "update" on public.service_schedules using (((select private.is_head()) or campus_id = (select private.admin_campus())) and private.service_has_status(service_id, 'open')) with check (((select private.is_head()) or campus_id = (select private.admin_campus())) and private.service_has_status(service_id, 'open'));
alter policy "delete" on public.service_schedules using (((select private.is_head()) or campus_id = (select private.admin_campus())) and private.service_has_status(service_id, 'open'));

alter policy "insert" on public.service_reports with check (((select private.is_head()) or campus_id = (select private.admin_campus())) and private.service_has_status(service_id, 'closed'));

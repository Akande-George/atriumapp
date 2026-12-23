-- Atrium: the campuses, the class list and the first head admin.
-- Run this after the tables file. It is safe to run again.
--
-- Before you run it:
--   1. In Supabase, open Authentication, then Users, then "Add user". Add the head admin's email and a strong password.
--   2. Change the two values marked CHANGE below. Use the same email.

do $$
declare
  head_email text := lower('george.akande.goa@gmail.com'); -- CHANGE
  head_name text := 'George Akande'; -- CHANGE
  login uuid;
begin
  select id into login from auth.users where lower(email) = head_email;
  if login is null then
    raise exception 'No login has that email yet. Add it under Authentication, Users first, then run this again.';
  end if;

  insert into public.campuses (name, timezone, phone_country_code, logo_text) values
    ('Lagos (Maryland)', 'Africa/Lagos', '+234', 'CLC Lagos'),
    ('Ilorin', 'Africa/Lagos', '+234', 'CLC Ilorin'),
    ('Ogbomoso', 'Africa/Lagos', '+234', 'CLC Ogbomoso'),
    ('Ibadan', 'Africa/Lagos', '+234', 'CLC Ibadan'),
    ('Abuja', 'Africa/Lagos', '+234', 'CLC Abuja'),
    ('Osogbo', 'Africa/Lagos', '+234', 'CLC Osogbo'),
    ('Uyo', 'Africa/Lagos', '+234', 'CLC Uyo'),
    ('Manchester', 'Europe/London', '+44', 'CLC Manchester')
  on conflict (name) do nothing;

  insert into public.campus_settings (campus_id)
  select id from public.campuses
  on conflict (campus_id) do nothing;

  -- The ages cannot overlap, so this is skipped when a class list is already there.
  if not exists (select 1 from public.classes) then
    insert into public.classes (name, class_group, from_age, up_to_age, position) values
      ('Sparkling Stars 1', 'sparkling-stars', 0, 2, 1),
      ('Sparkling Stars 2', 'sparkling-stars', 2, 3, 2),
      ('Sparkling Stars 3', 'sparkling-stars', 3, 4, 3),
      ('Masterpiece 1', 'masterpiece', 4, 5, 4),
      ('Masterpiece 2', 'masterpiece', 5, 6, 5),
      ('Masterpiece 3', 'masterpiece', 6, 7, 6),
      ('Young Disciples 1', 'young-disciples', 7, 8, 7),
      ('Young Disciples 2', 'young-disciples', 8, 10, 8),
      ('Kings and Priests 1', 'kings-and-priests', 10, 12, 9),
      ('Kings and Priests 2', 'kings-and-priests', 12, 16, 10);
  end if;

  insert into public.staff_profiles (user_id, campus_id, full_name, email, role, status)
  values (login, null, head_name, head_email, 'church_admin', 'active')
  on conflict (email) do nothing;
end
$$;

-- You should see 8 campuses, 10 classes and 1 head admin.
select
  (select count(*) from public.campuses) as campuses,
  (select count(*) from public.classes) as classes,
  (select count(*) from public.staff_profiles where role = 'church_admin' and status = 'active' and user_id is not null) as head_admins;

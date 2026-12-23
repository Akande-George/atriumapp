-- Atrium: tables and access rules.
-- Run this whole file once, on a new and empty Supabase project.
-- It stops with an error, and changes nothing, if the tables are already there.

create schema private;
comment on schema private is 'Helper functions. The API cannot reach this schema.';

-- Tables ------------------------------------------------------------------

create table public.campuses (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  address text not null default '',
  timezone text not null,
  phone_country_code text not null check (phone_country_code ~ '^\+[1-9][0-9]{0,3}$'),
  logo_text text not null,
  active boolean not null default true,
  setup_complete boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid
);
comment on table public.campuses is 'Each church campus.';

create table public.campus_settings (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references public.campuses (id) unique,
  follow_up_after_absences integer not null default 3 check (follow_up_after_absences between 1 and 52),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid
);

create table public.blocks (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references public.campuses (id),
  name text not null,
  position integer not null,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  unique (id, campus_id)
);
comment on table public.blocks is 'Removed blocks are archived, so past attendance keeps its block name.';

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  class_group text not null check (class_group in ('sparkling-stars', 'masterpiece', 'young-disciples', 'kings-and-priests')),
  from_age numeric not null check (from_age >= 0),
  up_to_age numeric not null,
  position integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  check (up_to_age > from_age),
  constraint classes_ages_do_not_overlap exclude using gist (numrange(from_age, up_to_age) with &&) deferrable initially immediate
);
comment on table public.classes is 'The class list, shared by every campus.';

create table public.campus_class_blocks (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references public.campuses (id),
  class_id uuid not null references public.classes (id),
  block_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  unique (campus_id, class_id),
  foreign key (block_id, campus_id) references public.blocks (id, campus_id) on update cascade
);
comment on table public.campus_class_blocks is 'Which block a class sits in.';

create table public.staff_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users (id) on delete set null,
  campus_id uuid references public.campuses (id),
  full_name text not null,
  email text not null unique check (email = lower(email)),
  role text not null check (role in ('church_admin', 'campus_admin', 'hod', 'worker', 'kiosk')),
  status text not null check (status in ('invited', 'active', 'inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  check ((role = 'church_admin') = (campus_id is null)),
  unique (id, campus_id)
);
comment on table public.staff_profiles is 'Accounts. user_id links to the Supabase login, and only the server or the SQL editor sets it.';

create table public.stored_files (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid references public.campuses (id),
  purpose text not null check (purpose in ('child_photo', 'pickup_photo', 'worker_photo', 'announcement_image', 'series_cover', 'lesson_file')),
  content_type text not null,
  size integer not null check (size > 0),
  name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid
);
comment on table public.stored_files is 'What we know about an upload. The file itself is in private storage.';

create table public.families (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references public.campuses (id),
  name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  unique (id, campus_id)
);

create table public.family_pins (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references public.campuses (id),
  family_id uuid not null unique,
  pin_hash text not null,
  failed_count integer not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  foreign key (family_id, campus_id) references public.families (id, campus_id) on update cascade on delete cascade
);
comment on table public.family_pins is 'Nobody can read this table. Kept apart from families, which workers can read.';

create table public.guardians (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references public.campuses (id),
  family_id uuid not null,
  full_name text not null,
  relationship text not null,
  phone text not null check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  whatsapp text check (whatsapp ~ '^\+[1-9][0-9]{7,14}$'),
  email text,
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  foreign key (family_id, campus_id) references public.families (id, campus_id) on update cascade on delete cascade
);

create table public.authorised_pickups (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references public.campuses (id),
  family_id uuid not null,
  full_name text not null,
  phone text not null check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  relationship text not null,
  photo_file_id uuid references public.stored_files (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  foreign key (family_id, campus_id) references public.families (id, campus_id) on update cascade on delete cascade
);
comment on table public.authorised_pickups is 'People who may collect a family''s children.';

create table public.children (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references public.campuses (id),
  family_id uuid not null,
  first_name text not null,
  last_name text not null,
  other_name text,
  preferred_name text,
  gender text check (gender in ('male', 'female')),
  date_of_birth date not null,
  photo_file_id uuid references public.stored_files (id),
  class_id uuid not null references public.classes (id),
  class_override_reason text,
  home_address text,
  school text,
  date_joined date not null,
  status text not null check (status in ('active', 'inactive', 'graduated')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  unique (id, campus_id),
  foreign key (family_id, campus_id) references public.families (id, campus_id) on update cascade
);

create table public.child_care_notes (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references public.campuses (id),
  child_id uuid not null unique,
  allergies text,
  medical_notes text,
  special_needs text,
  emergency_contact_name text,
  emergency_contact_phone text,
  do_not_release_to text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  foreign key (child_id, campus_id) references public.children (id, campus_id) on update cascade on delete cascade
);
comment on table public.child_care_notes is 'Sensitive. Nobody can read this table directly. Reading goes through a function that writes to the audit log.';

create table public.child_class_history (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references public.campuses (id),
  child_id uuid not null,
  class_id uuid not null references public.classes (id),
  from_date date not null,
  to_date date,
  reason text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  foreign key (child_id, campus_id) references public.children (id, campus_id) on update cascade on delete cascade
);

create table public.consents (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references public.campuses (id),
  child_id uuid not null,
  kind text not null check (kind in ('data', 'photo')),
  granted boolean not null,
  given_by text not null,
  recorded_on date not null,
  recorded_by_name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  foreign key (child_id, campus_id) references public.children (id, campus_id) on update cascade on delete cascade
);

create table public.services (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references public.campuses (id),
  date date not null,
  name text not null,
  start_time text not null check (start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  status text not null default 'open' check (status in ('open', 'closed')),
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  unique (campus_id, date, name),
  unique (id, campus_id)
);
comment on table public.services is 'A campus can hold several in one day.';

create table public.child_attendance (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references public.campuses (id),
  service_id uuid not null,
  child_id uuid not null references public.children (id),
  class_id uuid not null references public.classes (id),
  block_id uuid not null,
  status text not null check (status in ('present', 'absent', 'excused')),
  is_first_timer boolean not null,
  source text not null check (source in ('kiosk', 'desk', 'register', 'close', 'correction')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  unique (service_id, child_id),
  foreign key (service_id, campus_id) references public.services (id, campus_id) on update cascade,
  foreign key (block_id, campus_id) references public.blocks (id, campus_id) on update cascade
);
comment on table public.child_attendance is 'Class and block are kept as they were on the day. The child link has no campus, because a family can move.';

create table public.pickup_codes (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references public.campuses (id),
  service_id uuid not null,
  family_id uuid not null references public.families (id),
  code text not null check (code ~ '^[0-9]{4}$'),
  status text not null check (status in ('open', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  unique (service_id, code),
  unique (service_id, family_id),
  foreign key (service_id, campus_id) references public.services (id, campus_id) on update cascade
);
comment on table public.pickup_codes is 'Nobody can read this table directly.';

create table public.check_ins (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references public.campuses (id),
  service_id uuid not null,
  child_id uuid not null references public.children (id),
  family_id uuid not null references public.families (id),
  pickup_code_id uuid references public.pickup_codes (id),
  signed_in_at timestamptz not null,
  pickup_requested_at timestamptz,
  signed_out_at timestamptz,
  collected_by_name text,
  collected_by_relationship text,
  released_by_staff_id uuid references public.staff_profiles (id),
  released_by_name text,
  release_method text check (release_method in ('code', 'register', 'manual')),
  release_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  unique (service_id, child_id),
  foreign key (service_id, campus_id) references public.services (id, campus_id) on update cascade
);

create table public.workers (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references public.campuses (id),
  staff_id uuid,
  full_name text not null,
  photo_file_id uuid references public.stored_files (id),
  phone text not null check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  email text,
  birth_day integer check (birth_day between 1 and 31),
  birth_month integer check (birth_month between 1 and 12),
  birth_year integer check (birth_year between 1900 and 2100),
  role_title text not null,
  date_joined date not null,
  status text not null check (status in ('active', 'inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  unique (id, campus_id),
  foreign key (staff_id, campus_id) references public.staff_profiles (id, campus_id) on update cascade
);

create table public.service_posts (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references public.campuses (id),
  service_id uuid not null,
  kind text not null check (kind in ('class', 'door', 'reception', 'other')),
  name text not null default '',
  block_id uuid,
  position integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  unique (id, service_id),
  foreign key (service_id, campus_id) references public.services (id, campus_id) on update cascade,
  foreign key (block_id, campus_id) references public.blocks (id, campus_id) on update cascade
);
comment on table public.service_posts is 'One row of a schedule.';

create table public.service_post_classes (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references public.campuses (id),
  service_id uuid not null,
  post_id uuid not null,
  class_id uuid not null references public.classes (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  unique (service_id, class_id),
  foreign key (post_id, service_id) references public.service_posts (id, service_id) on delete cascade,
  foreign key (service_id, campus_id) references public.services (id, campus_id) on update cascade
);
comment on table public.service_post_classes is 'A class sits in one row of a schedule.';

create table public.service_duties (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references public.campuses (id),
  service_id uuid not null,
  post_id uuid not null,
  worker_id uuid not null,
  position integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  unique (post_id, worker_id),
  foreign key (post_id, service_id) references public.service_posts (id, service_id) on delete cascade,
  foreign key (service_id, campus_id) references public.services (id, campus_id) on update cascade,
  foreign key (worker_id, campus_id) references public.workers (id, campus_id) on update cascade
);
comment on table public.service_duties is 'One person in one row of a schedule.';

create table public.service_schedules (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references public.campuses (id),
  service_id uuid not null unique,
  team text,
  arrival_time text check (arrival_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  dress_code text,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  foreign key (service_id, campus_id) references public.services (id, campus_id) on update cascade
);

create table public.class_reports (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references public.campuses (id),
  service_id uuid not null,
  class_id uuid not null references public.classes (id),
  lesson text,
  response text,
  observations text,
  challenges text,
  suggestions text,
  items_to_replace text,
  saved_by_name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  unique (service_id, class_id),
  foreign key (service_id, campus_id) references public.services (id, campus_id) on update cascade
);

create table public.worker_attendance (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references public.campuses (id),
  service_id uuid not null,
  worker_id uuid not null,
  block_id uuid,
  status text not null check (status in ('present', 'late', 'absent', 'excused')),
  arrival_time text check (arrival_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  unique (service_id, worker_id),
  foreign key (service_id, campus_id) references public.services (id, campus_id) on update cascade,
  foreign key (worker_id, campus_id) references public.workers (id, campus_id) on update cascade,
  foreign key (block_id, campus_id) references public.blocks (id, campus_id) on update cascade
);

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid references public.campuses (id),
  title text not null,
  message text not null,
  image_file_id uuid references public.stored_files (id),
  audience text not null check (audience in ('workers', 'block', 'class', 'parents')),
  block_id uuid references public.blocks (id),
  class_id uuid references public.classes (id),
  publish_on date not null,
  expires_on date,
  pinned boolean not null default false,
  is_draft boolean not null default true,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid
);
comment on table public.announcements is 'No campus means church-wide.';

create table public.announcement_campuses (
  id uuid primary key default gen_random_uuid(),
  announcement_id uuid not null references public.announcements (id) on delete cascade,
  campus_id uuid not null references public.campuses (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  unique (announcement_id, campus_id)
);
comment on table public.announcement_campuses is 'For church-wide announcements: who gets it. No rows means every campus.';

create table public.announcement_reads (
  id uuid primary key default gen_random_uuid(),
  announcement_id uuid not null references public.announcements (id) on delete cascade,
  staff_id uuid not null references public.staff_profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  unique (announcement_id, staff_id)
);

create table public.series (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid references public.campuses (id),
  title text not null,
  season text,
  theme text,
  description text,
  cover_file_id uuid references public.stored_files (id),
  start_date date not null,
  end_date date not null,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  check (end_date >= start_date)
);
comment on table public.series is 'No campus means shared with every campus.';

create table public.series_classes (
  id uuid primary key default gen_random_uuid(),
  series_id uuid not null references public.series (id) on delete cascade,
  class_id uuid not null references public.classes (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  unique (series_id, class_id)
);

create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid references public.campuses (id),
  series_id uuid not null references public.series (id),
  class_id uuid references public.classes (id),
  topic text not null,
  bible_passage text,
  memory_verse text,
  aim text,
  activity text,
  materials text,
  date date not null,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid
);
comment on table public.lessons is 'The campus is always the same as its series.';

create table public.lesson_files (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons (id) on delete cascade,
  file_id uuid not null references public.stored_files (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  unique (lesson_id, file_id)
);

create table public.campus_lessons (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references public.campuses (id),
  lesson_id uuid not null references public.lessons (id),
  date date not null,
  status text not null check (status in ('planned', 'taught', 'moved')),
  teacher_worker_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  unique (campus_id, lesson_id),
  foreign key (teacher_worker_id, campus_id) references public.workers (id, campus_id) on update cascade
);
comment on table public.campus_lessons is 'One campus''s own date, teacher and status for a lesson.';

create table public.service_reports (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references public.campuses (id),
  service_id uuid not null,
  version integer not null default 1,
  status text not null default 'draft' check (status in ('draft', 'submitted')),
  highlights text,
  challenges text,
  needs text,
  remarks text,
  prepared_by_name text not null,
  submitted_by_name text,
  submitted_at timestamptz,
  numbers jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  check ((status = 'submitted') = (numbers is not null)),
  unique (service_id, version),
  foreign key (service_id, campus_id) references public.services (id, campus_id) on update cascade
);
comment on table public.service_reports is 'One row for each version. A submitted version never changes.';

create table public.overall_reports (
  id uuid primary key default gen_random_uuid(),
  from_date date not null,
  to_date date not null,
  version integer not null default 1,
  status text not null default 'draft' check (status in ('draft', 'submitted')),
  opening_note text,
  highlights text,
  challenges text,
  needs text,
  prepared_by_name text not null,
  submitted_at timestamptz,
  numbers jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  check (to_date >= from_date),
  check ((status = 'submitted') = (numbers is not null)),
  unique (from_date, to_date, version)
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid references public.campuses (id),
  actor_name text not null,
  actor_role text,
  action text not null,
  entity_id uuid,
  detail text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid
);
comment on table public.audit_logs is 'Written by the database. Nobody can change it. The detail never holds names, phone numbers, PINs or care details.';

create table public.rate_limits (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  count integer not null,
  ends_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid
);
comment on table public.rate_limits is 'Counts tries. The key is a hash, so it never holds a phone number.';

-- Indexes on links. The unique rules above already make their own. ---------

create index on public.blocks (campus_id);
create index on public.campus_class_blocks (class_id);
create index on public.campus_class_blocks (block_id);
create index on public.staff_profiles (campus_id);
create index on public.stored_files (campus_id);
create index on public.families (campus_id);
create index on public.family_pins (campus_id);
create index on public.guardians (family_id);
create index on public.authorised_pickups (photo_file_id);
create index on public.authorised_pickups (family_id);
create index on public.children (campus_id);
create index on public.children (photo_file_id);
create index on public.children (class_id);
create index on public.children (family_id);
create index on public.child_care_notes (campus_id);
create index on public.child_class_history (campus_id);
create index on public.child_class_history (class_id);
create index on public.child_class_history (child_id);
create index on public.consents (campus_id);
create index on public.consents (child_id);
create index on public.child_attendance (campus_id);
create index on public.child_attendance (class_id);
create index on public.child_attendance (block_id);
create index on public.pickup_codes (campus_id);
create index on public.pickup_codes (family_id);
create index on public.check_ins (campus_id);
create index on public.check_ins (child_id);
create index on public.check_ins (family_id);
create index on public.check_ins (pickup_code_id);
create index on public.check_ins (released_by_staff_id);
create index on public.workers (campus_id);
create index on public.workers (photo_file_id);
create index on public.workers (staff_id);
create index on public.service_posts (campus_id);
create index on public.service_posts (service_id);
create index on public.service_posts (block_id);
create index on public.service_post_classes (campus_id);
create index on public.service_post_classes (class_id);
create index on public.service_post_classes (post_id);
create index on public.service_duties (campus_id);
create index on public.service_duties (service_id);
create index on public.service_duties (worker_id);
create index on public.service_schedules (campus_id);
create index on public.class_reports (campus_id);
create index on public.class_reports (class_id);
create index on public.worker_attendance (campus_id);
create index on public.worker_attendance (worker_id);
create index on public.worker_attendance (block_id);
create index on public.announcements (campus_id);
create index on public.announcements (image_file_id);
create index on public.announcements (block_id);
create index on public.announcements (class_id);
create index on public.announcement_campuses (campus_id);
create index on public.announcement_reads (staff_id);
create index on public.series (campus_id);
create index on public.series (cover_file_id);
create index on public.series_classes (class_id);
create index on public.lessons (campus_id);
create index on public.lessons (series_id);
create index on public.lessons (class_id);
create index on public.lesson_files (file_id);
create index on public.campus_lessons (lesson_id);
create index on public.campus_lessons (teacher_worker_id);
create index on public.service_reports (campus_id);
create index on public.audit_logs (campus_id);
create index on public.guardians (campus_id, phone);
create index on public.authorised_pickups (campus_id, phone);
create index on public.child_attendance (child_id, service_id);
create index on public.audit_logs (created_at);

-- Who is asking -------------------------------------------------------------
-- Read from the staff table each time, never from the sign-in token, so turning an account off works at once.

create function private.me() returns public.staff_profiles
language sql stable security definer set search_path = ''
as $$
  select staff.*
  from public.staff_profiles as staff
  left join public.campuses as campus on campus.id = staff.campus_id
  where staff.user_id = (select auth.uid())
    and staff.status = 'active'
    and (staff.role = 'church_admin' or campus.active)
$$;

create function private.my_staff_id() returns uuid
language sql stable security definer set search_path = '' as $$ select (private.me()).id $$;

create function private.is_head() returns boolean
language sql stable security definer set search_path = '' as $$ select coalesce((private.me()).role = 'church_admin', false) $$;

-- The campus this person runs, as campus admin or HOD.
create function private.admin_campus() returns uuid
language sql stable security definer set search_path = ''
as $$ select me.campus_id from private.me() as me where me.role in ('campus_admin', 'hod') $$;

-- The campus this person works in. Not for a kiosk.
create function private.staff_campus() returns uuid
language sql stable security definer set search_path = ''
as $$ select me.campus_id from private.me() as me where me.role in ('campus_admin', 'hod', 'worker') $$;

create function private.any_campus() returns uuid
language sql stable security definer set search_path = '' as $$ select (private.me()).campus_id $$;

create function private.rank_of(role text) returns integer
language sql immutable set search_path = ''
as $$ select case role when 'church_admin' then 3 when 'campus_admin' then 2 when 'hod' then 1 when 'worker' then 0 when 'kiosk' then 0 end $$;

create function private.my_rank() returns integer
language sql stable security definer set search_path = '' as $$ select private.rank_of((private.me()).role) $$;

-- Runs with full access, so the rules on the two announcement tables do not call each other for ever.
create function private.reaches_my_campus(announcement uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select not exists (select 1 from public.announcement_campuses as link where link.announcement_id = announcement)
      or exists (select 1 from public.announcement_campuses as link
                 where link.announcement_id = announcement and link.campus_id = private.staff_campus())
$$;

-- Stamps, the audit log and fixed records -------------------------------------

create function private.stamp() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.created_by := private.my_staff_id();
  else
    new.id := old.id;
    new.created_at := old.created_at;
    new.created_by := old.created_by;
  end if;
  new.updated_at := now();
  return new;
end
$$;

create function private.write_audit() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  me public.staff_profiles := private.me();
  record_row jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  what text := tg_argv[0];
begin
  if what = 'child' then
    what := case tg_op when 'INSERT' then 'child.created' when 'UPDATE' then 'child.updated' else 'child.deleted' end;
  elsif what = 'staff' then
    what := case tg_op when 'INSERT' then 'staff.invited' else 'staff.updated' end;
  end if;
  insert into public.audit_logs (campus_id, actor_name, actor_role, action, entity_id, detail)
  values (
    (case when tg_table_name = 'campuses' then record_row ->> 'id' else record_row ->> 'campus_id' end)::uuid,
    coalesce(me.full_name, 'System'),
    me.role,
    what,
    (case when tg_table_name in ('guardians', 'authorised_pickups') then record_row ->> 'family_id' else record_row ->> 'id' end)::uuid,
    tg_table_name || ' ' || lower(tg_op)
  );
  return null;
end
$$;

create function private.refuse_change() returns trigger
language plpgsql set search_path = ''
as $$ begin raise exception 'This record cannot be changed.' using errcode = '42501'; end $$;

create function private.lesson_campus() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.campus_id is distinct from (select parent.campus_id from public.series as parent where parent.id = new.series_id) then
    raise exception 'A lesson belongs to the same campus as its series.' using errcode = '23514';
  end if;
  return new;
end
$$;

create trigger stamp before insert or update on public.campuses for each row execute function private.stamp();
create trigger stamp before insert or update on public.campus_settings for each row execute function private.stamp();
create trigger stamp before insert or update on public.blocks for each row execute function private.stamp();
create trigger stamp before insert or update on public.classes for each row execute function private.stamp();
create trigger stamp before insert or update on public.campus_class_blocks for each row execute function private.stamp();
create trigger stamp before insert or update on public.staff_profiles for each row execute function private.stamp();
create trigger stamp before insert or update on public.stored_files for each row execute function private.stamp();
create trigger stamp before insert or update on public.families for each row execute function private.stamp();
create trigger stamp before insert or update on public.family_pins for each row execute function private.stamp();
create trigger stamp before insert or update on public.guardians for each row execute function private.stamp();
create trigger stamp before insert or update on public.authorised_pickups for each row execute function private.stamp();
create trigger stamp before insert or update on public.children for each row execute function private.stamp();
create trigger stamp before insert or update on public.child_care_notes for each row execute function private.stamp();
create trigger stamp before insert or update on public.child_class_history for each row execute function private.stamp();
create trigger stamp before insert or update on public.consents for each row execute function private.stamp();
create trigger stamp before insert or update on public.services for each row execute function private.stamp();
create trigger stamp before insert or update on public.child_attendance for each row execute function private.stamp();
create trigger stamp before insert or update on public.pickup_codes for each row execute function private.stamp();
create trigger stamp before insert or update on public.check_ins for each row execute function private.stamp();
create trigger stamp before insert or update on public.workers for each row execute function private.stamp();
create trigger stamp before insert or update on public.service_posts for each row execute function private.stamp();
create trigger stamp before insert or update on public.service_post_classes for each row execute function private.stamp();
create trigger stamp before insert or update on public.service_duties for each row execute function private.stamp();
create trigger stamp before insert or update on public.service_schedules for each row execute function private.stamp();
create trigger stamp before insert or update on public.class_reports for each row execute function private.stamp();
create trigger stamp before insert or update on public.worker_attendance for each row execute function private.stamp();
create trigger stamp before insert or update on public.announcements for each row execute function private.stamp();
create trigger stamp before insert or update on public.announcement_campuses for each row execute function private.stamp();
create trigger stamp before insert or update on public.announcement_reads for each row execute function private.stamp();
create trigger stamp before insert or update on public.series for each row execute function private.stamp();
create trigger stamp before insert or update on public.series_classes for each row execute function private.stamp();
create trigger stamp before insert or update on public.lessons for each row execute function private.stamp();
create trigger stamp before insert or update on public.lesson_files for each row execute function private.stamp();
create trigger stamp before insert or update on public.campus_lessons for each row execute function private.stamp();
create trigger stamp before insert or update on public.service_reports for each row execute function private.stamp();
create trigger stamp before insert or update on public.overall_reports for each row execute function private.stamp();
create trigger stamp before insert or update on public.audit_logs for each row execute function private.stamp();
create trigger stamp before insert or update on public.rate_limits for each row execute function private.stamp();

create trigger audit after insert or update or delete on public.children for each row execute function private.write_audit('child');
create trigger audit after insert or update or delete on public.guardians for each row execute function private.write_audit('family.updated');
create trigger audit after insert or update or delete on public.authorised_pickups for each row execute function private.write_audit('family.updated');
create trigger audit after insert or update on public.staff_profiles for each row execute function private.write_audit('staff');
create trigger audit after insert or update on public.campuses for each row execute function private.write_audit('campus.updated');
create trigger audit after insert or update or delete on public.classes for each row execute function private.write_audit('classes.updated');

create trigger fixed before update or delete on public.audit_logs for each row execute function private.refuse_change();
create trigger fixed_all before truncate on public.audit_logs for each statement execute function private.refuse_change();
create trigger fixed before update or delete on public.service_reports for each row when (old.status = 'submitted') execute function private.refuse_change();
create trigger fixed before update or delete on public.overall_reports for each row when (old.status = 'submitted') execute function private.refuse_change();
create trigger same_campus before insert or update on public.lessons for each row execute function private.lesson_campus();

-- Access ---------------------------------------------------------------------
-- Everything is closed first. Then each role gets only what is listed.

alter table public.campuses enable row level security;
alter table public.campus_settings enable row level security;
alter table public.blocks enable row level security;
alter table public.classes enable row level security;
alter table public.campus_class_blocks enable row level security;
alter table public.staff_profiles enable row level security;
alter table public.stored_files enable row level security;
alter table public.families enable row level security;
alter table public.family_pins enable row level security;
alter table public.guardians enable row level security;
alter table public.authorised_pickups enable row level security;
alter table public.children enable row level security;
alter table public.child_care_notes enable row level security;
alter table public.child_class_history enable row level security;
alter table public.consents enable row level security;
alter table public.services enable row level security;
alter table public.child_attendance enable row level security;
alter table public.pickup_codes enable row level security;
alter table public.check_ins enable row level security;
alter table public.workers enable row level security;
alter table public.service_posts enable row level security;
alter table public.service_post_classes enable row level security;
alter table public.service_duties enable row level security;
alter table public.service_schedules enable row level security;
alter table public.class_reports enable row level security;
alter table public.worker_attendance enable row level security;
alter table public.announcements enable row level security;
alter table public.announcement_campuses enable row level security;
alter table public.announcement_reads enable row level security;
alter table public.series enable row level security;
alter table public.series_classes enable row level security;
alter table public.lessons enable row level security;
alter table public.lesson_files enable row level security;
alter table public.campus_lessons enable row level security;
alter table public.service_reports enable row level security;
alter table public.overall_reports enable row level security;
alter table public.audit_logs enable row level security;
alter table public.rate_limits enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema private from public;
grant usage on schema private to authenticated, service_role;
grant execute on function private.me(), private.my_staff_id(), private.is_head(), private.admin_campus(), private.staff_campus(),
  private.any_campus(), private.rank_of(text), private.my_rank(), private.reaches_my_campus(uuid) to authenticated, service_role;
-- The server's secret key. It skips the rules below, so the app uses it only where no person is signed in.
grant select, insert, update, delete on all tables in schema public to service_role;

-- campuses

grant select on public.campuses to authenticated;

create policy "select" on public.campuses for select to authenticated using ((select private.is_head()) or id = (select private.any_campus()));

grant insert (name, address, timezone, phone_country_code, logo_text, active, setup_complete) on public.campuses to authenticated;

create policy "insert" on public.campuses for insert to authenticated with check ((select private.is_head()));

grant update (name, address, timezone, phone_country_code, logo_text, active, setup_complete) on public.campuses to authenticated;

create policy "update" on public.campuses for update to authenticated using ((select private.is_head())) with check ((select private.is_head()));

-- campus_settings

grant select on public.campus_settings to authenticated;

create policy "select" on public.campus_settings for select to authenticated using ((select private.is_head()) or campus_id = (select private.staff_campus()));

grant insert (campus_id, follow_up_after_absences) on public.campus_settings to authenticated;

create policy "insert" on public.campus_settings for insert to authenticated with check ((select private.is_head()) or campus_id = (select private.admin_campus()));

grant update (campus_id, follow_up_after_absences) on public.campus_settings to authenticated;

create policy "update" on public.campus_settings for update to authenticated using ((select private.is_head()) or campus_id = (select private.admin_campus())) with check ((select private.is_head()) or campus_id = (select private.admin_campus()));

-- blocks

grant select on public.blocks to authenticated;

create policy "select" on public.blocks for select to authenticated using ((select private.is_head()) or campus_id = (select private.staff_campus()));

grant insert (campus_id, name, position, archived) on public.blocks to authenticated;

create policy "insert" on public.blocks for insert to authenticated with check ((select private.is_head()) or campus_id = (select private.admin_campus()));

grant update (campus_id, name, position, archived) on public.blocks to authenticated;

create policy "update" on public.blocks for update to authenticated using ((select private.is_head()) or campus_id = (select private.admin_campus())) with check ((select private.is_head()) or campus_id = (select private.admin_campus()));

-- campus_class_blocks

grant select on public.campus_class_blocks to authenticated;

create policy "select" on public.campus_class_blocks for select to authenticated using ((select private.is_head()) or campus_id = (select private.staff_campus()));

grant insert (campus_id, class_id, block_id) on public.campus_class_blocks to authenticated;

create policy "insert" on public.campus_class_blocks for insert to authenticated with check ((select private.is_head()) or campus_id = (select private.admin_campus()));

grant update (campus_id, class_id, block_id) on public.campus_class_blocks to authenticated;

create policy "update" on public.campus_class_blocks for update to authenticated using ((select private.is_head()) or campus_id = (select private.admin_campus())) with check ((select private.is_head()) or campus_id = (select private.admin_campus()));

grant delete on public.campus_class_blocks to authenticated;

create policy "delete" on public.campus_class_blocks for delete to authenticated using ((select private.is_head()) or campus_id = (select private.admin_campus()));

-- classes

grant select on public.classes to authenticated;

create policy "select" on public.classes for select to authenticated using ((select private.is_head()) or (select private.staff_campus()) is not null);

grant insert (name, class_group, from_age, up_to_age, position) on public.classes to authenticated;

create policy "insert" on public.classes for insert to authenticated with check ((select private.is_head()));

grant update (name, class_group, from_age, up_to_age, position) on public.classes to authenticated;

create policy "update" on public.classes for update to authenticated using ((select private.is_head())) with check ((select private.is_head()));

-- staff_profiles

grant select on public.staff_profiles to authenticated;

create policy "select" on public.staff_profiles for select to authenticated using ((select private.is_head()) or campus_id = (select private.admin_campus()) or id = (select private.my_staff_id()));

grant insert (campus_id, full_name, email, role, status) on public.staff_profiles to authenticated;

create policy "insert" on public.staff_profiles for insert to authenticated with check (((select private.is_head()) or campus_id = (select private.admin_campus())) and private.rank_of(role) < (select private.my_rank()));

grant update (full_name, role, status) on public.staff_profiles to authenticated;

create policy "update" on public.staff_profiles for update to authenticated using (((select private.is_head()) or campus_id = (select private.admin_campus())) and private.rank_of(role) < (select private.my_rank())) with check (((select private.is_head()) or campus_id = (select private.admin_campus())) and private.rank_of(role) < (select private.my_rank()));

-- stored_files

grant select on public.stored_files to authenticated;

create policy "select" on public.stored_files for select to authenticated using ((select private.is_head()) or campus_id = (select private.staff_campus()) or (campus_id is null and (select private.staff_campus()) is not null));

grant insert (campus_id, purpose, content_type, size, name) on public.stored_files to authenticated;

create policy "insert" on public.stored_files for insert to authenticated with check ((select private.is_head()) or campus_id = (select private.admin_campus()));

grant delete on public.stored_files to authenticated;

create policy "delete" on public.stored_files for delete to authenticated using ((select private.is_head()) or campus_id = (select private.admin_campus()));

-- families

grant select on public.families to authenticated;

create policy "select" on public.families for select to authenticated using ((select private.is_head()) or campus_id = (select private.staff_campus()));

grant insert (campus_id, name) on public.families to authenticated;

create policy "insert" on public.families for insert to authenticated with check ((select private.is_head()) or campus_id = (select private.admin_campus()));

grant update (name) on public.families to authenticated;

create policy "update" on public.families for update to authenticated using ((select private.is_head()) or campus_id = (select private.admin_campus())) with check ((select private.is_head()) or campus_id = (select private.admin_campus()));

-- guardians

grant select on public.guardians to authenticated;

create policy "select" on public.guardians for select to authenticated using ((select private.is_head()) or campus_id = (select private.staff_campus()));

grant insert (campus_id, family_id, full_name, relationship, phone, whatsapp, email, is_primary) on public.guardians to authenticated;

create policy "insert" on public.guardians for insert to authenticated with check ((select private.is_head()) or campus_id = (select private.admin_campus()));

grant update (full_name, relationship, phone, whatsapp, email, is_primary) on public.guardians to authenticated;

create policy "update" on public.guardians for update to authenticated using ((select private.is_head()) or campus_id = (select private.admin_campus())) with check ((select private.is_head()) or campus_id = (select private.admin_campus()));

grant delete on public.guardians to authenticated;

create policy "delete" on public.guardians for delete to authenticated using ((select private.is_head()) or campus_id = (select private.admin_campus()));

-- authorised_pickups

grant select on public.authorised_pickups to authenticated;

create policy "select" on public.authorised_pickups for select to authenticated using ((select private.is_head()) or campus_id = (select private.staff_campus()));

grant insert (campus_id, family_id, full_name, phone, relationship, photo_file_id) on public.authorised_pickups to authenticated;

create policy "insert" on public.authorised_pickups for insert to authenticated with check ((select private.is_head()) or campus_id = (select private.admin_campus()));

grant update (full_name, phone, relationship, photo_file_id) on public.authorised_pickups to authenticated;

create policy "update" on public.authorised_pickups for update to authenticated using ((select private.is_head()) or campus_id = (select private.admin_campus())) with check ((select private.is_head()) or campus_id = (select private.admin_campus()));

grant delete on public.authorised_pickups to authenticated;

create policy "delete" on public.authorised_pickups for delete to authenticated using ((select private.is_head()) or campus_id = (select private.admin_campus()));

-- children

grant select on public.children to authenticated;

create policy "select" on public.children for select to authenticated using ((select private.is_head()) or campus_id = (select private.staff_campus()));

grant insert (campus_id, family_id, first_name, last_name, other_name, preferred_name, gender, date_of_birth, photo_file_id, class_id, class_override_reason, home_address, school, date_joined, status) on public.children to authenticated;

create policy "insert" on public.children for insert to authenticated with check ((select private.is_head()) or campus_id = (select private.admin_campus()));

grant update (first_name, last_name, other_name, preferred_name, gender, date_of_birth, photo_file_id, class_id, class_override_reason, home_address, school, date_joined, status) on public.children to authenticated;

create policy "update" on public.children for update to authenticated using ((select private.is_head()) or campus_id = (select private.admin_campus())) with check ((select private.is_head()) or campus_id = (select private.admin_campus()));

-- child_class_history

grant select on public.child_class_history to authenticated;

create policy "select" on public.child_class_history for select to authenticated using ((select private.is_head()) or campus_id = (select private.staff_campus()));

-- consents

grant select on public.consents to authenticated;

create policy "select" on public.consents for select to authenticated using ((select private.is_head()) or campus_id = (select private.staff_campus()));

grant insert (campus_id, child_id, kind, granted, given_by, recorded_on, recorded_by_name) on public.consents to authenticated;

create policy "insert" on public.consents for insert to authenticated with check ((select private.is_head()) or campus_id = (select private.admin_campus()));

-- services

grant select on public.services to authenticated;

create policy "select" on public.services for select to authenticated using ((select private.is_head()) or campus_id = (select private.staff_campus()));

grant insert (campus_id, date, name, start_time) on public.services to authenticated;

create policy "insert" on public.services for insert to authenticated with check ((select private.is_head()) or campus_id = (select private.admin_campus()));

grant update (date, name, start_time) on public.services to authenticated;

create policy "update" on public.services for update to authenticated using ((select private.is_head()) or campus_id = (select private.admin_campus())) with check ((select private.is_head()) or campus_id = (select private.admin_campus()));

-- child_attendance

grant select on public.child_attendance to authenticated;

create policy "select" on public.child_attendance for select to authenticated using ((select private.is_head()) or campus_id = (select private.staff_campus()));

-- check_ins

grant select on public.check_ins to authenticated;

create policy "select" on public.check_ins for select to authenticated using ((select private.is_head()) or campus_id = (select private.staff_campus()));

-- worker_attendance

grant select on public.worker_attendance to authenticated;

create policy "select" on public.worker_attendance for select to authenticated using ((select private.is_head()) or campus_id = (select private.staff_campus()));

-- workers

grant select on public.workers to authenticated;

create policy "select" on public.workers for select to authenticated using ((select private.is_head()) or campus_id = (select private.staff_campus()));

grant insert (campus_id, staff_id, full_name, photo_file_id, phone, email, birth_day, birth_month, birth_year, role_title, date_joined, status) on public.workers to authenticated;

create policy "insert" on public.workers for insert to authenticated with check ((select private.is_head()) or campus_id = (select private.admin_campus()));

grant update (staff_id, full_name, photo_file_id, phone, email, birth_day, birth_month, birth_year, role_title, date_joined, status) on public.workers to authenticated;

create policy "update" on public.workers for update to authenticated using ((select private.is_head()) or campus_id = (select private.admin_campus())) with check ((select private.is_head()) or campus_id = (select private.admin_campus()));

-- service_posts

grant select on public.service_posts to authenticated;

create policy "select" on public.service_posts for select to authenticated using ((select private.is_head()) or campus_id = (select private.staff_campus()));

grant insert (campus_id, service_id, kind, name, block_id, position) on public.service_posts to authenticated;

create policy "insert" on public.service_posts for insert to authenticated with check ((select private.is_head()) or campus_id = (select private.admin_campus()));

grant update (campus_id, service_id, kind, name, block_id, position) on public.service_posts to authenticated;

create policy "update" on public.service_posts for update to authenticated using ((select private.is_head()) or campus_id = (select private.admin_campus())) with check ((select private.is_head()) or campus_id = (select private.admin_campus()));

grant delete on public.service_posts to authenticated;

create policy "delete" on public.service_posts for delete to authenticated using ((select private.is_head()) or campus_id = (select private.admin_campus()));

-- service_post_classes

grant select on public.service_post_classes to authenticated;

create policy "select" on public.service_post_classes for select to authenticated using ((select private.is_head()) or campus_id = (select private.staff_campus()));

grant insert (campus_id, service_id, post_id, class_id) on public.service_post_classes to authenticated;

create policy "insert" on public.service_post_classes for insert to authenticated with check ((select private.is_head()) or campus_id = (select private.admin_campus()));

grant update (campus_id, service_id, post_id, class_id) on public.service_post_classes to authenticated;

create policy "update" on public.service_post_classes for update to authenticated using ((select private.is_head()) or campus_id = (select private.admin_campus())) with check ((select private.is_head()) or campus_id = (select private.admin_campus()));

grant delete on public.service_post_classes to authenticated;

create policy "delete" on public.service_post_classes for delete to authenticated using ((select private.is_head()) or campus_id = (select private.admin_campus()));

-- service_duties

grant select on public.service_duties to authenticated;

create policy "select" on public.service_duties for select to authenticated using ((select private.is_head()) or campus_id = (select private.staff_campus()));

grant insert (campus_id, service_id, post_id, worker_id, position) on public.service_duties to authenticated;

create policy "insert" on public.service_duties for insert to authenticated with check ((select private.is_head()) or campus_id = (select private.admin_campus()));

grant update (campus_id, service_id, post_id, worker_id, position) on public.service_duties to authenticated;

create policy "update" on public.service_duties for update to authenticated using ((select private.is_head()) or campus_id = (select private.admin_campus())) with check ((select private.is_head()) or campus_id = (select private.admin_campus()));

grant delete on public.service_duties to authenticated;

create policy "delete" on public.service_duties for delete to authenticated using ((select private.is_head()) or campus_id = (select private.admin_campus()));

-- service_schedules

grant select on public.service_schedules to authenticated;

create policy "select" on public.service_schedules for select to authenticated using ((select private.is_head()) or campus_id = (select private.staff_campus()));

grant insert (campus_id, service_id, team, arrival_time, dress_code, note) on public.service_schedules to authenticated;

create policy "insert" on public.service_schedules for insert to authenticated with check ((select private.is_head()) or campus_id = (select private.admin_campus()));

grant update (campus_id, service_id, team, arrival_time, dress_code, note) on public.service_schedules to authenticated;

create policy "update" on public.service_schedules for update to authenticated using ((select private.is_head()) or campus_id = (select private.admin_campus())) with check ((select private.is_head()) or campus_id = (select private.admin_campus()));

grant delete on public.service_schedules to authenticated;

create policy "delete" on public.service_schedules for delete to authenticated using ((select private.is_head()) or campus_id = (select private.admin_campus()));

-- class_reports

grant select on public.class_reports to authenticated;

create policy "select" on public.class_reports for select to authenticated using ((select private.is_head()) or campus_id = (select private.staff_campus()));

grant insert (campus_id, service_id, class_id, lesson, response, observations, challenges, suggestions, items_to_replace, saved_by_name) on public.class_reports to authenticated;

create policy "insert" on public.class_reports for insert to authenticated with check ((select private.is_head()) or campus_id = (select private.staff_campus()));

grant update (campus_id, service_id, class_id, lesson, response, observations, challenges, suggestions, items_to_replace, saved_by_name) on public.class_reports to authenticated;

create policy "update" on public.class_reports for update to authenticated using ((select private.is_head()) or campus_id = (select private.staff_campus())) with check ((select private.is_head()) or campus_id = (select private.staff_campus()));

-- announcements

grant select on public.announcements to authenticated;

create policy "select" on public.announcements for select to authenticated using ((select private.is_head()) or campus_id = (select private.admin_campus()) or (not is_draft and not archived and publish_on <= current_date + 1 and (campus_id = (select private.staff_campus()) or (campus_id is null and (select private.staff_campus()) is not null and private.reaches_my_campus(id)))));

grant insert (campus_id, title, message, image_file_id, audience, block_id, class_id, publish_on, expires_on, pinned, is_draft, archived) on public.announcements to authenticated;

create policy "insert" on public.announcements for insert to authenticated with check ((select private.is_head()) or campus_id = (select private.admin_campus()));

grant update (campus_id, title, message, image_file_id, audience, block_id, class_id, publish_on, expires_on, pinned, is_draft, archived) on public.announcements to authenticated;

create policy "update" on public.announcements for update to authenticated using ((select private.is_head()) or campus_id = (select private.admin_campus())) with check ((select private.is_head()) or campus_id = (select private.admin_campus()));

-- announcement_campuses

grant select on public.announcement_campuses to authenticated;

create policy "select" on public.announcement_campuses for select to authenticated using ((select private.is_head()) or campus_id = (select private.staff_campus()));

grant insert (announcement_id, campus_id) on public.announcement_campuses to authenticated;

create policy "insert" on public.announcement_campuses for insert to authenticated with check ((select private.is_head()));

grant delete on public.announcement_campuses to authenticated;

create policy "delete" on public.announcement_campuses for delete to authenticated using ((select private.is_head()));

-- announcement_reads

grant select on public.announcement_reads to authenticated;

create policy "select" on public.announcement_reads for select to authenticated using (staff_id = (select private.my_staff_id()));

grant insert (announcement_id, staff_id) on public.announcement_reads to authenticated;

create policy "insert" on public.announcement_reads for insert to authenticated with check (staff_id = (select private.my_staff_id()));

-- series

grant select on public.series to authenticated;

create policy "select" on public.series for select to authenticated using ((select private.is_head()) or campus_id = (select private.staff_campus()) or (campus_id is null and (select private.staff_campus()) is not null));

grant insert (campus_id, title, season, theme, description, cover_file_id, start_date, end_date, archived) on public.series to authenticated;

create policy "insert" on public.series for insert to authenticated with check ((select private.is_head()) or campus_id = (select private.admin_campus()));

grant update (campus_id, title, season, theme, description, cover_file_id, start_date, end_date, archived) on public.series to authenticated;

create policy "update" on public.series for update to authenticated using ((select private.is_head()) or campus_id = (select private.admin_campus())) with check ((select private.is_head()) or campus_id = (select private.admin_campus()));

-- lessons

grant select on public.lessons to authenticated;

create policy "select" on public.lessons for select to authenticated using ((select private.is_head()) or campus_id = (select private.staff_campus()) or (campus_id is null and (select private.staff_campus()) is not null));

grant insert (campus_id, series_id, class_id, topic, bible_passage, memory_verse, aim, activity, materials, date, archived) on public.lessons to authenticated;

create policy "insert" on public.lessons for insert to authenticated with check ((select private.is_head()) or campus_id = (select private.admin_campus()));

grant update (campus_id, series_id, class_id, topic, bible_passage, memory_verse, aim, activity, materials, date, archived) on public.lessons to authenticated;

create policy "update" on public.lessons for update to authenticated using ((select private.is_head()) or campus_id = (select private.admin_campus())) with check ((select private.is_head()) or campus_id = (select private.admin_campus()));

-- series_classes

grant select on public.series_classes to authenticated;

create policy "select" on public.series_classes for select to authenticated using (exists (select 1 from public.series as parent where parent.id = series_id));

grant insert (series_id, class_id) on public.series_classes to authenticated;

create policy "insert" on public.series_classes for insert to authenticated with check (exists (select 1 from public.series as parent where parent.id = series_id and ((select private.is_head()) or parent.campus_id = (select private.admin_campus()))));

grant delete on public.series_classes to authenticated;

create policy "delete" on public.series_classes for delete to authenticated using (exists (select 1 from public.series as parent where parent.id = series_id and ((select private.is_head()) or parent.campus_id = (select private.admin_campus()))));

-- lesson_files

grant select on public.lesson_files to authenticated;

create policy "select" on public.lesson_files for select to authenticated using (exists (select 1 from public.lessons as parent where parent.id = lesson_id));

grant insert (lesson_id, file_id) on public.lesson_files to authenticated;

create policy "insert" on public.lesson_files for insert to authenticated with check (exists (select 1 from public.lessons as parent where parent.id = lesson_id and ((select private.is_head()) or parent.campus_id = (select private.admin_campus())) and exists (select 1 from public.stored_files as file where file.id = file_id and file.campus_id is not distinct from parent.campus_id)));

grant delete on public.lesson_files to authenticated;

create policy "delete" on public.lesson_files for delete to authenticated using (exists (select 1 from public.lessons as parent where parent.id = lesson_id and ((select private.is_head()) or parent.campus_id = (select private.admin_campus())) and exists (select 1 from public.stored_files as file where file.id = file_id and file.campus_id is not distinct from parent.campus_id)));

-- campus_lessons

grant select on public.campus_lessons to authenticated;

create policy "select" on public.campus_lessons for select to authenticated using ((select private.is_head()) or campus_id = (select private.staff_campus()));

grant insert (campus_id, lesson_id, date, status, teacher_worker_id) on public.campus_lessons to authenticated;

create policy "insert" on public.campus_lessons for insert to authenticated with check ((select private.is_head()) or campus_id = (select private.admin_campus()));

grant update (campus_id, lesson_id, date, status, teacher_worker_id) on public.campus_lessons to authenticated;

create policy "update" on public.campus_lessons for update to authenticated using ((select private.is_head()) or campus_id = (select private.admin_campus())) with check ((select private.is_head()) or campus_id = (select private.admin_campus()));

grant delete on public.campus_lessons to authenticated;

create policy "delete" on public.campus_lessons for delete to authenticated using ((select private.is_head()) or campus_id = (select private.admin_campus()));

-- service_reports

grant select on public.service_reports to authenticated;

create policy "select" on public.service_reports for select to authenticated using ((select private.is_head()) or campus_id = (select private.admin_campus()) or (campus_id = (select private.staff_campus()) and status = 'submitted'));

grant insert (campus_id, service_id, version, highlights, challenges, needs, remarks, prepared_by_name) on public.service_reports to authenticated;

create policy "insert" on public.service_reports for insert to authenticated with check ((select private.is_head()) or campus_id = (select private.admin_campus()));

grant update (highlights, challenges, needs, remarks, prepared_by_name) on public.service_reports to authenticated;

create policy "update" on public.service_reports for update to authenticated using ((select private.is_head()) or campus_id = (select private.admin_campus())) with check ((select private.is_head()) or campus_id = (select private.admin_campus()));

-- overall_reports

grant select on public.overall_reports to authenticated;

create policy "select" on public.overall_reports for select to authenticated using ((select private.is_head()));

grant insert (from_date, to_date, version, opening_note, highlights, challenges, needs, prepared_by_name) on public.overall_reports to authenticated;

create policy "insert" on public.overall_reports for insert to authenticated with check ((select private.is_head()));

grant update (opening_note, highlights, challenges, needs, prepared_by_name) on public.overall_reports to authenticated;

create policy "update" on public.overall_reports for update to authenticated using ((select private.is_head())) with check ((select private.is_head()));

-- audit_logs

grant select on public.audit_logs to authenticated;

create policy "select" on public.audit_logs for select to authenticated using ((select private.is_head()));

-- No access at all, on purpose: family_pins, child_care_notes, pickup_codes and rate_limits.
-- They are reached only through functions that check the caller, count tries and write to the audit log.

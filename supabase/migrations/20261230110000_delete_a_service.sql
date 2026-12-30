-- Atrium: a leader can delete a service with everything that belongs to it.
-- Run this whole file once, after 20261230100000_pickup_code_for_each_person.sql.
-- It changes one rule. No records are touched.

-- A submitted report still never changes. It can only be deleted by the app's own server, which does so only with its whole service.
drop trigger fixed on public.service_reports;
create trigger fixed before update on public.service_reports for each row when (old.status = 'submitted') execute function private.refuse_change();
create trigger fixed_delete before delete on public.service_reports for each row
  when (old.status = 'submitted' and not private.is_server_change()) execute function private.refuse_change();

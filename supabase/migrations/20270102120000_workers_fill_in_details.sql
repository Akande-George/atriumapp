-- Atrium: workers fill in their own details from a link.
-- Run this whole file once, after the five earlier files, and before the new version of the app goes live.
-- It adds one empty column. No records are changed.

-- When this worker filled in their details. The link works once for each worker, so nobody can replace them afterwards.
alter table public.workers add column details_filled_at timestamptz;

-- Tells the API about the new column.
notify pgrst, 'reload schema';

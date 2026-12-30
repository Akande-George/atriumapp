-- Atrium: a pickup code belongs to the person who signed the children in.
-- Run this whole file once, after the three earlier files, and before the new version of the app goes live.
-- It adds columns and removes one rule. No records are changed.

-- Two people can bring children of the same family, and each gets a code for the children they brought.
alter table public.pickup_codes drop constraint pickup_codes_service_id_family_id_key;

alter table public.pickup_codes
  add column signed_in_by_name text,
  add column signed_in_by_phone text,
  add column signed_in_by_relationship text,
  -- Which phone or screen was shown the code, so only that one can see it again when a reply is lost.
  add column signed_in_device text;

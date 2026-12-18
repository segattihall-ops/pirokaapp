-- Travel mode was broken by the same hand-created-schema problem as
-- migration 060: service_role had no privileges on the tables the trips API
-- uses directly, so GET/POST/DELETE /api/trips failed with "permission
-- denied for table trips" (owner QA, Dec 17 2026). The arrival-alert leg
-- failed one level deeper: the notifications table was granted but its id
-- sequence was not, so notify() died with "permission denied for sequence
-- notifications_id_seq" and the alert was silently dropped.
-- Idempotent.
grant select, insert, update, delete on public.trips to service_role;
grant select, insert, update, delete on public.notifications to service_role;
grant select, insert, update, delete on public.statuses to service_role;
grant usage, select on sequence public.notifications_id_seq to service_role;

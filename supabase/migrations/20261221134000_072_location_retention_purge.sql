-- 072 · Location retention purge (Dec 21, 2026).
--
-- Real 24 hour deletion of stored location rows. Until now the map stopped
-- SHOWING a location point 24 hours after capture (the nearby read in 068
-- filters `l.updated_at > now() - interval '24 hours'`), but the stored row
-- itself stayed in public.locations until the member published a new point,
-- removed it by hand or deleted the account. Maninho approved making the
-- retention literal on Dec 21, 2026: "Apaga de verdade em 24h".
--
-- The clock is locations.updated_at, the same timestamp saveLocation stamps
-- at capture time and the presence heartbeat deliberately never advances
-- (see app/api/me/location/route.ts). The delete predicate below is the
-- exact complement of the 068 read filter, so a row is deleted at the same
-- moment it stops being showable. No location history is kept anywhere;
-- this removes the one current row per member once it ages out.
--
-- Mechanism: pg_cron inside the database. The original schema sketch in
-- lib/db/migrations/001_schema.sql specified this exact delete as a pg_cron
-- job, pg_cron 1.6.4 is installed in production and already runs the
-- piroka-waitlist-sequence-daily job, and a database side sweep keeps the
-- 24 hour promise even while the app is redeploying or down. The purge is
-- wrapped in purge_expired_locations() so the scheduled job, a manual run
-- and any future caller all execute the identical statement.

create or replace function public.purge_expired_locations()
returns integer
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  deleted_count integer;
begin
  delete from public.locations
  where updated_at <= now() - interval '24 hours';
  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$$;

-- The sweep runs as the cron owner (postgres). Nobody else needs to call
-- this directly: reads and writes of locations stay service role only.
revoke all on function public.purge_expired_locations() from public;
revoke all on function public.purge_expired_locations() from anon, authenticated;
grant execute on function public.purge_expired_locations() to service_role;

-- The purge scans by updated_at; the only pre-existing index is the gist
-- index on public_geo.
create index if not exists idx_locations_updated_at
  on public.locations (updated_at);

-- Every 10 minutes. Idempotent: reapplying replaces the schedule instead of
-- stacking a second job under the same name.
do $$
begin
  if exists (select 1 from cron.job where jobname = 'piroka-location-retention-purge') then
    perform cron.unschedule('piroka-location-retention-purge');
  end if;
  perform cron.schedule(
    'piroka-location-retention-purge',
    '*/10 * * * *',
    'select public.purge_expired_locations();'
  );
end;
$$;

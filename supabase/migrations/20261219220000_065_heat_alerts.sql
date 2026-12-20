-- 065 · Heat alerts (Dec 19, 2026).
--
-- A registered member fires a heat alert when they are ready right now. For
-- 15 minutes their map pin turns red and pulses and a red banner shows at the
-- top of the map and Nearby for everyone in the area. The limits live in
-- lib/heat-alert.ts and are enforced again in app/api/heat-alerts/route.ts:
-- one active alert per member, a 4 hour cooldown after an alert ends, and a
-- cap of 3 alerts in any rolling 24 hours. The alert carries no text of its
-- own; the banner shows only what the profile already shows.
--
-- heat_alert_reports holds one row per member who reported an alert. At 3
-- distinct reporters the alert is hidden for moderation review (hidden_at is
-- set by the report route); the same filing also lands in public.reports, the
-- existing moderation queue. Both tables are written and read through the
-- service role only, the same posture as open_chat_messages in 064: row level
-- security on, no policies.

create table if not exists public.heat_alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  city text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  cancelled_at timestamptz,
  hidden_at timestamptz,
  report_count integer not null default 0
);
create index if not exists idx_heat_alerts_user_created
  on public.heat_alerts (user_id, created_at desc);
create index if not exists idx_heat_alerts_active
  on public.heat_alerts (expires_at) where cancelled_at is null and hidden_at is null;

create table if not exists public.heat_alert_reports (
  alert_id uuid not null references public.heat_alerts(id) on delete cascade,
  reporter_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (alert_id, reporter_id)
);

alter table public.heat_alerts enable row level security;
alter table public.heat_alert_reports enable row level security;

grant select, insert, update, delete on public.heat_alerts to service_role;
grant select, insert, update, delete on public.heat_alert_reports to service_role;

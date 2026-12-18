-- 063: service_role grant sweep (closes the hand-created-table defect class)
--
-- Root cause: tables created by hand in the SQL editor, outside the migration
-- chain, never received the standard Supabase grants. service_role, which the
-- whole server layer uses through PostgREST, held only REFERENCES, TRIGGER and
-- TRUNCATE on them, so server writes failed with 42501 permission denied.
-- This already broke photo saves (fixed for public.photos only), Face ID
-- passkeys (migration 060) and travel trips (migration 061). Measured before
-- this pass: 98 of 111 public tables gave service_role no SELECT at all, and
-- 13 of 14 public sequences gave it no USAGE.
--
-- This migration grants SELECT, INSERT, UPDATE, DELETE on every public table
-- to service_role, and USAGE, SELECT on every public sequence. One exclusion:
-- public.spatial_ref_sys, a PostGIS system table owned by supabase_admin that
-- already carries full privileges; system-managed objects are not touched.
-- Grants change nothing for the anon or authenticated roles, and RLS is
-- untouched (service_role bypasses RLS by design, as the app server key).
--
-- The two ALTER DEFAULT PRIVILEGES statements at the end make the fix stick:
-- tables and sequences created later by the postgres role (the SQL editor
-- role) receive the same grants automatically, so the class cannot reopen
-- the next time a table is created by hand.

grant select, insert, update, delete on public.access_roles to service_role;
grant select, insert, update, delete on public.activity_log to service_role;
grant select, insert, update, delete on public.activity_snapshots to service_role;
grant select, insert, update, delete on public.album_grants to service_role;
grant select, insert, update, delete on public.album_requests to service_role;
grant select, insert, update, delete on public.ambassadors to service_role;
grant select, insert, update, delete on public.analytics_events to service_role;
grant select, insert, update, delete on public.announcements to service_role;
grant select, insert, update, delete on public.appeals to service_role;
grant select, insert, update, delete on public.area_heatmaps to service_role;
grant select, insert, update, delete on public.area_messages to service_role;
grant select, insert, update, delete on public.audit_log to service_role;
grant select, insert, update, delete on public.automations to service_role;
grant select, insert, update, delete on public.blocks to service_role;
grant select, insert, update, delete on public.chats to service_role;
grant select, insert, update, delete on public.checkins to service_role;
grant select, insert, update, delete on public.compliance_items to service_role;
grant select, insert, update, delete on public.control_planes to service_role;
grant select, insert, update, delete on public.conversations to service_role;
grant select, insert, update, delete on public.decisions to service_role;
grant select, insert, update, delete on public.desperate_alerts to service_role;
grant select, insert, update, delete on public.didit_webhook_events to service_role;
grant select, insert, update, delete on public.dm_messages to service_role;
grant select, insert, update, delete on public.documents to service_role;
grant select, insert, update, delete on public.email_campaigns to service_role;
grant select, insert, update, delete on public.email_log to service_role;
grant select, insert, update, delete on public.email_otps to service_role;
grant select, insert, update, delete on public.error_events to service_role;
grant select, insert, update, delete on public.event_attendees to service_role;
grant select, insert, update, delete on public.events to service_role;
grant select, insert, update, delete on public.executive_authority to service_role;
grant select, insert, update, delete on public.favorites to service_role;
grant select, insert, update, delete on public.feature_flags to service_role;
grant select, insert, update, delete on public.features to service_role;
grant select, insert, update, delete on public.feedback to service_role;
grant select, insert, update, delete on public.gate_evidence to service_role;
grant select, insert, update, delete on public.gate_requirements to service_role;
grant select, insert, update, delete on public.group_members to service_role;
grant select, insert, update, delete on public.group_messages to service_role;
grant select, insert, update, delete on public.groups to service_role;
grant select, insert, update, delete on public.health_cards to service_role;
grant select, insert, update, delete on public.health_shares to service_role;
grant select, insert, update, delete on public.incidents to service_role;
grant select, insert, update, delete on public.interests to service_role;
grant select, insert, update, delete on public.kpi_history to service_role;
grant select, insert, update, delete on public.kpis to service_role;
grant select, insert, update, delete on public.leaderboard_snapshots to service_role;
grant select, insert, update, delete on public.legacy_changelog to service_role;
grant select, insert, update, delete on public.locations to service_role;
grant select, insert, update, delete on public.match_scores to service_role;
grant select, insert, update, delete on public.meet_proposals to service_role;
grant select, insert, update, delete on public.meets to service_role;
grant select, insert, update, delete on public.messages to service_role;
grant select, insert, update, delete on public.milestone_gates to service_role;
grant select, insert, update, delete on public.mod_actions to service_role;
grant select, insert, update, delete on public.notifications to service_role;
grant select, insert, update, delete on public.partner_claims to service_role;
grant select, insert, update, delete on public.partner_members to service_role;
grant select, insert, update, delete on public.partner_metrics to service_role;
grant select, insert, update, delete on public.passkeys to service_role;
grant select, insert, update, delete on public.payments to service_role;
grant select, insert, update, delete on public.photos to service_role;
grant select, insert, update, delete on public.place_no_shows to service_role;
grant select, insert, update, delete on public.place_pop_votes to service_role;
grant select, insert, update, delete on public.place_votes to service_role;
grant select, insert, update, delete on public.places to service_role;
grant select, insert, update, delete on public.profile_views to service_role;
grant select, insert, update, delete on public.promo_codes to service_role;
grant select, insert, update, delete on public.promo_redemptions to service_role;
grant select, insert, update, delete on public.push_subscriptions to service_role;
grant select, insert, update, delete on public.qr_scans to service_role;
grant select, insert, update, delete on public.rate_limits to service_role;
grant select, insert, update, delete on public.referral_codes to service_role;
grant select, insert, update, delete on public.referral_signups to service_role;
grant select, insert, update, delete on public.reports to service_role;
grant select, insert, update, delete on public.risk_regions to service_role;
grant select, insert, update, delete on public.risks to service_role;
grant select, insert, update, delete on public.room_messages to service_role;
grant select, insert, update, delete on public.rsvps to service_role;
grant select, insert, update, delete on public.saved_filters to service_role;
grant select, insert, update, delete on public.saved_trips to service_role;
grant select, insert, update, delete on public.signal_identities to service_role;
grant select, insert, update, delete on public.signal_one_time_prekeys to service_role;
grant select, insert, update, delete on public.source_documents to service_role;
grant select, insert, update, delete on public.statuses to service_role;
grant select, insert, update, delete on public.support_tickets to service_role;
grant select, insert, update, delete on public.task_approvals to service_role;
grant select, insert, update, delete on public.task_dependencies to service_role;
grant select, insert, update, delete on public.task_evidence to service_role;
grant select, insert, update, delete on public.tasks to service_role;
grant select, insert, update, delete on public.taste_events to service_role;
grant select, insert, update, delete on public.taste_flags to service_role;
grant select, insert, update, delete on public.taste_vectors to service_role;
grant select, insert, update, delete on public.testing_sites to service_role;
grant select, insert, update, delete on public.travel_mode to service_role;
grant select, insert, update, delete on public.trips to service_role;
grant select, insert, update, delete on public.trust_signals to service_role;
grant select, insert, update, delete on public.user_profiles to service_role;
grant select, insert, update, delete on public.user_stats to service_role;
grant select, insert, update, delete on public.user_xp to service_role;
grant select, insert, update, delete on public.users to service_role;
grant select, insert, update, delete on public.vendors to service_role;
grant select, insert, update, delete on public.verifications to service_role;
grant select, insert, update, delete on public.waitlist to service_role;
grant select, insert, update, delete on public.waitlist_email_log to service_role;
grant select, insert, update, delete on public.waitlist_position_log to service_role;
grant select, insert, update, delete on public.waitlist_snapshot_20261214 to service_role;
grant select, insert, update, delete on public.waitlist_staging to service_role;
grant select, insert, update, delete on public.waitlist_staging_snapshot_20261214 to service_role;
grant select, insert, update, delete on public.webauthn_challenges to service_role;

grant usage, select on sequence public.activity_log_id_seq to service_role;
grant usage, select on sequence public.analytics_events_id_seq to service_role;
grant usage, select on sequence public.area_messages_id_seq to service_role;
grant usage, select on sequence public.audit_log_id_seq to service_role;
grant usage, select on sequence public.dm_messages_id_seq to service_role;
grant usage, select on sequence public.email_log_id_seq to service_role;
grant usage, select on sequence public.error_events_id_seq to service_role;
grant usage, select on sequence public.notifications_id_seq to service_role;
grant usage, select on sequence public.partner_metrics_id_seq to service_role;
grant usage, select on sequence public.place_no_shows_id_seq to service_role;
grant usage, select on sequence public.promo_redemptions_id_seq to service_role;
grant usage, select on sequence public.receipt_seq to service_role;
grant usage, select on sequence public.room_messages_id_seq to service_role;
grant usage, select on sequence public.taste_events_id_seq to service_role;

alter default privileges for role postgres in schema public
  grant select, insert, update, delete on tables to service_role;

alter default privileges for role postgres in schema public
  grant usage, select on sequences to service_role;

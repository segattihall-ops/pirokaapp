-- 070: photo moderation (launch mission, Wave 2).
-- Photos stay live by default on upload: the published promise is reactive
-- review, not pre-moderation. Moderation can remove a photo after the fact;
-- removal is recorded on the row (who, when, why) and the stored objects are
-- deleted by the admin route at removal time, so a removed photo cannot be
-- served again and cannot be restored from the product.
alter table public.photos add column if not exists mod_status text not null default 'live';
alter table public.photos add column if not exists mod_removed_at timestamptz;
alter table public.photos add column if not exists mod_removed_by uuid;
alter table public.photos add column if not exists mod_reason text;

alter table public.photos drop constraint if exists photos_mod_status_valid;
alter table public.photos add constraint photos_mod_status_valid
  check (mod_status in ('live', 'removed'));

-- The admin queue reads newest first, reported and held members pinned in the
-- route; this index serves the status filter plus the created_at ordering.
create index if not exists photos_mod_queue_idx
  on public.photos (mod_status, created_at desc);

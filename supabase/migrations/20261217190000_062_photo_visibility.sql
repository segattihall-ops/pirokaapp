-- 062: photo visibility rule (Sniffies pattern).
-- Every profile can designate one PUBLIC photo: non-explicit, and the photo the
-- map pins, icons and thumbnails show. Photos marked EXPLICIT are visible in
-- full only to the owner and to registered, age-verified members; everyone
-- else only ever receives the blur variant's signed URL, decided server-side.
alter table public.photos add column if not exists is_explicit boolean not null default false;
alter table public.photos add column if not exists is_public boolean not null default false;

-- At most one public photo per member.
create unique index if not exists photos_one_public_per_user
  on public.photos (user_id) where is_public;

-- A photo can never be both explicit and public.
alter table public.photos drop constraint if exists photos_not_explicit_and_public;
alter table public.photos add constraint photos_not_explicit_and_public
  check (not (is_explicit and is_public));

-- Backfill: each member's lowest-slot photo becomes their public photo, so
-- every existing profile keeps a working pin on day one. Existing photos are
-- unmarked, therefore non-explicit.
update public.photos p
set is_public = true
where p.id in (
  select distinct on (user_id) id
  from public.photos
  order by user_id, slot asc
);

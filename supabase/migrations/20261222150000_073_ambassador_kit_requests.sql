-- 073: ambassador kit requests. One consolidated ambassador form (Dec 22, 2026): an ambassador
-- requests the official tee with name, size and mailing address. The team ships by hand;
-- nothing is ordered or shipped automatically. Service-role only (all access through the
-- server APIs), same pattern as ambassadors (042).
create table if not exists ambassador_kit_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  full_name text not null,
  size text not null check (size in ('S', 'M', 'L', 'XL', 'XXL')),
  street text not null,
  city text not null,
  state text not null,
  postal_code text not null,
  country text not null,
  phone text,                       -- optional, for the carrier if needed
  status text not null default 'requested' check (status in ('requested', 'shipped', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  shipped_at timestamptz
);
-- One live request per ambassador: it stays editable by the ambassador until it ships.
create unique index if not exists ambassador_kit_requests_user_active_idx
  on ambassador_kit_requests (user_id) where status = 'requested';
alter table ambassador_kit_requests enable row level security;

comment on table ambassador_kit_requests is
  'Ambassador tee (kit) requests from the consolidated ambassador form (073). One active request per ambassador, editable until shipped.';

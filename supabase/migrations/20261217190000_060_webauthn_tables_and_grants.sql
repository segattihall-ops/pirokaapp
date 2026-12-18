-- Passkeys (Face ID / Touch ID sign-in): the passkeys and webauthn_challenges
-- tables were originally created by hand in the SQL editor, which left
-- service_role without SELECT/INSERT/UPDATE/DELETE on them. Every passkey
-- registration then failed in saveChallenge with "permission denied for table
-- webauthn_challenges" and the API returned 500 "Something went wrong"
-- (owner report, Dec 17 2026). This migration records the real schema and
-- grants so a fresh environment works. Idempotent.
create table if not exists public.passkeys (
  id text primary key,
  user_id uuid not null references public.users(id) on delete cascade,
  public_key text not null,
  counter bigint not null default 0,
  transports text[] not null default '{}',
  device_type text,
  backed_up boolean not null default false,
  label text,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);

create table if not exists public.webauthn_challenges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid,
  kind text not null,
  challenge text not null,
  expires_at timestamptz not null default (now() + interval '5 minutes'),
  created_at timestamptz not null default now()
);

alter table public.passkeys enable row level security;
alter table public.webauthn_challenges enable row level security;

-- All access is server-side through the service role (lib/auth/passkeys.ts).
grant select, insert, update, delete on public.passkeys to service_role;
grant select, insert, update, delete on public.webauthn_challenges to service_role;

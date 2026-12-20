-- 066 · users.auth_provider must accept every provider the app can produce.
--
-- Facebook sign-in shipped on Dec 17, 2026 and lib/auth/types.ts has carried
-- 'facebook' in AuthProvider ever since, but users_auth_provider_check still
-- only allows ('google', 'apple', 'email', 'anonymous') — in the base schema
-- and in production. Every ensureUserRow upsert for a Facebook account dies on
-- the check (23514); ensureUserRow logs and swallows it, no public.users row is
-- ever created for that account, and each FK-bearing write it makes (statuses,
-- signal_identities, locations, photos, group membership, …) fails with a 500.
-- It is one concrete instance of the bare-account 500 defect recorded on
-- Dec 17, 2026. Widen the check to the full provider set.

alter table public.users drop constraint if exists users_auth_provider_check;

alter table public.users
  add constraint users_auth_provider_check
  check (auth_provider in ('google', 'apple', 'facebook', 'email', 'anonymous'));

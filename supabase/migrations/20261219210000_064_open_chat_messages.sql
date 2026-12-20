-- 064 · Open city chat rooms (Dec 19, 2026).
--
-- One open room per launch city. The room is public to read for every
-- consented session, anonymous visitors included, and only registered members
-- may post. That split lives in the middleware tiers and in
-- app/api/open-chat/route.ts; this table is only the store. Text only, no
-- photos or attachments, and the body cap matches the check the API applies.
-- The API reads and writes through the service role, like every other table
-- in the app, so the table is locked to it alone (row level security on, no
-- policies), the same posture places set for room_messages in 040.

create table if not exists public.open_chat_messages (
  id uuid primary key default gen_random_uuid(),
  city text not null,
  user_id uuid not null references public.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists idx_open_chat_messages_city_created
  on public.open_chat_messages (city, created_at desc);

alter table public.open_chat_messages enable row level security;

grant select, insert, update, delete on public.open_chat_messages to service_role;

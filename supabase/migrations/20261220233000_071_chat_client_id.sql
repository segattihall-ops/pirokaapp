-- 071: chat send idempotency (QA matrix scenario 12, Dec 20, 2026).
-- A send retried after a dropped response inserted a second copy of the
-- message, because the send route took no client generated id and dm_messages
-- had no unique key beyond its primary key. The client now generates one id
-- per composed message and reuses it on a retry; the route stores it here and
-- answers a retry with the original row instead of inserting a second one.
-- Rows that carry no client id (every send from before this change, and any
-- client that does not send one) are untouched: the partial index only covers
-- rows that carry an id, and their behaviour is exactly as before.
alter table public.dm_messages add column if not exists client_id text;

create unique index if not exists dm_messages_client_id_unique
  on public.dm_messages (conversation_id, sender_id, client_id)
  where client_id is not null;

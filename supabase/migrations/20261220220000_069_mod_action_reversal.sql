-- 069: moderation reversal bookkeeping.
-- A reversed mod action (an admin restore, or a granted appeal) is a fact on
-- the action itself, so the ladder can tell a live sanction from an overturned
-- one and a second reversal can be refused instead of silently reapplied.
alter table public.mod_actions add column if not exists reversed_at timestamptz;
alter table public.mod_actions add column if not exists reversed_by uuid;

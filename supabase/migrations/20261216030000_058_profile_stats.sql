-- Profile stats depth + the data behind the age range filter.
--
-- All fields are optional and member-provided, following the existing self-described profile
-- pattern (gender, orientation, communities...). `birth_date` is stored server-side only:
-- no API returns it; the nearby API derives integer age from it, exactly like Sniffies shows
-- an age but never a birth date. Didit verification stores only pass/fail by design
-- (lib/age/didit.ts), so the birth date is member-provided profile data, never a claim
-- about the verification record.

alter table public.users add column if not exists height_cm smallint;
alter table public.users add column if not exists weight_kg smallint;
alter table public.users add column if not exists endowment text;
alter table public.users add column if not exists cut_status text;
alter table public.users add column if not exists practices text[] not null default '{}';
alter table public.users add column if not exists comfort_levels text[] not null default '{}';
alter table public.users add column if not exists kinks text[] not null default '{}';
alter table public.users add column if not exists into_interests text[] not null default '{}';
alter table public.users add column if not exists visiting_from text;
alter table public.users add column if not exists birth_date date;

alter table public.users drop constraint if exists users_height_cm_range;
alter table public.users add constraint users_height_cm_range
  check (height_cm is null or height_cm between 120 and 230);
alter table public.users drop constraint if exists users_weight_kg_range;
alter table public.users add constraint users_weight_kg_range
  check (weight_kg is null or weight_kg between 35 and 300);
alter table public.users drop constraint if exists users_birth_date_adult;
alter table public.users add constraint users_birth_date_adult
  check (birth_date is null or birth_date <= (current_date - interval '18 years')::date);

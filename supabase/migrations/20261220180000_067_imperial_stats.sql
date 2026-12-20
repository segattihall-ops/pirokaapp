-- Imperial profile stats (Dec 20, 2026, the owner's order during his phone retest).
--
-- Height, weight and endowment become imperial only, in storage as much as in the UI.
-- The old metric columns from 058 are converted into new canonical imperial columns and then
-- dropped, so no code path can ever read a centimetre or kilogram value again:
--   height_in    smallint  total inches (71 means 5'11")
--   weight_lb    smallint  pounds
--   endowment_in numeric(4,1)  endowment length in inches, one decimal
--
-- The old endowment value was a chip word (Average, Thick, Large, XL). Those words mix shape
-- and size and carry no truthful inch value, so they are cleared to null rather than mapped to
-- invented numbers. Members simply set their size in inches the next time they edit.
-- Deploy note: apply this migration in the same window as the app code that reads the new
-- columns (the profile and nearby routes answer schema_pending while the columns are absent).

alter table public.users add column if not exists height_in smallint;
alter table public.users add column if not exists weight_lb smallint;
alter table public.users add column if not exists endowment_in numeric(4,1);

update public.users set height_in = round(height_cm / 2.54)::smallint where height_cm is not null;
update public.users set weight_lb = round(weight_kg * 2.20462)::smallint where weight_kg is not null;

alter table public.users drop constraint if exists users_height_cm_range;
alter table public.users drop constraint if exists users_weight_kg_range;
alter table public.users drop column if exists height_cm;
alter table public.users drop column if exists weight_kg;
alter table public.users drop column if exists endowment;

alter table public.users drop constraint if exists users_height_in_range;
alter table public.users add constraint users_height_in_range
  check (height_in is null or height_in between 47 and 91);
alter table public.users drop constraint if exists users_weight_lb_range;
alter table public.users add constraint users_weight_lb_range
  check (weight_lb is null or weight_lb between 77 and 661);
alter table public.users drop constraint if exists users_endowment_in_range;
alter table public.users add constraint users_endowment_in_range
  check (endowment_in is null or endowment_in between 2 and 15);

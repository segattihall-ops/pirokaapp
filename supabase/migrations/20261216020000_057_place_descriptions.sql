-- Place descriptions: the written layer members add to a place (what it is, what to know).
-- Member-submitted at creation or later by the place's creator; moderated through the
-- existing report flow (reports against the creator carry the place id as evidence).

alter table public.places add column if not exists description text;

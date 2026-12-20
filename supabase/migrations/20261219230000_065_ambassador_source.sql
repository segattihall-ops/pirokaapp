-- 065: ambassadors.source. Founding ambassadors are associated automatically when a registered
-- account's email matches a founding waitlist row (owner rule, Dec 19, 2026). Those rows carry
-- source 'waitlist' and the waitlist row's city. Rows created by the in-app application form
-- carry source 'application', so the two populations stay distinguishable.
alter table ambassadors add column if not exists source text not null default 'application';

comment on column ambassadors.source is
  'How this row came to be: application (in-app form) or waitlist (founding email match).';

-- 059: uploader certification for profile photos.
-- Every profile photo upload now passes a certification gate: the uploader
-- certifies, under penalty of perjury, that everyone depicted was 18 or older
-- when the photo was created, consented to being depicted, and consents to the
-- upload to piroka. certified_at records when the certification was given for
-- the photo currently in the slot; certification_version records which wording
-- was shown. Rows uploaded before this gate keep null.
alter table public.photos add column if not exists certified_at timestamptz;
alter table public.photos add column if not exists certification_version text;

/**
 * Uploader certification for profile photos, shown at the certify step of every
 * photo upload (Edit profile and onboarding). The wording is πroka's own and
 * covers three facts about everyone depicted: they were 18 or older when the
 * photo was created, they consented to being photographed, and they consent to
 * the photo being uploaded to πroka.
 *
 * The upload route requires the matching version string with every upload and
 * stores it, with the timestamp, on the photos row (migration 059). Bump the
 * version whenever the wording changes so old certifications stay attributable.
 */
export const PHOTO_CERTIFICATION_VERSION = 'photo-cert-v1-2026-12-17';

export const PHOTO_CERTIFICATION_HEADING = 'Certify your photo';

export const PHOTO_CERTIFICATION_INTRO = 'I certify, under penalty of perjury, that:';

export const PHOTO_CERTIFICATION_POINTS = [
  'Everyone in this photo was at least 18 years old when the photo was taken.',
  'Everyone in this photo consented to being photographed.',
  'Everyone in this photo consents to it being uploaded to πroka.',
] as const;

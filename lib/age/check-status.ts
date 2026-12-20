/**
 * The member-facing read of users.age_check_status (QA matrix scenario 4
 * gap, Dec 20, 2026). The Didit webhook writes the label through
 * ageCheckLabel (lib/age/didit.ts), but no surface read it, so a declined
 * member silently landed back at the verify step with no word about what
 * happened. The entry verify step now reads the label through
 * GET /api/age/status and shows a clear declined state with the retry.
 *
 * Only the declined label is surfaced. The label is the whole of what Didit
 * told the member; no reason codes exist behind it, and none are invented
 * here. Anything else (no row yet, in progress, approved, expired) shows
 * nothing extra, exactly as before.
 */
export const AGE_CHECK_DECLINED = 'declined';

export function isDeclinedAgeCheck(status: string | null | undefined): boolean {
  return status === AGE_CHECK_DECLINED;
}

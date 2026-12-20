/**
 * Ambassador activation gate (Ambassador Terms & Rules, Section 2): an ambassador activates
 * only after completing ID verification (Didit). The canonical fact is users.age_verified,
 * written by the Didit flow. Decline and remove are never gated.
 */
export const ID_VERIFICATION_REQUIRED_ERROR =
  'ID verification required. This applicant has not completed ID verification (Didit), so ambassador activation is not allowed.';

/** Returns the refusal message when a status change must be blocked, or null when it may proceed. */
export function activationBlock(status: string, ageVerified: boolean): string | null {
  if (status !== 'active') return null;
  return ageVerified ? null : ID_VERIFICATION_REQUIRED_ERROR;
}

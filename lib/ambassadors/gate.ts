/**
 * Ambassador activation gate (Ambassador Terms & Rules, Section 2): an ambassador activates
 * only after completing ID verification (Didit). The canonical fact is users.id_verified
 * (077), written by the Didit flow — never age_verified, which since Dec 30, 2026 is only
 * the member's own 18+ confirmation at signup. Decline and remove are never gated.
 */
export const ID_VERIFICATION_REQUIRED_ERROR =
  'ID verification required. This applicant has not completed ID verification (Didit), so ambassador activation is not allowed.';

/** Returns the refusal message when a status change must be blocked, or null when it may proceed. */
export function activationBlock(status: string, idVerified: boolean): string | null {
  if (status !== 'active') return null;
  return idVerified ? null : ID_VERIFICATION_REQUIRED_ERROR;
}

/**
 * The "Only verified humans can message me" safety preference (access matrix
 * item 57, approved Dec 17, 2026). The preference lives on the member's
 * profile as safety_prefs.verifiedOnly, set from onboarding and from Edit
 * Profile, whose hint words the discovery face of the same promise:
 * "Hide profiles that are not verified".
 *
 * Security audit F1 (Dec 20, 2026) found the preference was stored, persisted
 * and shown, but enforced nowhere: an unverified registered member opened a
 * conversation with a verified member who had it on. The decision rule lives
 * here, pure, so the chat start route, the message send route and the nearby
 * discovery read all apply the exact same rule.
 *
 * The verified state is the Didit overlay state, users.id_verified (077,
 * mirrored from the auth gate of record by syncUserIdVerified,
 * lib/age/didit.ts) — never age_verified, which since Dec 30, 2026 is only
 * the member's own 18+ confirmation at signup.
 * Anything that is not exactly true — false, null, a missing row — counts as
 * not verified. Anonymous sessions are never ID verified, so a member with
 * the preference on refuses anonymous senders too, by the same rule.
 */
export const VERIFIED_ONLY_MESSAGE_ERROR =
  'This member only accepts messages from ID verified members';

export type SafetyPrefsLike = { verifiedOnly?: unknown } | null | undefined;

/** True when the stored safety preferences carry the verifiedOnly opt-in. */
export function verifiedOnlyEnabled(prefs: SafetyPrefsLike): boolean {
  return !!prefs && typeof prefs === 'object' && prefs.verifiedOnly === true;
}

/**
 * True when a recipient who opted into verified-only contact must refuse this
 * sender: the preference is on and the sender is not ID verified.
 */
export function verifiedOnlyRefuses(
  recipientPrefs: SafetyPrefsLike,
  senderAgeVerified: boolean | null | undefined,
): boolean {
  return verifiedOnlyEnabled(recipientPrefs) && senderAgeVerified !== true;
}

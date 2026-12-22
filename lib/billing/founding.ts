/**
 * Founding courtesy (owner decision, Dec 20, 2026; automated Dec 22, 2026). Founding waitlist
 * members keep 2 months free, then pay the same single price as everyone. The courtesy is
 * AUTOMATIC: it comes from the founding list itself (the waitlist the member signed up on),
 * never from a promo code the member has to type. This module is the pure decision; the
 * database work lives in ensureFoundingComp (lib/billing/server.ts).
 */

export const FOUNDING_FREE_MONTHS = 2;

/** How a member can be on the founding list. Mirrors the founding ambassador rule (Dec 19, 2026). */
export type FoundingSignals = {
  /** The account email matches a row in public.waitlist. */
  emailMatchesWaitlist: boolean;
  /** The member's founding ambassador row source, when one exists ('waitlist' for founders). */
  ambassadorSource: string | null;
};

export function isFoundingMember(signals: FoundingSignals): boolean {
  return signals.emailMatchesWaitlist || signals.ambassadorSource === 'waitlist';
}

export type FoundingCompDecision = { grant: boolean; months: number };

/**
 * Grant exactly once: a founder who was never granted gets the courtesy; a founder already
 * granted (the founding_benefits row exists) never gets it twice, and a non-founder gets none.
 */
export function foundingCompDecision(input: {
  signals: FoundingSignals;
  alreadyGranted: boolean;
}): FoundingCompDecision {
  if (!isFoundingMember(input.signals)) return { grant: false, months: 0 };
  if (input.alreadyGranted) return { grant: false, months: 0 };
  return { grant: true, months: FOUNDING_FREE_MONTHS };
}

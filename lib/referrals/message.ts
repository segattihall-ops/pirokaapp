/**
 * The ready made invite message a member can copy and send anywhere. It carries the
 * founding offer (2 months free, no card, then the single price for everyone) and the member's
 * own link. Copy rule for this product surface: complete sentences, commas and periods
 * only, no hyphen or dash punctuation.
 */
export function referralMessage(url: string): string {
  return (
    'Join me on πroka, a new social discovery app that is private by default, with verified ' +
    'profiles and a map that shows who is ready near you. Founding members get 2 months ' +
    `free, no card needed, then the single price for everyone. Join through my link: ${url}`
  );
}

export type WaitlistReferralRow = { email: string | null; referred_by: string | null };

/**
 * Confirmed founding list referrals for one member: waitlist rows that arrived through
 * the member's own referral code. Deduplicated by email address, matched without case
 * sensitivity, and the member's own signup never counts toward their own milestone.
 */
export function countConfirmedWaitlistReferrals(
  rows: WaitlistReferralRow[],
  code: string,
  ownEmail: string | null,
): number {
  const wanted = (code ?? '').trim().toUpperCase();
  if (!wanted) return 0;
  const self = (ownEmail ?? '').trim().toLowerCase();
  const seen = new Set<string>();
  for (const row of rows) {
    if ((row.referred_by ?? '').trim().toUpperCase() !== wanted) continue;
    const email = (row.email ?? '').trim().toLowerCase();
    if (!email || email === self) continue;
    seen.add(email);
  }
  return seen.size;
}

/** The gift card milestone from the Ambassador Terms: confirmed referrals needed. */
export const GIFT_CARD_MILESTONE = 10;

/**
 * The ready made city opening share text for WhatsApp and X: short, human, and
 * built on the two frustrations members name on the other apps, fakes and ads.
 * It carries the sender's own referral link and the city goal. Same copy rule as
 * the invite message above: complete sentences, commas and periods only, no
 * hyphen or dash punctuation.
 */
export function cityShareMessage(url: string, cityName: string): string {
  return (
    'Tired of the fakes and the endless ads on the other apps? I am on πroka now. ' +
    'Every profile is ID verified, nobody can fake it, and there are no ads at all. ' +
    `${cityName} opens at 300 verified profiles and every new signup brings the opening closer. ` +
    `Join with my link: ${url}`
  );
}

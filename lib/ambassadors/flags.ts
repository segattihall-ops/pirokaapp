/**
 * Ambassador tag rule (owner order, Dec 20, 2026): the public AMBASSADOR tag is an honour
 * reserved for ACTIVE ambassadors, the state reached after Didit ID verification and team
 * confirmation (Ambassador Terms, Section 2). A founding member whose row is still 'open'
 * carries the founding state on their own Me card only; the public tag appears nowhere
 * until the row is 'active'. Declined and removed rows never carry it.
 *
 * This module is the one place the rule lives: every surface (profile sheet, Nearby
 * cards, the open city chat) reads the flag the server derives here, never a client guess.
 */
export type AmbassadorStatusRow = { user_id: string; status: string };

/** The set of member ids whose ambassador row is 'active'. Any other status, and any
 *  member with no row at all, is absent from the set, so the tag stays off. */
export function activeAmbassadorIds(rows: readonly AmbassadorStatusRow[]): Set<string> {
  const out = new Set<string>();
  for (const r of rows) {
    if (r.status === 'active') out.add(r.user_id);
  }
  return out;
}

/** True only when the member's id is in the active set derived by {@link activeAmbassadorIds}. */
export function isAmbassadorFlag(active: ReadonlySet<string>, userId: string): boolean {
  return active.has(userId);
}

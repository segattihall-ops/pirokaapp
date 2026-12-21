/**
 * Photo reorder planning (Edit Profile parity pass, Dec 21, 2026).
 *
 * The editor sends the full new order as the list of current slots in their new
 * positions: order[i] is the slot whose photo should end up at position i.
 * This pure helper validates that the request is a true permutation of the
 * member's current slots and returns the old slot to new slot mapping the
 * route then applies. Kept pure so the permutation rules are unit tested
 * without a database.
 */
export type ReorderPlan =
  | { ok: true; targets: Map<number, number>; moved: number[] }
  | { ok: false; error: string };

export function planReorder(currentSlots: number[], order: unknown): ReorderPlan {
  if (!Array.isArray(order) || order.length !== currentSlots.length) {
    return { ok: false, error: 'order must list every current photo slot exactly once' };
  }
  const current = new Set(currentSlots);
  const seen = new Set<number>();
  for (const s of order) {
    if (typeof s !== 'number' || !Number.isInteger(s) || s < 0 || s > 5) {
      return { ok: false, error: 'order entries must be photo slots 0-5' };
    }
    if (!current.has(s)) return { ok: false, error: 'order names a slot with no photo' };
    if (seen.has(s)) return { ok: false, error: 'order repeats a slot' };
    seen.add(s);
  }
  const targets = new Map<number, number>();
  const moved: number[] = [];
  order.forEach((slot, newSlot) => {
    targets.set(slot, newSlot);
    if (slot !== newSlot) moved.push(slot);
  });
  return { ok: true, targets, moved };
}

/**
 * Heat alert rules, shared by the API route, the nearby payload and the map
 * client (owner order, Dec 19, 2026). A registered member fires one when they
 * are ready right now: for 15 minutes their pin turns red and pulses and a
 * red banner shows for everyone in the area. The numbers are Bruno's anti
 * abuse design, presented to the owner the night he ordered the feature:
 * scarce on purpose, so red still means something.
 */
export const HEAT_MINUTES = 15;
export const HEAT_COOLDOWN_H = 4;
export const HEAT_DAILY_CAP = 3;
export const HEAT_WINDOW_H = 24;
export const HEAT_REPORTS_TO_HIDE = 3;

/** The register refusal for an anonymous fire attempt, at the registered tier like chat. */
export const HEAT_REGISTER_ERROR = 'Create a free account to send a heat alert';

export type HeatAlertRow = {
  id: string;
  created_at: string;
  expires_at: string;
  cancelled_at: string | null;
  hidden_at: string | null;
};

export type HeatState = {
  /** The member's own live alert, when one is running. */
  active: { id: string; expiresAt: string } | null;
  /** Earliest time the next alert may fire, or null when one may fire right away. */
  nextAt: string | null;
  /** Alerts this member fired inside the rolling 24 hour window. */
  usedInWindow: number;
  canFire: boolean;
  /** Why firing is refused right now, when it is. */
  blockedBy: 'active' | 'cooldown' | 'cap' | null;
};

/** One alert as the banner and the map read it. Only what the profile already shows. */
export type HeatAlertCard = {
  id: string;
  userId: string;
  name: string;
  handle: string | null;
  photo: string | null;
  intent: string | null;
  positionEmoji: string | null;
  distanceM: number | null;
  expiresAt: string;
  mine: boolean;
};

const endMs = (row: HeatAlertRow): number => {
  let end = new Date(row.expires_at).getTime();
  if (row.cancelled_at) end = Math.min(end, new Date(row.cancelled_at).getTime());
  if (row.hidden_at) end = Math.min(end, new Date(row.hidden_at).getTime());
  return end;
};

/** An alert is live until the earliest of its expiry, its cancel and its moderation hide. */
export const isHeatLive = (row: HeatAlertRow, nowMs: number): boolean =>
  new Date(row.created_at).getTime() <= nowMs && nowMs < endMs(row);

/**
 * The member's heat state from their recent alert rows (any order, at least
 * the last day plus the latest alert). Cooldown runs from the END of the most
 * recent alert, so cancelling early starts it too, and the daily cap counts a
 * rolling 24 hour window so a midnight reset cannot be gamed.
 */
export function heatStateFrom(rows: HeatAlertRow[], nowMs: number): HeatState {
  const sorted = [...rows].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  );
  const live = sorted.find((r) => isHeatLive(r, nowMs)) ?? null;
  const windowStart = nowMs - HEAT_WINDOW_H * 3600_000;
  const inWindow = sorted.filter((r) => new Date(r.created_at).getTime() > windowStart);

  let cooldownGate: number | null = null;
  if (sorted.length > 0) {
    const gate = endMs(sorted[0]) + HEAT_COOLDOWN_H * 3600_000;
    if (gate > nowMs) cooldownGate = gate;
  }
  let capGate: number | null = null;
  if (inWindow.length >= HEAT_DAILY_CAP) {
    const gate = new Date(inWindow[HEAT_DAILY_CAP - 1].created_at).getTime() + HEAT_WINDOW_H * 3600_000;
    if (gate > nowMs) capGate = gate;
  }

  const gates = [cooldownGate, capGate].filter((g): g is number => g !== null);
  const nextAt = gates.length ? new Date(Math.max(...gates)).toISOString() : null;
  const blockedBy: HeatState['blockedBy'] = live
    ? 'active'
    : cooldownGate !== null && (capGate === null || cooldownGate >= capGate)
      ? 'cooldown'
      : capGate !== null
        ? 'cap'
        : null;

  return {
    active: live ? { id: live.id, expiresAt: live.expires_at } : null,
    nextAt,
    usedInWindow: inWindow.length,
    canFire: !live && cooldownGate === null && capGate === null,
    blockedBy,
  };
}

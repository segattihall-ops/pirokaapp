import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  HEAT_DAILY_CAP,
  HEAT_MINUTES,
  heatStateFrom,
  isHeatLive,
  type HeatAlertRow,
} from './heat-alert';

const T0 = new Date('2026-12-19T20:00:00.000Z').getTime();
const MIN = 60_000;
const H = 3600_000;

function row(id: string, createdMs: number, extra: Partial<HeatAlertRow> = {}): HeatAlertRow {
  return {
    id,
    created_at: new Date(createdMs).toISOString(),
    expires_at: new Date(createdMs + HEAT_MINUTES * MIN).toISOString(),
    cancelled_at: null,
    hidden_at: null,
    ...extra,
  };
}

describe('heat alert limits', () => {
  test('a fresh member can fire, with nothing counted', () => {
    const s = heatStateFrom([], T0);
    assert.equal(s.canFire, true);
    assert.equal(s.active, null);
    assert.equal(s.nextAt, null);
    assert.equal(s.usedInWindow, 0);
    assert.equal(s.blockedBy, null);
  });

  test('an alert is live for its 15 minutes and no longer', () => {
    const a = row('a', T0);
    assert.equal(isHeatLive(a, T0 + 14 * MIN), true);
    assert.equal(isHeatLive(a, T0 + HEAT_MINUTES * MIN), false);
    assert.equal(isHeatLive(a, T0 + 30 * MIN), false);
    const s = heatStateFrom([a], T0 + 5 * MIN);
    assert.equal(s.active?.id, 'a');
    assert.equal(s.active?.expiresAt, a.expires_at);
    assert.equal(s.canFire, false);
    assert.equal(s.blockedBy, 'active');
  });

  test('one active alert at a time: a second fire is refused while one runs', () => {
    const s = heatStateFrom([row('a', T0)], T0 + MIN);
    assert.equal(s.canFire, false);
    assert.equal(s.blockedBy, 'active');
  });

  test('cooldown runs 4 hours from the end of the last alert', () => {
    const a = row('a', T0);
    const end = T0 + HEAT_MINUTES * MIN;
    const during = heatStateFrom([a], end + 2 * H);
    assert.equal(during.canFire, false);
    assert.equal(during.blockedBy, 'cooldown');
    assert.equal(during.nextAt, new Date(end + 4 * H).toISOString());
    const after = heatStateFrom([a], end + 4 * H);
    assert.equal(after.canFire, true);
    assert.equal(after.nextAt, null);
  });

  test('cancelling early still starts the cooldown, from the cancel', () => {
    const a = row('a', T0, { cancelled_at: new Date(T0 + 3 * MIN).toISOString() });
    assert.equal(isHeatLive(a, T0 + 4 * MIN), false);
    const s = heatStateFrom([a], T0 + 3 * MIN + 2 * H);
    assert.equal(s.canFire, false);
    assert.equal(s.blockedBy, 'cooldown');
    assert.equal(s.nextAt, new Date(T0 + 3 * MIN + 4 * H).toISOString());
    assert.equal(heatStateFrom([a], T0 + 3 * MIN + 4 * H).canFire, true);
  });

  test('a hidden alert ends at the hide and starts the cooldown too', () => {
    const a = row('a', T0, { hidden_at: new Date(T0 + 2 * MIN).toISOString() });
    assert.equal(isHeatLive(a, T0 + 5 * MIN), false);
    const s = heatStateFrom([a], T0 + 2 * MIN + H);
    assert.equal(s.blockedBy, 'cooldown');
  });

  test('the daily cap counts a rolling 24 hour window, 3 alerts', () => {
    const rows = [row('c', T0), row('b', T0 - 5 * H), row('a', T0 - 10 * H)];
    const s = heatStateFrom(rows, T0 + HEAT_MINUTES * MIN + 4 * H);
    assert.equal(s.usedInWindow, 3);
    assert.equal(s.canFire, false);
    assert.equal(s.blockedBy, 'cap');
    // The cap lifts when the oldest of the three leaves the window.
    assert.equal(s.nextAt, new Date(T0 - 10 * H + 24 * H).toISOString());
    assert.equal(heatStateFrom(rows, T0 - 10 * H + 24 * H).canFire, true);
  });

  test('alerts older than 24 hours no longer count toward the cap', () => {
    const rows = [row('c', T0), row('b', T0 - 5 * H), row('a', T0 - 25 * H)];
    const s = heatStateFrom(rows, T0 + HEAT_MINUTES * MIN + 4 * H);
    assert.equal(s.usedInWindow, 2);
    assert.equal(s.canFire, true);
  });

  test('cap is HEAT_DAILY_CAP and blocks even when the cooldown already passed', () => {
    assert.equal(HEAT_DAILY_CAP, 3);
    const rows = [row('c', T0 - H), row('b', T0 - 6 * H), row('a', T0 - 11 * H)];
    const s = heatStateFrom(rows, T0);
    assert.equal(s.canFire, false);
    assert.equal(s.blockedBy, 'cap');
  });
});

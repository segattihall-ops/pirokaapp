import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import {
  LIMIT_NEW_CHAT_ERROR,
  appealTarget,
  governingAction,
  isLimitedNow,
  reversalPlan,
  type ModActionRow,
} from './moderation';
import { isReservedHandle } from '../profile/options';

const root = process.cwd();
const source = (path: string) => readFileSync(`${root}/${path}`, 'utf8');

const NOW = new Date('2026-12-20T12:00:00.000Z');
const inDays = (d: number) => new Date(NOW.getTime() + d * 86400_000).toISOString();

const action = (over: Partial<ModActionRow>): ModActionRow => ({
  id: 'PR-1',
  user_id: 'u1',
  step: 'limited',
  reason: 'spam',
  rule_ref: 'community-guidelines',
  created_at: '2026-12-19T12:00:00.000Z',
  expires_at: inDays(6),
  reversed_at: null,
  ...over,
});

describe('the limit rung, read at read time', () => {
  test('a live limit restricts', () => {
    assert.equal(isLimitedNow({ modStep: 'limited', limitExpiresAt: inDays(6) }, NOW), true);
  });
  test('an expired limit restricts nothing, with no job involved', () => {
    assert.equal(isLimitedNow({ modStep: 'limited', limitExpiresAt: inDays(-1) }, NOW), false);
    assert.equal(isLimitedNow({ modStep: 'limited', limitExpiresAt: NOW.toISOString() }, NOW), false);
  });
  test('other steps and a missing expiry are not a limit', () => {
    assert.equal(isLimitedNow({ modStep: 'warning', limitExpiresAt: inDays(6) }, NOW), false);
    assert.equal(isLimitedNow({ modStep: 'suspended', limitExpiresAt: inDays(6) }, NOW), false);
    assert.equal(isLimitedNow({ modStep: null, limitExpiresAt: inDays(6) }, NOW), false);
    assert.equal(isLimitedNow({ modStep: 'limited', limitExpiresAt: null }, NOW), false);
  });
  test('the refusal names the pause, in the standing copy family', () => {
    assert.match(LIMIT_NEW_CHAT_ERROR, /paused/i);
    assert.ok(!LIMIT_NEW_CHAT_ERROR.includes('-') || LIMIT_NEW_CHAT_ERROR.includes('πroka'));
  });
});

describe('governing action and appeal target', () => {
  test('the governing action is the newest unreversed one', () => {
    const older = action({ id: 'PR-1', step: 'warning' });
    const newer = action({ id: 'PR-2', step: 'suspended' });
    assert.equal(governingAction([newer, older])?.id, 'PR-2');
    assert.equal(governingAction([{ ...newer, reversed_at: inDays(0) }, older])?.id, 'PR-1');
    assert.equal(governingAction([{ ...newer, reversed_at: inDays(0) }]), null);
    assert.equal(governingAction([]), null);
  });
  test('an appeal attaches to the newest action with no appeal yet', () => {
    const a1 = action({ id: 'PR-1', step: 'warning' });
    const a2 = action({ id: 'PR-2', step: 'limited' });
    assert.equal(appealTarget([a2, a1], new Set())?.id, 'PR-2');
    assert.equal(appealTarget([a2, a1], new Set(['PR-2']))?.id, 'PR-1');
    assert.equal(appealTarget([a2, a1], new Set(['PR-2', 'PR-1'])), null);
  });
});

describe('reversal restores exactly what the rung took', () => {
  test('remove: deletion cleared, profile back, ban lifted, step cleared', () => {
    const plan = reversalPlan({ action: action({ step: 'removed' }), isGoverning: true, holdActive: false });
    assert.equal(plan.restoresState, true);
    assert.equal(plan.banDuration, 'none');
    assert.deepEqual(plan.users, { mod_step: null, deleted_at: null, visibility: 'neighborhood' });
  });
  test('remove under a protective hold: the hold keeps the profile hidden', () => {
    const plan = reversalPlan({ action: action({ step: 'removed' }), isGoverning: true, holdActive: true });
    assert.equal(plan.users.visibility, 'hidden');
    assert.equal(plan.users.deleted_at, null);
  });
  test('suspend: profile back and ban lifted, no deletion to clear', () => {
    const plan = reversalPlan({ action: action({ step: 'suspended' }), isGoverning: true, holdActive: false });
    assert.deepEqual(plan.users, { mod_step: null, visibility: 'neighborhood' });
    assert.equal(plan.banDuration, 'none');
  });
  test('limit and warning: only the step clears, the ban is untouched', () => {
    for (const step of ['limited', 'warning'] as const) {
      const plan = reversalPlan({ action: action({ step }), isGoverning: true, holdActive: false });
      assert.deepEqual(plan.users, { mod_step: null });
      assert.equal(plan.banDuration, null);
      assert.equal(plan.restoresState, true);
    }
  });
  test('an older action reversed under a newer one changes no live state', () => {
    const plan = reversalPlan({ action: action({ step: 'removed' }), isGoverning: false, holdActive: false });
    assert.equal(plan.restoresState, false);
    assert.deepEqual(plan.users, {});
    assert.equal(plan.banDuration, null);
  });
});

describe('reserved handles', () => {
  test('the brand and staff words are reserved, in every variant the format allows', () => {
    for (const h of [
      'piroka',
      'Piroka',
      '@piroka',
      'p.iroka',
      'piroka_',
      'piroka-app',
      'admin',
      'Admin_',
      'support',
      'support.team',
      'staff',
      'official',
      'team',
      'help',
      'safety',
      'trust-and-safety',
      'moderator',
    ]) {
      assert.equal(isReservedHandle(h), true, h);
    }
  });
  test('ordinary handles that merely contain the words stay available', () => {
    for (const h of ['teamplayer', 'nightowl', 'piro', 'supportme', 'officially', 'helpme', 'admiral']) {
      assert.equal(isReservedHandle(h), false, h);
    }
  });
});

describe('route wiring (source sweeps)', () => {
  test('chat start refuses a limited member only when the conversation is new', () => {
    const src = source('app/api/chat/start/route.ts');
    assert.match(src, /getLimitState/);
    assert.match(src, /LIMIT_NEW_CHAT_ERROR/);
    assert.ok(
      src.indexOf('if (existing)') < src.indexOf('await getLimitState(supabaseAdmin, me)'),
      'the existing conversation return must come before the limit refusal',
    );
  });
  test('location publish refuses held and suspended members', () => {
    const src = source('app/api/me/location/route.ts');
    assert.match(src, /eitherHeld\(session\.userId\)/);
    assert.match(src, /mod_step === 'suspended'/);
    assert.match(src, /error: 'Not available' \}, \{ status: 403/);
  });
  test('nearby and profile reads carry rate limits', () => {
    assert.match(source('app/api/nearby/route.ts'), /rateLimit\(`nearby:\$\{session\.userId\}`, 120, 60\)/);
    assert.match(source('app/api/users/[id]/route.ts'), /rateLimit\(`user-read:\$\{session\.userId\}`, 120, 60\)/);
  });
  test('profile save and onboarding both refuse reserved handles', () => {
    assert.match(source('app/api/me/profile/route.ts'), /isReservedHandle\(handle\)/);
    assert.match(source('app/api/onboarding/save/route.ts'), /isReservedHandle\(handle\)/);
  });
  test('restore and the granted appeal share the reversal path', () => {
    assert.match(source('app/api/admin/mod-action/route.ts'), /step === 'restore'/);
    assert.match(source('app/api/admin/mod-action/route.ts'), /reverseModAction/);
    assert.match(source('app/api/admin/appeals/route.ts'), /reverseModAction/);
    assert.match(source('app/api/admin/appeals/route.ts'), /status === 'granted'/);
  });
  test('the appeal path exists end to end', () => {
    assert.match(source('app/api/me/standing/route.ts'), /getStanding/);
    assert.match(source('app/api/me/appeals/route.ts'), /fileAppeal/);
    assert.match(source('app/api/appeals/public/route.ts'), /fileAppeal/);
    assert.match(source('app/api/appeals/public/route.ts'), /rateLimit\(`help-appeal:/);
    assert.match(source('components/help/account-standing.tsx'), /\/api\/me\/standing/);
    assert.match(source('components/help/appeal-form.tsx'), /\/api\/appeals\/public/);
    const mw = source('middleware.ts');
    assert.match(mw, /'\/api\/me\/standing'/);
    assert.match(mw, /'\/api\/appeals'/);
  });
  test('no admin console page falls back to seed data on a failed load', () => {
    const pages = [
      'app/admin/page.tsx',
      'app/admin/appeals/page.tsx',
      'app/admin/ambassadors/page.tsx',
      'app/admin/places/page.tsx',
      'app/admin/regions/page.tsx',
      'app/admin/reports/page.tsx',
      'app/admin/support/page.tsx',
      'app/admin/verifications/page.tsx',
      'components/admin/console/shell.tsx',
    ];
    for (const p of pages) {
      assert.ok(
        !/seed(Appeals|Verifs|Tickets|Reports|Ambassadors|Sites|Regions)\(/.test(source(p)),
        `${p} still calls a seed data function`,
      );
    }
    for (const p of pages.slice(1, 8)) {
      assert.match(source(p), /LoadError/, `${p} has no honest error state`);
    }
  });
  test('the reversal migration adds the bookkeeping columns', () => {
    const sql = source('supabase/migrations/20261220220000_069_mod_action_reversal.sql');
    assert.match(sql, /reversed_at/);
    assert.match(sql, /reversed_by/);
  });
});

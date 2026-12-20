import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { AGE_CHECK_DECLINED, isDeclinedAgeCheck } from './check-status';

/**
 * The declined state surface (QA matrix scenario 4 gap, Dec 20, 2026).
 * age_check_status was written by the Didit webhook and read by no surface,
 * so a declined member silently landed back at the verify step. The entry
 * verify step now reads the label through GET /api/age/status and shows a
 * clear declined state offering the retry. Only the declined label is
 * surfaced, and no reason codes are shown, because Didit gives the member
 * none.
 */
describe('isDeclinedAgeCheck (the pure rule)', () => {
  test('only the exact declined label counts', () => {
    assert.equal(AGE_CHECK_DECLINED, 'declined');
    assert.equal(isDeclinedAgeCheck('declined'), true);
    assert.equal(isDeclinedAgeCheck('approved'), false);
    assert.equal(isDeclinedAgeCheck('in_progress'), false);
    assert.equal(isDeclinedAgeCheck('pending_review'), false);
    assert.equal(isDeclinedAgeCheck('expired'), false);
    assert.equal(isDeclinedAgeCheck(null), false);
    assert.equal(isDeclinedAgeCheck(undefined), false);
    assert.equal(isDeclinedAgeCheck(''), false);
  });

  test('the label the surface checks is the label the webhook writes', () => {
    // Pinned at the source because lib/age/didit.ts is server-only: its
    // STATUS_LABEL map is what the webhook stores on the member's row.
    const didit = readFileSync('lib/age/didit.ts', 'utf8');
    assert.ok(didit.includes(`Declined: '${AGE_CHECK_DECLINED}'`), 'the webhook no longer writes the declined label');
    const webhook = readFileSync('app/api/webhooks/didit/route.ts', 'utf8');
    assert.ok(webhook.includes('age_check_status: label'), 'the webhook no longer stores the label');
  });
});

describe('declined state wiring (source)', () => {
  const read = (path: string) => readFileSync(path, 'utf8');

  test('the status route reads the member own age_check_status and nothing else', () => {
    const route = read('app/api/age/status/route.ts');
    assert.ok(route.includes("select('age_check_status')"), 'the route does not read the label');
    assert.ok(route.includes("eq('id', session.userId)"), 'the route is not scoped to the caller');
    assert.ok(route.includes('getSession()'), 'the route does not require a session');
  });

  test('the verify step fetches the status and renders the declined state above the retry', () => {
    const check = read('components/age/age-check.tsx');
    assert.ok(check.includes("fetch('/api/age/status'"), 'the verify step never reads the status');
    assert.ok(check.includes('isDeclinedAgeCheck'), 'the declined decision is not the shared rule');
    assert.ok(check.includes("tGate('declinedTitle')"), 'the declined title is not rendered');
    assert.ok(check.includes("tGate('declinedBody')"), 'the declined body is not rendered');
    const notice = check.indexOf("tGate('declinedTitle')");
    const button = check.indexOf("t('age.start')");
    assert.ok(notice > -1 && button > -1 && notice < button, 'the declined state must sit above the retry button');
  });

  test('the declined copy lives in the ageGate catalog of all three locales', () => {
    for (const loc of ['en', 'es', 'pt-BR']) {
      const messages = JSON.parse(read(`messages/${loc}.json`)) as {
        ageGate?: Record<string, string>;
      };
      assert.ok(messages.ageGate?.declinedTitle, `${loc} is missing ageGate.declinedTitle`);
      assert.ok(messages.ageGate?.declinedBody, `${loc} is missing ageGate.declinedBody`);
      assert.ok(!messages.ageGate.declinedTitle.includes('-'), `${loc} declinedTitle carries a hyphen`);
      assert.ok(!messages.ageGate.declinedBody.includes('-'), `${loc} declinedBody carries a hyphen`);
    }
  });
});

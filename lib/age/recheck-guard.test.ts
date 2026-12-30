import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';

/**
 * PR #57 ported to main (Dec 20, 2026): the age re-check session binding.
 *
 * The bypass: an account flagged for an ID re-check could replay an old approved selfie
 * session at /api/age/verify and lift the hold, because nothing bound the re-check to the
 * fresh ID session and nothing looked at age_recheck. These source-level pins keep every
 * half of the fix in place: the binding at start, the guard at verify, the same guard on
 * the webhook grant path, the session release on grant/revoke, and the users-table sync
 * that keeps the verified badge on the canonical column (id_verified since 077).
 */

const start = readFileSync('app/api/age/start/route.ts', 'utf8');
const verify = readFileSync('app/api/age/verify/route.ts', 'utf8');
const webhook = readFileSync('app/api/webhooks/didit/route.ts', 'utf8');
const recheckRoute = readFileSync('app/api/admin/users/[id]/age-recheck/route.ts', 'utf8');
const didit = readFileSync('lib/age/didit.ts', 'utf8');
const server = readFileSync('lib/auth/server.ts', 'utf8');
const cards = readFileSync('lib/users/cards.ts', 'utf8');
const migration = readFileSync(
  'supabase/migrations/20261220210000_068_nearby_verified_age_and_backfill.sql',
  'utf8',
);

describe('age re-check session binding (PR #57)', () => {
  test('start binds the fresh ID session while a re-check is open', () => {
    assert.match(start, /bindRecheckSession\(session\.userId, result\.sessionId\)/);
    assert.match(start, /mode === 'id'/);
  });

  test('verify rejects anything but the bound ID session while a re-check is open', () => {
    assert.match(verify, /recheckState\(session\.userId\)/);
    assert.match(verify, /result\.method !== 'id' \|\| parsed\.data\.token !== recheck\.session/);
    assert.match(verify, /An ID document re-check is required/);
  });

  test('the webhook grant path enforces the same binding', () => {
    assert.match(webhook, /recheckState\(userId\)/);
    assert.match(webhook, /result\.method !== 'id' \|\| event\.session_id !== recheck\.session/);
    assert.match(webhook, /age\.recheck_grant_blocked/);
  });

  test('grant and revoke both release the bound session', () => {
    assert.match(didit, /age_method: method,\s+id_verified: true,\s+age_recheck: false,\s+age_recheck_session: null/);
    assert.match(server, /age_recheck: false, age_recheck_session: null/);
    assert.match(recheckRoute, /age_recheck: true,\s+age_recheck_session: null/);
  });

  test('the gate mirrors onto public.users and cards read the canonical column', () => {
    assert.match(didit, /export async function syncUserAgeVerified/);
    assert.match(server, /syncUserAgeVerified\(session\.userId, patch\.ageVerified\)/);
    // Since 077 (Dec 30, 2026) the badge's canonical column is id_verified: age_verified
    // is the member's own 18+ confirmation at signup, and the card badge is the ID fact.
    assert.match(cards, /id_verified, deleted_at/);
    assert.match(cards, /verified: Boolean\(u\.id_verified\)/);
    assert.doesNotMatch(cards, /Boolean\(u\.verified_at\)/);
  });

  test('migration 068 repoints nearby_users at age_verified and backfills from the gate', () => {
    assert.match(migration, /create or replace function public\.nearby_users/i);
    assert.match(migration, /\(u\.age_verified is true\)/);
    assert.doesNotMatch(migration, /\(u\.verified_at is not null\)/);
    assert.match(migration, /update public\.users u/);
    assert.match(migration, /raw_app_meta_data ->> 'age_verified'/);
  });
});

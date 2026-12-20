import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { VERIFIED_ONLY_MESSAGE_ERROR, verifiedOnlyEnabled, verifiedOnlyRefuses } from './verified-only';
import { verifiedOnlyBlocksMessage } from './verified-only-db';
import { supabaseAdmin } from '@/lib/db/client';

type Admin = NonNullable<typeof supabaseAdmin>;

const SENDER = '11111111-1111-4111-8111-111111111111';
const RECIPIENT = '22222222-2222-4222-8222-222222222222';

type UserRow = { id: string; age_verified: boolean | null; safety_prefs: unknown };

/** Minimal stand-in for the service-role client over a fixture users table. */
function fakeDb(rows: UserRow[], error: { code: string; message: string } | null = null) {
  const db = {
    from(table: string) {
      assert.equal(table, 'users');
      return {
        select: () => ({
          in: (_col: string, ids: string[]) =>
            error
              ? { data: null, error }
              : { data: rows.filter((r) => ids.includes(r.id)), error: null },
        }),
      };
    },
  };
  return db as unknown as Admin;
}

const row = (patch: Partial<UserRow> & { id: string }): UserRow => ({
  age_verified: false,
  safety_prefs: null,
  ...patch,
});

describe('verifiedOnlyEnabled / verifiedOnlyRefuses (the pure rule)', () => {
  test('only the exact boolean true in safety_prefs turns the preference on', () => {
    assert.equal(verifiedOnlyEnabled({ verifiedOnly: true }), true);
    assert.equal(verifiedOnlyEnabled({ verifiedOnly: false }), false);
    assert.equal(verifiedOnlyEnabled({}), false);
    assert.equal(verifiedOnlyEnabled(null), false);
    assert.equal(verifiedOnlyEnabled(undefined), false);
    assert.equal(verifiedOnlyEnabled({ verifiedOnly: 'true' }), false);
  });

  test('preference on refuses anyone who is not ID verified, and nobody else', () => {
    assert.equal(verifiedOnlyRefuses({ verifiedOnly: true }, false), true);
    assert.equal(verifiedOnlyRefuses({ verifiedOnly: true }, null), true);
    assert.equal(verifiedOnlyRefuses({ verifiedOnly: true }, undefined), true);
    assert.equal(verifiedOnlyRefuses({ verifiedOnly: true }, true), false);
    assert.equal(verifiedOnlyRefuses({ verifiedOnly: false }, false), false);
    assert.equal(verifiedOnlyRefuses(null, false), false);
  });

  test('the refusal error names the reason plainly', () => {
    assert.equal(VERIFIED_ONLY_MESSAGE_ERROR, 'This member only accepts messages from ID verified members');
  });
});

describe('verifiedOnlyBlocksMessage (data layer, fixture users rows)', () => {
  test('unverified sender is refused at the gate when the recipient opted in', async () => {
    const db = fakeDb([
      row({ id: SENDER, age_verified: false }),
      row({ id: RECIPIENT, safety_prefs: { verifiedOnly: true } }),
    ]);
    assert.equal(await verifiedOnlyBlocksMessage(db, SENDER, RECIPIENT), true);
  });

  test('a sender whose verified flag is null or whose row is missing counts as unverified', async () => {
    const dbNull = fakeDb([
      row({ id: SENDER, age_verified: null }),
      row({ id: RECIPIENT, safety_prefs: { verifiedOnly: true } }),
    ]);
    assert.equal(await verifiedOnlyBlocksMessage(dbNull, SENDER, RECIPIENT), true);
    const dbMissing = fakeDb([row({ id: RECIPIENT, safety_prefs: { verifiedOnly: true } })]);
    assert.equal(await verifiedOnlyBlocksMessage(dbMissing, SENDER, RECIPIENT), true);
  });

  test('an anonymous sender is never ID verified, so the same refusal applies', async () => {
    // Anonymous accounts carry age_verified false on their users row; the
    // preference therefore refuses anonymous starts and sends unchanged.
    const db = fakeDb([
      row({ id: SENDER, age_verified: false }),
      row({ id: RECIPIENT, safety_prefs: { verifiedOnly: true, blurPhotos: true, strangerFilter: true } }),
    ]);
    assert.equal(await verifiedOnlyBlocksMessage(db, SENDER, RECIPIENT), true);
  });

  test('verified sender passes, preference off passes, missing recipient passes', async () => {
    const dbVerified = fakeDb([
      row({ id: SENDER, age_verified: true }),
      row({ id: RECIPIENT, safety_prefs: { verifiedOnly: true } }),
    ]);
    assert.equal(await verifiedOnlyBlocksMessage(dbVerified, SENDER, RECIPIENT), false);

    const dbOff = fakeDb([
      row({ id: SENDER, age_verified: false }),
      row({ id: RECIPIENT, safety_prefs: { verifiedOnly: false } }),
    ]);
    assert.equal(await verifiedOnlyBlocksMessage(dbOff, SENDER, RECIPIENT), false);

    const dbNoRecipient = fakeDb([row({ id: SENDER, age_verified: false })]);
    assert.equal(await verifiedOnlyBlocksMessage(dbNoRecipient, SENDER, RECIPIENT), false);
  });

  test('a failed lookup is logged and refuses nothing, like the block and hold reads beside it', async () => {
    const db = fakeDb([], { code: 'XX000', message: 'boom' });
    assert.equal(await verifiedOnlyBlocksMessage(db, SENDER, RECIPIENT), false);
  });
});

describe('enforcement points (source)', () => {
  const read = (path: string) => readFileSync(path, 'utf8');

  test('chat start refuses before any conversation is found or created', () => {
    const start = read('app/api/chat/start/route.ts');
    const check = start.indexOf('verifiedOnlyBlocksMessage');
    assert.ok(check > -1, 'chat start does not call the verifiedOnly gate');
    assert.ok(start.includes('VERIFIED_ONLY_MESSAGE_ERROR'), 'chat start does not answer with the shared error');
    assert.ok(check < start.indexOf('const { data: existing }'), 'the gate must run before the existing-conversation return');
    assert.ok(check < start.indexOf(".insert({ a_id: me, b_id: peerId })"), 'the gate must run before a conversation is created');
  });

  test('message send refuses before the envelope is stored, so turning the preference on mid-thread closes it', () => {
    const send = read('app/api/chat/[conversationId]/send/route.ts');
    const check = send.indexOf('verifiedOnlyBlocksMessage');
    assert.ok(check > -1, 'message send does not call the verifiedOnly gate');
    assert.ok(send.includes('VERIFIED_ONLY_MESSAGE_ERROR'), 'message send does not answer with the shared error');
    assert.ok(check < send.indexOf(".from('dm_messages')"), 'the gate must run before the message insert');
  });

  test('nearby discovery applies the viewer preference to people and visitors', () => {
    const nearby = read('app/api/nearby/route.ts');
    assert.ok(nearby.includes('verifiedOnlyEnabled'), 'nearby does not read the viewer preference');
    assert.ok(
      nearby.includes("const verifiedOnlyActive = viewerVerifiedOnly || q.get('verifiedOnly') === '1'"),
      'the filter sheet toggle does not compose with the viewer preference',
    );
    assert.ok(nearby.includes('!verifiedOnlyActive || r.verified === true'), 'people are not filtered on the RPC verified flag');
    assert.ok(nearby.includes('verifiedTripIds'), 'visitors are not filtered on their age_verified');
  });
});

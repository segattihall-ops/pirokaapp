import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { ensureUserRow, userRowForSession } from './users';
import { supabaseAdmin } from './client';
import type { Session } from '@/lib/auth/types';

type Admin = NonNullable<typeof supabaseAdmin>;

const session = (patch: Partial<Session>): Session => ({
  userId: '11111111-2222-3333-4444-555555555555',
  provider: 'email',
  email: null,
  anonymous: false,
  consentAt: '2026-12-20T00:00:00.000Z',
  ageVerified: false,
  ageMethod: null,
  idVerified: false,
  ...patch,
});

/** Minimal stand-in for the service-role client: records the users upsert. */
function fakeDb(error: { message: string } | null = null) {
  const calls: { table: string; row: unknown; opts: unknown }[] = [];
  const db = {
    from(table: string) {
      return {
        upsert: async (row: unknown, opts: unknown) => {
          calls.push({ table, row, opts });
          return { error };
        },
      };
    },
  };
  return { calls, db: db as unknown as Admin };
}

describe('userRowForSession', () => {
  test('carries the facebook provider through unchanged', () => {
    // Regression for the bare-account 500s: 'facebook' is a real AuthProvider
    // (lib/auth/types.ts) and the row must carry it as-is; migration 066 widens
    // users_auth_provider_check to accept it (see users-row-coverage.test.ts).
    const row = userRowForSession(session({ provider: 'facebook' }));
    assert.equal(row.auth_provider, 'facebook');
    assert.equal(row.id, '11111111-2222-3333-4444-555555555555');
  });

  test('normalizes blank emails to null and keeps real ones', () => {
    assert.equal(userRowForSession(session({ email: '' })).email, null);
    assert.equal(userRowForSession(session({ email: '   ' })).email, null);
    assert.equal(userRowForSession(session({ email: null })).email, null);
    assert.equal(userRowForSession(session({ email: 'a@b.co' })).email, 'a@b.co');
  });
});

describe('ensureUserRow', () => {
  test('upserts the session row, conflict on id, duplicates ignored', async () => {
    const { calls, db } = fakeDb();
    await ensureUserRow(session({ provider: 'facebook' }), db);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].table, 'users');
    assert.deepEqual(calls[0].row, {
      id: '11111111-2222-3333-4444-555555555555',
      auth_provider: 'facebook',
      email: null,
    });
    assert.deepEqual(calls[0].opts, { onConflict: 'id', ignoreDuplicates: true });
  });

  test('a failed upsert resolves instead of throwing (the row stays missing, the route decides)', async () => {
    const { calls, db } = fakeDb({ message: 'check violation' });
    const originalError = console.error;
    console.error = () => {};
    try {
      await ensureUserRow(session({ provider: 'anonymous', anonymous: true }), db);
    } finally {
      console.error = originalError;
    }
    assert.equal(calls.length, 1);
  });

  test('skips demo sessions: a demo_ id is not a uuid and can never own a row', async () => {
    const { calls, db } = fakeDb();
    await ensureUserRow(session({ userId: 'demo_11111111-2222-3333-4444-555555555555' }), db);
    assert.equal(calls.length, 0);
  });

  test('is a no-op without a database client', async () => {
    await ensureUserRow(session({}), null);
  });
});

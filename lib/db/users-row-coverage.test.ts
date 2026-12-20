import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';

/**
 * Coverage for the bare-account 500 fix (recorded Dec 17, 2026): an account with
 * no public.users row must get one from the shared layers, and the schema must
 * accept every provider the app can produce. These are source-level assertions,
 * in the pattern of lib/nearby-area-messages-migration.test.ts; the behaviour of
 * ensureUserRow itself is covered in lib/db/users.test.ts.
 */

const read = (path: string) => readFileSync(path, 'utf8');

describe('users_auth_provider_check accepts facebook', () => {
  test('migration 066 drops and re-adds the check with the full provider set', () => {
    const sql = read('supabase/migrations/20261220120000_066_users_auth_provider_facebook.sql');
    assert.match(sql, /drop constraint if exists users_auth_provider_check/);
    assert.match(sql, /add constraint users_auth_provider_check/);
    for (const provider of ['google', 'apple', 'facebook', 'email', 'anonymous']) {
      assert.ok(sql.includes(`'${provider}'`), `migration is missing '${provider}'`);
    }
  });

  test('the base schema carries the same provider set for fresh installs', () => {
    const schema = read('supabase/schema.sql');
    const line = schema.split('\n').find((l) => l.includes('auth_provider'));
    assert.ok(line, 'schema.sql has no auth_provider line');
    for (const provider of ['google', 'apple', 'facebook', 'email', 'anonymous']) {
      assert.ok(line.includes(`'${provider}'`), `schema.sql is missing '${provider}'`);
    }
  });
});

describe('the shared layers ensure the row', () => {
  test('requireUser ensures the row for every guard-based route', () => {
    const guard = read('lib/api/guard.ts');
    assert.match(guard, /import \{ ensureUserRow \} from '@\/lib\/db\/users'/);
    assert.match(guard, /await ensureUserRow\(session\)/);
  });

  test('the getSession write routes outside the guard ensure the row themselves', () => {
    for (const path of [
      'app/api/chat/[conversationId]/send/route.ts',
      'app/api/onboarding/photos/upload/route.ts',
    ]) {
      assert.match(read(path), /await ensureUserRow\(session\)/, `${path} does not ensure the row`);
    }
  });
});

describe('service worker push icon', () => {
  test('sw.js defaults to the generated glossy icon route, not the stale static file', () => {
    const sw = read('public/sw.js');
    assert.ok(!sw.includes('/icons/icon-192.png'), 'sw.js still points at the flat static icon');
    assert.ok(sw.includes("'/icon-192'"), 'sw.js does not use the generated glossy icon');
  });
});

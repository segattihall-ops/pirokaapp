import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { healthCardVerified, readSharedHealthCard } from './card-read';
import { supabaseAdmin } from '@/lib/db/client';

type Admin = NonNullable<typeof supabaseAdmin>;

const OWNER = '33333333-3333-4333-8333-333333333333';
const GRANTEE = '44444444-4444-4444-8444-444444444444';
const STRANGER = '55555555-5555-4555-8555-555555555555';

/**
 * A health_cards row in the live encrypted schema, in the shape PostgREST
 * returns it (bytea arrives as a base64 string). This is the exact shape the
 * owner's own GET /api/health hands back, so a granted share must return it
 * unchanged.
 */
const CARD = {
  user_id: OWNER,
  enc_payload: 'AAECAwQFBgcICQ==',
  visibility: 'share',
  verified_month: '2026-11',
  verified_tests: ['hiv', 'sti'],
  consent_at: '2026-12-01T00:00:00.000Z',
  updated_at: '2026-12-01T00:00:00.000Z',
};

type ShareRow = { owner_id: string; grantee_id: string };

/** Minimal stand-in for the service-role client over fixture health tables. */
function fakeDb({
  shares = [] as ShareRow[],
  card = null as Record<string, unknown> | null,
  shareError = null as { code: string; message: string } | null,
  cardError = null as { code: string; message: string } | null,
} = {}) {
  const db = {
    from(table: string) {
      const filters: Record<string, unknown> = {};
      const builder = {
        select: () => builder,
        eq: (col: string, val: unknown) => {
          filters[col] = val;
          return builder;
        },
        maybeSingle: async () => {
          if (table === 'health_shares') {
            if (shareError) return { data: null, error: shareError };
            const hit = (shares as ShareRow[]).find(
              (s) => s.owner_id === filters.owner_id && s.grantee_id === filters.grantee_id,
            );
            return { data: hit ? { owner_id: hit.owner_id } : null, error: null };
          }
          if (table === 'health_cards') {
            if (cardError) return { data: null, error: cardError };
            return { data: card && card.user_id === filters.user_id ? card : null, error: null };
          }
          throw new Error(`unexpected table ${table}`);
        },
      };
      return builder;
    },
  };
  return db as unknown as Admin;
}

describe('readSharedHealthCard (data layer, fixture card and share rows)', () => {
  test('a granted share returns the card exactly as the owner sees it', async () => {
    const db = fakeDb({ shares: [{ owner_id: OWNER, grantee_id: GRANTEE }], card: CARD });
    assert.deepEqual(await readSharedHealthCard(db, OWNER, GRANTEE), CARD);
  });

  test('no share row returns nothing', async () => {
    const db = fakeDb({ shares: [], card: CARD });
    assert.equal(await readSharedHealthCard(db, OWNER, GRANTEE), null);
  });

  test('a share granted to someone else returns nothing', async () => {
    const db = fakeDb({ shares: [{ owner_id: OWNER, grantee_id: STRANGER }], card: CARD });
    assert.equal(await readSharedHealthCard(db, OWNER, GRANTEE), null);
  });

  test('a revoked share returns nothing (revocation deletes the share row)', async () => {
    const live = fakeDb({ shares: [{ owner_id: OWNER, grantee_id: GRANTEE }], card: CARD });
    assert.deepEqual(await readSharedHealthCard(live, OWNER, GRANTEE), CARD);
    const revoked = fakeDb({ shares: [], card: CARD });
    assert.equal(await readSharedHealthCard(revoked, OWNER, GRANTEE), null);
  });

  test('a share without a card returns nothing', async () => {
    const db = fakeDb({ shares: [{ owner_id: OWNER, grantee_id: GRANTEE }], card: null });
    assert.equal(await readSharedHealthCard(db, OWNER, GRANTEE), null);
  });

  test('any failed read fails closed and returns nothing', async () => {
    const drift = { code: '42703', message: 'column health_cards.status does not exist' };
    const dbCardError = fakeDb({ shares: [{ owner_id: OWNER, grantee_id: GRANTEE }], card: CARD, cardError: drift });
    assert.equal(await readSharedHealthCard(dbCardError, OWNER, GRANTEE), null);
    const dbShareError = fakeDb({ shares: [{ owner_id: OWNER, grantee_id: GRANTEE }], card: CARD, shareError: drift });
    assert.equal(await readSharedHealthCard(dbShareError, OWNER, GRANTEE), null);
  });
});

describe('healthCardVerified (the encrypted schema verification marker)', () => {
  test('a card with verified_month set counts as verified', async () => {
    const db = fakeDb({ card: CARD });
    assert.equal(await healthCardVerified(db, OWNER), true);
  });

  test('no month, no card, or a failed read all count as not verified', async () => {
    assert.equal(await healthCardVerified(fakeDb({ card: { ...CARD, verified_month: null } }), OWNER), false);
    assert.equal(await healthCardVerified(fakeDb({ card: null }), OWNER), false);
    assert.equal(
      await healthCardVerified(fakeDb({ card: CARD, cardError: { code: 'XX000', message: 'boom' } }), OWNER),
      false,
    );
  });
});

describe('the share route on the encrypted schema (source)', () => {
  const route = readFileSync('app/api/health/share/route.ts', 'utf8');

  test('no read or write in the route names a pre-rebuild health_cards column', () => {
    for (const dead of ['hiv_month', 'sti_month', 'prevention', "select('status')", ".eq('status', 'verified')"]) {
      assert.ok(!route.includes(dead), `share route still references ${dead}`);
    }
  });

  test('the granted read and the create check run through the shared card-read helpers', () => {
    assert.ok(route.includes('readSharedHealthCard'), 'granted read does not use readSharedHealthCard');
    assert.ok(route.includes('healthCardVerified'), 'share create does not use healthCardVerified');
    assert.ok(route.includes("'Cache-Control': 'private, no-store'"), 'the shared card lost its no-store header');
  });

  test('the age verification requirement on the health surface is untouched', () => {
    // The route still opens with requireUser, and the middleware keeps
    // /api/health out of every pregate and consented family, so an
    // unverified session is refused before this code runs — exactly as the
    // Dec 20, 2026 audit observed it.
    assert.ok(route.includes('requireUser'), 'share route lost its session guard');
    const mw = readFileSync('middleware.ts', 'utf8');
    assert.ok(!mw.includes('/api/health'), 'middleware grew a health carve-out');
    const owner = readFileSync('app/api/health/route.ts', 'utf8');
    assert.ok(owner.includes(".select('*')"), 'the owner read changed shape; the share read mirrors it');
  });
});

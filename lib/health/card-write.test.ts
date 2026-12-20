import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import {
  decodeCardPayload,
  encodeCardPayload,
  monthIndexOf,
  verifiedMonthOf,
  type HealthCardFacts,
} from './card-payload';
import { saveHealthCardUpload } from './card-write';
import { healthCardVerified, readSharedHealthCard } from './card-read';
import { supabaseAdmin } from '@/lib/db/client';

type Admin = NonNullable<typeof supabaseAdmin>;

const OWNER = '33333333-3333-4333-8333-333333333333';
const GRANTEE = '44444444-4444-4444-8444-444444444444';
const STRANGER = '55555555-5555-4555-8555-555555555555';
const NOW = new Date('2026-12-20T12:00:00.000Z');
const LATER = new Date('2026-12-21T12:00:00.000Z');

type ShareRow = { owner_id: string; grantee_id: string };

/**
 * A stateful stand-in for the service-role client over the health tables,
 * holding rows in the live encrypted schema's shape. Writes land in the same
 * store the reads consult, so a save can be read back through the owner's
 * read and through lib/health/card-read.ts unchanged.
 */
function fakeDb({ failRead = false } = {}) {
  const cards = new Map<string, Record<string, unknown>>();
  const shares: ShareRow[] = [];
  const queue: Record<string, unknown>[] = [];

  const db = {
    from(table: string) {
      const filters: Record<string, unknown> = {};
      let pendingUpsert: Record<string, unknown>[] | null = null;
      const builder: Record<string, unknown> = {
        select: () => builder,
        eq: (col: string, val: unknown) => {
          filters[col] = val;
          return builder;
        },
        maybeSingle: async () => {
          if (table === 'health_shares') {
            const hit = shares.find((s) => s.owner_id === filters.owner_id && s.grantee_id === filters.grantee_id);
            return { data: hit ? { owner_id: hit.owner_id } : null, error: null };
          }
          if (table === 'health_cards') {
            if (failRead) return { data: null, error: { code: 'XX000', message: 'boom' } };
            return { data: cards.get(filters.user_id as string) ?? null, error: null };
          }
          throw new Error(`unexpected table ${table}`);
        },
        single: async () => {
          if (table !== 'health_cards') throw new Error(`unexpected table ${table}`);
          if (pendingUpsert) {
            for (const row of pendingUpsert) cards.set(row.user_id as string, { ...row });
            return { data: cards.get(pendingUpsert[0].user_id as string), error: null };
          }
          const hit = cards.get(filters.user_id as string);
          return hit
            ? { data: hit, error: null }
            : { data: null, error: { code: 'PGRST116', message: 'no rows' } };
        },
        upsert: (rows: Record<string, unknown>[]) => {
          pendingUpsert = rows;
          return builder;
        },
        insert: async (rows: Record<string, unknown>[]) => {
          if (table === 'verifications') {
            queue.push(...rows);
            return { data: null, error: null };
          }
          if (table === 'health_shares') {
            shares.push(...(rows as ShareRow[]));
            return { data: null, error: null };
          }
          throw new Error(`unexpected table ${table}`);
        },
      };
      return builder;
    },
  };

  return { db: db as unknown as Admin, cards, shares, queue };
}

const verifiedCheck = { confidence: 0.92, prevention: ['prep'], reason: 'Clear negative result' };
const pendingCheck = { confidence: 0.5, prevention: [] as string[], reason: 'Image blurry' };

describe('the card payload contract', () => {
  const facts: HealthCardFacts = { status: 'verified', hivMonth: 10, stiMonth: null, prevention: ['prep', 'condoms'] };

  test('encode → decode returns the saved facts', () => {
    assert.deepEqual(decodeCardPayload(encodeCardPayload(facts)), facts);
  });

  test('decode accepts the wire forms a bytea value can arrive in', () => {
    const encoded = encodeCardPayload(facts);
    assert.ok(encoded.startsWith('\\x'), 'the stored form is the \\x hex bytea string');
    const bytes = new TextEncoder().encode(JSON.stringify(facts));
    assert.deepEqual(decodeCardPayload(bytes), facts);
    const b64 = Buffer.from(JSON.stringify(facts), 'utf8').toString('base64');
    assert.deepEqual(decodeCardPayload(b64), facts);
    assert.deepEqual(decodeCardPayload({ ...facts }), facts);
  });

  test('decode answers null for anything that is not a card payload', () => {
    assert.equal(decodeCardPayload(null), null);
    assert.equal(decodeCardPayload(undefined), null);
    assert.equal(decodeCardPayload(''), null);
    assert.equal(decodeCardPayload('not-a-payload'), null);
    // The F2 fixture bytes (0..9) are valid bytea but not a card payload.
    assert.equal(decodeCardPayload('AAECAwQFBgcICQ=='), null);
    assert.equal(decodeCardPayload(encodeCardPayload({ ...facts, status: 'bogus' as never })), null);
    // An out-of-range month normalizes to null instead of leaking into the UI.
    assert.equal(decodeCardPayload({ ...facts, hivMonth: 13 })?.hivMonth, null);
  });

  test('the date markers parse from the string, with no timezone drift', () => {
    assert.equal(monthIndexOf('2026-11-15'), 10);
    assert.equal(monthIndexOf('2026-01-02'), 0);
    assert.equal(verifiedMonthOf('2026-11-15'), '2026-11');
    assert.equal(verifiedMonthOf('2026-12-03'), '2026-12');
    assert.equal(monthIndexOf('not-a-date'), null);
    assert.equal(verifiedMonthOf('2026-13-01'), null);
  });
});

describe('saveHealthCardUpload (the write on the encrypted schema)', () => {
  test('a first verified save writes exactly the live columns and round-trips', async () => {
    const { db, cards, queue } = fakeDb();
    const saved = await saveHealthCardUpload(db, OWNER, {
      testType: 'hiv',
      testDate: '2026-11-15',
      verification: verifiedCheck,
      consent: true,
      now: NOW,
    });
    assert.ok(saved.ok);
    assert.equal(saved.verified, true);
    assert.equal(queue.length, 0, 'a verified save never enters the review queue');

    const row = cards.get(OWNER);
    assert.ok(row);
    assert.deepEqual(
      Object.keys(row).sort(),
      ['consent_at', 'enc_payload', 'updated_at', 'user_id', 'verified_month', 'verified_tests', 'visibility'],
      'the written row carries the live columns and nothing else',
    );
    assert.equal(row.visibility, 'me');
    assert.equal(row.verified_month, '2026-11');
    assert.deepEqual(row.verified_tests, ['hiv']);
    assert.equal(row.consent_at, NOW.toISOString());
    assert.deepEqual(decodeCardPayload(row.enc_payload), {
      status: 'verified',
      hivMonth: 10,
      stiMonth: null,
      prevention: ['prep'],
    });
  });

  test('a first save without the consent action writes nothing', async () => {
    const { db, cards, queue } = fakeDb();
    const saved = await saveHealthCardUpload(db, OWNER, {
      testType: 'hiv',
      testDate: '2026-11-15',
      verification: verifiedCheck,
      consent: false,
      now: NOW,
    });
    assert.deepEqual(saved, { ok: false, error: 'consent_required' });
    assert.equal(cards.size, 0);
    assert.equal(queue.length, 0);
  });

  test('a low-confidence save goes to review and never touches the verified markers', async () => {
    const { db, cards, queue } = fakeDb();
    const saved = await saveHealthCardUpload(db, OWNER, {
      testType: 'hiv',
      testDate: '2026-11-15',
      verification: pendingCheck,
      consent: true,
      now: NOW,
    });
    assert.ok(saved.ok);
    assert.equal(saved.verified, false);

    const row = cards.get(OWNER);
    assert.ok(row);
    assert.equal(decodeCardPayload(row.enc_payload)?.status, 'pending');
    assert.equal(row.verified_month, null);
    assert.deepEqual(row.verified_tests, []);
    assert.equal(await healthCardVerified(db, OWNER), false, 'a pending card cannot be shared as verified');

    assert.equal(queue.length, 1);
    const item = queue[0];
    assert.equal(item.kind, 'health');
    assert.equal(item.status, 'open');
    assert.equal(item.user_id, OWNER);
    assert.ok(typeof item.id === 'string' && item.id.length > 0, 'the queue row carries its text id');
    assert.deepEqual(item.ai_result, {
      testType: 'hiv',
      testDate: '2026-11-15',
      confidence: 0.5,
      reason: 'Image blurry',
    });
  });

  test('a second save merges: months and verified tests accumulate, consent and visibility stay', async () => {
    const { db, cards } = fakeDb();
    await saveHealthCardUpload(db, OWNER, {
      testType: 'hiv',
      testDate: '2026-11-15',
      verification: verifiedCheck,
      consent: true,
      now: NOW,
    });
    cards.get(OWNER)!.visibility = 'share'; // the member's stored choice, made elsewhere

    const saved = await saveHealthCardUpload(db, OWNER, {
      testType: 'sti',
      testDate: '2026-12-03',
      verification: { confidence: 0.9, prevention: ['condoms'], reason: 'Panel confirmed' },
      consent: false, // consent is already on record; the flag is not needed again
      now: LATER,
    });
    assert.ok(saved.ok);

    const row = cards.get(OWNER);
    assert.ok(row);
    assert.equal(row.consent_at, NOW.toISOString(), 'consent_at is never overwritten');
    assert.equal(row.visibility, 'share', 'the stored visibility choice survives a save');
    assert.equal(row.verified_month, '2026-12');
    assert.deepEqual(row.verified_tests, ['hiv', 'sti']);
    assert.deepEqual(decodeCardPayload(row.enc_payload), {
      status: 'verified',
      hivMonth: 10,
      stiMonth: 11,
      prevention: ['condoms'],
    });
  });

  test('a pending re-upload leaves the verified markers exactly as they were', async () => {
    const { db, cards, queue } = fakeDb();
    await saveHealthCardUpload(db, OWNER, {
      testType: 'hiv',
      testDate: '2026-11-15',
      verification: verifiedCheck,
      consent: true,
      now: NOW,
    });
    const saved = await saveHealthCardUpload(db, OWNER, {
      testType: 'hiv',
      testDate: '2026-12-01',
      verification: pendingCheck,
      consent: false,
      now: LATER,
    });
    assert.ok(saved.ok);
    const row = cards.get(OWNER);
    assert.ok(row);
    assert.equal(row.verified_month, '2026-11');
    assert.deepEqual(row.verified_tests, ['hiv']);
    assert.equal(decodeCardPayload(row.enc_payload)?.status, 'pending');
    assert.equal(await healthCardVerified(db, OWNER), true, 'the earlier verification still stands');
    assert.equal(queue.length, 1);
  });

  test('an invalid test date and a failed read both write nothing', async () => {
    const { db, cards } = fakeDb();
    const badDate = await saveHealthCardUpload(db, OWNER, {
      testType: 'hiv',
      testDate: 'not-a-date',
      verification: verifiedCheck,
      consent: true,
      now: NOW,
    });
    assert.deepEqual(badDate, { ok: false, error: 'invalid_date' });
    assert.equal(cards.size, 0);

    const failing = fakeDb({ failRead: true });
    const failed = await saveHealthCardUpload(failing.db, OWNER, {
      testType: 'hiv',
      testDate: '2026-11-15',
      verification: verifiedCheck,
      consent: true,
      now: NOW,
    });
    assert.equal(failed.ok, false);
    assert.equal(!failed.ok && failed.error, 'read_failed');
    assert.equal(failing.cards.size, 0, 'a failed read never becomes a blind overwrite');
  });

  test('the round trip: owner read and granted share read return the saved card', async () => {
    const { db, cards, shares } = fakeDb();
    const saved = await saveHealthCardUpload(db, OWNER, {
      testType: 'hiv',
      testDate: '2026-11-15',
      verification: verifiedCheck,
      consent: true,
      now: NOW,
    });
    assert.ok(saved.ok);

    // The owner's own read (GET /api/health: select * by user_id).
    const { data: ownRow } = await db
      .from('health_cards')
      .select('*')
      .eq('user_id', OWNER)
      .single();
    assert.deepEqual(ownRow, cards.get(OWNER));
    assert.deepEqual(decodeCardPayload((ownRow as Record<string, unknown>).enc_payload), {
      status: 'verified',
      hivMonth: 10,
      stiMonth: null,
      prevention: ['prep'],
    });

    // The granted share read returns the same row; a stranger gets nothing.
    shares.push({ owner_id: OWNER, grantee_id: GRANTEE });
    assert.deepEqual(await readSharedHealthCard(db, OWNER, GRANTEE), ownRow);
    assert.equal(await readSharedHealthCard(db, OWNER, STRANGER), null);
    assert.equal(await healthCardVerified(db, OWNER), true);
  });
});

describe('the health surface after the write fix (source)', () => {
  const route = readFileSync('app/api/health/route.ts', 'utf8');
  const meCard = readFileSync('components/me/health-card-me.tsx', 'utf8');
  const banner = readFileSync('components/chat/health-shared-banner.tsx', 'utf8');

  test('no write or live component names a pre-rebuild health_cards column', () => {
    for (const dead of ['hiv_month', 'sti_month', 'ciphertext']) {
      assert.ok(!route.includes(dead), `health route still references ${dead}`);
      assert.ok(!meCard.includes(dead), `Me health card still references ${dead}`);
      assert.ok(!banner.includes(dead), `shared banner still references ${dead}`);
    }
    assert.ok(!route.includes("type: 'health_card'"), 'the review queue insert kept its pre-rebuild shape');
  });

  test('the route saves through the card-write helper and keeps its session guard', () => {
    assert.ok(route.includes('saveHealthCardUpload'), 'POST does not use saveHealthCardUpload');
    assert.ok(route.includes('requireUser'), 'POST lost its session guard');
    assert.ok(route.includes(".select('*')"), 'the owner read changed shape; the share read mirrors it');
  });

  test('the live components decode the payload instead of reading dead fields', () => {
    assert.ok(meCard.includes('decodeCardPayload'), 'Me health card does not decode enc_payload');
    assert.ok(banner.includes('decodeCardPayload'), 'shared banner does not decode enc_payload');
    assert.ok(meCard.includes('healthConsent'), 'the first save lost its explicit consent step');
  });

  test('an unverified member is still refused before the route runs', () => {
    const mw = readFileSync('middleware.ts', 'utf8');
    assert.ok(!mw.includes('/api/health'), 'middleware grew a health carve-out');
  });
});

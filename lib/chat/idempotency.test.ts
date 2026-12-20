import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { isUniqueViolation, parseClientMessageId } from './idempotency';
import { findMessageByClientId, type StoredMessage } from './idempotency-db';
import { supabaseAdmin } from '@/lib/db/client';

type Admin = NonNullable<typeof supabaseAdmin>;

const CONV = '33333333-3333-4333-8333-333333333333';
const SENDER = '11111111-1111-4111-8111-111111111111';

type MessageRow = {
  id: number;
  conversation_id: string;
  sender_id: string;
  client_id: string | null;
  created_at: string;
};

/**
 * A fixture dm_messages table plus the two operations the send route's
 * idempotency flow uses: the by-client-id read (through the real
 * findMessageByClientId) and an insert that enforces migration 071's unique
 * index exactly as Postgres would, answering a conflict with 23505.
 */
function fakeStore() {
  const rows: MessageRow[] = [];
  let nextId = 100;
  const db = {
    from(table: string) {
      assert.equal(table, 'dm_messages');
      return {
        select: () => {
          const filters: Record<string, unknown> = {};
          const chain = {
            eq: (col: string, value: unknown) => {
              filters[col] = value;
              return chain;
            },
            maybeSingle: async () => ({
              data:
                rows.find(
                  (r) =>
                    r.conversation_id === filters.conversation_id &&
                    r.sender_id === filters.sender_id &&
                    r.client_id === filters.client_id,
                ) ?? null,
              error: null,
            }),
          };
          return chain;
        },
      };
    },
  };
  const insert = (row: Omit<MessageRow, 'id' | 'created_at'>): { data: StoredMessage | null; error: { code: string } | null } => {
    if (
      row.client_id !== null &&
      rows.some(
        (r) =>
          r.conversation_id === row.conversation_id && r.sender_id === row.sender_id && r.client_id === row.client_id,
      )
    )
      return { data: null, error: { code: '23505' } };
    const stored: MessageRow = { ...row, id: nextId++, created_at: `2026-12-20T22:00:${rows.length}0.000Z` };
    rows.push(stored);
    return { data: { id: stored.id, created_at: stored.created_at }, error: null };
  };
  return { db: db as unknown as Admin, rows, insert };
}

/** The send route's idempotency sequence, mirrored over the fixture store. */
async function sendOnce(
  store: ReturnType<typeof fakeStore>,
  clientMessageId: unknown,
): Promise<{ status: number; body: StoredMessage & { deduplicated?: boolean } | { error: string } }> {
  const parsed = parseClientMessageId(clientMessageId);
  if (parsed.state === 'invalid') return { status: 400, body: { error: 'Invalid client message id' } };
  if (parsed.state === 'ok') {
    const existing = await findMessageByClientId(store.db, CONV, SENDER, parsed.id);
    if (existing) return { status: 200, body: { ...existing, deduplicated: true } };
  }
  const { data, error } = store.insert({
    conversation_id: CONV,
    sender_id: SENDER,
    client_id: parsed.state === 'ok' ? parsed.id : null,
  });
  if (error && parsed.state === 'ok' && isUniqueViolation(error)) {
    const existing = await findMessageByClientId(store.db, CONV, SENDER, parsed.id);
    if (existing) return { status: 200, body: { ...existing, deduplicated: true } };
  }
  if (error || !data) return { status: 500, body: { error: 'insert failed' } };
  return { status: 200, body: data };
}

describe('parseClientMessageId (the pure rule)', () => {
  test('absent stays absent, so a request without the id behaves exactly as before', () => {
    assert.deepEqual(parseClientMessageId(undefined), { state: 'absent' });
    assert.deepEqual(parseClientMessageId(null), { state: 'absent' });
  });

  test('a uuid shaped string passes through unchanged', () => {
    const id = '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d';
    assert.deepEqual(parseClientMessageId(id), { state: 'ok', id });
  });

  test('a present but malformed id is invalid, never silently dropped', () => {
    assert.deepEqual(parseClientMessageId(''), { state: 'invalid' });
    assert.deepEqual(parseClientMessageId(42), { state: 'invalid' });
    assert.deepEqual(parseClientMessageId('x'.repeat(129)), { state: 'invalid' });
    assert.deepEqual(parseClientMessageId('x'.repeat(128)), { state: 'ok', id: 'x'.repeat(128) });
  });

  test('only the Postgres unique violation code counts as a conflict', () => {
    assert.equal(isUniqueViolation({ code: '23505' }), true);
    assert.equal(isUniqueViolation({ code: 'PGRST204' }), false);
    assert.equal(isUniqueViolation(null), false);
    assert.equal(isUniqueViolation(undefined), false);
  });
});

describe('send idempotency (fixture dm_messages with the 071 unique index)', () => {
  test('an identical retry yields one row and the same message id back', async () => {
    const store = fakeStore();
    const first = await sendOnce(store, 'retry-id-1');
    const retry = await sendOnce(store, 'retry-id-1');
    assert.equal(first.status, 200);
    assert.equal(retry.status, 200);
    assert.equal(store.rows.length, 1, 'the retry stored a second copy');
    assert.equal((retry.body as StoredMessage).id, (first.body as StoredMessage).id);
    assert.equal((retry.body as { deduplicated?: boolean }).deduplicated, true);
  });

  test('two different ids yield two rows', async () => {
    const store = fakeStore();
    const a = await sendOnce(store, 'id-a');
    const b = await sendOnce(store, 'id-b');
    assert.equal(store.rows.length, 2);
    assert.notEqual((a.body as StoredMessage).id, (b.body as StoredMessage).id);
  });

  test('sends without an id keep the old behaviour, one row per send', async () => {
    const store = fakeStore();
    await sendOnce(store, undefined);
    await sendOnce(store, undefined);
    assert.equal(store.rows.length, 2);
  });

  test('the same id from another sender or in another conversation is a different message', async () => {
    const store = fakeStore();
    await sendOnce(store, 'shared-id');
    const other = store.insert({ conversation_id: '44444444-4444-4444-8444-444444444444', sender_id: SENDER, client_id: 'shared-id' });
    assert.equal(other.error, null);
    assert.equal(store.rows.length, 2);
  });
});

describe('idempotency wiring (source)', () => {
  const read = (path: string) => readFileSync(path, 'utf8');

  test('migration 071 adds the column and the partial unique index', () => {
    const sql = read('supabase/migrations/20261220233000_071_chat_client_id.sql');
    assert.ok(sql.includes('add column if not exists client_id text'));
    assert.ok(sql.includes('create unique index if not exists dm_messages_client_id_unique'));
    assert.ok(sql.includes('(conversation_id, sender_id, client_id)'));
    assert.ok(sql.includes('where client_id is not null'));
  });

  test('the send route parses, pre-checks, stores and resolves conflicts', () => {
    const route = read('app/api/chat/[conversationId]/send/route.ts');
    assert.ok(route.includes('parseClientMessageId(clientMessageId)'));
    assert.ok(route.includes('findMessageByClientId(supabaseAdmin, conv.id, session.userId, clientId.id)'));
    assert.ok(route.includes('client_id: clientId.id'), 'the insert does not store the client id');
    assert.ok(route.includes('isUniqueViolation(error)'), 'the insert conflict is not resolved');
    assert.ok(route.includes('deduplicated: true'));
    // The dedupe answer sits ahead of the rate limit refusal, so a retry of a
    // landed message never eats a 429.
    assert.ok(
      route.indexOf('findMessageByClientId') < route.indexOf('if ((count ?? 0) >= MAX_PER_MINUTE)'),
      'the dedupe lookup must run before the rate limit refusal',
    );
  });

  test('the chat client generates one id per composed message and reuses it on resend', () => {
    const chat = read('components/chat/signal-chat.tsx');
    assert.ok(chat.includes('draftClientId'), 'the client keeps no per-draft id');
    assert.ok(chat.includes('clientIdFor(text)'), 'text sends do not reuse the draft id');
    assert.ok(chat.includes('clientMessageId'), 'the send body carries no client id');
    assert.ok(chat.includes('crypto.randomUUID()'), 'ids are not generated on the client');
    // The draft entry clears only on a successful send, so the restore and
    // resend path after a failure reuses the same id.
    assert.ok(chat.includes('draftClientId.current = null'), 'the draft id is never cleared after success');
  });
});

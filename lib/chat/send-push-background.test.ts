import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';

/**
 * Coverage for the chat send performance fix (Launch Mission Wave 2,
 * Dec 20, 2026): the successful send measured a 986 ms median with the push
 * attempt riding the request. The push now runs through the platform's
 * waitUntil, registered only after the insert (and the mutual flip) is
 * durable, so the response returns without waiting on the peer's push
 * service while delivery still happens. Every guard keeps its exact place
 * and strictness; these assertions pin that order in the source, in the
 * pattern of lib/chat/anon-messaging.test.ts.
 */

const route = readFileSync('app/api/chat/[conversationId]/send/route.ts', 'utf8');

const at = (needle: string) => {
  const i = route.indexOf(needle);
  assert.ok(i >= 0, `marker missing from the send route: ${needle}`);
  return i;
};

describe('chat send: push off the response path', () => {
  test('the push chain is registered with waitUntil, never awaited', () => {
    assert.match(route, /import \{ waitUntil \} from '@vercel\/functions';/);
    assert.match(route, /waitUntil\(\s*getHandle\(session\.userId\)/);
    assert.ok(!route.includes('await getHandle'), 'the handle lookup must not be awaited');
    assert.ok(!route.includes('await sendPushToUser'), 'the push send must not be awaited');
    // Same payload and recipient as before the move.
    assert.ok(route.includes("body: 'Sent you an encrypted message'"));
    assert.ok(route.includes('sendPushToUser(peerId, {'));
  });

  test('every guard keeps its exact order ahead of the insert', () => {
    const order = [
      at('getConversationForUser(params.conversationId'), // membership in the conversation
      at('isBlocked(session.userId, peerId)'), // block check
      at('eitherHeld(session.userId, peerId)'), // protective hold check
      at("session.provider === 'anonymous'"), // anonymous photo refusal
      at('if ((count ?? 0) >= MAX_PER_MINUTE)'), // rate limit refusal
      at('.insert({'), // the durable write
      at('mutual: true'), // the mutual flip write
      at('waitUntil('), // only then the background push
      at('NextResponse.json({ id: data.id'), // the response
    ];
    const sorted = [...order].sort((a, b) => a - b);
    assert.deepEqual(order, sorted, 'guard order changed');
  });

  test('the rate-limit count still runs before the insert', () => {
    assert.ok(at("count: 'exact', head: true") < at('.insert({'));
    assert.ok(route.includes("if ((count ?? 0) >= MAX_PER_MINUTE)"));
  });
});

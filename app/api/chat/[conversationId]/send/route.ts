import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/server';
import { supabaseAdmin } from '@/lib/db/client';
import { ensureUserRow } from '@/lib/db/users';
import { getConversationForUser, getHandle, isBlocked, peerOf } from '@/lib/chat/server';
import { CHAT_PHOTOS_REGISTER_ERROR } from '@/lib/api/guard';
import { eitherHeld } from '@/lib/safety/hold-db';
import { verifiedOnlyBlocksMessage } from '@/lib/safety/verified-only-db';
import { VERIFIED_ONLY_MESSAGE_ERROR } from '@/lib/safety/verified-only';
import { sendPushToUser } from '@/lib/push/server';
import { waitUntil } from '@vercel/functions';

export const dynamic = 'force-dynamic';

const MAX_ENVELOPE_BYTES = 64 * 1024;
const MAX_PER_MINUTE = 40;

/** Stores an opaque Signal envelope. The server never sees plaintext. */
export async function POST(request: Request, { params }: { params: { conversationId: string } }) {
  const session = await getSession();
  if (!session?.userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!supabaseAdmin) return NextResponse.json({ error: 'Database not configured' }, { status: 503 });

  const conv = await getConversationForUser(params.conversationId, session.userId);
  if (!conv) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  // dm_messages.sender_id references public.users: a bare account with no row yet
  // (chat/start ensured it, but a row can predate that path) would 500 on the insert.
  await ensureUserRow(session);
  const peerId = peerOf(conv, session.userId);
  if (await isBlocked(session.userId, peerId))
    return NextResponse.json({ error: 'Not available' }, { status: 403 });
  if (await eitherHeld(session.userId, peerId))
    return NextResponse.json({ error: 'Not available' }, { status: 403 });
  // The recipient's verifiedOnly preference (matrix item 57; security audit
  // F1, Dec 20, 2026), read live on every send: an unverified sender cannot
  // send into a thread whose other member has the preference on, including a
  // thread opened before the preference was turned on. Applies to every
  // envelope kind, text and photo alike.
  if (await verifiedOnlyBlocksMessage(supabaseAdmin, session.userId, peerId))
    return NextResponse.json({ error: VERIFIED_ONLY_MESSAGE_ERROR }, { status: 403 });

  const {
    ciphertext,
    kind = 'text',
    parentMessageId,
  } = (await request.json().catch(() => ({}))) as {
    ciphertext?: string;
    kind?: string;
    parentMessageId?: number;
  };
  if (!ciphertext || typeof ciphertext !== 'string' || !/^\\x[0-9a-f]+$/i.test(ciphertext)) {
    return NextResponse.json({ error: 'ciphertext must be hex bytea' }, { status: 400 });
  }
  if (ciphertext.length > MAX_ENVELOPE_BYTES * 2)
    return NextResponse.json({ error: 'Too large' }, { status: 413 });
  // 'photo' envelopes carry a PhotoDescriptor JSON (lib/chat/photo-message.ts): the image itself
  // is an encrypted blob in storage, uploaded through the sibling /photo route before sending.
  if (kind !== 'text' && kind !== 'photo')
    return NextResponse.json({ error: 'Unsupported kind' }, { status: 400 });
  // Chat photos do not apply to anonymous sessions (owner order, Dec 20, 2026):
  // an anonymous sender may exchange text here, never a photo envelope. The
  // middleware answers the same refusal, so the message reads the same
  // whichever layer stops the call.
  if (kind === 'photo' && session.provider === 'anonymous')
    return NextResponse.json({ error: CHAT_PHOTOS_REGISTER_ERROR }, { status: 403 });

  const minuteAgo = new Date(Date.now() - 60_000).toISOString();
  const { count } = await supabaseAdmin
    .from('dm_messages')
    .select('id', { count: 'exact', head: true })
    .eq('sender_id', session.userId)
    .gte('created_at', minuteAgo);
  if ((count ?? 0) >= MAX_PER_MINUTE) return NextResponse.json({ error: 'Slow down' }, { status: 429 });

  const { data, error } = await supabaseAdmin
    .from('dm_messages')
    .insert({
      conversation_id: conv.id,
      sender_id: session.userId,
      ciphertext,
      kind,
      parent_message_id: parentMessageId ?? null,
    })
    .select('id, created_at')
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  if (!conv.mutual) {
    const senderIds = new Set(
      (
        await supabaseAdmin
          .from('dm_messages')
          .select('sender_id')
          .eq('conversation_id', conv.id)
          .then((r) => r.data ?? [])
      ).map((m) => m.sender_id),
    );
    if (senderIds.size === 2) {
      await supabaseAdmin.from('conversations').update({ mutual: true }).eq('id', conv.id);
    }
  }

  // The push attempt runs off the response path: the message is durable once
  // the insert (and the mutual flip above) has landed, so the response goes
  // back now and waitUntil keeps the invocation alive while the handle lookup
  // and the web-push round trip finish in the background. A floating promise
  // without waitUntil could be frozen before it delivered; an awaited one made
  // the sender wait on the peer's push service (the ~1 s send median measured
  // Dec 20, 2026). Delivery semantics are unchanged: same payload, same
  // recipient, failures only logged.
  waitUntil(
    getHandle(session.userId)
      .then((handle) =>
        sendPushToUser(peerId, {
          title: handle ? `@${handle}` : 'New message',
          body: 'Sent you an encrypted message',
          url: `/app/chats/${conv.id}`,
          tag: `chat-${conv.id}`,
        }),
      )
      .catch((e) => console.error('push failed', e)),
  );

  return NextResponse.json({ id: data.id, created_at: data.created_at });
}

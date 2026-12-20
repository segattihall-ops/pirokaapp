import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/server';
import { supabaseAdmin } from '@/lib/db/client';
import { getConversationForUser, isBlocked, peerOf } from '@/lib/chat/server';
import { CHAT_PHOTOS_REGISTER_ERROR } from '@/lib/api/guard';
import { eitherHeld } from '@/lib/safety/hold-db';
import { photoUrl } from '@/lib/upload/storage';

export const dynamic = 'force-dynamic';

/**
 * Encrypted chat photo blobs. The client encrypts the image on-device (see
 * lib/chat/photo-message.ts); this route only stores and re-signs the opaque blob in the
 * `photos` bucket under `users/<senderId>/chat/<uuid>.enc`. Nothing here can read a photo:
 * the key travels inside the Signal envelope, never to the server.
 */

const MAX_BLOB_BYTES = 5 * 1024 * 1024;
const KEY_RE = /^users\/([0-9a-f-]{36})\/chat\/[0-9a-f-]{36}\.enc$/i;

async function gate(conversationId: string, userId: string) {
  const conv = await getConversationForUser(conversationId, userId);
  if (!conv) return { error: NextResponse.json({ error: 'Not found' }, { status: 404 }) } as const;
  const peerId = peerOf(conv, userId);
  if ((await isBlocked(userId, peerId)) || (await eitherHeld(userId, peerId))) {
    return { error: NextResponse.json({ error: 'Not available' }, { status: 403 }) } as const;
  }
  return { conv } as const;
}

/** Store one encrypted blob for this conversation. Returns its storage key. */
export async function POST(request: Request, { params }: { params: { conversationId: string } }) {
  const session = await getSession();
  if (!session?.userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!supabaseAdmin) return NextResponse.json({ error: 'Database not configured' }, { status: 503 });
  // Chat photos do not apply to anonymous sessions (owner order, Dec 20, 2026):
  // no sending, exactly as the middleware answers before this route.
  if (session.provider === 'anonymous')
    return NextResponse.json({ error: CHAT_PHOTOS_REGISTER_ERROR }, { status: 403 });

  const g = await gate(params.conversationId, session.userId);
  if ('error' in g) return g.error;

  const form = await request.formData().catch(() => null);
  const file = form?.get('blob');
  if (!(file instanceof Blob)) return NextResponse.json({ error: 'blob required' }, { status: 400 });
  if (file.size === 0 || file.size > MAX_BLOB_BYTES) {
    return NextResponse.json({ error: 'Photo too large' }, { status: 413 });
  }

  const key = `users/${session.userId}/chat/${crypto.randomUUID()}.enc`;
  const bytes = Buffer.from(await file.arrayBuffer());
  const { error } = await supabaseAdmin.storage
    .from('photos')
    .upload(key, bytes, { contentType: 'application/octet-stream', upsert: false });
  if (error) return NextResponse.json({ error: 'Upload failed' }, { status: 500 });
  return NextResponse.json({ key });
}

/**
 * Mint a short-lived signed URL for one blob — only for a participant of this conversation,
 * only for a key owned by one of its two participants, and only when a photo message from
 * that sender actually exists here, so the route can never be used as a storage oracle.
 */
export async function GET(request: Request, { params }: { params: { conversationId: string } }) {
  const session = await getSession();
  if (!session?.userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!supabaseAdmin) return NextResponse.json({ error: 'Database not configured' }, { status: 503 });
  // And no viewing either: the anonymous tier receives no photos anywhere, so
  // a signed chat photo URL is never minted for an anonymous session.
  if (session.provider === 'anonymous')
    return NextResponse.json({ error: CHAT_PHOTOS_REGISTER_ERROR }, { status: 403 });

  const g = await gate(params.conversationId, session.userId);
  if ('error' in g) return g.error;

  const key = new URL(request.url).searchParams.get('key') ?? '';
  const m = KEY_RE.exec(key);
  if (!m) return NextResponse.json({ error: 'Invalid key' }, { status: 400 });
  const ownerId = m[1].toLowerCase();
  if (ownerId !== g.conv.a_id.toLowerCase() && ownerId !== g.conv.b_id.toLowerCase()) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  const { count } = await supabaseAdmin
    .from('dm_messages')
    .select('id', { count: 'exact', head: true })
    .eq('conversation_id', g.conv.id)
    .eq('sender_id', ownerId)
    .eq('kind', 'photo');
  if ((count ?? 0) === 0) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const url = await photoUrl(key);
  if (!url) return NextResponse.json({ error: 'Not available' }, { status: 404 });
  return NextResponse.json({ url });
}

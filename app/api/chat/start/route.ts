import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/server';
import { supabaseAdmin } from '@/lib/db/client';
import { ensureUserRow } from '@/lib/db/users';
import { track } from '@/lib/analytics/server';
import { EVENTS } from '@/lib/analytics/events';
import { rateLimit, tooMany } from '@/lib/api/rate-limit';
import { eitherHeld } from '@/lib/safety/hold-db';
import { verifiedOnlyBlocksMessage } from '@/lib/safety/verified-only-db';
import { VERIFIED_ONLY_MESSAGE_ERROR } from '@/lib/safety/verified-only';
import { getLimitState } from '@/lib/safety/moderation-db';
import { LIMIT_NEW_CHAT_ERROR } from '@/lib/safety/moderation';
import { SIGNAL_WEIGHT } from '@/lib/taste/learn';

export const dynamic = 'force-dynamic';

/** Find or create the 1:1 conversation with another user (by id or handle). */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session?.userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!supabaseAdmin) return NextResponse.json({ error: 'Database not configured' }, { status: 503 });
  if (!(await rateLimit(`chat-start:${session.userId}`, 30, 3600))) return tooMany();

  const body = (await request.json().catch(() => ({}))) as { userId?: string; handle?: string };
  let peerId = body.userId?.trim();
  if (peerId && !/^[0-9a-f-]{36}$/i.test(peerId))
    return NextResponse.json({ error: 'Invalid userId' }, { status: 400 });
  if (
    body.handle !== undefined &&
    (typeof body.handle !== 'string' || !/^@?[\w.-]{2,24}$/.test(body.handle.trim()))
  ) {
    return NextResponse.json({ error: 'Invalid handle' }, { status: 400 });
  }

  if (!peerId && body.handle) {
    const { data } = await supabaseAdmin
      .from('users')
      .select('id')
      .ilike('handle', body.handle.trim().replace(/^@/, ''))
      .is('deleted_at', null)
      .limit(1)
      .maybeSingle();
    peerId = data?.id;
  }
  if (!peerId) return NextResponse.json({ error: 'User not found' }, { status: 404 });
  if (peerId === session.userId) return NextResponse.json({ error: 'That is you' }, { status: 400 });
  void supabaseAdmin
    .from('taste_events')
    .insert({ user_id: session.userId, target_id: peerId, kind: 'chat', weight: SIGNAL_WEIGHT.chat });

  const me = session.userId;
  const { data: blocked } = await supabaseAdmin
    .from('blocks')
    .select('blocker_id')
    .or(`and(blocker_id.eq.${peerId},blocked_id.eq.${me}),and(blocker_id.eq.${me},blocked_id.eq.${peerId})`)
    .limit(1);
  if (blocked?.length) return NextResponse.json({ error: 'Not available' }, { status: 403 });
  if (await eitherHeld(me, peerId)) return NextResponse.json({ error: 'Not available' }, { status: 403 });

  // The recipient's verifiedOnly preference (matrix item 57; security audit
  // F1, Dec 20, 2026): a member who opted into verified-only contact refuses
  // a conversation start from anyone who is not ID verified, anonymous
  // sessions included. Checked before the existing-conversation return, so
  // turning the preference on also closes the start path into a thread that
  // already exists; the send route applies the same rule per message.
  if (await verifiedOnlyBlocksMessage(supabaseAdmin, me, peerId))
    return NextResponse.json({ error: VERIFIED_ONLY_MESSAGE_ERROR }, { status: 403 });

  const { data: existing } = await supabaseAdmin
    .from('conversations')
    .select('id')
    .or(`and(a_id.eq.${me},b_id.eq.${peerId}),and(a_id.eq.${peerId},b_id.eq.${me})`)
    .limit(1)
    .maybeSingle();
  if (existing) return NextResponse.json({ id: existing.id, created: false });

  // The limit rung (Account standing: "Messaging new people paused for 7 days").
  // Existing conversations stay open; only opening one with someone new is
  // refused, and only while the limit window is live at read time.
  const limit = await getLimitState(supabaseAdmin, me);
  if (limit.limited) return NextResponse.json({ error: LIMIT_NEW_CHAT_ERROR }, { status: 403 });

  await ensureUserRow(session);

  const { data: created, error } = await supabaseAdmin
    .from('conversations')
    .insert({ a_id: me, b_id: peerId })
    .select('id')
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  void track({ userId: me, event: EVENTS.chat_started, props: { by: body.handle ? 'handle' : 'id' } });
  return NextResponse.json({ id: created.id, created: true });
}

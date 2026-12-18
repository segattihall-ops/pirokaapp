import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth/server';
import { supabaseAdmin } from '@/lib/db/client';
import { ensureUserRow } from '@/lib/db/users';

export const dynamic = 'force-dynamic';

const Body = z.object({
  subscription: z.object({
    endpoint: z.string().url().startsWith('https://').max(2048),
    keys: z.object({ p256dh: z.string().min(1), auth: z.string().min(1) }),
  }),
  userAgent: z.string().max(500).optional(),
});

export async function POST(request: Request) {
  const session = await getSession();
  if (!session?.userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  // Access matrix item 47 (approved Dec 17, 2026): a push subscription binds to
  // an account so it survives sessions — anonymous sessions hold no account.
  if (session.provider === 'anonymous')
    return NextResponse.json({ error: 'Create a free account to enable notifications' }, { status: 403 });
  if (!supabaseAdmin) return NextResponse.json({ error: 'Database not configured' }, { status: 503 });

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid subscription' }, { status: 400 });
  const { subscription, userAgent } = parsed.data;

  await ensureUserRow(session);
  const { error } = await supabaseAdmin.from('push_subscriptions').upsert(
    {
      user_id: session.userId,
      endpoint: subscription.endpoint,
      p256dh: subscription.keys.p256dh,
      auth: subscription.keys.auth,
      user_agent: userAgent ?? null,
    },
    { onConflict: 'endpoint' },
  );
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request) {
  const session = await getSession();
  if (!session?.userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!supabaseAdmin) return NextResponse.json({ ok: true });

  const { endpoint } = (await request.json().catch(() => ({}))) as { endpoint?: string };
  if (!endpoint) return NextResponse.json({ error: 'endpoint required' }, { status: 400 });

  await supabaseAdmin.from('push_subscriptions').delete().eq('user_id', session.userId).eq('endpoint', endpoint);
  return NextResponse.json({ ok: true });
}

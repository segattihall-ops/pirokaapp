import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/db/client';
import { requireUser } from '@/lib/api/guard';
import { signOutServer } from '@/lib/auth/server';
import { sendEmail } from '@/lib/email';
import { templates } from '@/lib/email/templates';
import { track } from '@/lib/analytics/server';
import { EVENTS } from '@/lib/analytics/events';
import { withApi } from '@/lib/errors/server';

export const dynamic = 'force-dynamic';

/**
 * Delete my account for good: photos in storage, every row that references me (cascades), then the auth user.
 * Reports and moderation actions about me stay, with the user reference cleared. Not reversible.
 */
export const DELETE = withApi('/api/me/account', async (request: Request) => {
  const g = await requireUser();
  if (g.error) return g.error;
  const me = g.session.userId;
  const db = supabaseAdmin!;

  const { confirm } = (await request.json().catch(() => ({}))) as { confirm?: unknown };
  if (confirm !== 'DELETE') return NextResponse.json({ error: 'Type DELETE to confirm' }, { status: 400 });

  // Capture what we need for the goodbye email before the row disappears.
  const { data: before } = await db
    .from('users')
    .select('email, plan, created_at')
    .eq('id', me)
    .maybeSingle();
  const email = g.session.email ?? (before?.email as string | null) ?? null;

  // Storage: everything under users/<id>/
  const prefix = `users/${me}`;
  const { data: dirs } = await db.storage.from('photos').list(`${prefix}/photos`, { limit: 100 });
  const keys = (dirs ?? []).filter((f) => f.name).map((f) => `${prefix}/photos/${f.name}`);
  if (keys.length)
    await db.storage
      .from('photos')
      .remove(keys)
      .catch((e) => console.error('storage cleanup', e));

  // Analytics row first: the users FK is `on delete set null`, so the event survives as anonymous.
  await track({
    userId: me,
    event: EVENTS.account_deleted,
    props: {
      plan: String(before?.plan ?? 'free'),
      ageDays: before?.created_at
        ? Math.round((Date.now() - new Date(before.created_at as string).getTime()) / 86400_000)
        : null,
    },
  });

  // Rows: the users row cascades to photos, statuses, locations, favourites, trips, album, notifications,
  // push subscriptions, signal keys, conversations and messages.
  await db.from('audit_log').insert({ actor_id: me, action: 'account.delete', target: me });
  const { error } = await db.from('users').delete().eq('id', me);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const { error: authErr } = await db.auth.admin.deleteUser(me);
  if (authErr) console.error('auth delete failed', authErr.message);

  // Awaited on purpose: a fire-and-forget goodbye send can be dropped when the function freezes
  // after the response (proven Dec 23, 2026: log rows landing ~50s late). sendEmail never throws
  // and logs its own outcome, so awaiting records the real result without failing the deletion.
  if (email)
    await sendEmail({ to: email, userId: null, template: 'accountDeleted', ...templates.accountDeleted() });

  await signOutServer().catch(() => {});
  return NextResponse.json({ ok: true });
});

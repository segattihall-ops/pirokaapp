import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireUser } from '@/lib/api/guard';
import { rateLimit, tooMany } from '@/lib/api/rate-limit';
import { supabaseAdmin } from '@/lib/db/client';
import { ensureUserRow } from '@/lib/db/users';
import { HEAT_REPORTS_TO_HIDE } from '@/lib/heat-alert';

export const dynamic = 'force-dynamic';

/**
 * Report a heat alert (owner order, Dec 19, 2026). Anyone who passed the
 * consent card may report one, the same tier as the safety primitives, and
 * the filing lands in the existing moderation path: a row in public.reports
 * against the alerting member, with the alert id in the evidence, plus the
 * audit log entry the report route writes. The per alert reporter count
 * lives in heat_alert_reports; at 3 distinct reporters the alert is hidden
 * for moderation review. A hide is a pause for a person to look, never a ban
 * decision.
 */
const Body = z.object({ alertId: z.string().uuid() });

export async function POST(request: Request) {
  const g = await requireUser();
  if (g.error) return g.error;
  if (!supabaseAdmin) return NextResponse.json({ error: 'Not configured' }, { status: 503 });
  const db = supabaseAdmin;

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid report' }, { status: 400 });
  if (!(await rateLimit(`heat-report:${g.session.userId}`, 10, 3600))) return tooMany();

  const { data: alert } = await db
    .from('heat_alerts')
    .select('id, user_id, hidden_at')
    .eq('id', parsed.data.alertId)
    .maybeSingle();
  if (!alert) return NextResponse.json({ error: 'Alert not found' }, { status: 404 });
  if (alert.user_id === g.session.userId) {
    return NextResponse.json({ error: 'You cannot report your own alert' }, { status: 400 });
  }

  await ensureUserRow(g.session);
  // One report per member per alert; a repeat tap is answered as already filed.
  const { error: linkError } = await db
    .from('heat_alert_reports')
    .insert({ alert_id: alert.id, reporter_id: g.session.userId });
  if (linkError) {
    if (linkError.code === '23505') return NextResponse.json({ ok: true, already: true });
    return NextResponse.json({ error: linkError.message }, { status: 500 });
  }

  const { data: filed } = await db
    .from('reports')
    .insert({
      reporter_id: g.session.userId,
      target_id: alert.user_id,
      reason: 'spam',
      details: 'Reported from a heat alert on the map.',
      evidence: { heatAlertId: alert.id },
      status: 'open',
    })
    .select('id')
    .single();
  if (filed) {
    await db.from('audit_log').insert({
      actor_id: g.session.userId,
      action: 'report.filed',
      target: filed.id,
      target_user_id: alert.user_id,
      details: { reason: 'spam', heatAlertId: alert.id },
    });
  }

  const { count } = await db
    .from('heat_alert_reports')
    .select('reporter_id', { count: 'exact', head: true })
    .eq('alert_id', alert.id);
  const reporters = count ?? 0;
  const hide = reporters >= HEAT_REPORTS_TO_HIDE && !alert.hidden_at;
  await db
    .from('heat_alerts')
    .update(hide ? { report_count: reporters, hidden_at: new Date().toISOString() } : { report_count: reporters })
    .eq('id', alert.id);

  return NextResponse.json({ ok: true, hidden: hide || Boolean(alert.hidden_at) });
}

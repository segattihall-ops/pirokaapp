import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/db/client';
import { requireAdmin } from '@/lib/admin/guard';
import { sortReportQueue } from '@/lib/safety/reasons';

export const dynamic = 'force-dynamic';

const STATUSES = ['open', 'under_review', 'resolved', 'dismissed'] as const;

type PublicForm = {
  link: string | null;
  contactEmail: string | null;
  label: string | null;
  tida: {
    signature: string | null;
    capacity: 'self' | 'authorized' | null;
    receivedAt: string | null;
    deadlineAt: string | null;
  } | null;
} | null;
function publicForm(evidence: unknown): PublicForm {
  const e = evidence as Record<string, unknown> | null;
  if (!e || e.source !== 'public_form') return null;
  const raw = e.tida as Record<string, unknown> | null;
  const capacity = raw?.capacity === 'self' || raw?.capacity === 'authorized' ? raw.capacity : null;
  return {
    link: typeof e.link === 'string' ? e.link : null,
    contactEmail: typeof e.contact_email === 'string' ? e.contact_email : null,
    label: typeof e.public_label === 'string' ? e.public_label : null,
    tida: raw
      ? {
          signature: typeof raw.signature === 'string' ? raw.signature : null,
          capacity,
          receivedAt: typeof raw.received_at === 'string' ? raw.received_at : null,
          deadlineAt: typeof raw.deadline_at === 'string' ? raw.deadline_at : null,
        }
      : null,
  };
}

export async function GET(request: Request) {
  const g = await requireAdmin();
  if ('response' in g) return g.response;
  if (!supabaseAdmin) return NextResponse.json({ error: 'Database not configured' }, { status: 503 });

  const status = new URL(request.url).searchParams.get('status');
  let q = supabaseAdmin
    .from('reports')
    .select(
      'id, reporter_id, target_id, reason, details, evidence, reporter_ip, status, created_at, resolved_at, target:users!reports_target_id_fkey(handle), reporter:users!reports_reporter_id_fkey(handle)',
    )
    .order('created_at', { ascending: false })
    .limit(200);
  if (status && (STATUSES as readonly string[]).includes(status)) q = q.eq('status', status);

  const { data, error } = await q;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const one = (v: unknown) => (Array.isArray(v) ? v[0] : v) as { handle: string | null } | null;
  const reports = sortReportQueue(
    (data ?? []).map((r) => ({
      id: r.id,
      reporterId: r.reporter_id,
      reporterHandle: one(r.reporter)?.handle ?? null,
      targetId: r.target_id,
      targetHandle: one(r.target)?.handle ?? null,
      reason: r.reason,
      details: r.details,
      status: r.status,
      createdAt: r.created_at,
      resolvedAt: r.resolved_at,
      // Moderator-only: best-effort IP captured when the report was filed (null if unavailable).
      reporterIp: r.reporter_ip ?? null,
      // Public-form reports carry what moderators need to find the content and reply.
      publicForm: publicForm(r.evidence),
      // Reports from active ambassadors carry the priority mark stamped at filing time.
      ambassadorPriority:
        (r.evidence as Record<string, unknown> | null)?.ambassadorPriority === true,
    })),
  );
  return NextResponse.json({ reports });
}

export async function PATCH(request: Request) {
  const g = await requireAdmin();
  if ('response' in g) return g.response;
  if (!supabaseAdmin) return NextResponse.json({ error: 'Database not configured' }, { status: 503 });

  const { id, status } = (await request.json().catch(() => ({}))) as { id?: string; status?: string };
  if (!id || !status || !(STATUSES as readonly string[]).includes(status)) {
    return NextResponse.json({ error: 'id and a valid status are required' }, { status: 400 });
  }
  const closing = status === 'resolved' || status === 'dismissed';
  const { error } = await supabaseAdmin
    .from('reports')
    .update({
      status,
      resolved_at: closing ? new Date().toISOString() : null,
      resolved_by: closing ? g.session.userId : null,
      // Privacy: the reporter's IP exists only to triage an open report — drop it once the report closes.
      ...(closing ? { reporter_ip: null } : {}),
    })
    .eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await supabaseAdmin.from('audit_log').insert({
    actor_id: g.session.userId,
    action: `report.${status}`,
    target: id,
    details: null,
  });
  return NextResponse.json({ ok: true });
}

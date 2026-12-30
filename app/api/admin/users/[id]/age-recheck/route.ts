import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/db/client';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireAdmin } from '@/lib/admin/guard';
import { isUuid } from '@/lib/api/guard';
import { withApi } from '@/lib/errors/server';

export const dynamic = 'force-dynamic';

type Ctx = { params: { id: string } };

/**
 * Revokes a user's 18+ status and demands an ID-document check (used when an account is reported
 * as underage). The user is locked out of the app until the ID-only Didit workflow approves them.
 */
export const POST = withApi('/api/admin/users/[id]/age-recheck', async (request: Request, { params }: Ctx) => {
  const g = await requireAdmin();
  if ('response' in g) return g.response;
  if (!isUuid(params.id)) return NextResponse.json({ error: 'Invalid id' }, { status: 400 });
  if (params.id === g.session.userId) return NextResponse.json({ error: 'Cannot re-check yourself' }, { status: 400 });
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: 'Database not configured' }, { status: 503 });

  const { reason } = (await request.json().catch(() => ({}))) as { reason?: string };
  // age_recheck_session is cleared so an earlier bound session can't be reused; the next
  // /api/age/start binds a new one. Nulling it here keeps the re-check honest if it is re-run.
  const { error } = await admin.auth.admin.updateUserById(params.id, {
    app_metadata: {
      age_verified: false,
      age_method: null,
      id_verified: false,
      age_recheck: true,
      age_recheck_session: null,
    },
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Keep the canonical gate facts (public.users.age_verified and id_verified, the second
  // read by the ambassador activation gate) in step with the revocation above, and drop
  // verified_at with them so the verified badge disappears at once.
  const { error: rowError } = await supabaseAdmin!
    .from('users')
    .update({ age_verified: false, id_verified: false, verified_at: null })
    .eq('id', params.id);
  if (rowError) return NextResponse.json({ error: rowError.message }, { status: 500 });

  await supabaseAdmin?.from('audit_log').insert({
    actor_id: g.session.userId,
    action: 'age.recheck_required',
    target: params.id,
    target_user_id: params.id,
    details: { reason: reason?.slice(0, 300) ?? null },
  });
  return NextResponse.json({ ok: true });
});

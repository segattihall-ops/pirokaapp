import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireUser } from '@/lib/api/guard';
import { supabaseAdmin } from '@/lib/db/client';
import { isMissingSchema, schemaPendingResponse } from '@/lib/db/schema-errors';
import { loadTasteRow, refreshTasteProfile } from '@/lib/suggestions/server';
import { trackAsync } from '@/lib/analytics/server';

export const dynamic = 'force-dynamic';

/**
 * The member's own suggestions switch and clear control (spec section 7).
 * Off stops the learning as well as the showing: the refresh paths skip a
 * member whose switch is off, and this route records the opt out. Clear
 * wipes the aggregate and the member's impression rows on the spot, so the
 * pass history goes with the learned traits.
 */
export async function GET() {
  const g = await requireUser();
  if (g.error) return g.error;
  const row = await loadTasteRow(g.session.userId);
  return NextResponse.json({
    enabled: row?.suggestions_enabled !== false,
    hasTaste: Boolean(row && (row.signal_count ?? 0) > 0),
  });
}

const Patch = z.object({ enabled: z.boolean() });

export async function PATCH(request: Request) {
  const g = await requireUser();
  if (g.error) return g.error;
  const parsed = Patch.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid preferences' }, { status: 400 });
  const { error } = await supabaseAdmin!
    .from('taste_profiles')
    .upsert(
      { user_id: g.session.userId, suggestions_enabled: parsed.data.enabled, updated_at: new Date().toISOString() },
      { onConflict: 'user_id' },
    );
  if (error) {
    if (isMissingSchema(error)) return NextResponse.json(schemaPendingResponse('075_suggestions_v1'), { status: 503 });
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (!parsed.data.enabled) {
    trackAsync({ userId: g.session.userId, event: 'suggestions_optout', path: '/api/me/suggestions' });
  } else {
    await refreshTasteProfile(g.session.userId);
  }
  return NextResponse.json({ enabled: parsed.data.enabled });
}

export async function DELETE() {
  const g = await requireUser();
  if (g.error) return g.error;
  const db = supabaseAdmin!;
  const [{ error: tasteError }, { error: impError }] = await Promise.all([
    db.from('taste_profiles').delete().eq('user_id', g.session.userId),
    db.from('suggestion_impressions').delete().eq('viewer_id', g.session.userId),
  ]);
  const error = tasteError ?? impError;
  if (error) {
    if (isMissingSchema(error)) return NextResponse.json(schemaPendingResponse('075_suggestions_v1'), { status: 503 });
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, enabled: true, hasTaste: false });
}

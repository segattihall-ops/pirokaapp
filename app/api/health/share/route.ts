import { NextResponse } from 'next/server';
import { z } from 'zod';
import { supabaseAdmin } from '@/lib/db/client';
import { requireUser } from '@/lib/api/guard';
import { healthCardVerified, readSharedHealthCard } from '@/lib/health/card-read';

export const dynamic = 'force-dynamic';

const ShareSchema = z.object({
  granteeId: z.string().uuid(),
});

export async function POST(request: Request) {
  const g = await requireUser();
  if (g.error) return g.error;
  const userId = g.session.userId;
  // Sharing the card is using the health card, an ID-verification overlay feature
  // (Dec 30, 2026): the same gate as the upload itself, here at the feature.
  if (!g.session.idVerified) {
    return NextResponse.json(
      { error: 'ID verification is required to use the health card' },
      { status: 403 },
    );
  }

  try {
    const body = await request.json();
    const parsed = ShareSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues }, { status: 400 });

    const { granteeId } = parsed.data;
    if (!supabaseAdmin) return NextResponse.json({ error: 'Not configured' }, { status: 503 });

    // Check that user has a verified health card. The encrypted schema keeps
    // the verification marker in verified_month; the old `status` column no
    // longer exists (security audit F2, Dec 20, 2026).
    if (!(await healthCardVerified(supabaseAdmin, userId))) {
      return NextResponse.json({ error: 'Health card not verified' }, { status: 403 });
    }

    // Create share record
    const { data, error } = await supabaseAdmin
      .from('health_shares')
      .insert([{ owner_id: userId, grantee_id: granteeId }])
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({ share: data }, { status: 201 });
  } catch (err) {
    console.error('health share error:', err);
    return NextResponse.json({ error: 'Failed to share health status' }, { status: 500 });
  }
}

export async function GET(request: Request) {
  const g = await requireUser();
  if (g.error) return g.error;
  const userId = g.session.userId;

  try {
    if (!supabaseAdmin) return NextResponse.json({ error: 'Not configured' }, { status: 503 });

    // `?owner=<uuid>`: fetch that member's health card, but only if they have shared it with
    // me. Used to surface a shared card to the recipient inside a chat thread.
    // The read runs on the encrypted schema through lib/health/card-read
    // (security audit F2, Dec 20, 2026): the same row the owner's own
    // GET /api/health returns, and null whenever no live share grants it.
    const ownerParam = new URL(request.url).searchParams.get('owner');
    if (ownerParam) {
      const owner = z.string().uuid().safeParse(ownerParam);
      if (!owner.success) return NextResponse.json({ error: 'Invalid owner' }, { status: 400 });

      const card = await readSharedHealthCard(supabaseAdmin, owner.data, userId);
      return NextResponse.json({ card }, { headers: { 'Cache-Control': 'private, no-store' } });
    }

    const { data, error } = await supabaseAdmin
      .from('health_shares')
      .select('owner_id, grantee_id, shared_at')
      .or(`owner_id.eq.${userId},grantee_id.eq.${userId}`)
      .order('shared_at', { ascending: false });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    // Separate shares I own and shares granted to me
    const owned = data.filter((s: any) => s.owner_id === userId);
    const granted = data.filter((s: any) => s.grantee_id === userId);

    return NextResponse.json({ owned, granted });
  } catch (err) {
    console.error('health shares list error:', err);
    return NextResponse.json({ error: 'Failed to list shares' }, { status: 500 });
  }
}

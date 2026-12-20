import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/server';
import { supabaseAdmin } from '@/lib/db/client';

export const dynamic = 'force-dynamic';

/**
 * The member's own age check label (users.age_check_status, written by the
 * Didit webhook), so the entry verify step can show the declined state
 * instead of silently returning the member to the start of the check (QA
 * matrix scenario 4 gap, Dec 20, 2026). Only the label travels; Didit gives
 * the member no reason codes and this route invents none. The route sits in
 * the middleware pregate with the rest of /api/age, so a signed-in member
 * who has not passed yet can read it. A failed read answers null, which the
 * verify step renders as no extra state, the behaviour before this route
 * existed.
 */
export async function GET() {
  const session = await getSession();
  if (!session?.userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!supabaseAdmin) return NextResponse.json({ status: null });
  const { data, error } = await supabaseAdmin
    .from('users')
    .select('age_check_status')
    .eq('id', session.userId)
    .maybeSingle();
  if (error) {
    console.error('age status: lookup failed', error.code, error.message);
    return NextResponse.json({ status: null });
  }
  const status = (data as { age_check_status?: unknown } | null)?.age_check_status;
  return NextResponse.json({ status: typeof status === 'string' ? status : null });
}

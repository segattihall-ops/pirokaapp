import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth/server';
import { supabaseAdmin } from '@/lib/db/client';
import { getSuggestions } from '@/lib/suggestions/server';
import { trackAsync } from '@/lib/analytics/server';
import { rateLimit, tooMany } from '@/lib/api/rate-limit';

export const dynamic = 'force-dynamic';

/**
 * "Pra você" suggestions v1. Logged in members only: an anonymous session
 * learns nothing and receives no personalised order, so the route answers
 * with suggestions off and the client keeps its default order, near and
 * recent first. The response carries ids and scores only; every profile
 * fact still comes from the nearby read, under its own visibility rules.
 */
export async function GET(request: Request) {
  const session = await getSession();
  if (!session?.userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!supabaseAdmin) return NextResponse.json({ enabled: false, section: [], order: [], scores: {} });
  if (session.provider === 'anonymous') {
    return NextResponse.json({ enabled: false, section: [], order: [], scores: {} });
  }
  if (!(await rateLimit(`suggestions:${session.userId}`, 60, 60))) return tooMany();

  const q = new URL(request.url).searchParams;
  const lat = Number(q.get('lat'));
  const lon = Number(q.get('lon'));
  const radius = Math.min(Math.max(Number(q.get('radius') ?? 5000), 500), 50000);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    return NextResponse.json({ error: 'lat and lon required' }, { status: 400 });
  }

  const result = await getSuggestions(session.userId, { lat, lon, radiusM: radius });
  if (result.enabled && result.section.length) {
    trackAsync({
      userId: session.userId,
      event: 'suggestion_shown',
      props: { count: result.section.length },
      path: '/api/suggestions',
    });
  }
  return NextResponse.json(result);
}

const Click = z.object({ targetId: z.string().uuid() });

/** A tap on a profile inside the section. Recorded for measurement only. */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session?.userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (session.provider === 'anonymous') return NextResponse.json({ ok: true });
  const parsed = Click.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid target' }, { status: 400 });
  trackAsync({
    userId: session.userId,
    event: 'suggestion_clicked',
    props: { target: parsed.data.targetId },
    path: '/api/suggestions',
  });
  return NextResponse.json({ ok: true });
}

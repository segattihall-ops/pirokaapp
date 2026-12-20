import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireUser } from '@/lib/api/guard';
import { rateLimit, tooMany } from '@/lib/api/rate-limit';
import { supabaseAdmin } from '@/lib/db/client';
import { ensureUserRow } from '@/lib/db/users';
import { nearestLaunchCity } from '@/lib/geo/cities';
import { positionEmoji } from '@/lib/design/icon-paths';
import {
  HEAT_MINUTES,
  HEAT_REGISTER_ERROR,
  heatStateFrom,
  type HeatAlertCard,
  type HeatAlertRow,
  type HeatState,
} from '@/lib/heat-alert';
import { eitherHeld, heldAmong } from '@/lib/safety/hold-db';
import { displayName, userCards } from '@/lib/users/cards';
import type { Session } from '@/lib/auth/types';

export const dynamic = 'force-dynamic';

/**
 * Heat alerts (owner order, Dec 19, 2026): a registered member fires one when
 * they are ready right now. For 15 minutes their pin turns red and pulses and
 * a red banner shows at the top of the map and Nearby for everyone in the
 * area, and a new alert pulses the edge of nearby screens once. Reads sit in
 * the consented family (anonymous visitors see the banner, with no photo,
 * like every other surface); firing sits at the registered tier, enforced in
 * the middleware and repeated here so a call that reaches the route without
 * that layer still gets the register message, never the age message.
 *
 * The limits are lib/heat-alert.ts and are enforced here on the server: one
 * active alert per member, a 4 hour cooldown from the end of the last alert,
 * and a cap of 3 alerts in any rolling 24 hours. The alert carries no text of
 * its own; the card below only restates what the profile already shows.
 */

type AlertRow = HeatAlertRow & { user_id: string; city: string };

const ROW_COLS = 'id, user_id, city, created_at, expires_at, cancelled_at, hidden_at';

async function myRows(userId: string): Promise<HeatAlertRow[]> {
  const since = new Date(Date.now() - 48 * 3600_000).toISOString();
  const { data } = await supabaseAdmin!
    .from('heat_alerts')
    .select(ROW_COLS)
    .eq('user_id', userId)
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(10);
  return (data ?? []) as HeatAlertRow[];
}

async function myState(userId: string): Promise<HeatState> {
  return heatStateFrom(await myRows(userId), Date.now());
}

/**
 * Active alerts inside the viewer's nearby set. The area is the same
 * nearby_users read the map itself uses, with the same radius clamps as
 * /api/nearby, so the banner never covers anyone the map would not show.
 */
async function areaAlerts(
  session: Session,
  lat: number,
  lon: number,
  radius: number,
): Promise<HeatAlertCard[]> {
  const db = supabaseAdmin!;
  const { data: rows, error } = await db.rpc('nearby_users', {
    user_lat: lat,
    user_lon: lon,
    radius_m: Math.round(radius),
    requester_id: session.userId,
    limit_count: 200,
  });
  if (error || !rows?.length) return [];
  const distanceOf = new Map<string, number>(
    (rows as { id: string; distance_m: number }[]).map((r) => [r.id, Math.round(r.distance_m)]),
  );
  const ids = [...distanceOf.keys()];
  const nowIso = new Date().toISOString();
  const [{ data: alerts }, held, { data: profiles }] = await Promise.all([
    db
      .from('heat_alerts')
      .select(ROW_COLS)
      .in('user_id', ids)
      .gt('expires_at', nowIso)
      .is('cancelled_at', null)
      .is('hidden_at', null)
      .order('created_at', { ascending: false }),
    heldAmong(ids),
    db.from('users').select('id, position_marks').in('id', ids),
  ]);
  const live = ((alerts ?? []) as AlertRow[]).filter((a) => !held.has(a.user_id));
  if (!live.length) return [];
  const cards = await userCards(
    live.map((a) => a.user_id),
    session,
  );
  const positionOf = new Map(
    (profiles ?? []).map((p) => [
      p.id as string,
      ((p.position_marks as string[] | null) ?? []).map(positionEmoji).find(Boolean) ?? null,
    ]),
  );
  return live
    .map((a) => {
      const card = cards.get(a.user_id);
      return {
        id: a.id,
        userId: a.user_id,
        name: displayName(card?.handle),
        handle: card?.handle ?? null,
        // userCards applied the photo rule for this viewer: an anonymous
        // session receives no photo for anyone, here as everywhere.
        photo: card?.photo ?? null,
        intent: card?.intent ?? null,
        positionEmoji: positionOf.get(a.user_id) ?? null,
        distanceM: distanceOf.get(a.user_id) ?? null,
        expiresAt: a.expires_at,
        mine: a.user_id === session.userId,
      } satisfies HeatAlertCard;
    })
    .sort((x, y) => (x.distanceM ?? Infinity) - (y.distanceM ?? Infinity));
}

/** Read: the area's live alerts plus the viewer's own heat state. */
export async function GET(request: Request) {
  const g = await requireUser();
  if (g.error) return g.error;
  if (!supabaseAdmin) return NextResponse.json({ error: 'Not configured' }, { status: 503 });
  const q = new URL(request.url).searchParams;
  const lat = Number(q.get('lat'));
  const lon = Number(q.get('lon'));
  const radius = Math.min(Math.max(Number(q.get('radius') ?? 5000) || 5000, 500), 50000);
  const hasFix =
    Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
  const [alerts, mine] = await Promise.all([
    hasFix ? areaAlerts(g.session, lat, lon, radius) : Promise.resolve([] as HeatAlertCard[]),
    myState(g.session.userId),
  ]);
  return NextResponse.json(
    { alerts, mine, viewer: { registered: g.session.provider !== 'anonymous' } },
    { headers: { 'Cache-Control': 'private, no-store' } },
  );
}

const FireBody = z.object({
  lat: z.number().min(-90).max(90).optional(),
  lon: z.number().min(-180).max(180).optional(),
});

/** Fire: registered members only, every limit checked here on the server. */
export async function POST(request: Request) {
  const g = await requireUser();
  if (g.error) return g.error;
  if (!supabaseAdmin) return NextResponse.json({ error: 'Not configured' }, { status: 503 });
  if (g.session.provider === 'anonymous') {
    return NextResponse.json({ error: HEAT_REGISTER_ERROR }, { status: 403 });
  }
  if (!(await rateLimit(`heat-alert:${g.session.userId}`, 10, 60))) return tooMany();

  const parsed = FireBody.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid position' }, { status: 400 });

  if (await eitherHeld(g.session.userId)) {
    return NextResponse.json({ error: 'Not available' }, { status: 403 });
  }

  const state = await myState(g.session.userId);
  if (state.active) {
    return NextResponse.json(
      { error: 'Your heat alert is already live.', mine: state },
      { status: 409 },
    );
  }
  if (!state.canFire) {
    const at = state.nextAt
      ? new Date(state.nextAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
      : '';
    return NextResponse.json(
      {
        error:
          state.blockedBy === 'cap'
            ? `You have used all 3 heat alerts for now. The next one opens at ${at}.`
            : `Your next heat alert opens at ${at}.`,
        mine: state,
      },
      { status: 429 },
    );
  }

  await ensureUserRow(g.session);
  const now = new Date();
  const city = nearestLaunchCity(parsed.data.lat ?? NaN, parsed.data.lon ?? NaN);
  const { data, error } = await supabaseAdmin
    .from('heat_alerts')
    .insert({
      city: city.slug,
      user_id: g.session.userId,
      created_at: now.toISOString(),
      expires_at: new Date(now.getTime() + HEAT_MINUTES * 60_000).toISOString(),
    })
    .select(ROW_COLS)
    .single();
  if (error || !data) return NextResponse.json({ error: 'Failed to send the alert' }, { status: 500 });

  const mine = await myState(g.session.userId);
  return NextResponse.json({ alert: data, mine }, { status: 201 });
}

/** Stop your own alert early. The cooldown still counts from here. */
export async function DELETE() {
  const g = await requireUser();
  if (g.error) return g.error;
  if (!supabaseAdmin) return NextResponse.json({ error: 'Not configured' }, { status: 503 });
  if (g.session.provider === 'anonymous') {
    return NextResponse.json({ error: HEAT_REGISTER_ERROR }, { status: 403 });
  }
  const nowIso = new Date().toISOString();
  await supabaseAdmin
    .from('heat_alerts')
    .update({ cancelled_at: nowIso })
    .eq('user_id', g.session.userId)
    .gt('expires_at', nowIso)
    .is('cancelled_at', null)
    .is('hidden_at', null);
  return NextResponse.json({ mine: await myState(g.session.userId) });
}

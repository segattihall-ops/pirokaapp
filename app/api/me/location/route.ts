import { NextResponse } from 'next/server';
import { z } from 'zod';
import crypto from 'crypto';
import { getSession } from '@/lib/auth/server';
import { saveLocation, supabaseAdmin } from '@/lib/db/client';
import { ensureUserRow } from '@/lib/db/users';
import { fuzzLocation } from '@/lib/geo/fuzz';
import { stableFuzzSeedHex } from '@/lib/geo/fuzz-session';
import { ACTIVE_PRESENCE_MS } from '@/lib/geo/presence';
import { isRiskRegion } from '@/lib/geo/risk';
import { eitherHeld } from '@/lib/safety/hold-db';

export const dynamic = 'force-dynamic';

const Body = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  countryCode: z.string().length(2).optional(),
});

/** Stores the true position server-side and returns only the fuzzed public one. */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session?.userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!supabaseAdmin) return NextResponse.json({ error: 'Database not configured' }, { status: 503 });

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid coordinates' }, { status: 400 });
  const { lat, lng, countryCode } = parsed.data;

  // A held, suspended or removed member publishes nothing: every read surface
  // already filters them out, so a write that returns success here would be a
  // lie. Same refusal family as the other hold refusals.
  const { data: meRow } = await supabaseAdmin
    .from('users')
    .select('mod_step, deleted_at')
    .eq('id', session.userId)
    .maybeSingle();
  if (
    meRow?.deleted_at ||
    meRow?.mod_step === 'suspended' ||
    meRow?.mod_step === 'removed' ||
    (await eitherHeld(session.userId))
  ) {
    return NextResponse.json({ error: 'Not available' }, { status: 403 });
  }

  await ensureUserRow(session);

  // Automatic refresh/resume must not create independent public offsets that can be averaged
  // back toward true_geo. Reuse the existing publication seed until that location row is deleted.
  const { data: existing, error: seedReadError } = await supabaseAdmin
    .from('locations')
    .select('fuzz_seed')
    .eq('user_id', session.userId)
    .maybeSingle();
  if (seedReadError) return NextResponse.json({ error: seedReadError.message }, { status: 500 });

  const seedHex = stableFuzzSeedHex(existing?.fuzz_seed, crypto.randomBytes(16).toString('hex'));
  const seed = Buffer.from(seedHex, 'hex');
  const pub = fuzzLocation(lat, lng, seed);
  // Resolve the member's country from the edge geo header (Vercel sets x-vercel-ip-country), falling
  // back to a client-supplied code, and flag the location when it is an admin-configured risk region.
  const resolvedCode = request.headers.get('x-vercel-ip-country') ?? countryCode ?? undefined;
  const risky = await isRiskRegion(resolvedCode);
  const { error } = await saveLocation(
    session.userId,
    lat,
    lng,
    seed,
    pub.lat,
    pub.lng,
    resolvedCode,
    risky,
  );
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ public: { lat: pub.lat, lng: pub.lng } });
}

/**
 * The member's own published position, for the Edit Profile location section
 * (Dec 19, 2026). Returns the FUZZED public point only, the same point the map
 * shows everyone; the true position never leaves the server. PostgREST hands
 * the geometry back as an EWKB hex string; a GeoJSON object or a WKT string is
 * also parsed defensively.
 */
export async function GET() {
  const session = await getSession();
  if (!session?.userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!supabaseAdmin) return NextResponse.json({ location: null });
  const { data, error } = await supabaseAdmin
    .from('locations')
    .select('public_geo, updated_at')
    .eq('user_id', session.userId)
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ location: null });
  const geo = data.public_geo as unknown;
  let lat: number | null = null;
  let lng: number | null = null;
  if (geo && typeof geo === 'object' && Array.isArray((geo as { coordinates?: unknown }).coordinates)) {
    const [x, y] = (geo as { coordinates: number[] }).coordinates;
    lng = x;
    lat = y;
  } else if (typeof geo === 'string') {
    const m = geo.match(/POINT\(\s*([-\d.]+)\s+([-\d.]+)\s*\)/i);
    if (m) {
      lng = Number(m[1]);
      lat = Number(m[2]);
    } else if (/^[0-9a-fA-F]{42,}$/.test(geo)) {
      // EWKB hex: byte order byte, uint32 type (0x20000000 flag = SRID follows),
      // then the X (lng) and Y (lat) doubles in the declared byte order.
      const buf = Buffer.from(geo, 'hex');
      const le = buf[0] === 1;
      const type = le ? buf.readUInt32LE(1) : buf.readUInt32BE(1);
      let off = 5;
      if (type & 0x20000000) off += 4;
      if (buf.length >= off + 16) {
        lng = le ? buf.readDoubleLE(off) : buf.readDoubleBE(off);
        lat = le ? buf.readDoubleLE(off + 8) : buf.readDoubleBE(off + 8);
      }
    }
  }
  if (lat === null || lng === null) return NextResponse.json({ location: null });
  return NextResponse.json({ location: { lat, lng, updatedAt: data.updated_at } });
}

/**
 * Renews map presence only. This never reads or changes coordinates and never advances
 * the 24-hour location-retention clock (locations.updated_at).
 */
export async function PATCH() {
  const session = await getSession();
  if (!session?.userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!supabaseAdmin) return NextResponse.json({ error: 'Database not configured' }, { status: 503 });

  const now = new Date();
  const captureMustBeNewerThan = new Date(now.getTime() - ACTIVE_PRESENCE_MS).toISOString();
  const { data, error } = await supabaseAdmin
    .from('locations')
    .update({ presence_at: now.toISOString() })
    .eq('user_id', session.userId)
    // A heartbeat may never make a coordinate older than the "active" window look active.
    .gte('updated_at', captureMustBeNewerThan)
    .select('user_id')
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({
    ok: Boolean(data),
    locationRefreshRequired: !data,
  });
}

export async function DELETE() {
  const session = await getSession();
  if (!session?.userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!supabaseAdmin) return NextResponse.json({ ok: true });
  await supabaseAdmin.from('locations').delete().eq('user_id', session.userId);
  return NextResponse.json({ ok: true });
}

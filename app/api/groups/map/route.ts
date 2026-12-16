import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireUser } from '@/lib/api/guard';
import { supabaseAdmin } from '@/lib/db/client';
import { isMissingSchema, schemaPendingResponse } from '@/lib/db/schema-errors';

export const dynamic = 'force-dynamic';

export type MapGroup = {
  id: string;
  name: string;
  photo: string | null;
  members: number;
  locationName: string;
  /** Fuzzed public point (250-800 m annulus, stable per group). Never the true location. */
  lat: number;
  lon: number;
  distanceKm: number;
};

const Query = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  radius: z.coerce.number().min(1).max(500).default(50),
  limit: z.coerce.number().int().min(1).max(200).default(100),
});

/** Groups near a point, for map markers. Coordinates come only from `nearby_groups_map`. */
export async function GET(request: Request) {
  const g = await requireUser();
  if (g.error) return g.error;
  if (!supabaseAdmin) return NextResponse.json({ configured: false, groups: [] });

  const { searchParams } = new URL(request.url);
  const parsed = Query.safeParse({
    lat: searchParams.get('lat'),
    lng: searchParams.get('lng'),
    radius: searchParams.get('radius') ?? undefined,
    limit: searchParams.get('limit') ?? undefined,
  });
  if (!parsed.success) return NextResponse.json({ error: 'Invalid location parameters' }, { status: 400 });

  const { lat, lng, radius, limit } = parsed.data;
  const { data, error } = await supabaseAdmin.rpc('nearby_groups_map', {
    p_lat: lat,
    p_lng: lng,
    p_radius_km: radius,
    p_limit: limit,
  });
  if (error) {
    // RPC not applied yet (056): the map simply shows no group markers.
    if (isMissingSchema(error) || error.code === 'PGRST202' || error.code === '42883') {
      return NextResponse.json({ configured: false, groups: [], ...schemaPendingResponse('056_groups_on_map') });
    }
    console.error('groups map error:', error.message);
    return NextResponse.json({ error: 'Failed to load groups' }, { status: 500 });
  }

  const groups: MapGroup[] = (data ?? []).map((r: any) => ({
    id: r.id,
    name: r.name,
    photo: r.photo ?? null,
    members: Number(r.members_count ?? 0),
    locationName: r.location_name,
    lat: r.lat,
    lon: r.lng,
    distanceKm: Number(r.distance_km),
  }));
  return NextResponse.json(
    { configured: true, groups },
    { headers: { 'Cache-Control': 'private, no-store' } },
  );
}

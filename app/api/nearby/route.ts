import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/server';
import { supabaseAdmin } from '@/lib/db/client';
import { photoUrls } from '@/lib/upload/storage';
import { presenceActivity } from '@/lib/geo/presence';
import { isIntent, type Intent } from '@/lib/intent';
import { isMissingSchema } from '@/lib/db/schema-errors';
import { addTripDays } from '@/lib/map/pin-anatomy';
import { canRevealMainPhoto } from '@/lib/profile/photo-visibility';
import { mainPhotoOf, pinPhotoKey, viewerSeesPhotos, type PhotoFacts } from '@/lib/profile/photo-access';
import { ageFromBirthDate } from '@/lib/profile/options';
import { heldAmong } from '@/lib/safety/hold-db';
import { verifiedOnlyEnabled } from '@/lib/safety/verified-only';
import { activeAmbassadorSet } from '@/lib/ambassadors/active';
import { rateLimit, tooMany } from '@/lib/api/rate-limit';

export const dynamic = 'force-dynamic';

/** Self-described, public profile facts used by the Filter sheet and the pin badges. Never health or exact location. */
export type NearbyAttrs = {
  gender: string[];
  orientation: string[];
  communities: string[];
  ethnicity: string[];
  /** Position marks as the profile stores them (e.g. "top", "versatile", "bottom"). */
  position: string[];
  /** ISO 3166-1 alpha-2 or `us-xx`, when the member shared where they are from. */
  origin: string | null;
  /** Profile stats, all optional and self-described. Imperial since 067: total inches, pounds, inches. */
  heightIn: number | null;
  weightLb: number | null;
  endowmentIn: number | null;
  cutStatus: string | null;
  practices: string[];
  comfortLevels: string[];
  kinks: string[];
  into: string[];
  /** "Visiting from <place>", when the member shared it. */
  visitingFrom: string | null;
};

export type NearbyPerson = {
  id: string;
  handle: string;
  lat: number;
  lon: number;
  distanceM: number;
  intent: Intent | null;
  intentStartsAt: string | null;
  intentEndsAt: string | null;
  /** "Can travel" radius in miles, only while that intent is live. */
  travelMi: number | null;
  /** Paid plan "Desperate" alert, a red blinking ring until this time. */
  desperateUntil: string | null;
  /** Heat alert (065) — the pin circle turns red and pulses until this time. */
  heatUntil: string | null;
  activity: 'active' | 'recent' | 'today';
  photo: string | null;
  verified: boolean;
  /** Active ambassador honour (Dec 20, 2026): true only when the member's ambassadors
   *  row is 'active', read from the table in this route, never guessed by a client. */
  isAmbassador: boolean;
  plan: string;
  attrs: NearbyAttrs;
  /** Viewer-specific relationship. No other member's relationship history is exposed. */
  relationship?: 'stranger' | 'chatted' | 'mutual' | 'meet';
  /** The server signed the original main image only for an authorized mutual/Meet. */
  photoRevealed?: boolean;
  /** Paid-only score from stored, unexpired match_scores; never fabricated. */
  matchScore?: number | null;
  /** Optional public self-described attributes; absent until supported by profile storage. */
  age?: number | null;
  body?: string | null;
  responseMinutes?: number | null;
};

const EMPTY_ATTRS: NearbyAttrs = {
  gender: [],
  orientation: [],
  communities: [],
  ethnicity: [],
  position: [],
  origin: null,
  heightIn: null,
  weightLb: null,
  endowmentIn: null,
  cutStatus: null,
  practices: [],
  comfortLevels: [],
  kinks: [],
  into: [],
  visitingFrom: null,
};

/**
 * People with a fresh (24h) privacy-fuzzed position within `radius` metres of the given point.
 * The API never reads or returns locations.true_geo.
 */
export async function GET(request: Request) {
  const session = await getSession();
  if (!session?.userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!supabaseAdmin) return NextResponse.json({ configured: false, people: [], hotspots: [], visitors: [] });
  // The map polls this route, so the limit matches the other high frequency
  // read (analytics, 120 per minute per member) and still stops grid polling
  // the endpoint to triangulate fuzzed positions.
  if (!(await rateLimit(`nearby:${session.userId}`, 120, 60))) return tooMany();

  const q = new URL(request.url).searchParams;
  const lat = Number(q.get('lat'));
  const lon = Number(q.get('lon'));
  const radius = Math.min(Math.max(Number(q.get('radius') ?? 5000), 500), 50000);
  const intent = q.get('intent');
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    return NextResponse.json({ error: 'lat and lon required' }, { status: 400 });
  }

  const [{ data: rows, error }, { data: spots }, tripResult, viewerPrefsResult] = await Promise.all([
    supabaseAdmin.rpc('nearby_users', {
      user_lat: lat,
      user_lon: lon,
      radius_m: Math.round(radius),
      requester_id: session.userId,
      limit_count: 200,
    }),
    supabaseAdmin.rpc('nearby_hotspots', { center_lat: lat, center_lon: lon, radius_m: 25000 }),
    supabaseAdmin.rpc('trips_near_v2', {
      center_lat: lat,
      center_lon: lon,
      radius_m: 50000,
      requester_id: session.userId,
    }),
    supabaseAdmin.from('users').select('safety_prefs').eq('id', session.userId).maybeSingle(),
  ]);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const tripRows = tripResult.error ? [] : (tripResult.data ?? []);

  // The viewer's own verifiedOnly preference (matrix item 57; security audit
  // F1, Dec 20, 2026) is also a discovery promise: Edit Profile words it
  // "Hide profiles that are not verified". It was stored and shown but never
  // applied here, so this read enforces it server-side: while it is on, only
  // ID verified members are returned, on the people list (whose rows carry
  // the flag from the RPC) and on the visitors list (whose rows do not, so
  // their age_verified is read by id further down). A failed preference read
  // is logged and hides nobody, the posture of the other lookups in this
  // route; the messaging gate re-reads the preference at enforcement time.
  if (viewerPrefsResult.error)
    console.error('nearby: viewer prefs lookup failed', viewerPrefsResult.error.code, viewerPrefsResult.error.message);
  const viewerVerifiedOnly =
    !viewerPrefsResult.error &&
    verifiedOnlyEnabled(viewerPrefsResult.data?.safety_prefs as { verifiedOnly?: unknown } | null);

  // The map filter sheet's own "Verified only" toggle (QA matrix scenario 5,
  // Dec 20, 2026) arrives as a query parameter and composes with the safety
  // preference above: either one on means unverified members are hidden, on
  // the people list and the visitors list alike, and with both off the
  // results are exactly what they were before the toggle existed. The flag
  // each people row is filtered on is the verified flag the payload already
  // carries from the RPC.
  const verifiedOnlyActive = viewerVerifiedOnly || q.get('verifiedOnly') === '1';

  // nearby_users intentionally exposes only public_geo. Everything else about a person is fetched by id
  // from tables that hold no location at all, so widening the pins never widens the location RPC.
  const ids: string[] = (rows ?? []).map((r: any) => r.id).filter(Boolean);
  const nowIso = new Date().toISOString();
  let activeStatuses: any[] = [];
  let profiles: any[] = [];
  let desperate: any[] = [];
  let heat: any[] = [];
  let ambassadorActive = new Set<string>();
  if (ids.length > 0) {
    const [stFirst, prFirst, dp, ht] = await Promise.all([
      supabaseAdmin
        .from('statuses')
        .select('user_id, starts_at, ends_at, travel_mi')
        .in('user_id', ids)
        .gt('ends_at', nowIso),
      supabaseAdmin
        .from('users')
        .select(
          'id, gender, orientation, communities, ethnicity, position_marks, origin, height_in, weight_lb, endowment_in, cut_status, practices, comfort_levels, kinks, into_interests, visiting_from, birth_date',
        )
        .in('id', ids),
      supabaseAdmin.from('desperate_alerts').select('user_id, until').in('user_id', ids).gt('until', nowIso),
      supabaseAdmin
        .from('heat_alerts')
        .select('user_id, expires_at')
        .in('user_id', ids)
        .gt('expires_at', nowIso)
        .is('cancelled_at', null)
        .is('hidden_at', null),
    ]);
    // Before migration 058 the stats columns do not exist; fall back to the pre-058 shape so
    // the map never loses every profile because of the optional stats. `birth_date` is read
    // here only to derive `age` below — it is never copied into the response.
    let pr = prFirst;
    if (pr.error && isMissingSchema(pr.error)) {
      pr = (await supabaseAdmin
        .from('users')
        .select('id, gender, orientation, communities, ethnicity, position_marks, origin')
        .in('id', ids)) as typeof pr;
    }
    type StatusRow = { user_id: string; starts_at: string; ends_at: string; travel_mi?: number | null };
    let st: { data: StatusRow[] | null; error: { code?: string; message: string } | null } = stFirst;
    // Before migration 035 `statuses.travel_mi` does not exist. Losing every status timer on the map
    // because of one optional column is not acceptable: fall back to the pre-035 shape.
    if (st.error && isMissingSchema(st.error)) {
      st = await supabaseAdmin
        .from('statuses')
        .select('user_id, starts_at, ends_at')
        .in('user_id', ids)
        .gt('ends_at', nowIso);
    }
    if (st.error) console.error('nearby: statuses lookup failed', st.error.code, st.error.message);
    if (pr.error) console.error('nearby: profiles lookup failed', pr.error.code, pr.error.message);
    // `desperate_alerts` also arrives with 035; without it there are simply no alerts to show.
    if (dp.error && !isMissingSchema(dp.error))
      console.error('nearby: desperate lookup failed', dp.error.code, dp.error.message);
    // `heat_alerts` arrives with 065; without it there are simply no heat alerts to show.
    if (ht.error && !isMissingSchema(ht.error))
      console.error('nearby: heat lookup failed', ht.error.code, ht.error.message);
    activeStatuses = st.data ?? [];
    profiles = pr.data ?? [];
    desperate = dp.data ?? [];
    heat = ht.error ? [] : (ht.data ?? []);
    // Ambassador honour flag, same by-id batch pattern as the profiles above: the set
    // holds only members whose ambassadors row is 'active'.
    ambassadorActive = await activeAmbassadorSet(ids);
  }
  const statusOf = new Map(activeStatuses.map((s) => [s.user_id, s]));
  const profileOf = new Map(profiles.map((p) => [p.id, p]));
  const desperateOf = new Map(desperate.map((d) => [d.user_id, d.until as string]));
  const heatOf = new Map(heat.map((h) => [h.user_id, h.expires_at as string]));

  // Photo visibility rule (062): pins resolve from the photos table through the shared
  // resolver, not from the RPC's blur key. The designated public photo's original is the
  // pin; without one, the main photo's blur derivative. An explicit photo's original is
  // never signed for a pin, for any viewer class. The RPC and its location privacy
  // boundary are untouched: this is the same by-id batch pattern as profiles above.
  const tripIds: string[] = (tripRows ?? []).map((t: any) => t.user_id).filter(Boolean);
  // Visitor rows carry no verified flag, so while the composed verified only
  // rule is on (the safety preference or the filter sheet toggle) their
  // age_verified is read by id (the same by-id batch pattern as the profiles
  // below) and unverified visitors are dropped from the response. A failed
  // lookup is logged and filters nobody, matching the people list's
  // preference-read posture above.
  let verifiedTripIds: Set<string> | null = null;
  if (verifiedOnlyActive && tripIds.length > 0) {
    const { data: tripVerified, error: tripVerifiedError } = await supabaseAdmin
      .from('users')
      .select('id')
      .in('id', tripIds)
      .eq('age_verified', true);
    if (tripVerifiedError)
      console.error('nearby: visitor verified lookup failed', tripVerifiedError.code, tripVerifiedError.message);
    else verifiedTripIds = new Set((tripVerified ?? []).map((r: { id: string }) => r.id));
  }
  const pinIds = [...new Set([...ids, ...tripIds])];
  const photosOf = new Map<string, PhotoFacts[]>();
  let photosKnown = false;
  if (pinIds.length > 0) {
    let ph = await supabaseAdmin
      .from('photos')
      .select('user_id, slot, storage_key, blur_key, is_explicit, is_public, mod_status')
      .in('user_id', pinIds);
    if (ph.error && isMissingSchema(ph.error)) {
      ph = (await supabaseAdmin
        .from('photos')
        .select('user_id, slot, storage_key, blur_key')
        .in('user_id', pinIds)) as typeof ph;
    }
    if (!ph.error) {
      photosKnown = true;
      for (const p of ph.data ?? []) {
        const list = photosOf.get(p.user_id) ?? [];
        list.push(p as PhotoFacts);
        photosOf.set(p.user_id, list);
      }
    } else {
      console.error('nearby: pin photo lookup failed', ph.error.code, ph.error.message);
    }
  }
  const pinKeyOf = (userId: string, fallbackBlurKey: string | null | undefined): string | null => {
    // Anonymous viewers receive no photos at all (owner's three-tier ruling):
    // neither the resolved pin key nor the legacy blur fallback.
    if (!viewerSeesPhotos(session)) return null;
    if (photosKnown) return pinPhotoKey(photosOf.get(userId) ?? [], session);
    return fallbackBlurKey ?? null;
  };

  // Only use relationships involving this requester. The result never reveals who anyone else chatted with.
  // Do not infer chat/mutual from verification, online state or paid subscriptions.
  const relationshipOf = new Map<string, 'chatted' | 'mutual' | 'meet'>();
  const scoreOf = new Map<string, number>();
  const clearPhotoKeyOf = new Map<string, string>();
  const safeToReveal = new Set<string>();
  if (ids.length > 0) {
    const [
      { data: conversations, error: conversationsError },
      { data: meets, error: meetsError },
      viewerPlan,
    ] = await Promise.all([
      supabaseAdmin
        .from('conversations')
        .select('a_id, b_id, mutual')
        .or(`a_id.eq.${session.userId},b_id.eq.${session.userId}`),
      supabaseAdmin
        .from('meets')
        .select('a_id, b_id, accepted_at, ends_at')
        .or(`a_id.eq.${session.userId},b_id.eq.${session.userId}`)
        .not('accepted_at', 'is', null)
        .gt('ends_at', nowIso)
        .eq('status', 'active'),
      supabaseAdmin.from('users').select('plan').eq('id', session.userId).maybeSingle(),
    ]);
    const visibleIds = new Set(ids);
    if (conversationsError && !isMissingSchema(conversationsError))
      console.error('nearby: relationship lookup failed', conversationsError.message);
    for (const c of conversations ?? []) {
      const peer = c.a_id === session.userId ? c.b_id : c.b_id === session.userId ? c.a_id : null;
      if (peer && visibleIds.has(peer)) relationshipOf.set(peer, c.mutual ? 'mutual' : 'chatted');
    }
    if (meetsError && !isMissingSchema(meetsError))
      console.error('nearby: accepted Meet Mode lookup failed', meetsError.message);
    for (const m of meets ?? []) {
      const peer = m.a_id === session.userId ? m.b_id : m.b_id === session.userId ? m.a_id : null;
      if (peer && visibleIds.has(peer) && relationshipOf.get(peer) !== 'mutual')
        relationshipOf.set(peer, 'meet');
    }
    if (viewerPlan.data?.plan === 'premium') {
      const { data: scores, error: scoreError } = await supabaseAdmin
        .from('match_scores')
        .select('target_id, score')
        .eq('user_id', session.userId)
        .in('target_id', ids)
        .gt('expires_at', nowIso);
      if (scoreError && !isMissingSchema(scoreError))
        console.error('nearby: match score lookup failed', scoreError.message);
      for (const item of scores ?? []) {
        const score = Number(item.score);
        if (Number.isFinite(score) && score >= 0 && score <= 1) scoreOf.set(item.target_id, score);
      }
    }
    // Only sign the original source if a mutual match exists, or an accepted and active Meet
    // in a region confirmed safe for both people. Missing location safety rows fail closed.
    // An explicit main photo is never revealed on a pin: verification is its only reveal
    // path, and that lives on the profile, never on the map.
    const candidates = [...relationshipOf]
      .filter(([, rel]) => rel === 'mutual' || rel === 'meet')
      .map(([id]) => id);
    // Defence in depth: the clear-photo reveal can never fire for a viewer class
    // that receives no photos (anonymous sessions have no conversations or Meets,
    // so this is unreachable for them today; the gate keeps it that way).
    if (candidates.length && viewerSeesPhotos(session)) {
      const { data: riskRows, error: riskError } = await supabaseAdmin
        .from('locations')
        .select('user_id, risk_region')
        .in('user_id', [session.userId, ...candidates]);
      if (riskError && !isMissingSchema(riskError))
        console.error('nearby: safety lookup failed', riskError.message);
      // No location risk record => do not sign a clear source image, even for a mutual match.
      if (photosKnown && !riskError) {
        const riskOf = new Map((riskRows ?? []).map((row) => [row.user_id, Boolean(row.risk_region)]));
        for (const id of candidates) {
          const main = mainPhotoOf(photosOf.get(id) ?? []);
          const relation = relationshipOf.get(id);
          if (
            main &&
            !main.is_explicit &&
            canRevealMainPhoto({
              self: false,
              mutual: relation === 'mutual',
              activeAcceptedMeet: relation === 'meet',
              viewerRisk: riskOf.get(session.userId) ?? null,
              peerRisk: riskOf.get(id) ?? null,
            })
          ) {
            clearPhotoKeyOf.set(id, main.storage_key);
            safeToReveal.add(id);
          }
        }
      }
    }
  }

  const photoOf = await photoUrls([
    ...(rows ?? []).map((r: any) => pinKeyOf(r.id, r.photo_blur_key)),
    ...(tripRows ?? []).map((t: any) => pinKeyOf(t.user_id, t.photo_blur_key)),
    ...clearPhotoKeyOf.values(),
  ]);
  const people: NearbyPerson[] = (rows ?? [])
    .filter((r: any) => !intent || r.intent === intent)
    .filter((r: any) => !verifiedOnlyActive || r.verified === true)
    .map((r: any) => {
      const status = statusOf.get(r.id);
      const p = profileOf.get(r.id);
      const live: Intent | null = isIntent(r.intent) ? r.intent : null;
      const clearKey = safeToReveal.has(r.id) ? clearPhotoKeyOf.get(r.id) : null;
      const clearPhoto = clearKey ? (photoOf.get(clearKey) ?? null) : null;
      const pinKey = pinKeyOf(r.id, r.photo_blur_key);
      return {
        id: r.id,
        handle: r.handle,
        lat: r.lat,
        lon: r.lon,
        distanceM: Math.round(r.distance_m),
        intent: live,
        intentStartsAt: status?.starts_at ?? null,
        intentEndsAt: status?.ends_at ?? r.intent_ends_at ?? null,
        travelMi: live === 'travel' ? (status?.travel_mi ?? null) : null,
        desperateUntil: desperateOf.get(r.id) ?? null,
        heatUntil: heatOf.get(r.id) ?? null,
        activity: presenceActivity(r.presence_at),
        photo: clearPhoto ?? (pinKey ? (photoOf.get(pinKey) ?? null) : null),
        photoRevealed: Boolean(clearPhoto),
        relationship: relationshipOf.get(r.id) ?? 'stranger',
        matchScore: scoreOf.get(r.id) ?? null,
        verified: Boolean(r.verified),
        isAmbassador: ambassadorActive.has(r.id),
        plan: r.plan,
        age: p ? ageFromBirthDate(p.birth_date ?? null) : null,
        attrs: p
          ? {
              gender: p.gender ?? [],
              orientation: p.orientation ?? [],
              communities: p.communities ?? [],
              ethnicity: p.ethnicity ?? [],
              position: p.position_marks ?? [],
              origin: p.origin ?? null,
              heightIn: p.height_in ?? null,
              weightLb: p.weight_lb ?? null,
              endowmentIn: p.endowment_in === null || p.endowment_in === undefined ? null : Number(p.endowment_in),
              cutStatus: p.cut_status ?? null,
              practices: p.practices ?? [],
              comfortLevels: p.comfort_levels ?? [],
              kinks: p.kinks ?? [],
              into: p.into_interests ?? [],
              visitingFrom: p.visiting_from ?? null,
            }
          : EMPTY_ATTRS,
      };
    });

  const hotspots = (spots ?? []).map((s: any) => ({
    lat: s.lat,
    lon: s.lon,
    count: Number(s.count),
  }));
  const held = await heldAmong([
    ...people.map((p) => p.id),
    ...(tripRows ?? []).map((t: { user_id?: string }) => t.user_id ?? ''),
  ]);
  const visiblePeople = held.size ? people.filter((p) => !held.has(p.id)) : people;
  const visitors: Visitor[] = (tripRows ?? [])
    .filter((t: { user_id?: string }) => !t.user_id || !held.has(t.user_id))
    .filter((t: { user_id?: string }) => !verifiedTripIds || (!!t.user_id && verifiedTripIds.has(t.user_id)))
    .map((t: any) => {
      const pinKey = pinKeyOf(t.user_id, t.photo_blur_key);
      return {
        id: t.user_id,
        handle: t.handle ?? null,
        city: t.city,
        arriveOn: t.arrive_on,
        nights: t.nights,
        arrivalTime: t.arrival_time ? String(t.arrival_time).slice(0, 5) : null,
        departOn: t.departure_on ?? addTripDays(t.arrive_on, t.nights),
        departureTime: t.departure_time ? String(t.departure_time).slice(0, 5) : null,
        originCode: t.origin_code ?? null,
        photo: pinKey ? (photoOf.get(pinKey) ?? null) : null,
        lat: Number.isFinite(t.lat) ? t.lat : null,
        lon: Number.isFinite(t.lon) ? t.lon : null,
      };
    });
  return NextResponse.json({ configured: true, people: visiblePeople, hotspots, visitors });
}

export type Visitor = {
  id: string;
  handle: string | null;
  city: string;
  arriveOn: string;
  nights: number;
  arrivalTime?: string | null;
  departOn?: string | null;
  departureTime?: string | null;
  originCode?: string | null;
  photo: string | null;
  /** The announced city point, so the map can place an arrival pin (null on older DBs without the column). */
  lat: number | null;
  lon: number | null;
};

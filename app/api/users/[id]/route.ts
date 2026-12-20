import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/server';
import { supabaseAdmin } from '@/lib/db/client';
import { haveConversation, isBlocked } from '@/lib/chat/server';
import { eitherHeld } from '@/lib/safety/hold-db';
import { photoUrl } from '@/lib/upload/storage';
import { addTripDays } from '@/lib/map/pin-anatomy';
import { isMissingSchema } from '@/lib/db/schema-errors';
import { canRevealMainPhoto } from '@/lib/profile/photo-visibility';
import { profilePhotoFor, viewerCanSeeExplicit, viewerSeesPhotos } from '@/lib/profile/photo-access';
import { livePhotos } from '@/lib/photos/moderation';
import { ageFromBirthDate } from '@/lib/profile/options';
import { activeAmbassadorSet } from '@/lib/ambassadors/active';
import { rateLimit, tooMany } from '@/lib/api/rate-limit';

export const dynamic = 'force-dynamic';

/** Public profile as another member sees it. Album photos stay blurred until an album grant exists. */
export async function GET(_request: Request, { params }: { params: { id: string } }) {
  const session = await getSession();
  if (!session?.userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!supabaseAdmin) return NextResponse.json({ error: 'Database not configured' }, { status: 503 });
  // Profile reads are the scraping surface: same per member budget as the
  // other high frequency read routes (120 per minute), so walking the member
  // base id by id stops being free.
  if (!(await rateLimit(`user-read:${session.userId}`, 120, 60))) return tooMany();

  const id = params.id;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Invalid id' }, { status: 400 });
  if (id !== session.userId && (await isBlocked(session.userId, id))) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  const [
    { data: u },
    { data: photos },
    { data: status },
    { data: grant },
    conversation,
    { data: request },
    { data: fav },
    initialTrips,
    statsRes,
  ] = await Promise.all([
    supabaseAdmin
      .from('users')
      .select(
        'id, handle, pronouns, gender, orientation, communities, origin, bio, verified_at, email_verified, photo_verified, plan, visibility, deleted_at, mod_step, position_marks',
      )
      .eq('id', id)
      .maybeSingle(),
    supabaseAdmin
      .from('photos')
      .select('slot, storage_key, blur_key, is_explicit, is_public, mod_status')
      .eq('user_id', id)
      .order('slot'),
    supabaseAdmin
      .from('statuses')
      .select('intent, ends_at')
      .eq('user_id', id)
      .gt('ends_at', new Date().toISOString())
      .maybeSingle(),
    supabaseAdmin
      .from('album_grants')
      .select('granted_at')
      .eq('owner_id', id)
      .eq('grantee_id', session.userId)
      .is('revoked_at', null)
      .maybeSingle(),
    haveConversation(session.userId, id),
    supabaseAdmin
      .from('album_requests')
      .select('status')
      .eq('from_id', session.userId)
      .eq('to_id', id)
      .maybeSingle(),
    supabaseAdmin
      .from('favorites')
      .select('alerts')
      .eq('user_id', session.userId)
      .eq('fav_id', id)
      .maybeSingle(),
    supabaseAdmin
      .from('trips')
      .select('city, arrive_on, nights, arrival_time, departure_on, departure_time')
      .eq('user_id', id)
      .gte('arrive_on', new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10))
      .order('arrive_on')
      .limit(3),
    supabaseAdmin
      .from('users')
      .select(
        'height_in, weight_lb, endowment_in, cut_status, practices, comfort_levels, kinks, into_interests, visiting_from, birth_date',
      )
      .eq('id', id)
      .maybeSingle(),
  ]);

  if (!u || u.deleted_at || (u.mod_step && ['suspended', 'removed'].includes(u.mod_step))) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
  if (id !== session.userId && (await eitherHeld(id))) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  // Three-tier ruling (Dec 17, 2026): an anonymous viewer receives NO photos at all
  // (not even a blur derivative) and only the basic profile — handle and intent.
  // The deep fields (bio, age, stats, practices, kinks, into, origin, communities,
  // trips) belong to the registered tier (matrix item 17). The owner viewing their
  // own profile is unaffected.
  const self = id === session.userId;
  const anonViewer = !self && !viewerSeesPhotos(session);

  // Record the view for the viewee's premium "Who viewed you" list. Fire-and-forget: never let a
  // missing table or a write error affect the profile response. Self-views are not recorded,
  // and neither are anonymous views (Admirers is a paid surface; anonymous browsing leaves no trace).
  if (!self && !anonViewer) {
    void supabaseAdmin
      .from('profile_views')
      .upsert(
        { viewer_id: session.userId, viewee_id: id, viewed_at: new Date().toISOString() },
        { onConflict: 'viewer_id,viewee_id' },
      )
      .then(
        () => undefined,
        () => undefined,
      );
  }

  let trips = initialTrips.data ?? [];
  if (initialTrips.error && isMissingSchema(initialTrips.error)) {
    const legacy = await supabaseAdmin
      .from('trips')
      .select('city, arrive_on, nights')
      .eq('user_id', id)
      .gte('arrive_on', new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10))
      .order('arrive_on')
      .limit(3);
    if (!legacy.error) {
      trips = (legacy.data ?? []).map((t) => ({
        ...t,
        arrival_time: null,
        departure_on: null,
        departure_time: null,
      }));
    }
  }
  const unlocked = self || Boolean(grant);
  // An album grant is not equivalent to consent to reveal the original main photo.
  // Chat only reduces the rendered blur; only mutual/accepted active Meet can reveal it.
  let mainClear = self;
  if (!self) {
    const pair = `and(a_id.eq.${session.userId},b_id.eq.${id}),and(a_id.eq.${id},b_id.eq.${session.userId})`;
    const nowIso = new Date().toISOString();
    const [mutual, meet, risk] = await Promise.all([
      supabaseAdmin.from('conversations').select('id').or(pair).eq('mutual', true).limit(1),
      supabaseAdmin
        .from('meets')
        .select('id')
        .or(pair)
        .not('accepted_at', 'is', null)
        .gt('ends_at', nowIso)
        .eq('status', 'active')
        .limit(1),
      supabaseAdmin.from('locations').select('user_id, risk_region').in('user_id', [session.userId, id]),
    ]);
    // Missing location safety information or query errors must never reveal a clear photo.
    if (!mutual.error && !meet.error && !risk.error) {
      const riskOf = new Map((risk.data ?? []).map((r) => [r.user_id, Boolean(r.risk_region)]));
      mainClear = canRevealMainPhoto({
        self: false,
        mutual: (mutual.data?.length ?? 0) > 0,
        activeAcceptedMeet: (meet.data?.length ?? 0) > 0,
        viewerRisk: riskOf.get(session.userId) ?? null,
        peerRisk: riskOf.get(id) ?? null,
      });
    }
  }
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = (trips ?? []).filter(
    (t) => (t.departure_on ?? addTripDays(t.arrive_on, t.nights)) >= today,
  );
  // Stats (058): absent on an unpatched database. The birth date derives `age` here and is
  // never copied into the response.
  const st = statsRes.error ? null : statsRes.data;
  // Ambassador honour flag (Dec 20, 2026): true only when this member's ambassadors row
  // is 'active'. A public honour, so it rides with the name for every viewer class.
  const isAmbassador = (await activeAmbassadorSet([id])).has(id);
  return NextResponse.json({
    id: u.id,
    handle: u.handle,
    pronouns: anonViewer ? [] : (u.pronouns ?? []),
    gender: anonViewer ? [] : (u.gender ?? []),
    orientation: anonViewer ? [] : (u.orientation ?? []),
    communities: anonViewer ? [] : (u.communities ?? []),
    // Position marks already live on the member row (the nearby API exposes them on
    // pins); the profile sheet shows them as text with the emoji alongside (Dec 19, 2026).
    // Anonymous viewers keep the basic profile only, like the other deep fields.
    position: anonViewer ? [] : (u.position_marks ?? []),
    bio: anonViewer ? null : (u.bio ?? null),
    age: anonViewer ? null : st ? ageFromBirthDate(st.birth_date ?? null) : null,
    stats: {
      heightIn: anonViewer ? null : (st?.height_in ?? null),
      weightLb: anonViewer ? null : (st?.weight_lb ?? null),
      endowmentIn: anonViewer
        ? null
        : st?.endowment_in === null || st?.endowment_in === undefined
          ? null
          : Number(st.endowment_in),
      cutStatus: anonViewer ? null : (st?.cut_status ?? null),
      practices: anonViewer ? [] : (st?.practices ?? []),
      comfortLevels: anonViewer ? [] : (st?.comfort_levels ?? []),
      kinks: anonViewer ? [] : (st?.kinks ?? []),
      into: anonViewer ? [] : (st?.into_interests ?? []),
      visitingFrom: anonViewer ? null : (st?.visiting_from ?? null),
    },
    verified: Boolean(u.verified_at),
    isAmbassador,
    emailVerified: Boolean(u.email_verified),
    photoVerified: Boolean(u.photo_verified),
    plan: u.plan,
    visibility: self ? (u.visibility ?? 'hidden') : null,
    originCode: anonViewer ? null : (u.origin ?? null),
    intent: status?.intent ?? null,
    intentEndsAt: status?.ends_at ?? null,
    // Photo visibility rule (062): explicit photos resolve through the shared resolver.
    // Verification is their only reveal path: mutuals, Meets and album grants never unlock
    // an explicit original, and its key is never signed for an unauthorized viewer.
    // Anonymous viewers get an empty list — no photo, no blur derivative (three-tier ruling).
    photos: anonViewer
      ? []
      : await Promise.all(
          // Photos removed by moderation (070) are never served, to any viewer.
          livePhotos(photos ?? []).map(async (p) => {
            const resolved = profilePhotoFor(p, {
              self,
              canSeeExplicit: viewerCanSeeExplicit(session, id),
              relationshipClear: p.slot === 0 ? mainClear : unlocked,
            });
            return {
              slot: p.slot,
              url: await photoUrl(resolved.key),
              blurred: resolved.blurred,
              ...(resolved.explicit && resolved.blurred ? { explicit: true as const } : {}),
            };
          }),
        ),
    albumUnlocked: anonViewer ? false : unlocked,
    albumRequest: self ? 'self' : anonViewer ? 'none' : grant ? 'unlocked' : (request?.status ?? 'none'),
    favorite: anonViewer ? false : Boolean(fav),
    favoriteAlerts: fav?.alerts ?? true,
    trips: anonViewer
      ? []
      : upcoming.map((t) => ({
          city: t.city,
          arriveOn: t.arrive_on,
          nights: t.nights,
          arrivalTime: t.arrival_time ? String(t.arrival_time).slice(0, 5) : null,
          departOn: t.departure_on ?? null,
          departureTime: t.departure_time ? String(t.departure_time).slice(0, 5) : null,
        })),
    conversation,
  });
}

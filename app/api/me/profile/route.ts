import { NextResponse } from 'next/server';
import { z } from 'zod';
import { supabaseAdmin } from '@/lib/db/client';
import { requireUser } from '@/lib/api/guard';
import { ensureUserRow } from '@/lib/db/users';
import {
  COMFORT_LEVELS,
  CUT_STATUS,
  HANDLE_RE,
  INTO,
  KINKS,
  PRACTICES,
  ageFromBirthDate,
  isReservedHandle,
  photoLimit,
} from '@/lib/profile/options';
import {
  ENDOWMENT_IN_MAX,
  ENDOWMENT_IN_MIN,
  HEIGHT_IN_MAX,
  HEIGHT_IN_MIN,
  WEIGHT_LB_MAX,
  WEIGHT_LB_MIN,
  normalizeEndowmentIn,
  statsRowToApi,
  type ImperialStatsRow,
} from '@/lib/profile/units';
import { isMissingSchema } from '@/lib/db/schema-errors';
import { eitherHeld } from '@/lib/safety/hold-db';
import { photoUrl } from '@/lib/upload/storage';
import { isPhotoRemoved } from '@/lib/photos/moderation';

export const dynamic = 'force-dynamic';

const tag = z.string().trim().min(1).max(40);
const Patch = z
  .object({
    handle: z.string().trim().max(25).nullable(),
    pronouns: z.array(tag).max(6),
    gender: z.array(tag).max(10),
    orientation: z.array(tag).max(10),
    communities: z.array(tag).max(20),
    showMe: z.array(tag).max(10),
    bio: z.string().trim().max(160).nullable(),
    visibility: z.enum(['neighborhood', 'area', 'hidden']),
    disguiseIcon: z.string().trim().max(24),
    safetyPrefs: z
      .object({ blurPhotos: z.boolean(), verifiedOnly: z.boolean(), strangerFilter: z.boolean() })
      .partial(),
    // Profile stats (058, imperial since 067). Values are validated against the pick lists
    // and the imperial ranges in the handler.
    heightIn: z.number().int().min(HEIGHT_IN_MIN).max(HEIGHT_IN_MAX).nullable(),
    weightLb: z.number().int().min(WEIGHT_LB_MIN).max(WEIGHT_LB_MAX).nullable(),
    endowmentIn: z.number().min(ENDOWMENT_IN_MIN).max(ENDOWMENT_IN_MAX).nullable(),
    cutStatus: z.string().trim().max(40).nullable(),
    practices: z.array(tag).max(12),
    comfortLevels: z.array(tag).max(10),
    kinks: z.array(tag).max(12),
    into: z.array(tag).max(8),
    visitingFrom: z.string().trim().max(80).nullable(),
    birthDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable(),
  })
  .partial();

/** Stats columns as stored; every field optional. Imperial fields come from lib/profile/units. */
type StatsRow = ImperialStatsRow & {
  cut_status: string | null;
  practices: string[] | null;
  comfort_levels: string[] | null;
  kinks: string[] | null;
  into_interests: string[] | null;
  visiting_from: string | null;
  birth_date: string | null;
};

const EMPTY_STATS: StatsRow = {
  height_in: null,
  weight_lb: null,
  endowment_in: null,
  cut_status: null,
  practices: [],
  comfort_levels: [],
  kinks: [],
  into_interests: [],
  visiting_from: null,
  birth_date: null,
};

/** My own profile as I edit it, with photo URLs (never blurred for the owner). */
export async function GET() {
  const g = await requireUser();
  if (g.error) return g.error;
  const me = g.session.userId;
  await ensureUserRow(g.session);

  const [{ data: u }, { data: photos }, statsRes] = await Promise.all([
    supabaseAdmin!
      .from('users')
      .select(
        'handle, pronouns, gender, orientation, communities, show_me, bio, visibility, disguise_icon, safety_prefs, plan, auth_provider, verified_at, created_at',
      )
      .eq('id', me)
      .maybeSingle(),
    supabaseAdmin!.from('photos').select('slot, storage_key, is_explicit, is_public, mod_status').eq('user_id', me).order('slot'),
    supabaseAdmin!
      .from('users')
      .select(
        'height_in, weight_lb, endowment_in, cut_status, practices, comfort_levels, kinks, into_interests, visiting_from, birth_date',
      )
      .eq('id', me)
      .maybeSingle(),
  ]);
  if (!u) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  // Before 058 the stats columns do not exist; the editor then simply shows them empty.
  const stats: StatsRow =
    statsRes.error && isMissingSchema(statsRes.error) ? EMPTY_STATS : ((statsRes.data as StatsRow | null) ?? EMPTY_STATS);

  return NextResponse.json({
    profile: {
      handle: u.handle,
      pronouns: u.pronouns ?? [],
      gender: u.gender ?? [],
      orientation: u.orientation ?? [],
      communities: u.communities ?? [],
      showMe: u.show_me?.length ? u.show_me : ['Everyone'],
      bio: u.bio ?? '',
      visibility: u.visibility,
      disguiseIcon: u.disguise_icon,
      safetyPrefs: {
        blurPhotos: true,
        verifiedOnly: false,
        strangerFilter: true,
        ...((u.safety_prefs as object) ?? {}),
      },
      plan: u.plan,
      verified: Boolean(u.verified_at),
      memberSince: u.created_at,
      // My own stats, for my own editor (the birth date is only ever returned to its owner;
      // everyone else ever sees the derived age, via the nearby and profile APIs).
      stats: {
        ...statsRowToApi(stats),
        cutStatus: stats.cut_status,
        practices: stats.practices ?? [],
        comfortLevels: stats.comfort_levels ?? [],
        kinks: stats.kinks ?? [],
        into: stats.into_interests ?? [],
        visitingFrom: stats.visiting_from ?? '',
        birthDate: stats.birth_date,
        age: ageFromBirthDate(stats.birth_date),
      },
    },
    photos: await Promise.all(
      (photos ?? []).map(async (p) => {
        // A photo removed by moderation (070) stays visible to its owner as a
        // removed state, never as an image: the file was deleted at removal.
        const removed = isPhotoRemoved(p);
        return {
          slot: p.slot,
          url: removed ? null : await photoUrl(p.storage_key),
          isExplicit: Boolean(p.is_explicit),
          isPublic: Boolean(p.is_public),
          moderationRemoved: removed,
        };
      }),
    ),
    photoLimit: photoLimit(u.plan, u.auth_provider),
  });
}

/** Partial update. Handle must be unique (case-insensitive); null makes the profile anonymous. */
export async function PATCH(request: Request) {
  const g = await requireUser();
  if (g.error) return g.error;
  const me = g.session.userId;
  const db = supabaseAdmin!;

  const parsed = Patch.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid profile' }, { status: 400 });
  const b = parsed.data;
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };

  if (b.handle !== undefined) {
    const handle = b.handle === null || b.handle === '' ? null : b.handle.replace(/^@/, '');
    if (handle !== null && !HANDLE_RE.test(handle)) {
      return NextResponse.json(
        { error: 'Pick a name of 2–24 letters, numbers, dots or dashes' },
        { status: 400 },
      );
    }
    if (handle !== null && isReservedHandle(handle)) {
      return NextResponse.json({ error: 'That name is not available' }, { status: 400 });
    }
    if (handle !== null) {
      const { data: taken } = await db
        .from('users')
        .select('id')
        .ilike('handle', handle)
        .neq('id', me)
        .is('deleted_at', null)
        .limit(1);
      if (taken?.length) return NextResponse.json({ error: 'That name is taken' }, { status: 409 });
    }
    patch.handle = handle;
  }
  if (b.pronouns) patch.pronouns = b.pronouns;
  if (b.gender) patch.gender = b.gender;
  if (b.orientation) patch.orientation = b.orientation;
  if (b.communities) patch.communities = b.communities;
  if (b.showMe) patch.show_me = b.showMe.includes('Everyone') ? [] : b.showMe;
  if (b.bio !== undefined) patch.bio = b.bio || null;
  if (b.visibility && !(await eitherHeld(me))) patch.visibility = b.visibility;
  if (b.disguiseIcon) patch.disguise_icon = b.disguiseIcon;
  if (b.safetyPrefs) {
    const { data: cur } = await db.from('users').select('safety_prefs').eq('id', me).maybeSingle();
    patch.safety_prefs = {
      blurPhotos: true,
      verifiedOnly: false,
      strangerFilter: true,
      ...((cur?.safety_prefs as object) ?? {}),
      ...b.safetyPrefs,
    };
  }
  // Stats: pick-list values only for the chip fields; the imperial stats are validated
  // numbers (ranges in the schema above), never free text.
  const pickOne = (v: string | null | undefined, list: string[]) =>
    v === undefined ? undefined : v === null || list.includes(v) ? v : 'invalid';
  const pickMany = (v: string[] | undefined, list: string[]) =>
    v === undefined ? undefined : v.filter((x) => list.includes(x));
  const cutStatus = pickOne(b.cutStatus, CUT_STATUS);
  if (cutStatus === 'invalid') {
    return NextResponse.json({ error: 'Invalid profile' }, { status: 400 });
  }
  if (cutStatus !== undefined) patch.cut_status = cutStatus;
  if (b.heightIn !== undefined) patch.height_in = b.heightIn;
  if (b.weightLb !== undefined) patch.weight_lb = b.weightLb;
  if (b.endowmentIn !== undefined)
    patch.endowment_in = b.endowmentIn === null ? null : normalizeEndowmentIn(b.endowmentIn);
  const practices = pickMany(b.practices, PRACTICES);
  if (practices !== undefined) patch.practices = practices;
  const comfortLevels = pickMany(b.comfortLevels, COMFORT_LEVELS);
  if (comfortLevels !== undefined) patch.comfort_levels = comfortLevels;
  const kinks = pickMany(b.kinks, KINKS);
  if (kinks !== undefined) patch.kinks = kinks;
  const into = pickMany(b.into, INTO);
  if (into !== undefined) patch.into_interests = into;
  if (b.visitingFrom !== undefined) patch.visiting_from = b.visitingFrom || null;
  if (b.birthDate !== undefined) {
    if (b.birthDate !== null) {
      const age = ageFromBirthDate(b.birthDate);
      if (age === null || age < 18) {
        return NextResponse.json({ error: 'You must be 18 or older' }, { status: 400 });
      }
    }
    patch.birth_date = b.birthDate;
  }

  await ensureUserRow(g.session);
  const { error } = await db.from('users').update(patch).eq('id', me);
  if (error) {
    if (/idx_users_handle_lower|duplicate key/i.test(error.message))
      return NextResponse.json({ error: 'That name is taken' }, { status: 409 });
    if (isMissingSchema(error))
      return NextResponse.json(
        { error: 'This feature needs a database update that has not been applied yet. Please try again later.', code: 'schema_pending', migration: '067_imperial_stats' },
        { status: 503 },
      );
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, handle: patch.handle });
}

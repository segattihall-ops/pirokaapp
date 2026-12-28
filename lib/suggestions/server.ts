import 'server-only';
import { supabaseAdmin } from '@/lib/db/client';
import { isMissingSchema } from '@/lib/db/schema-errors';
import { ageFromBirthDate } from '@/lib/profile/options';
import { presenceActivity } from '@/lib/geo/presence';
import { heldAmong } from '@/lib/safety/hold-db';
import {
  buildTasteAggregate,
  exclusionReason,
  mixSuggestions,
  scoreCandidate,
  traitsOfCandidate,
  WINDOW_DAYS,
  type CandidateFacts,
  type ScoredCandidate,
  type SignalRow,
  type TasteAggregate,
  type TraitKey,
  type TraitSource,
} from './score';
import { canonicalPositionMark } from '@/lib/design/icon-paths';

/**
 * "Pra você" suggestions v1, server side. Reads the member's taste aggregate
 * (rebuilding it when it is missing or older than an hour; the hourly pg_cron
 * sweep in migration 075 does the same rebuild for everyone), loads the same
 * candidate set the nearby map read loads, applies the hard exclusions before
 * any scoring, and returns the anti bubble section mix plus the full score
 * order for the profile list.
 *
 * Anonymous sessions get nothing here: no aggregate, no suggestions, and the
 * route answers with the default order the client already had.
 */

export type TasteRow = {
  user_id: string;
  traits: Record<string, number> | null;
  passes: Record<string, number> | null;
  declared_age_min: number | null;
  declared_age_max: number | null;
  signal_count: number | null;
  suggestions_enabled: boolean | null;
  updated_at: string | null;
};

export function aggregateFromRow(row: TasteRow | null): TasteAggregate {
  return {
    traits: (row?.traits ?? {}) as Record<TraitKey, number>,
    passes: (row?.passes ?? {}) as Record<string, number>,
    declaredAgeMin: row?.declared_age_min ?? null,
    declaredAgeMax: row?.declared_age_max ?? null,
    signalCount: row?.signal_count ?? 0,
  };
}

export async function loadTasteRow(userId: string): Promise<TasteRow | null> {
  if (!supabaseAdmin) return null;
  const { data, error } = await supabaseAdmin
    .from('taste_profiles')
    .select('user_id, traits, passes, declared_age_min, declared_age_max, signal_count, suggestions_enabled, updated_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) {
    if (!isMissingSchema(error)) console.error('suggestions: taste row lookup failed', error.code, error.message);
    return null;
  }
  return (data as TasteRow) ?? null;
}

/** Declared traits from the member's newest active saved filter, in the same key space as the candidates. */
export function declaredTraitsFromFilter(filterConfig: Record<string, unknown> | null): {
  traits: TraitKey[];
  ageMin: number | null;
  ageMax: number | null;
} {
  const traits: TraitKey[] = [];
  if (!filterConfig) return { traits, ageMin: null, ageMax: null };
  const list = (key: string): string[] =>
    Array.isArray(filterConfig[key]) ? (filterConfig[key] as unknown[]).filter((x): x is string => typeof x === 'string') : [];
  for (const v of list('orientation')) traits.push(`identity:${v.toLowerCase()}`);
  for (const v of list('into')) traits.push(`interest:${v.toLowerCase()}`);
  for (const v of list('body')) traits.push(`interest:${v.toLowerCase()}`);
  for (const v of list('looking')) traits.push(`interest:${v.toLowerCase()}`);
  for (const v of list('position')) {
    const id = canonicalPositionMark(v);
    traits.push(`position:${id ?? v.toLowerCase().replace(/\s+/g, '_')}`);
  }
  const num = (key: string): number | null =>
    typeof filterConfig[key] === 'number' && Number.isFinite(filterConfig[key] as number)
      ? (filterConfig[key] as number)
      : null;
  return { traits, ageMin: num('ageMin'), ageMax: num('ageMax') };
}

type TargetRow = {
  id: string;
  gender: string[] | null;
  orientation: string[] | null;
  communities: string[] | null;
  into_interests: string[] | null;
  position_marks: string[] | null;
  height_in: number | null;
  birth_date: string | null;
  age_verified: boolean | null;
};

function traitSourceOf(row: TargetRow, intent: string | null, hasPhoto: boolean): TraitSource {
  return {
    gender: row.gender,
    orientation: row.orientation,
    communities: row.communities,
    intoInterests: row.into_interests,
    positionMarks: row.position_marks,
    intent,
    age: ageFromBirthDate(row.birth_date ?? null),
    heightIn: row.height_in,
    verified: row.age_verified,
    hasPhoto,
  };
}

/**
 * Rebuild one member's aggregate from the last 90 days of signals and store
 * it. Mirrors public.refresh_taste_profile in migration 075 weight for
 * weight. A member who switched suggestions off is skipped entirely: while
 * the switch is off, nothing new is learned.
 */
export async function refreshTasteProfile(userId: string): Promise<TasteAggregate | null> {
  if (!supabaseAdmin) return null;
  const existing = await loadTasteRow(userId);
  if (existing && existing.suggestions_enabled === false) return aggregateFromRow(existing);
  const db = supabaseAdmin;
  const cutoffIso = new Date(Date.now() - WINDOW_DAYS * 24 * 3600 * 1000).toISOString();

  const [interestsOut, interestsIn, views, tasteEvents, impressions, savedFilter] = await Promise.all([
    db.from('interests').select('to_id, created_at').eq('from_id', userId).gte('created_at', cutoffIso),
    db.from('interests').select('from_id, created_at').eq('to_id', userId).gte('created_at', cutoffIso),
    db.from('profile_views').select('viewee_id, viewed_at').eq('viewer_id', userId).gte('viewed_at', cutoffIso),
    db
      .from('taste_events')
      .select('target_id, kind, at')
      .eq('user_id', userId)
      .in('kind', ['chat', 'open'])
      .gte('at', cutoffIso)
      .order('at', { ascending: false })
      .limit(1000),
    db.from('suggestion_impressions').select('target_id, shown_at').eq('viewer_id', userId).gte('shown_at', cutoffIso),
    db
      .from('saved_filters')
      .select('filter_config')
      .eq('user_id', userId)
      .eq('is_active', true)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const signals: SignalRow[] = [];
  const myInterestTargets = new Set<string>();
  for (const r of interestsOut.data ?? []) {
    myInterestTargets.add(r.to_id as string);
    signals.push({ targetId: r.to_id as string, kind: 'interest', at: new Date(r.created_at as string).getTime() });
  }
  const mutual = new Set<string>();
  for (const r of interestsIn.data ?? []) {
    if (myInterestTargets.has(r.from_id as string)) mutual.add(r.from_id as string);
  }
  for (const r of views.data ?? []) {
    signals.push({ targetId: r.viewee_id as string, kind: 'view', at: new Date(r.viewed_at as string).getTime() });
  }
  for (const r of tasteEvents.data ?? []) {
    signals.push({
      targetId: r.target_id as string,
      kind: r.kind as 'chat' | 'open',
      at: new Date(r.at as string).getTime(),
    });
  }

  // Passes: impressions never followed by a view, an interest or a chat
  // towards that target. A later positive signal cancels that impression.
  const positiveAfter = (targetId: string, at: number) =>
    signals.some((s) => s.targetId === targetId && s.at >= at && s.kind !== 'open');
  const passCounts: Record<string, number> = {};
  for (const r of impressions.data ?? []) {
    const at = new Date(r.shown_at as string).getTime();
    if (!positiveAfter(r.target_id as string, at)) {
      passCounts[r.target_id as string] = (passCounts[r.target_id as string] ?? 0) + 1;
    }
  }

  const targetIds = [...new Set(signals.map((s) => s.targetId))];
  const targets = new Map<string, TraitSource>();
  if (targetIds.length) {
    const [{ data: rows }, { data: photoRows }, { data: statusRows }] = await Promise.all([
      db
        .from('users')
        .select('id, gender, orientation, communities, into_interests, position_marks, height_in, birth_date, age_verified')
        .in('id', targetIds),
      db.from('photos').select('user_id').in('user_id', targetIds),
      db
        .from('statuses')
        .select('user_id, intent')
        .in('user_id', targetIds)
        .gt('ends_at', new Date().toISOString()),
    ]);
    const withPhoto = new Set((photoRows ?? []).map((p) => p.user_id as string));
    const intentOf = new Map((statusRows ?? []).map((s) => [s.user_id as string, s.intent as string]));
    for (const row of (rows ?? []) as TargetRow[]) {
      targets.set(row.id, traitSourceOf(row, intentOf.get(row.id) ?? null, withPhoto.has(row.id)));
    }
  }

  const declared = declaredTraitsFromFilter(
    (savedFilter.data?.filter_config as Record<string, unknown> | undefined) ?? null,
  );
  const aggregate = buildTasteAggregate({
    signals,
    mutualInterestTargets: mutual,
    targets,
    declaredTraits: declared.traits,
    declaredAgeMin: declared.ageMin,
    declaredAgeMax: declared.ageMax,
    passes: passCounts,
    now: Date.now(),
  });

  const { error } = await db.from('taste_profiles').upsert(
    {
      user_id: userId,
      traits: aggregate.traits,
      passes: aggregate.passes,
      declared_age_min: aggregate.declaredAgeMin,
      declared_age_max: aggregate.declaredAgeMax,
      signal_count: aggregate.signalCount,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' },
  );
  if (error) {
    if (!isMissingSchema(error)) console.error('suggestions: taste upsert failed', error.code, error.message);
    return null;
  }
  return aggregate;
}

export type SuggestionsResult = {
  enabled: boolean;
  /** The section mix, in display order. */
  section: { id: string; score: number; bucket: 'taste' | 'new' | 'nearby' }[];
  /** Every candidate id in score order, for ordering the profile list. */
  order: string[];
  scores: Record<string, number>;
};

const SECTION_LIMIT = 12;
const STALE_MS = 3600 * 1000;

/**
 * Compute the viewer's suggestions over the same candidate set the nearby
 * read returns. Impressions for the section members are written here, one
 * row per member shown, skipping anyone already shown today.
 */
export async function getSuggestions(
  viewerId: string,
  input: { lat: number; lon: number; radiusM: number },
): Promise<SuggestionsResult> {
  const empty: SuggestionsResult = { enabled: false, section: [], order: [], scores: {} };
  if (!supabaseAdmin) return empty;
  const db = supabaseAdmin;

  let row = await loadTasteRow(viewerId);
  if (row && row.suggestions_enabled === false) return empty;
  const stale = !row || !row.updated_at || Date.now() - new Date(row.updated_at).getTime() > STALE_MS;
  let taste: TasteAggregate;
  if (stale) {
    taste = (await refreshTasteProfile(viewerId)) ?? aggregateFromRow(row);
    row = await loadTasteRow(viewerId);
    if (row && row.suggestions_enabled === false) return empty;
  } else {
    taste = aggregateFromRow(row);
  }

  const { data: rows, error } = await db.rpc('nearby_users', {
    user_lat: input.lat,
    user_lon: input.lon,
    radius_m: Math.round(input.radiusM),
    requester_id: viewerId,
    limit_count: 200,
  });
  if (error) {
    console.error('suggestions: nearby rpc failed', error.code, error.message);
    return { ...empty, enabled: true };
  }
  const candidates = (rows ?? []) as {
    id: string;
    distance_m: number;
    presence_at: string | null;
  }[];
  const ids = candidates.map((c) => c.id).filter((id) => id !== viewerId);
  if (!ids.length) return { enabled: true, section: [], order: [], scores: {} };

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const [
    { data: blocks },
    { data: reports },
    { data: conversations },
    { data: profiles },
    { data: photoRows },
    { data: statusRows },
    { data: viewsOfMe },
    { data: interestsToMe },
    { data: shownToday },
    held,
  ] = await Promise.all([
    db.from('blocks').select('blocker_id, blocked_id').or(`blocker_id.eq.${viewerId},blocked_id.eq.${viewerId}`),
    db.from('reports').select('reporter_id, target_id').or(`reporter_id.eq.${viewerId},target_id.eq.${viewerId}`),
    db.from('conversations').select('a_id, b_id').or(`a_id.eq.${viewerId},b_id.eq.${viewerId}`),
    db
      .from('users')
      .select('id, gender, orientation, communities, into_interests, position_marks, height_in, birth_date, age_verified, created_at')
      .in('id', ids),
    db.from('photos').select('user_id').in('user_id', ids),
    db.from('statuses').select('user_id, intent').in('user_id', ids).gt('ends_at', new Date().toISOString()),
    db.from('profile_views').select('viewer_id').eq('viewee_id', viewerId).in('viewer_id', ids),
    db.from('interests').select('from_id').eq('to_id', viewerId).in('from_id', ids),
    db
      .from('suggestion_impressions')
      .select('target_id')
      .eq('viewer_id', viewerId)
      .gte('shown_at', todayStart.toISOString()),
    heldAmong(ids),
  ]);

  const blockedEitherWay = new Set<string>();
  for (const b of blocks ?? []) {
    blockedEitherWay.add(b.blocker_id === viewerId ? (b.blocked_id as string) : (b.blocker_id as string));
  }
  const reportedEitherWay = new Set<string>();
  for (const r of reports ?? []) {
    reportedEitherWay.add(r.reporter_id === viewerId ? (r.target_id as string) : (r.reporter_id as string));
  }
  const conversationPeers = new Set<string>();
  for (const c of conversations ?? []) {
    conversationPeers.add(c.a_id === viewerId ? (c.b_id as string) : (c.a_id as string));
  }
  const profileOf = new Map((profiles ?? []).map((p) => [p.id as string, p]));
  const withPhoto = new Set((photoRows ?? []).map((p) => p.user_id as string));
  const intentOf = new Map((statusRows ?? []).map((s) => [s.user_id as string, s.intent as string]));
  const viewedMe = new Set((viewsOfMe ?? []).map((v) => v.viewer_id as string));
  const interestToMe = new Set((interestsToMe ?? []).map((i) => i.from_id as string));
  const shownTodayIds = new Set((shownToday ?? []).map((s) => s.target_id as string));

  const scored: ScoredCandidate[] = [];
  for (const c of candidates) {
    if (c.id === viewerId) continue;
    if (held.has(c.id)) continue;
    const reason = exclusionReason(viewerId, c.id, { blockedEitherWay, reportedEitherWay, conversationPeers });
    if (reason) continue;
    const p = profileOf.get(c.id) as (TargetRow & { created_at: string }) | undefined;
    if (!p) continue;
    const source = traitSourceOf(p, intentOf.get(c.id) ?? null, withPhoto.has(c.id));
    const facts: CandidateFacts = {
      id: c.id,
      traits: traitsOfCandidate(source),
      age: ageFromBirthDate(p.birth_date ?? null),
      distanceM: Math.round(c.distance_m),
      activity: presenceActivity(c.presence_at),
      viewedYou: viewedMe.has(c.id),
      interestFromThem: interestToMe.has(c.id),
      createdAtMs: new Date(p.created_at).getTime(),
    };
    scored.push({ ...facts, score: scoreCandidate(taste, facts) });
  }

  const order = [...scored].sort((a, b) => b.score.total - a.score.total || a.id.localeCompare(b.id)).map((s) => s.id);
  const scores: Record<string, number> = {};
  for (const s of scored) scores[s.id] = s.score.total;

  const fresh = scored.filter((s) => !shownTodayIds.has(s.id));
  const section = mixSuggestions(fresh, SECTION_LIMIT);
  if (section.length) {
    const { error: impError } = await db.from('suggestion_impressions').insert(
      section.map((s) => ({ viewer_id: viewerId, target_id: s.id, section: 'pra_voce' })),
    );
    if (impError && !isMissingSchema(impError))
      console.error('suggestions: impression write failed', impError.code, impError.message);
  }

  return { enabled: true, section, order, scores };
}

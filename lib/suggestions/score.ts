/**
 * "Pra você" suggestions v1 (spec approved Dec 28, 2026, piroka-finish/SPEC-PRA-VOCE-V1.md).
 *
 * Pure scoring and taste aggregation. Nothing in this module touches the
 * database, the session or the clock beyond the timestamps it is handed, so
 * every number the feature shows can be reproduced in a unit test.
 *
 * The score is the spec's four part sum, auditable by construction:
 *   taste match 0 to 50, distance 0 to 20, recently active 0 to 15,
 *   reciprocity 0 to 15. Hard exclusions run before any scoring and live in
 *   exclusionReason below: a blocked, reported or already contacted member
 *   is never scored at all.
 *
 * Trait keys carry the profile's own self described values, lowercased:
 * gender, identity (orientation), interest (communities and into lists),
 * position, current intent, an age band, a height band, the verified mark
 * and the photo mark. Ethnicity and health are never traits, the rule the
 * older taste module already follows.
 */

export const SIGNAL_WEIGHT = {
  chat: 5,
  interest: 4,
  mutualInterest: 6,
  repeatView: 2,
  view: 1,
} as const;

export const DECLARED_TRAIT_WEIGHT = 4;
export const DECLARED_AGE_WEIGHT = 6;
export const PASS_FLOOR = -5;
export const WINDOW_DAYS = 90;

export type TraitKey = string;

export type TraitSource = {
  gender?: string[] | null;
  orientation?: string[] | null;
  communities?: string[] | null;
  intoInterests?: string[] | null;
  positionMarks?: string[] | null;
  intent?: string | null;
  age?: number | null;
  heightIn?: number | null;
  verified?: boolean | null;
  hasPhoto?: boolean | null;
};

export function ageBand(age: number | null | undefined): TraitKey | null {
  if (age === null || age === undefined || !Number.isFinite(age)) return null;
  if (age < 25) return 'age:18-24';
  if (age < 35) return 'age:25-34';
  if (age < 45) return 'age:35-44';
  if (age < 55) return 'age:45-54';
  return 'age:55+';
}

export function heightBand(heightIn: number | null | undefined): TraitKey | null {
  if (heightIn === null || heightIn === undefined || !Number.isFinite(heightIn)) return null;
  if (heightIn < 68) return 'height:under-68';
  if (heightIn < 72) return 'height:68-71';
  return 'height:72-plus';
}

const lowerKey = (dim: string, value: string) => `${dim}:${value.trim().toLowerCase()}`;

/** The trait keys one profile presents to the taste model. */
export function traitsOfCandidate(u: TraitSource): TraitKey[] {
  const out: TraitKey[] = [];
  for (const g of u.gender ?? []) out.push(lowerKey('gender', g));
  for (const o of u.orientation ?? []) out.push(lowerKey('identity', o));
  for (const c of u.communities ?? []) out.push(lowerKey('interest', c));
  for (const i of u.intoInterests ?? []) out.push(lowerKey('interest', i));
  for (const p of u.positionMarks ?? []) out.push(lowerKey('position', p.replace(/\s+/g, '_')));
  if (u.intent) out.push(lowerKey('intent', u.intent));
  const ab = ageBand(u.age);
  if (ab) out.push(ab);
  const hb = heightBand(u.heightIn);
  if (hb) out.push(hb);
  if (u.verified) out.push('verified:yes');
  if (u.hasPhoto) out.push('photo:yes');
  return out;
}

export type TasteAggregate = {
  /** Trait key to learned weight. Only positive weights are stored. */
  traits: Record<TraitKey, number>;
  /** Target id to pass penalty, between PASS_FLOOR and minus 1. */
  passes: Record<string, number>;
  declaredAgeMin: number | null;
  declaredAgeMax: number | null;
  signalCount: number;
};

export const EMPTY_TASTE: TasteAggregate = {
  traits: {},
  passes: {},
  declaredAgeMin: null,
  declaredAgeMax: null,
  signalCount: 0,
};

export type SignalKind = 'chat' | 'interest' | 'view' | 'open';

export type SignalRow = {
  targetId: string;
  kind: SignalKind;
  /** Epoch milliseconds of the signal. */
  at: number;
};

/**
 * Build one member's taste aggregate from their signals inside the window.
 * Per target and per kind the spec weights land once: a chat start is one
 * event per conversation, an interest is one row per pair, and the repeat
 * view bonus needs at least two recorded opens of the same profile.
 * Reciprocity adds the mutual interest bonus on top of the interest itself.
 */
export function buildTasteAggregate(input: {
  signals: SignalRow[];
  mutualInterestTargets: ReadonlySet<string>;
  targets: ReadonlyMap<string, TraitSource>;
  declaredTraits: TraitKey[];
  declaredAgeMin: number | null;
  declaredAgeMax: number | null;
  passes: Record<string, number>;
  now: number;
}): TasteAggregate {
  const cutoff = input.now - WINDOW_DAYS * 24 * 3600 * 1000;
  const perTarget = new Map<string, number>();
  const seen = new Set<string>();
  const openCounts = new Map<string, number>();
  const addOnce = (targetId: string, kind: string, weight: number) => {
    const key = `${targetId}|${kind}`;
    if (seen.has(key)) return;
    seen.add(key);
    perTarget.set(targetId, (perTarget.get(targetId) ?? 0) + weight);
  };
  for (const s of input.signals) {
    if (s.at < cutoff) continue;
    if (s.kind === 'chat') addOnce(s.targetId, 'chat', SIGNAL_WEIGHT.chat);
    else if (s.kind === 'interest') {
      addOnce(s.targetId, 'interest', SIGNAL_WEIGHT.interest);
      if (input.mutualInterestTargets.has(s.targetId))
        addOnce(s.targetId, 'mutual', SIGNAL_WEIGHT.mutualInterest);
    } else if (s.kind === 'view') addOnce(s.targetId, 'view', SIGNAL_WEIGHT.view);
    else if (s.kind === 'open') openCounts.set(s.targetId, (openCounts.get(s.targetId) ?? 0) + 1);
  }
  for (const [targetId, count] of openCounts) {
    if (count >= 2) addOnce(targetId, 'repeat', SIGNAL_WEIGHT.repeatView);
  }

  const traits: Record<TraitKey, number> = {};
  let signalCount = 0;
  for (const [targetId, weight] of perTarget) {
    const source = input.targets.get(targetId);
    if (!source || weight <= 0) continue;
    signalCount += 1;
    for (const k of traitsOfCandidate(source)) {
      traits[k] = (traits[k] ?? 0) + weight;
    }
  }
  for (const k of input.declaredTraits) {
    traits[k] = (traits[k] ?? 0) + DECLARED_TRAIT_WEIGHT;
  }

  const passes: Record<string, number> = {};
  for (const [targetId, count] of Object.entries(input.passes)) {
    if (count > 0) passes[targetId] = Math.max(PASS_FLOOR, -Math.floor(count));
  }

  return {
    traits,
    passes,
    declaredAgeMin: input.declaredAgeMin,
    declaredAgeMax: input.declaredAgeMax,
    signalCount,
  };
}

/** Taste points, 0 to 50: the shared trait weight, squashed so no single obsession saturates the scale, plus the declared age range bonus, minus this target's pass penalty. */
export function tastePoints(
  taste: TasteAggregate,
  candidate: { id: string; traits: TraitKey[]; age: number | null },
): number {
  let sum = 0;
  for (const k of candidate.traits) sum += Math.max(0, taste.traits[k] ?? 0);
  const inDeclaredAge =
    candidate.age !== null &&
    (taste.declaredAgeMin !== null || taste.declaredAgeMax !== null) &&
    (taste.declaredAgeMin === null || candidate.age >= taste.declaredAgeMin) &&
    (taste.declaredAgeMax === null || candidate.age <= taste.declaredAgeMax);
  if (inDeclaredAge) sum += DECLARED_AGE_WEIGHT;
  const points = 50 * Math.tanh(sum / 25);
  const pass = taste.passes[candidate.id] ?? 0;
  return Math.max(0, Math.min(50, Math.round((points + pass) * 10) / 10));
}

/** Distance points, 0 to 20: full marks at the door, fading on a log scale out to the search radius. */
export function distancePoints(distanceM: number | null): number {
  if (distanceM === null || !Number.isFinite(distanceM)) return 0;
  if (distanceM <= 500) return 20;
  if (distanceM >= 25000) return 0;
  const ratio = Math.log(distanceM / 500) / Math.log(25000 / 500);
  return Math.round((20 * (1 - ratio)) * 10) / 10;
}

export type Activity = 'active' | 'recent' | 'today';

export function activityPoints(activity: Activity): number {
  if (activity === 'active') return 15;
  if (activity === 'recent') return 10;
  return 5;
}

/** Reciprocity points, 0 to 15: they looked at you, or they already sent you interest. */
export function reciprocityPoints(r: { viewedYou: boolean; interestFromThem: boolean }): number {
  return Math.min(15, (r.viewedYou ? 5 : 0) + (r.interestFromThem ? 10 : 0));
}

export type CandidateFacts = {
  id: string;
  traits: TraitKey[];
  age: number | null;
  distanceM: number | null;
  activity: Activity;
  viewedYou: boolean;
  interestFromThem: boolean;
  /** Account creation, epoch milliseconds. Feeds the new in the city bucket. */
  createdAtMs: number;
};

export type ScoreParts = { taste: number; distance: number; activity: number; reciprocity: number; total: number };

export function scoreCandidate(taste: TasteAggregate, c: CandidateFacts): ScoreParts {
  const parts = {
    taste: tastePoints(taste, c),
    distance: distancePoints(c.distanceM),
    activity: activityPoints(c.activity),
    reciprocity: reciprocityPoints(c),
  };
  const total = Math.round((parts.taste + parts.distance + parts.activity + parts.reciprocity) * 10) / 10;
  return { ...parts, total: Math.max(0, Math.min(100, total)) };
}

export type Exclusion = 'self' | 'blocked' | 'reported' | 'conversation';

/**
 * The hard exclusions, checked before any scoring. Blocked and reported
 * apply in both directions, and an existing conversation means the two
 * already found each other.
 */
export function exclusionReason(
  viewerId: string,
  candidateId: string,
  ctx: {
    blockedEitherWay: ReadonlySet<string>;
    reportedEitherWay: ReadonlySet<string>;
    conversationPeers: ReadonlySet<string>;
  },
): Exclusion | null {
  if (candidateId === viewerId) return 'self';
  if (ctx.blockedEitherWay.has(candidateId)) return 'blocked';
  if (ctx.reportedEitherWay.has(candidateId)) return 'reported';
  if (ctx.conversationPeers.has(candidateId)) return 'conversation';
  return null;
}

export type SuggestionBucket = 'taste' | 'new' | 'nearby';

export type ScoredCandidate = CandidateFacts & { score: ScoreParts };

export type MixedSuggestion = { id: string; score: number; bucket: SuggestionBucket };

/**
 * The anti bubble mix for the section: at most 60 percent taste driven,
 * 25 percent new in the city, 15 percent nearby and active now, filled from
 * the score order when a bucket runs dry. Nobody repeats inside one mix.
 */
export function mixSuggestions(scored: ScoredCandidate[], limit: number): MixedSuggestion[] {
  if (limit <= 0) return [];
  const byScore = [...scored].sort((a, b) => b.score.total - a.score.total || a.id.localeCompare(b.id));
  const tasteCount = Math.floor(limit * 0.6);
  const newCount = Math.round(limit * 0.25);
  const nearbyCount = limit - tasteCount - newCount;
  const used = new Set<string>();
  const out: MixedSuggestion[] = [];
  const take = (list: ScoredCandidate[], n: number, bucket: SuggestionBucket) => {
    for (const c of list) {
      if (out.length >= limit || n <= 0) return;
      if (used.has(c.id)) continue;
      used.add(c.id);
      out.push({ id: c.id, score: c.score.total, bucket });
      n -= 1;
    }
  };
  take(byScore, tasteCount, 'taste');
  take([...scored].sort((a, b) => b.createdAtMs - a.createdAtMs || b.score.total - a.score.total), newCount, 'new');
  take(
    [...scored].sort(
      (a, b) =>
        activityPoints(b.activity) - activityPoints(a.activity) ||
        (a.distanceM ?? Number.MAX_SAFE_INTEGER) - (b.distanceM ?? Number.MAX_SAFE_INTEGER),
    ),
    nearbyCount,
    'nearby',
  );
  take(byScore, limit, 'taste');
  return out;
}

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  DECLARED_TRAIT_WEIGHT,
  EMPTY_TASTE,
  PASS_FLOOR,
  SIGNAL_WEIGHT,
  activityPoints,
  ageBand,
  buildTasteAggregate,
  distancePoints,
  exclusionReason,
  heightBand,
  mixSuggestions,
  reciprocityPoints,
  scoreCandidate,
  tastePoints,
  traitsOfCandidate,
  type CandidateFacts,
  type ScoredCandidate,
  type SignalRow,
  type TasteAggregate,
  type TraitSource,
} from './score';

const NOW = new Date('2026-12-28T12:00:00.000Z').getTime();
const DAY = 24 * 3600 * 1000;

const BEAR: TraitSource = {
  gender: ['Man'],
  orientation: ['Gay'],
  communities: ['Bear'],
  positionMarks: ['top'],
  age: 32,
  heightIn: 70,
  verified: true,
  hasPhoto: true,
};

function candidate(extra: Partial<CandidateFacts> = {}): CandidateFacts {
  return {
    id: 'cand',
    traits: traitsOfCandidate(BEAR),
    age: 32,
    distanceM: 1000,
    activity: 'recent',
    viewedYou: false,
    interestFromThem: false,
    createdAtMs: NOW - 30 * DAY,
    ...extra,
  };
}

describe('trait extraction', () => {
  test('builds the documented keys and never an ethnicity or health key', () => {
    const keys = traitsOfCandidate(BEAR);
    assert.ok(keys.includes('gender:man'));
    assert.ok(keys.includes('identity:gay'));
    assert.ok(keys.includes('interest:bear'));
    assert.ok(keys.includes('position:top'));
    assert.ok(keys.includes('age:25-34'));
    assert.ok(keys.includes('height:68-71'));
    assert.ok(keys.includes('verified:yes'));
    assert.ok(keys.includes('photo:yes'));
    assert.ok(keys.every((k) => !k.startsWith('ethnicity') && !k.startsWith('health')));
  });

  test('bands land on their edges', () => {
    assert.equal(ageBand(24), 'age:18-24');
    assert.equal(ageBand(25), 'age:25-34');
    assert.equal(ageBand(55), 'age:55+');
    assert.equal(ageBand(null), null);
    assert.equal(heightBand(67), 'height:under-68');
    assert.equal(heightBand(68), 'height:68-71');
    assert.equal(heightBand(72), 'height:72-plus');
  });
});

describe('taste aggregate weights', () => {
  const targets = new Map<string, TraitSource>([['t1', BEAR]]);
  const base = {
    mutualInterestTargets: new Set<string>(),
    targets,
    declaredTraits: [] as string[],
    declaredAgeMin: null,
    declaredAgeMax: null,
    passes: {} as Record<string, number>,
    now: NOW,
  };

  test('spec weights land once per target and kind', () => {
    const signals: SignalRow[] = [
      { targetId: 't1', kind: 'interest', at: NOW - DAY },
      { targetId: 't1', kind: 'interest', at: NOW - DAY },
      { targetId: 't1', kind: 'chat', at: NOW - DAY },
      { targetId: 't1', kind: 'view', at: NOW - DAY },
      { targetId: 't1', kind: 'open', at: NOW - DAY },
      { targetId: 't1', kind: 'open', at: NOW - DAY },
    ];
    const agg = buildTasteAggregate({ ...base, signals });
    const expected = SIGNAL_WEIGHT.interest + SIGNAL_WEIGHT.chat + SIGNAL_WEIGHT.view + SIGNAL_WEIGHT.repeatView;
    assert.equal(agg.traits['interest:bear'], expected);
    assert.equal(agg.signalCount, 1);
  });

  test('a single open earns no repeat bonus, and mutual interest adds its bonus', () => {
    const one = buildTasteAggregate({
      ...base,
      signals: [{ targetId: 't1', kind: 'open', at: NOW - DAY }],
    });
    assert.equal(one.traits['interest:bear'] ?? 0, 0);
    const mutual = buildTasteAggregate({
      ...base,
      mutualInterestTargets: new Set(['t1']),
      signals: [{ targetId: 't1', kind: 'interest', at: NOW - DAY }],
    });
    assert.equal(mutual.traits['interest:bear'], SIGNAL_WEIGHT.interest + SIGNAL_WEIGHT.mutualInterest);
  });

  test('signals older than the 90 day window fall out', () => {
    const agg = buildTasteAggregate({
      ...base,
      signals: [{ targetId: 't1', kind: 'interest', at: NOW - 91 * DAY }],
    });
    assert.deepEqual(agg.traits, {});
    assert.equal(agg.signalCount, 0);
  });

  test('declared traits form the base at the declared weight', () => {
    const agg = buildTasteAggregate({ ...base, signals: [], declaredTraits: ['position:top'] });
    assert.equal(agg.traits['position:top'], DECLARED_TRAIT_WEIGHT);
  });

  test('passes clamp at the floor', () => {
    const agg = buildTasteAggregate({ ...base, signals: [], passes: { t1: 9 } });
    assert.equal(agg.passes['t1'], PASS_FLOOR);
    const two = buildTasteAggregate({ ...base, signals: [], passes: { t1: 2 } });
    assert.equal(two.passes['t1'], -2);
  });
});

describe('score parts', () => {
  test('distance fades from the door to the radius edge', () => {
    assert.equal(distancePoints(100), 20);
    assert.equal(distancePoints(25000), 0);
    assert.equal(distancePoints(null), 0);
    const mid = distancePoints(5000);
    assert.ok(mid > 0 && mid < 20);
  });

  test('activity and reciprocity follow the spec ladder', () => {
    assert.equal(activityPoints('active'), 15);
    assert.equal(activityPoints('recent'), 10);
    assert.equal(activityPoints('today'), 5);
    assert.equal(reciprocityPoints({ viewedYou: true, interestFromThem: false }), 5);
    assert.equal(reciprocityPoints({ viewedYou: false, interestFromThem: true }), 10);
    assert.equal(reciprocityPoints({ viewedYou: true, interestFromThem: true }), 15);
  });

  test('a strong taste match outranks a weak one and stays inside 0 to 100', () => {
    const taste: TasteAggregate = {
      ...EMPTY_TASTE,
      traits: { 'interest:bear': 12, 'position:top': 12, 'gender:man': 12 },
    };
    const strong = scoreCandidate(taste, candidate());
    const weak = scoreCandidate(
      taste,
      candidate({ traits: traitsOfCandidate({ gender: ['Woman'], age: 32 }), age: 32 }),
    );
    assert.ok(strong.taste > weak.taste);
    assert.ok(strong.total > weak.total);
    assert.ok(strong.total <= 100 && strong.total >= 0);
  });

  test('a pass penalty lowers the taste part and never below zero', () => {
    const taste: TasteAggregate = { ...EMPTY_TASTE, traits: { 'interest:bear': 4 }, passes: { cand: -5 } };
    const clean = tastePoints({ ...taste, passes: {} }, candidate());
    const passed = tastePoints(taste, candidate());
    assert.equal(Math.round((clean - passed) * 10) / 10, 5);
    const floored = tastePoints({ ...EMPTY_TASTE, passes: { cand: -5 } }, candidate());
    assert.equal(floored, 0);
  });

  test('the declared age range adds its bonus only inside the range', () => {
    const taste: TasteAggregate = { ...EMPTY_TASTE, declaredAgeMin: 25, declaredAgeMax: 40 };
    const inside = tastePoints(taste, candidate({ age: 32 }));
    const outside = tastePoints(taste, candidate({ age: 50 }));
    assert.ok(inside > outside);
    assert.equal(outside, 0);
  });
});

describe('exclusions run before scoring', () => {
  const ctx = {
    blockedEitherWay: new Set(['b1']),
    reportedEitherWay: new Set(['r1']),
    conversationPeers: new Set(['c1']),
  };
  test('self, blocked, reported and conversation each exclude', () => {
    assert.equal(exclusionReason('me', 'me', ctx), 'self');
    assert.equal(exclusionReason('me', 'b1', ctx), 'blocked');
    assert.equal(exclusionReason('me', 'r1', ctx), 'reported');
    assert.equal(exclusionReason('me', 'c1', ctx), 'conversation');
    assert.equal(exclusionReason('me', 'ok', ctx), null);
  });
});

describe('the anti bubble mix', () => {
  function scored(id: string, total: number, createdAtMs: number, activity: CandidateFacts['activity'] = 'today', distanceM = 9000): ScoredCandidate {
    return {
      ...candidate({ id, createdAtMs, activity, distanceM }),
      score: { taste: total, distance: 0, activity: 0, reciprocity: 0, total },
    };
  }

  test('respects the 60, 25, 15 split and never repeats a profile', () => {
    const pool: ScoredCandidate[] = [];
    for (let i = 0; i < 20; i += 1) {
      pool.push(scored(`p${i}`, 100 - i, NOW - i * DAY, i >= 17 ? 'active' : 'today', i >= 17 ? 300 : 9000));
    }
    const mix = mixSuggestions(pool, 20);
    assert.equal(mix.length, 20);
    assert.equal(new Set(mix.map((m) => m.id)).size, 20);
    assert.equal(mix.filter((m) => m.bucket === 'taste').length, 12);
    assert.equal(mix.filter((m) => m.bucket === 'new').length, 5);
    assert.equal(mix.filter((m) => m.bucket === 'nearby').length, 3);
  });

  test('a small pool returns what exists, in score order', () => {
    const mix = mixSuggestions([scored('a', 10, NOW), scored('b', 30, NOW)], 12);
    assert.equal(mix.length, 2);
    assert.equal(mix[0].id, 'b');
  });
});

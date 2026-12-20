import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import {
  cmToIn,
  formatEndowmentIn,
  formatHeightIn,
  formatWeightLb,
  isValidEndowmentIn,
  isValidHeightIn,
  isValidWeightLb,
  joinHeight,
  kgToLb,
  normalizeEndowmentIn,
  splitHeight,
  statsRowToApi,
} from './units';
import { EMPTY_FILTERS, matchesFilters, type Filters } from '../../components/map/filters';
import type { NearbyPerson } from '../../app/api/nearby/route';

/**
 * Imperial stats (Dec 20, 2026, the owner's phone retest orders): height and weight in
 * inches and pounds, endowment as a numeric inch value, and a minimum endowment filter.
 * Pins the conversions migration 067 applies in SQL, the display formats, the API row
 * mapping, and the filter rule (a profile that never shared its size is excluded while a
 * minimum is set, the same rule the age range already used).
 */

describe('metric to imperial conversion (the migration 067 formulas)', () => {
  test('centimetres become total inches, rounded', () => {
    assert.equal(cmToIn(178), 70);
    assert.equal(cmToIn(183), 72);
    assert.equal(cmToIn(120), 47);
    assert.equal(cmToIn(230), 91);
  });
  test('kilograms become pounds, rounded', () => {
    assert.equal(kgToLb(82), 181);
    assert.equal(kgToLb(100), 220);
    assert.equal(kgToLb(35), 77);
    assert.equal(kgToLb(300), 661);
  });
});

describe('height split, join and display', () => {
  test('total inches split into feet and inches', () => {
    assert.deepEqual(splitHeight(71), { feet: 5, inches: 11 });
    assert.deepEqual(splitHeight(72), { feet: 6, inches: 0 });
    assert.deepEqual(splitHeight(null), { feet: null, inches: null });
  });
  test('feet and inches join back into total inches', () => {
    assert.equal(joinHeight(5, 11), 71);
    assert.equal(joinHeight(6, 0), 72);
    assert.equal(joinHeight(null, null), null);
    assert.equal(joinHeight(5, null), 60);
    assert.equal(joinHeight(null, 11), 11);
  });
  test('display uses the US feet and inches form', () => {
    assert.equal(formatHeightIn(71), `5'11"`);
    assert.equal(formatHeightIn(70), `5'10"`);
    assert.equal(formatHeightIn(72), `6'0"`);
  });
});

describe('weight and endowment display', () => {
  test('weight shows pounds', () => {
    assert.equal(formatWeightLb(181), '181 lb');
  });
  test('endowment shows inches with the inch mark and no trailing zero', () => {
    assert.equal(formatEndowmentIn(6.5), '6.5"');
    assert.equal(formatEndowmentIn(7), '7"');
    assert.equal(formatEndowmentIn(8.25), '8.3"');
  });
  test('endowment normalizes to one decimal', () => {
    assert.equal(normalizeEndowmentIn(6.55), 6.6);
    assert.equal(normalizeEndowmentIn(6.5), 6.5);
  });
});

describe('range validation matches the database checks', () => {
  test('height accepts total inches from 47 to 91 only', () => {
    assert.equal(isValidHeightIn(47), true);
    assert.equal(isValidHeightIn(91), true);
    assert.equal(isValidHeightIn(46), false);
    assert.equal(isValidHeightIn(92), false);
    assert.equal(isValidHeightIn(70.5), false);
    assert.equal(isValidHeightIn(null), false);
  });
  test('weight accepts pounds from 77 to 661 only', () => {
    assert.equal(isValidWeightLb(77), true);
    assert.equal(isValidWeightLb(661), true);
    assert.equal(isValidWeightLb(76), false);
    assert.equal(isValidWeightLb(662), false);
  });
  test('endowment accepts inches from 2 to 15 only', () => {
    assert.equal(isValidEndowmentIn(2), true);
    assert.equal(isValidEndowmentIn(6.5), true);
    assert.equal(isValidEndowmentIn(15), true);
    assert.equal(isValidEndowmentIn(1.9), false);
    assert.equal(isValidEndowmentIn(15.1), false);
    assert.equal(isValidEndowmentIn(Number.NaN), false);
  });
});

describe('stored row to API stats mapping', () => {
  test('imperial values read back unchanged, endowment as a number', () => {
    assert.deepEqual(statsRowToApi({ height_in: 71, weight_lb: 181, endowment_in: 6.5 }), {
      heightIn: 71,
      weightLb: 181,
      endowmentIn: 6.5,
    });
  });
  test('a numeric value returned as text still reads back as a number', () => {
    const api = statsRowToApi({ height_in: 71, weight_lb: 181, endowment_in: '6.5' as unknown as number });
    assert.equal(api.endowmentIn, 6.5);
    assert.equal(typeof api.endowmentIn, 'number');
  });
  test('empty stats read back as nulls', () => {
    assert.deepEqual(statsRowToApi({ height_in: null, weight_lb: null, endowment_in: null }), {
      heightIn: null,
      weightLb: null,
      endowmentIn: null,
    });
    assert.deepEqual(statsRowToApi(null), { heightIn: null, weightLb: null, endowmentIn: null });
  });
});

const person = (endowmentIn: number | null): NearbyPerson => ({
  id: 'fixture',
  handle: 'fixture',
  lat: 0,
  lon: 0,
  distanceM: 100,
  intent: null,
  intentStartsAt: null,
  intentEndsAt: null,
  travelMi: null,
  desperateUntil: null,
  heatUntil: null,
  activity: 'active',
  photo: null,
  verified: false,
  isAmbassador: false,
  plan: 'free',
  age: 30,
  attrs: {
    gender: [],
    orientation: [],
    communities: [],
    ethnicity: [],
    position: [],
    origin: null,
    heightIn: null,
    weightLb: null,
    endowmentIn,
    cutStatus: null,
    practices: [],
    comfortLevels: [],
    kinks: [],
    into: [],
    visitingFrom: null,
  },
});

describe('endowment minimum filter', () => {
  const withMin = (endowmentMin: number | null): Filters => ({ ...EMPTY_FILTERS, endowmentMin });
  test('a profile below the minimum is excluded', () => {
    assert.equal(matchesFilters(person(5.5), withMin(6.5)), false);
  });
  test('a profile at or above the minimum is included', () => {
    assert.equal(matchesFilters(person(6.5), withMin(6.5)), true);
    assert.equal(matchesFilters(person(7.5), withMin(6.5)), true);
  });
  test('a profile that never shared its size is excluded while a minimum is set', () => {
    assert.equal(matchesFilters(person(null), withMin(6.5)), false);
  });
  test('with no minimum set, every profile passes, shared size or not', () => {
    assert.equal(matchesFilters(person(5.5), withMin(null)), true);
    assert.equal(matchesFilters(person(null), withMin(null)), true);
  });
});

describe('member facing sources carry no metric units and no size chips', () => {
  const read = (path: string) => readFileSync(path, 'utf8');
  test('the editor offers feet, inches, pounds and numeric endowment only', () => {
    const src = read('components/me/edit-profile.tsx');
    assert.ok(!src.includes('Height (cm)'));
    assert.ok(!src.includes('Weight (kg)'));
    assert.ok(!src.includes('centimetres'));
    assert.ok(!src.includes('kilograms'));
    // The labels now render from the catalog (profile namespace); the catalog is the
    // source that must carry the imperial wording, and the editor must reference it.
    const en = JSON.parse(read('messages/en.json')) as {
      profile: { statsWeight: string; statsEndowment: string };
    };
    assert.equal(en.profile.statsWeight, 'Weight (lb)');
    assert.equal(en.profile.statsEndowment, 'Endowment (in)');
    assert.ok(src.includes('statsWeight'));
    assert.ok(src.includes('statsEndowment'));
    assert.ok(src.includes('endowmentIn'));
  });
  test('the profile sheet formats imperial values instead of printing metric ones', () => {
    const src = read('components/map/profile-sheet.tsx');
    assert.ok(!src.includes(' cm`'));
    assert.ok(!src.includes(' kg`'));
    assert.ok(src.includes('formatHeightIn'));
    assert.ok(src.includes('formatWeightLb'));
    assert.ok(src.includes('formatEndowmentIn'));
  });
  test('the old endowment chip list is gone from the shared options', () => {
    const src = read('lib/profile/options.ts');
    assert.ok(!src.includes("'Average', 'Thick', 'Large', 'XL'"));
  });
  test('migration 067 converts stored metric values and drops the metric columns', () => {
    const src = read('supabase/migrations/20261220180000_067_imperial_stats.sql');
    assert.ok(src.includes('round(height_cm / 2.54)'));
    assert.ok(src.includes('round(weight_kg * 2.20462)'));
    assert.ok(src.includes('drop column if exists height_cm'));
    assert.ok(src.includes('drop column if exists weight_kg'));
    assert.ok(src.includes('drop column if exists endowment'));
    assert.ok(src.includes('endowment_in numeric(4,1)'));
  });
});

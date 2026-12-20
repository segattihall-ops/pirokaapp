import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import type { NearbyPerson } from '@/app/api/nearby/route';
import {
  EMPTY_FILTERS,
  activeFilterCount,
  matchesFilters,
  parseSmartQuery,
  type Filters,
} from '../../components/map/filters';

/**
 * The verified humans discovery filter (QA matrix scenario 5 part 2,
 * Dec 20, 2026). The map filter sheet had no verified dimension at all, and
 * the only verified aware path, the AI smart filter, returns 503 in
 * production and yields only a count. The fix is a plain "Verified only"
 * toggle on the sheet: the Filters model carries it, matchesFilters honours
 * it over the verified flag the nearby payload already carries, and the
 * nearby API honours it server-side, composed with the viewer's verifiedOnly
 * safety preference (either one on hides unverified members).
 */

const person = (patch: Partial<NearbyPerson>): NearbyPerson =>
  ({
    id: 'p1',
    handle: 'member',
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
    attrs: {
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
    },
    ...patch,
  }) as NearbyPerson;

const withToggle = (verifiedOnly: boolean): Filters => ({ ...EMPTY_FILTERS, verifiedOnly });

describe('the verified only filter rule', () => {
  test('off by default, and off changes nothing', () => {
    assert.equal(EMPTY_FILTERS.verifiedOnly, false);
    assert.equal(matchesFilters(person({ verified: false }), EMPTY_FILTERS), true);
    assert.equal(matchesFilters(person({ verified: true }), EMPTY_FILTERS), true);
  });

  test('on keeps only verified members', () => {
    assert.equal(matchesFilters(person({ verified: true }), withToggle(true)), true);
    assert.equal(matchesFilters(person({ verified: false }), withToggle(true)), false);
  });

  test('the toggle counts as one active filter', () => {
    assert.equal(activeFilterCount(EMPTY_FILTERS), 0);
    assert.equal(activeFilterCount(withToggle(true)), 1);
    assert.equal(activeFilterCount(withToggle(false)), 0);
  });
});

describe('verified only wiring (source)', () => {
  const read = (path: string) => readFileSync(path, 'utf8');

  test('the sheet renders a switch bound to the toggle, and the smart query keeps it', () => {
    const sheet = read('components/map/filter-sheet.tsx');
    assert.ok(sheet.includes('aria-checked={filters.verifiedOnly}'), 'the sheet has no verified only switch');
    assert.ok(sheet.includes("t('verifiedOnly')"), 'the switch label is not translated');
    assert.ok(
      sheet.includes('verifiedOnly: filters.verifiedOnly'),
      'applying a smart query would silently clear the toggle',
    );
  });

  test('the map sends the toggle to the nearby API and refetches when it flips', () => {
    const screen = read('components/map/map-screen.tsx');
    assert.ok(screen.includes("filtersRef.current.verifiedOnly ? '&verifiedOnly=1' : ''"));
    assert.ok(screen.includes('verifiedOnlyWas'), 'flipping the toggle does not refetch');
  });

  test('the nearby API composes the toggle with the safety preference on people and visitors', () => {
    const route = read('app/api/nearby/route.ts');
    assert.ok(route.includes("q.get('verifiedOnly') === '1'"), 'the API does not read the toggle');
    assert.ok(route.includes('!verifiedOnlyActive || r.verified === true'), 'people are not filtered server-side');
    assert.ok(
      route.includes('if (verifiedOnlyActive && tripIds.length > 0)'),
      'visitors are not filtered while the toggle is on',
    );
  });

  test('the on-device smart parser never sets the toggle; it is a plain switch, not the AI path', () => {
    assert.equal(parseSmartQuery('verified guys near me').filters.verifiedOnly, false);
    assert.equal(parseSmartQuery('guys near me').filters.verifiedOnly, false);
  });
});

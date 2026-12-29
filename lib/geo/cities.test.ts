import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  CITY_OPEN_GOAL,
  FALLBACK_CITY,
  LAUNCH_CITIES,
  launchCityByName,
  launchCityBySlug,
  nearestLaunchCity,
} from './cities';

describe('launch cities', () => {
  test('the founding set is the eight waitlist cities', () => {
    assert.deepEqual(
      LAUNCH_CITIES.map((c) => c.slug),
      ['dallas', 'houston', 'san-francisco', 'chicago', 'miami', 'orlando', 'new-york', 'oakland'],
    );
  });

  test('a Dallas position resolves to Dallas', () => {
    assert.equal(nearestLaunchCity(32.7767, -96.797).slug, 'dallas');
  });

  test('an Oakland position resolves to Oakland, not San Francisco', () => {
    assert.equal(nearestLaunchCity(37.8044, -122.2712).slug, 'oakland');
  });

  test('a position near Miami resolves to Miami', () => {
    assert.equal(nearestLaunchCity(25.8, -80.2).slug, 'miami');
  });

  test('an unusable position falls back to the launch market', () => {
    assert.equal(nearestLaunchCity(NaN, NaN).slug, FALLBACK_CITY.slug);
    assert.equal(nearestLaunchCity(999, 0).slug, FALLBACK_CITY.slug);
  });

  test('slug lookup round trips and rejects unknown slugs', () => {
    assert.equal(launchCityBySlug('chicago')?.name, 'Chicago');
    assert.equal(launchCityBySlug('atlantis'), null);
    assert.equal(launchCityBySlug(null), null);
  });

  test('name lookup reads the stored waitlist form, city and state', () => {
    assert.equal(launchCityByName('Dallas, TX')?.slug, 'dallas');
    assert.equal(launchCityByName('Miami')?.slug, 'miami');
    assert.equal(launchCityByName('new york')?.slug, 'new-york');
    assert.equal(launchCityByName('Fort Worth, TX'), null);
    assert.equal(launchCityByName('York'), null);
    assert.equal(launchCityByName(''), null);
    assert.equal(launchCityByName(null), null);
  });

  test('a city opens at 300 verified profiles', () => {
    assert.equal(CITY_OPEN_GOAL, 300);
  });
});

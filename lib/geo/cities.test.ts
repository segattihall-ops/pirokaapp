import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { FALLBACK_CITY, LAUNCH_CITIES, launchCityBySlug, nearestLaunchCity } from './cities';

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
});

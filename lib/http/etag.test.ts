import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { computeRowsETag, etagMatches } from './etag';

/**
 * Coverage for the testing-sites caching fix (Launch Mission Wave 2,
 * Dec 20, 2026): GET /api/testing-sites served the full 32.5 KB directory
 * with no cache headers at a measured 836 ms median. The payload shape is
 * unchanged; the route now sends a Cache-Control the browser and CDN honour
 * plus a content ETag, and answers If-None-Match revalidations with a 304.
 */

const row = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  name: `Site ${id}`,
  verified: true,
  services: ['hiv', 'sti'],
  hours_json: { mon: { open: '09:00', close: '17:00' } },
  ...extra,
});

describe('computeRowsETag', () => {
  test('is stable for the same rows in a different order', () => {
    const a = computeRowsETag([row('1'), row('2'), row('3')]);
    const b = computeRowsETag([row('3'), row('1'), row('2')]);
    assert.equal(a, b);
  });

  test('changes when any field changes, including nested jsonb', () => {
    const base = computeRowsETag([row('1')]);
    assert.notEqual(base, computeRowsETag([row('1', { name: 'Other' })]));
    assert.notEqual(
      base,
      computeRowsETag([row('1', { hours_json: { mon: { open: '10:00', close: '17:00' } } })]),
    );
    assert.notEqual(base, computeRowsETag([row('1'), row('2')]));
    assert.notEqual(base, computeRowsETag([]));
  });

  test('returns a quoted strong validator', () => {
    assert.match(computeRowsETag([row('1')]), /^"[0-9a-f]{64}"$/);
  });
});

describe('etagMatches', () => {
  const etag = computeRowsETag([row('1')]);
  test('matches the exact value, a weak value, a list, and the wildcard', () => {
    assert.equal(etagMatches(etag, etag), true);
    assert.equal(etagMatches(`W/${etag}`, etag), true);
    assert.equal(etagMatches(`"other", ${etag}`, etag), true);
    assert.equal(etagMatches('*', etag), true);
  });
  test('does not match a different value or a missing header', () => {
    assert.equal(etagMatches('"deadbeef"', etag), false);
    assert.equal(etagMatches(null, etag), false);
    assert.equal(etagMatches('', etag), false);
  });
});

describe('the testing-sites route wiring', () => {
  const route = readFileSync('app/api/testing-sites/route.ts', 'utf8');

  test('sends a CDN and browser cache policy and the ETag on success', () => {
    assert.ok(route.includes("'public, max-age=60, s-maxage=300, stale-while-revalidate=3600'"));
    assert.match(route, /NextResponse\.json\(\{ sites \}, \{ headers: cacheHeaders \}\)/);
  });

  test('answers a matching If-None-Match with a body-less 304 carrying the same headers', () => {
    assert.match(route, /etagMatches\(request\.headers\.get\('if-none-match'\), etag\)/);
    assert.match(route, /new NextResponse\(null, \{ status: 304, headers: cacheHeaders \}\)/);
  });

  test('the payload shape and the full-list behaviour are unchanged', () => {
    assert.ok(!route.includes('no-store'), 'cache policy must not be negated');
    assert.match(route, /\.from\('testing_sites'\)\.select\('\*'\)/);
  });
});

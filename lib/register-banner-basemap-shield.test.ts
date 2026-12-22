import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { PIROKA_BASEMAP_STYLE } from '../components/map/basemap-style';

/**
 * Coverage for the three defects from the owner's Dec 20, 2026 phone test:
 *  1. The anonymous register banners linked to a bare /, which resumed the guest
 *     as a returning visitor whose only account action was Log in, so "Create a
 *     free account" landed on the login page instead of account creation.
 *  2. CARTO's raster label tiles went behind an API key and now serve a diagonal
 *     "API KEY REQUIRED" watermark tile across the whole map.
 *  3. The quick-exit shield floated at the top-right corner on top of the
 *     notification bell on every non-map screen.
 * Source-level assertions in the pattern of lib/db/users-row-coverage.test.ts.
 */

const read = (path: string) => readFileSync(path, 'utf8');

describe('register banners carry the create-account intent', () => {
  for (const file of [
    'components/map/map-screen.tsx',
    'components/chat/open-chat-room.tsx',
    'components/groups/detail.tsx',
  ]) {
    test(`${file} links to /?signup=1, never a bare /`, () => {
      const src = read(file);
      assert.ok(src.includes('href="/?signup=1"'), `${file} lost the signup link`);
      assert.ok(
        !src.includes('<Link href="/" className="font-semibold text-green">'),
        `${file} still carries the bare / register link`,
      );
    });
  }

  test('the entry reads the signup intent and hands it to the signup chat', () => {
    const page = read('app/page.tsx');
    assert.match(page, /signup=\{searchParams\.signup === '1'\}/);
    const home = read('components/home/home-client.tsx');
    assert.match(home, /<SignupChat gated=\{gated\} signup=\{signup\} authError=\{authError\} nextPath=\{nextPath\} \/>/);
  });

  test('an anonymous session with signup intent gets account creation, not the resume', () => {
    const chat = read('components/home/signup-chat.tsx');
    assert.match(chat, /if \(signup && s\.provider === 'anonymous'\) startSignup\(s\);/);
    // The account-creation wording lives in the entry catalog since the Dec 20, 2026
    // sweep fix (D1) wired the entry flow through the translation layer; the EN
    // value keeps the pinned wording and startSignup speaks it through t().
    const en = JSON.parse(read('messages/en.json')) as { entry: { signupIntro: string } };
    assert.match(en.entry.signupIntro, /^Create your free account to keep your chats, photos and connections/);
    assert.match(chat, /bot\(\s*t\('signupIntro'\),/);
    // The "Stay anonymous" pick is hidden in create-account mode: the visitor
    // already is anonymous, so offering it would loop them back to guest state.
    assert.match(chat, /\{!signup && \(\s*<button\s*type="button"\s*onClick=\{\(\) => pick\('anon'\)\}/);
  });
});

describe('the basemap labels come from the keyless CARTO vector CDN', () => {
  test('no raster CARTO tile URL survives anywhere in the style', () => {
    const raw = JSON.stringify(PIROKA_BASEMAP_STYLE);
    assert.ok(!raw.includes('dark_only_labels'), 'the watermarked labels endpoint is still referenced');
    assert.ok(!raw.includes('basemaps.cartocdn.com/dark'), 'a CARTO raster basemap URL is still referenced');
  });

  test('the labels source is the carto.streets vector endpoint with glyphs', () => {
    const sources = PIROKA_BASEMAP_STYLE.sources as Record<string, { type: string; tiles?: string[] }>;
    assert.equal(sources['carto-vector-labels']?.type, 'vector');
    assert.deepEqual(sources['carto-vector-labels']?.tiles, [
      'https://tiles.basemaps.cartocdn.com/vectortiles/carto.streets/v2/{z}/{x}/{y}.mvt',
    ]);
    assert.equal(
      (PIROKA_BASEMAP_STYLE as { glyphs?: string }).glyphs,
      'https://tiles.basemaps.cartocdn.com/fonts/{fontstack}/{range}.pbf',
    );
    // The Esri base and its attribution stay exactly as the design has them.
    assert.equal(sources['esri-dark-base']?.type, 'raster');
    assert.ok(sources['esri-dark-base']?.tiles?.[0].includes('World_Dark_Gray_Base'));
  });

  test('labels only: no POI or house-number layers, every label layer on the vector source', () => {
    const layers = PIROKA_BASEMAP_STYLE.layers as Array<{ id: string; type: string; source?: string }>;
    assert.equal(layers.length, 26, 'Esri base plus the 25 CARTO label layers');
    for (const layer of layers) {
      assert.ok(!layer.id.startsWith('poi_'), `POI layer leaked in: ${layer.id}`);
      assert.notEqual(layer.id, 'housenumber');
      if (layer.type === 'symbol') assert.equal(layer.source, 'carto-vector-labels');
    }
  });
});

describe('the quick-exit shield sits under the bell, not on it', () => {
  test('non-map placement is below the bell box; the map keeps its stepped spot', () => {
    const src = read('components/safety/quick-exit.tsx');
    assert.ok(src.includes("'top-[calc(66px+var(--safe-top))]'"), 'the under-bell spot is gone');
    assert.ok(src.includes("'top-[calc(112px+var(--safe-top))]'"), 'the map spot changed');
    assert.ok(!src.includes('top-[calc(10px'), 'the old bell-covering spot is back');
  });

  test('the button is still the quick exit itself, one tap, no gate', () => {
    const src = read('components/safety/quick-exit.tsx');
    assert.match(src, /window\.location\.replace\('https:\/\/www\.google\.com\/search\?q=weather'\)/);
    assert.match(src, /aria-label="Quick exit"/);
    assert.match(src, /onClick=\{quickExit\}/);
  });
});

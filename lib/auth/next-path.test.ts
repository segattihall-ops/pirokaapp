import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { safeNextPath } from './next-path';

/**
 * Deep links through the gate (Dec 22, 2026): the ambassador invite button
 * points at /app/me, middleware redirected a logged-out click to
 * /?gate=1&next=%2Fapp%2Fme, and the entry flow dropped `next` on the floor,
 * landing the member on the map instead of Me. These tests pin the validator
 * (safe internal paths only, never an open redirect) and the wiring that
 * carries the destination from the homepage into every entry exit.
 */

describe('safeNextPath accepts internal destinations', () => {
  test('plain app paths pass through', () => {
    assert.equal(safeNextPath('/app/me'), '/app/me');
    assert.equal(safeNextPath('/app/map'), '/app/map');
    assert.equal(safeNextPath('/help/terms'), '/help/terms');
  });

  test('query strings survive', () => {
    assert.equal(safeNextPath('/app/me?tab=kit'), '/app/me?tab=kit');
  });
});

describe('safeNextPath rejects open redirects and loops', () => {
  test('external and protocol-relative targets are refused', () => {
    assert.equal(safeNextPath('https://evil.example/app/me'), null);
    assert.equal(safeNextPath('//evil.example/app/me'), null);
    assert.equal(safeNextPath('/\\evil.example'), null);
    assert.equal(safeNextPath('javascript:alert(1)'), null);
    assert.equal(safeNextPath('app/me'), null);
  });

  test('empty, gate and callback targets are refused', () => {
    assert.equal(safeNextPath(null), null);
    assert.equal(safeNextPath(undefined), null);
    assert.equal(safeNextPath(''), null);
    assert.equal(safeNextPath('/'), null);
    assert.equal(safeNextPath('/?gate=1&next=%2Fapp%2Fme'), null);
    assert.equal(safeNextPath('/auth/callback?next=/app/me'), null);
  });

  test('control characters are refused', () => {
    assert.equal(safeNextPath('/app/me\u0000'), null);
    assert.equal(safeNextPath('/app/\nme'), null);
  });
});

describe('the entry flow carries the destination end to end', () => {
  const read = (path: string) => readFileSync(path, 'utf8');

  test('the homepage validates next and hands it to the entry chat', () => {
    const page = read('app/page.tsx');
    assert.match(page, /safeNextPath\(searchParams\.next\)/);
    assert.match(page, /nextPath=\{nextPath\}/);
    const home = read('components/home/home-client.tsx');
    assert.match(home, /<SignupChat[^>]*nextPath=\{nextPath\}/);
  });

  test('every entry exit navigates to the destination, not always the map', () => {
    const chat = read('components/home/signup-chat.tsx');
    assert.match(chat, /const destination = safeNextPath\(nextPath\) \?\? APP_PATH;/);
    assert.match(chat, /router\.push\(destination\)/);
    assert.match(chat, /window\.location\.assign\(destination\)/);
    // OAuth and magic link return through the callback to the destination;
    // middleware bounces anyone still short of consent back to the gate with
    // next preserved, so the destination is never lost either way.
    assert.match(chat, /signInWithOAuth\(p, destination\)/);
    assert.match(chat, /signInWithMagicLink\(text, destination\)/);
    assert.match(chat, /signInWithMagicLink\(cEmail\.trim\(\), destination\)/);
    assert.match(chat, /signInWithOAuth\(p, destination\)/);
    assert.ok(!chat.includes('router.push(APP_PATH)'), 'an entry exit still hard-codes the map');
  });

  test('middleware preserves the full destination, query included', () => {
    const mw = read('middleware.ts');
    assert.match(mw, /next=\$\{encodeURIComponent\(pathname \+ req\.nextUrl\.search\)\}/);
  });
});

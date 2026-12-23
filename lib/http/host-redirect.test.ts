import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { CANONICAL_APP_ORIGIN, isVercelAppHost, vercelHostRedirectTarget } from './host-redirect';

/**
 * Coverage for the canonical host guard (SEO audit, Dec 23, 2026): the raw
 * Vercel hostname pirokaapp-xrankflow1.vercel.app served the app with HTTP
 * 200, no robots restriction, and was already indexed by Google with the
 * /vs-sniffies.html page, competing with app.pirokaapp.com. The middleware
 * now permanently redirects every *.vercel.app request to the same path on
 * the canonical app host; these tests pin the host decision down.
 */

describe('isVercelAppHost', () => {
  test('matches the project and deployment vercel.app hosts', () => {
    assert.equal(isVercelAppHost('pirokaapp-xrankflow1.vercel.app'), true);
    assert.equal(isVercelAppHost('pirokaapp-three.vercel.app'), true);
    assert.equal(isVercelAppHost('pirokaapp-git-main-xrankflow1.vercel.app'), true);
    assert.equal(isVercelAppHost('vercel.app'), true);
  });

  test('ignores ports and case', () => {
    assert.equal(isVercelAppHost('PirokaApp-XRankFlow1.Vercel.App:443'), true);
  });

  test('leaves the brand hosts and local hosts alone', () => {
    assert.equal(isVercelAppHost('app.pirokaapp.com'), false);
    assert.equal(isVercelAppHost('pirokaapp.com'), false);
    assert.equal(isVercelAppHost('www.pirokaapp.com'), false);
    assert.equal(isVercelAppHost('localhost:3000'), false);
    assert.equal(isVercelAppHost('notvercel.app.example.com'), false);
    assert.equal(isVercelAppHost('fakevercel.app'), false);
  });

  test('treats a missing host as not a vercel host', () => {
    assert.equal(isVercelAppHost(null), false);
    assert.equal(isVercelAppHost(undefined), false);
    assert.equal(isVercelAppHost(''), false);
  });
});

describe('vercelHostRedirectTarget', () => {
  test('redirects a vercel.app request to the same path on the canonical host', () => {
    assert.equal(
      vercelHostRedirectTarget('pirokaapp-xrankflow1.vercel.app', '/vs-sniffies.html'),
      `${CANONICAL_APP_ORIGIN}/vs-sniffies.html`,
    );
    assert.equal(
      vercelHostRedirectTarget('pirokaapp-three.vercel.app', '/'),
      `${CANONICAL_APP_ORIGIN}/`,
    );
  });

  test('preserves the query string exactly', () => {
    assert.equal(
      vercelHostRedirectTarget('pirokaapp-xrankflow1.vercel.app', '/porta', '?ref=Hhh6FeNFXT'),
      `${CANONICAL_APP_ORIGIN}/porta?ref=Hhh6FeNFXT`,
    );
  });

  test('returns null on the canonical host and every other acceptable host', () => {
    assert.equal(vercelHostRedirectTarget('app.pirokaapp.com', '/'), null);
    assert.equal(vercelHostRedirectTarget('app.pirokaapp.com', '/porta', '?x=1'), null);
    assert.equal(vercelHostRedirectTarget('localhost:3000', '/'), null);
    assert.equal(vercelHostRedirectTarget(null, '/'), null);
  });
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyNavigation, destinationUrl, DESTINATIONS, PRODUCTION_ORIGIN, QUICK_EXIT_URL, validatedOrigin } from '../src/navigation.ts';

test('all entry destinations are real same-origin protected app routes', () => {
  assert.equal(new Set(DESTINATIONS.map(x => x.path)).size, 7);
  for (const destination of DESTINATIONS) {
    const url = destinationUrl(PRODUCTION_ORIGIN, destination);
    assert.equal(classifyNavigation(url, PRODUCTION_ORIGIN), 'internal');
    assert.ok(new URL(url).pathname.startsWith('/app/'));
  }
});
test('only exact HTTPS origin is embedded; confusing origins and schemes do not pass', () => {
  for (const url of ['https://app.pirokaapp.com.evil.test/', 'https://evil.test/app.pirokaapp.com', 'https://pirokaapp.com', 'https://app.pirokaapp.com:8443/']) {
    assert.equal(classifyNavigation(url, PRODUCTION_ORIGIN), 'external');
  }
  for (const url of ['http://app.pirokaapp.com', 'javascript:alert(1)', 'file:///etc/passwd', 'data:text/html,hello', 'intent://foo', 'https://user:pass@app.pirokaapp.com/', '//app.pirokaapp.com']) {
    assert.equal(classifyNavigation(url, PRODUCTION_ORIGIN), 'blocked');
  }
});
test('Quick Exit never stays inside the product WebView', () => {
  assert.equal(classifyNavigation(QUICK_EXIT_URL, PRODUCTION_ORIGIN), 'exit');
  assert.equal(classifyNavigation('https://www.google.com/search?q=weather&source=app', PRODUCTION_ORIGIN), 'exit');
});
test('preview origin must be a clean HTTPS build-time origin', () => {
  assert.equal(validatedOrigin('https://preview.example.com/'), 'https://preview.example.com');
  for (const url of ['http://localhost:3000', 'https://test.com/path', 'https://x.test/?a=1', 'https://x.test/#x', 'https://user@x.test/', 'https://x.test:8443/']) assert.throws(() => validatedOrigin(url));
});

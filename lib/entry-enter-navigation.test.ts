import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';

/**
 * The dead Enter button (owner report, Dec 20, 2026): on the entry's done state,
 * the big green "Enter πroka" control did nothing when tapped. The server gate was
 * open for the owner's own session (consent_at on record in app_metadata, verified
 * against production data), and a plain browser navigation to /app/map was served
 * at once; what failed was the control itself, a bare next/link <Link> whose click
 * rides the router's prefetch and flight cache and can silently never commit,
 * after which the router ignores further clicks on the link. Reproduced locally
 * in the phone-shaped entry flow (full UI path to the done state at 430x932 with
 * touch): the tap reached the anchor unprevented, yet the navigation never
 * committed and a later programmatic click was a no-op, while a fresh plain
 * anchor to /app/map navigated immediately.
 *
 * The fix pins three things about the done-state Enter in signup-chat.tsx:
 *  1. It is a <button> wired to enterApp, not a <Link> to APP_PATH.
 *  2. enterApp navigates with router.push(APP_PATH), like every other way into
 *     the app from this screen (act() and afterSignIn()).
 *  3. enterApp arms a timed fallback: if the pathname has not changed shortly
 *     after the push, a plain window.location.assign(APP_PATH) completes the
 *     entry. The fallback is a no-op when the router committed, because the
 *     pathname already equals APP_PATH when it checks.
 */

const read = (path: string) => readFileSync(path, 'utf8');
const chat = read('components/home/signup-chat.tsx');

describe('done-state Enter navigates itself, with a hard fallback', () => {
  test('Enter is a button calling enterApp, never a Link to APP_PATH', () => {
    assert.match(chat, /<button\s+type="button"\s+onClick=\{enterApp\}/);
    // The label itself lives in the entry catalog since the Dec 20, 2026 sweep fix
    // (D1) wired the entry flow through the translation layer; the EN value is the
    // pinned wording and the button renders it through the translator.
    const en = JSON.parse(read('messages/en.json')) as { entry: { enterLabel: string } };
    assert.equal(en.entry.enterLabel, 'Enter πroka →', 'the Enter label wording changed');
    assert.ok(chat.includes("{t('enterLabel')}"), 'the Enter button no longer renders its catalog label');
    assert.ok(
      !/<Link\s+href=\{enterHref\}/.test(chat) && !/<Link\s+href=\{APP_PATH\}/.test(chat),
      'the done-state Enter is a bare Link again',
    );
    assert.ok(!chat.includes('enterHref'), 'the old Link target variable is back');
  });

  test('enterApp pushes with the router to the destination (deep link or APP_PATH)', () => {
    assert.match(chat, /const destination = safeNextPath\(nextPath\) \?\? APP_PATH;/);
    assert.match(chat, /const enterApp = useCallback\(\(\) => \{\s+router\.push\(destination\);/);
  });

  test('enterApp falls back to a plain navigation when the push has not committed', () => {
    assert.match(
      chat,
      /enterTimer\.current = setTimeout\(\(\) => \{\s+if \(window\.location\.pathname !== destination\.split\('\?'\)\[0\]\)\s+window\.location\.assign\(destination\);\s+\}, 1200\);/,
    );
  });

  test('the fallback timer is cleared on unmount and before re-arming', () => {
    assert.match(chat, /if \(enterTimer\.current\) clearTimeout\(enterTimer\.current\);/);
  });

  test('Enter still defaults to /app/map when no deep link was interrupted', () => {
    const types = read('lib/auth/types.ts');
    assert.match(types, /export const APP_PATH = '\/app\/map';/);
    assert.match(
      chat,
      /Boolean\(session\?\.ageVerified \|\| \(session\?\.provider === 'anonymous' && session\?\.consentAt\)\)/,
    );
  });
});

import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';

/**
 * Coverage for the reliable-send fix (Dec 23, 2026): the password-changed and account-deletion
 * routes sent their user-facing email fire-and-forget (`void sendEmail(...)`). In the Dec 23 live
 * test, out of four real-route attempts one send was logged failed, one vanished with no
 * email_log row at all, and two log rows landed ~50s after the HTTP response: once the response
 * returns, the platform may freeze the function and drop the in-flight send. sendEmail itself
 * never throws and writes its email_log row from the actual result, so the routes now await it:
 * the row exists before the response returns, and a failed send is recorded as failed instead of
 * disappearing. The same sweep covers the other two routes that shared the pattern (subscribe →
 * subscribed, billing cancel → cancelled). The email-verify path (lib/verify/email.ts) and the
 * PayPal webhook (receipt, paymentFailed) already awaited and are pinned as controls.
 */

const read = (p: string) => readFileSync(p, 'utf8');

const ROUTES: { file: string; template: string }[] = [
  { file: 'app/api/me/security/password-changed/route.ts', template: 'passwordChanged' },
  { file: 'app/api/me/account/route.ts', template: 'accountDeleted' },
  { file: 'app/api/billing/subscribe/route.ts', template: 'subscribed' },
  { file: 'app/api/billing/cancel/route.ts', template: 'cancelled' },
];

describe('automated email sends are awaited, never fire-and-forget', () => {
  for (const { file, template } of ROUTES) {
    test(`${file} awaits its ${template} send`, () => {
      const src = read(file);
      assert.ok(!src.includes('void sendEmail'), `${file} still fires sendEmail off with void`);
      const awaited = src.indexOf('await sendEmail(');
      assert.ok(awaited >= 0, `${file} does not await sendEmail`);
      assert.ok(
        src.slice(awaited).includes(`template: '${template}'`),
        `${file} awaited send is not the ${template} template`,
      );
    });
  }

  test('the password-changed send completes before the response returns', () => {
    const src = read('app/api/me/security/password-changed/route.ts');
    assert.ok(
      src.indexOf('await sendEmail(') < src.indexOf('NextResponse.json({ ok: true })'),
      'the security notice must be sent (and logged) before the route answers',
    );
  });

  test('routes that log against a user id ensure the users row before sending', () => {
    // email_log.user_id references public.users: without a row, the log insert is rejected and
    // swallowed, so the send lands but leaves no trace (proven live Dec 23, 2026 with a bare
    // fixture account on the password-changed route). Both routes that pass a user id and can
    // be reached by a bare account ensure the row first. The account route logs userId null
    // and the cancel route only reaches its send with a users row already read, so neither
    // needs it.
    for (const file of [
      'app/api/me/security/password-changed/route.ts',
      'app/api/billing/subscribe/route.ts',
    ]) {
      const src = read(file);
      const ensure = src.indexOf('await ensureUserRow(session)');
      assert.ok(ensure >= 0, `${file} does not ensure the users row`);
      assert.ok(ensure < src.indexOf('await sendEmail('), `${file} ensures the row after the send`);
    }
  });

  test('the account-deleted send completes before sign-out and the response', () => {
    const src = read('app/api/me/account/route.ts');
    const send = src.indexOf('await sendEmail(');
    assert.ok(send >= 0);
    assert.ok(send < src.indexOf('signOutServer()'), 'goodbye send must finish before sign-out');
    assert.ok(send < src.indexOf('NextResponse.json({ ok: true })'), 'goodbye send must finish before the response');
  });

  test('no route or library file fires sendEmail off with void', () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.tsx?$/.test(name) && !name.endsWith('.test.ts')) {
          const src = read(p);
          if (src.includes('void sendEmail')) offenders.push(p);
        }
      }
    };
    walk('app');
    walk('lib');
    assert.deepEqual(offenders, [], `fire-and-forget email sends remain: ${offenders.join(', ')}`);
  });

  test('controls: the verify path and the PayPal webhook still await their sends', () => {
    assert.match(read('lib/verify/email.ts'), /await sendEmail\(/);
    assert.match(read('app/api/webhooks/paypal/route.ts'), /await sendEmail\(/);
  });

  test('sendEmail still logs every attempt from the actual result', () => {
    const src = read('lib/email/index.ts');
    assert.ok(src.includes('await log(input, res);'), 'sendEmail must write the email_log row before returning');
    assert.ok(src.indexOf("status: 'failed'") >= 0, 'a failed send must be recorded as failed, not dropped');
  });
});

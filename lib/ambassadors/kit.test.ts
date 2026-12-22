import assert from 'node:assert/strict';
import { test } from 'node:test';
import { KitRequestBody, kitNotificationEmail } from './kit';

const valid = {
  fullName: 'Alex Rivera',
  size: 'L' as const,
  street: '1200 Main St, Apt 4',
  city: 'Dallas',
  state: 'TX',
  postalCode: '75201',
  country: 'United States',
};

test('kit request body accepts a complete request without a phone', () => {
  const r = KitRequestBody.safeParse(valid);
  assert.equal(r.success, true);
});

test('kit request body accepts an optional phone and every listed size', () => {
  for (const size of ['S', 'M', 'L', 'XL', 'XXL'] as const) {
    const r = KitRequestBody.safeParse({ ...valid, size, phone: '+1 214 555 0100' });
    assert.equal(r.success, true, size);
  }
});

test('kit request body rejects a missing address field and an unlisted size', () => {
  assert.equal(KitRequestBody.safeParse({ ...valid, street: '  ' }).success, false);
  assert.equal(KitRequestBody.safeParse({ ...valid, size: 'XXXL' }).success, false);
  assert.equal(KitRequestBody.safeParse({ ...valid, country: '' }).success, false);
});

test('notification email carries every shipping field and the ambassadors mailbox', () => {
  const mail = kitNotificationEmail({ ...valid, phone: '+1 214 555 0100' }, 'alexr', false);
  assert.match(mail.subject, /size L/);
  assert.match(mail.text, /Full name: Alex Rivera/);
  assert.match(mail.text, /Street address: 1200 Main St, Apt 4/);
  assert.match(mail.text, /ZIP or postal code: 75201/);
  assert.match(mail.text, /Phone: \+1 214 555 0100/);
  assert.match(mail.text, /ambassadors@pirokaapp\.com/);
  assert.match(mail.html, /Alex Rivera/);
});

test('notification email marks updates and a missing phone honestly', () => {
  const mail = kitNotificationEmail(valid, null, true);
  assert.match(mail.subject, /updated/);
  assert.match(mail.text, /Phone: Not provided/);
});

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { cityShareMessage, countConfirmedWaitlistReferrals, referralMessage } from './message';

describe('referral message', () => {
  test('carries the member link and the founding offer', () => {
    const url = 'https://pirokaapp-three.vercel.app/?ref=ABCD2345';
    const text = referralMessage(url);
    assert.ok(text.includes(url));
    assert.ok(text.includes('2 months free, no card needed, then the single price for everyone'));
  });

  test('uses no hyphen or dash punctuation', () => {
    const text = referralMessage('https://pirokaapp-three.vercel.app/?ref=ABCD2345');
    assert.ok(!/[-–—]/.test(text.replace('pirokaapp-three.vercel.app', '')), text);
  });
});

describe('city share message', () => {
  const url = 'https://app.pirokaapp.com/?ref=ABCD2345';

  test('carries the sender link, the city and the 300 goal', () => {
    const text = cityShareMessage(url, 'Dallas');
    assert.ok(text.includes(url));
    assert.ok(text.includes('Dallas opens at 300 verified profiles'));
  });

  test('names the fakes and ads frustration on the other apps', () => {
    const text = cityShareMessage(url, 'Miami');
    assert.ok(text.includes('fakes'));
    assert.ok(text.includes('ads'));
    assert.ok(text.includes('Miami opens at 300 verified profiles'));
  });

  test('uses no hyphen or dash punctuation', () => {
    const text = cityShareMessage(url, 'Dallas');
    assert.ok(!/[-–—]/.test(text), text);
  });
});

describe('confirmed waitlist referral count', () => {
  const rows = [
    { email: 'Ana@Example.com', referred_by: 'ABCD2345' },
    { email: 'ana@example.com', referred_by: 'abcd2345' },
    { email: 'bob@example.com', referred_by: 'ABCD2345' },
    { email: 'me@example.com', referred_by: 'ABCD2345' },
    { email: 'cat@example.com', referred_by: 'OTHER999' },
    { email: null, referred_by: 'ABCD2345' },
    { email: 'dan@example.com', referred_by: null },
  ];

  test('dedupes by email, matches the code without case, excludes self and other codes', () => {
    assert.equal(countConfirmedWaitlistReferrals(rows, 'ABCD2345', 'me@example.com'), 2);
  });

  test('counts everyone but self when the member email is unknown', () => {
    assert.equal(countConfirmedWaitlistReferrals(rows, 'ABCD2345', null), 3);
  });

  test('an empty code counts nothing', () => {
    assert.equal(countConfirmedWaitlistReferrals(rows, '', 'me@example.com'), 0);
  });
});

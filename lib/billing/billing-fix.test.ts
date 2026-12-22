import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { PLAN_PERIODS, periodByKey, periodLabel } from '@/lib/billing/plans';
import { parseSubscribePeriod, resolveCheckoutPeriod } from '@/lib/billing/checkout-request';
import { FOUNDING_FREE_MONTHS, foundingCompDecision, isFoundingMember } from '@/lib/billing/founding';
import { disputeResolved, paymentStatusForDispute } from '@/lib/billing/disputes';
import { OFFICIAL_LOGO_URL, OPERATOR_NAME, templates } from '@/lib/email/templates';

describe('item 1: the chosen period reaches checkout with its own price', () => {
  const expected: Record<string, { price: number; priceLabel: string; label: string }> = {
    week: { price: 7.99, priceLabel: '$7.99', label: '1 week' },
    month: { price: 12.99, priceLabel: '$12.99', label: '1 month' },
    quarter: { price: 29.99, priceLabel: '$29.99', label: '3 months' },
    half: { price: 49.99, priceLabel: '$49.99', label: '6 months' },
  };

  test('the catalogue carries exactly the four decided periods and prices', () => {
    assert.equal(PLAN_PERIODS.length, 4);
    for (const p of PLAN_PERIODS) {
      const e = expected[p.key];
      assert.ok(e, `unexpected period ${p.key}`);
      assert.equal(p.price, e.price, `${p.key} price`);
      assert.equal(p.priceLabel, e.priceLabel, `${p.key} price label`);
      assert.equal(p.label, e.label, `${p.key} label`);
    }
  });

  test('each period resolves through the checkout parse with its own price and identity', () => {
    for (const key of Object.keys(expected)) {
      const r = resolveCheckoutPeriod({ period: key });
      assert.ok(r, `period ${key} must resolve`);
      assert.equal(r.period, key);
      assert.equal(r.price, expected[key].price, `${key} must not collapse to the monthly price`);
      assert.equal(r.priceLabel, expected[key].priceLabel);
      assert.equal(r.periodLabel, expected[key].label);
    }
    // The four prices are four different prices: no collapse to $12.99.
    const prices = new Set(Object.keys(expected).map((k) => resolveCheckoutPeriod({ period: k })!.price));
    assert.equal(prices.size, 4);
  });

  test('legacy plan-only bodies default to the month; unknown periods are rejected', () => {
    assert.equal(resolveCheckoutPeriod({ plan: 'plus' })?.period, 'month');
    assert.equal(resolveCheckoutPeriod({ plan: 'premium' })?.period, 'month');
    assert.equal(resolveCheckoutPeriod({ period: 'year' }), null);
    assert.equal(resolveCheckoutPeriod({}), null);
    assert.equal(resolveCheckoutPeriod(null), null);
  });

  test('the subscribe confirmation carries the same period through', () => {
    for (const key of Object.keys(expected)) {
      assert.equal(parseSubscribePeriod({ period: key }), key);
    }
    assert.equal(parseSubscribePeriod({ period: 'year' }), null);
    assert.equal(parseSubscribePeriod({}), null);
  });

  test('the period is plumbed end to end in source: picker → checkout → subscribe → webhook', () => {
    const planBilling = readFileSync('components/billing/plan-billing.tsx', 'utf8');
    assert.match(planBilling, /<PayPalCheckout[^>]*period=\{picking\}/);
    const checkout = readFileSync('components/billing/paypal-checkout.tsx', 'utf8');
    assert.match(checkout, /body: JSON\.stringify\(\{ period \}\)/);
    assert.match(checkout, /period: checkout\.period/);
    assert.match(checkout, /router\.push\('\/app\/me\/plan\/success'\)/);
    const subscribe = readFileSync('app/api/billing/subscribe/route.ts', 'utf8');
    assert.match(subscribe, /billing_period: period/);
    const webhook = readFileSync('app/api/webhooks/paypal/route.ts', 'utf8');
    assert.match(webhook, /period: salePeriod/);
    assert.match(webhook, /plan: salePlan/);
    assert.match(webhook, /receipt_no: receiptNo/);
  });
});

describe('item 2: founding members get the 2 free months automatically, and only founders', () => {
  test('the founding list is the waitlist match or the waitlist ambassador source', () => {
    assert.equal(isFoundingMember({ emailMatchesWaitlist: true, ambassadorSource: null }), true);
    assert.equal(isFoundingMember({ emailMatchesWaitlist: false, ambassadorSource: 'waitlist' }), true);
    assert.equal(isFoundingMember({ emailMatchesWaitlist: false, ambassadorSource: 'admin' }), false);
    assert.equal(isFoundingMember({ emailMatchesWaitlist: false, ambassadorSource: null }), false);
  });

  test('a test founder receives the 2 months with no code', () => {
    const d = foundingCompDecision({
      signals: { emailMatchesWaitlist: true, ambassadorSource: null },
      alreadyGranted: false,
    });
    assert.deepEqual(d, { grant: true, months: 2 });
    assert.equal(FOUNDING_FREE_MONTHS, 2);
  });

  test('a non-founder receives no courtesy', () => {
    const d = foundingCompDecision({
      signals: { emailMatchesWaitlist: false, ambassadorSource: null },
      alreadyGranted: false,
    });
    assert.deepEqual(d, { grant: false, months: 0 });
  });

  test('the courtesy is granted exactly once', () => {
    const d = foundingCompDecision({
      signals: { emailMatchesWaitlist: true, ambassadorSource: 'waitlist' },
      alreadyGranted: true,
    });
    assert.deepEqual(d, { grant: false, months: 0 });
  });

  test('the grant is wired into the billing status read, not into the promo route', () => {
    const status = readFileSync('app/api/billing/status/route.ts', 'utf8');
    assert.match(status, /ensureFoundingComp/);
    const server = readFileSync('lib/billing/server.ts', 'utf8');
    assert.match(server, /founding_benefits/);
    assert.match(server, /grantComp\(userId, 'plus', decision\.months\)/);
  });
});

describe('items 3 and 4: the receipt shows the real period, amount, number and operator', () => {
  const receipt = templates.receipt(29.99, 'USD', 'plus', 'PAY-TEST-1', {
    receiptNo: 'INV-10420',
    period: 'quarter',
    date: 'Dec 22, 2026',
  });

  test('receipt email is on the official template shell', () => {
    assert.ok(receipt.html.includes(OFFICIAL_LOGO_URL), 'hosted official logo');
    assert.ok(receipt.html.includes('#00D68F'), 'Signature Green');
    assert.ok(receipt.html.includes('#07110D'), 'Signature Black');
    assert.ok(!receipt.html.includes('data:image'), 'no embedded images (Gmail clipping)');
    assert.ok(!receipt.html.includes('#34d399'), 'the old internal green is gone');
    assert.ok(receipt.html.includes('support@pirokaapp.com'), 'official footer contact');
  });

  test('receipt email carries period, amount, number and operator', () => {
    assert.ok(receipt.html.includes('3 months'), 'real period, not a fixed 1 month');
    assert.ok(receipt.html.includes('USD 29.99'), 'real amount');
    assert.ok(receipt.html.includes('INV-10420'), 'official receipt number');
    assert.ok(receipt.html.includes(OPERATOR_NAME), 'operator named');
    assert.ok(receipt.html.includes('X RankFlow Media Group LLC'));
    assert.ok(!receipt.html.includes('PRK Digital'));
    assert.ok(receipt.subject.includes('USD 29.99'));
    assert.ok(receipt.subject.includes('3 months'));
    assert.ok(receipt.text.includes('INV-10420'));
  });

  test('a receipt without a recorded period never invents "1 month"', () => {
    const legacy = templates.receipt(12.99, 'USD', 'plus', 'PAY-TEST-2', {});
    assert.ok(!legacy.html.includes('(1 month)'));
    assert.ok(!legacy.text.includes('(1 month)'));
  });

  test('the downloadable receipt uses the recorded period and the operator, not PRK Digital', () => {
    const route = readFileSync('app/api/billing/receipts/[id]/route.ts', 'utf8');
    assert.match(route, /periodLabel\(r\.period\)/);
    assert.ok(route.includes('OPERATOR_NAME'));
    assert.ok(!route.includes('PRK Digital'));
    assert.ok(!route.includes('(1 month)'));
  });
});

describe('item 5: a dedicated confirmation screen exists after an approved payment', () => {
  test('the success page is a real route reading the recorded state', () => {
    const page = readFileSync('app/app/me/plan/success/page.tsx', 'utf8');
    assert.match(page, /billingStatus/);
    assert.match(page, /listReceipts/);
    assert.match(page, /successTitle/);
  });
});

describe('item 6: the static pages keep the founding promise without the old Plus name', () => {
  for (const file of ['public/vs-sniffies.html', 'public/waitlist.html']) {
    test(`${file} has no "Plus" and keeps the 2 months founding promise`, () => {
      const src = readFileSync(file, 'utf8');
      assert.ok(!src.includes('Plus'), 'no Plus naming');
      assert.ok(src.includes('2 months of πroka Paid free'), 'founding promise in single plan wording');
    });
  }
});

describe('item 7: refund and chargeback state handling is ready for the processor', () => {
  test('payment status follows dispute outcomes', () => {
    assert.equal(paymentStatusForDispute('refund', 'refunded'), 'REFUNDED');
    assert.equal(paymentStatusForDispute('refund', 'opened'), null);
    assert.equal(paymentStatusForDispute('chargeback', 'opened'), 'CHARGEBACK');
    assert.equal(paymentStatusForDispute('chargeback', 'under_review'), 'CHARGEBACK');
    assert.equal(paymentStatusForDispute('chargeback', 'lost'), 'CHARGEBACK');
    assert.equal(paymentStatusForDispute('chargeback', 'won'), 'COMPLETED');
    assert.equal(paymentStatusForDispute('chargeback', 'closed'), null);
  });

  test('resolution states are final', () => {
    assert.equal(disputeResolved('won'), true);
    assert.equal(disputeResolved('refunded'), true);
    assert.equal(disputeResolved('opened'), false);
    assert.equal(disputeResolved('under_review'), false);
  });

  test('the recorder and the admin surface exist, and no webhook case is wired yet', () => {
    const server = readFileSync('lib/billing/disputes-server.ts', 'utf8');
    assert.match(server, /recordPaymentDispute/);
    assert.match(server, /payment_disputes/);
    const admin = readFileSync('app/admin/revenue/page.tsx', 'utf8');
    assert.match(admin, /Refunds &amp; chargebacks/);
    assert.match(admin, /listPaymentDisputes/);
    const webhook = readFileSync('app/api/webhooks/paypal/route.ts', 'utf8');
    assert.ok(!webhook.includes('PAYMENT.SALE.REFUNDED'), 'processor dispute events not wired in this round');
    assert.ok(!webhook.includes('recordPaymentDispute'), 'recorder waits for the approved processor');
  });
});

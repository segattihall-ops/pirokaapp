import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/server';
import { newCheckoutClosedResponse } from '@/lib/billing/guard';
import { PAID_PAYPAL_PLAN_ID, paypalConfigured } from '@/lib/billing/paypal';
import { resolveCheckoutPeriod } from '@/lib/billing/checkout-request';

export const dynamic = 'force-dynamic';

/**
 * Returns what the checkout needs to start a subscription for the signed-in user, for the
 * period the member picked. The period is part of the response so the client, the subscribe
 * confirmation and the sale webhook all carry the same period identity (and price) end to end.
 */
export async function POST(request: Request) {
  const closed = newCheckoutClosedResponse();
  if (closed) return closed;
  const session = await getSession();
  if (!session?.userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!paypalConfigured()) return NextResponse.json({ error: 'Billing not configured' }, { status: 503 });

  const resolved = resolveCheckoutPeriod(await request.json().catch(() => ({})));
  if (!resolved) return NextResponse.json({ error: 'Invalid period' }, { status: 400 });

  return NextResponse.json({
    planId: PAID_PAYPAL_PLAN_ID,
    customId: session.userId,
    email: session.email,
    period: resolved.period,
    periodLabel: resolved.periodLabel,
    price: resolved.price,
    priceLabel: resolved.priceLabel,
  });
}

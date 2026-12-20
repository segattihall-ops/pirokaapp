import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/server';
import { newCheckoutClosedResponse } from '@/lib/billing/guard';
import { PAID_PAYPAL_PLAN_ID, paypalConfigured } from '@/lib/billing/paypal';

export const dynamic = 'force-dynamic';

/** Returns what the PayPal Buttons need to start a subscription for the signed-in user. */
export async function POST(request: Request) {
  const closed = newCheckoutClosedResponse();
  if (closed) return closed;
  const session = await getSession();
  if (!session?.userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!paypalConfigured()) return NextResponse.json({ error: 'Billing not configured' }, { status: 503 });

  const { plan } = (await request.json().catch(() => ({}))) as { plan?: string };
  // One single paid plan (Dec 20, 2026): either stored paid value names the same plan,
  // and every new checkout subscribes to the single PayPal plan id.
  const planId = plan === 'plus' || plan === 'premium' ? PAID_PAYPAL_PLAN_ID : '';
  if (!planId) return NextResponse.json({ error: 'Invalid plan' }, { status: 400 });

  return NextResponse.json({ planId, customId: session.userId, email: session.email });
}

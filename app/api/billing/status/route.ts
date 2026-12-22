import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/server';
import { billingEnabled, checkoutConfigured } from '@/lib/billing/enabled';
import { billingStatus, ensureFoundingComp } from '@/lib/billing/server';
import { launchAllAccess, launchAllAccessUntil } from '@/lib/billing/launch';

export const dynamic = 'force-dynamic';

/** Plan, renewal, pause/cancel state, payment method and billing email for the signed-in member. */
export async function GET() {
  const session = await getSession();
  if (!session?.userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  // During the launch window every member gets every feature; `plan` stays the real billing plan so
  // the subscribe screen keeps showing the truth, while `allAccess` unlocks UI.
  // `configured` is false unless BILLING_ENABLED is exactly "true" and PayPal keys exist, so the
  // client can hide checkout without trusting build-time NEXT_PUBLIC_PAYPAL_* values.
  const enabled = billingEnabled();
  // Founding members receive their 2 free months automatically (no code); this idempotent
  // check grants the courtesy the first time a founder's status is read.
  const founding = await ensureFoundingComp(session.userId).catch(() => ({
    founding: false,
    granted: false,
    until: null,
  }));
  const status = await billingStatus(session.userId, checkoutConfigured());
  return NextResponse.json({
    ...status,
    billingEnabled: enabled,
    founding: founding.founding,
    allAccess: launchAllAccess(),
    allAccessUntil: launchAllAccessUntil(),
  });
}

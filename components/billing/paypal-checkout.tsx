'use client';

import { useEffect, useRef, useState } from 'react';
import { BILLING_UNAVAILABLE_COPY, billingOff, paypalButtonsAllowed } from '@/lib/billing/checkout-ui';
import { planLabel } from '@/lib/billing/plans';

type Status = {
  configured: boolean;
  billingEnabled?: boolean;
  plan: 'free' | 'plus' | 'premium' | 'anonymous';
  status: string | null;
  allAccess?: boolean;
  allAccessUntil?: string | null;
};

const CLIENT_ID = process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID ?? '';
// One single paid plan (Dec 20, 2026). The single PayPal plan id lives in the canonical
// NEXT_PUBLIC_PAYPAL_PLAN_PLUS_ID env slot; there is no second tier to pick from.
const PAID_PLAN_ID = process.env.NEXT_PUBLIC_PAYPAL_PLAN_PLUS_ID ?? '';

const PAID_FEATURES = [
  'Everything πroka offers',
  'Album up to 5 photos',
  'Advanced filters',
  'Travel mode',
  'πroka Pulse intelligence',
  'Priority support',
];

declare global {
  interface Window {
    paypal?: any;
  }
}

let sdkPromise: Promise<void> | null = null;
function loadPayPalSdk() {
  if (window.paypal) return Promise.resolve();
  if (sdkPromise) return sdkPromise;
  sdkPromise = new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(CLIENT_ID)}&vault=true&intent=subscription&components=buttons`;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('PayPal SDK failed to load'));
    document.head.appendChild(s);
  });
  return sdkPromise;
}

export function PayPalCheckout({ userId, mode = 'full' }: { userId: string; mode?: 'full' | 'checkout' }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string>('');
  const buttonsRef = useRef<HTMLDivElement>(null);
  const rendered = useRef<any>(null);

  const refresh = async () => {
    const r = await fetch('/api/billing/status', { cache: 'no-store' });
    if (r.ok) setStatus(await r.json());
  };

  useEffect(() => {
    refresh();
  }, []);

  const subscribed = status && (status.plan === 'plus' || status.plan === 'premium');
  const publicReady = Boolean(CLIENT_ID && PAID_PLAN_ID);
  // Server status is required. Public client ids alone must not mount the PayPal SDK.
  const showButtons = paypalButtonsAllowed(status, publicReady);
  const paymentsClosed = billingOff(status);

  useEffect(() => {
    if (!showButtons || subscribed || !buttonsRef.current) return;
    let cancelled = false;
    loadPayPalSdk()
      .then(() => {
        if (cancelled || !buttonsRef.current || !window.paypal) return;
        rendered.current?.close?.();
        buttonsRef.current.innerHTML = '';
        rendered.current = window.paypal.Buttons({
          style: { shape: 'rect', color: 'gold', layout: 'vertical', label: 'subscribe' },
          createSubscription: (_data: unknown, actions: any) =>
            actions.subscription.create({ plan_id: PAID_PLAN_ID, custom_id: userId }),
          onApprove: async (data: { subscriptionID: string }) => {
            setBusy(true);
            setMsg('');
            const r = await fetch('/api/billing/subscribe', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ subscriptionId: data.subscriptionID }),
            });
            const j = await r.json().catch(() => ({}));
            setMsg(r.ok ? "You're on πroka Paid. Thank you!" : (j.error ?? 'Could not confirm subscription.'));
            setBusy(false);
            refresh();
          },
          onError: (e: unknown) => {
            console.error(e);
            setMsg('PayPal could not start the subscription.');
          },
        });
        rendered.current.render(buttonsRef.current);
      })
      .catch((e) => setMsg(e.message));
    return () => {
      cancelled = true;
    };
  }, [showButtons, subscribed, userId]);

  const cancel = async () => {
    if (!confirm('Cancel your subscription? You keep access until the end of the billing period.')) return;
    setBusy(true);
    const r = await fetch('/api/billing/cancel', { method: 'POST' });
    const j = await r.json().catch(() => ({}));
    setMsg(r.ok ? 'Subscription cancelled.' : (j.error ?? 'Could not cancel.'));
    setBusy(false);
    refresh();
  };

  if (mode === 'checkout') {
    return (
      <div className="flex flex-col gap-3">
        {!subscribed &&
          (status === null ? (
            <p className="text-[13px] text-fg-3">Loading…</p>
          ) : paymentsClosed ? (
            <p className="rounded-input border border-dashed border-line-2 px-3.5 py-3 text-[13px] text-fg-3">
              {BILLING_UNAVAILABLE_COPY}
            </p>
          ) : (
            <>
              <div className="rounded-card border-2 border-sel-border bg-sel-fill p-4 text-left">
                <div className="text-[15px] font-bold text-white">πroka Paid</div>
                <div className="mt-1 text-[20px] font-bold text-green">$12.99/mo</div>
                <p className="mt-1 text-[12px] text-fg-3">
                  One single price for everyone. New subscribers start with 1 week free.
                </p>
              </div>
              {showButtons ? (
                <div ref={buttonsRef} className="min-h-[48px]" />
              ) : (
                <p className="text-[13px] text-fg-3">Billing is not configured yet.</p>
              )}
            </>
          ))}
        {msg && (
          <p role="status" className="text-[13px] text-fg-2">
            {msg}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5 rounded-hero border border-line-1 bg-ink-900 p-5 sm:p-6">
      {status?.allAccess && (
        <div className="rounded-card border border-sel-border bg-sel-fill px-4 py-3">
          <p className="text-[14px] font-semibold text-green">All features unlocked</p>
          <p className="mt-0.5 text-[13px] text-fg-2">
            Everyone gets every feature free
            {status.allAccessUntil
              ? ` until ${new Date(status.allAccessUntil).toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}`
              : ' right now'}
            {paymentsClosed ? '.' : '. Subscribe any time to keep them later.'}
          </p>
        </div>
      )}

      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[18px] font-bold text-white">Your plan</h2>
          <p className="text-[13px] text-fg-3">
            {status ? (
              subscribed ? (
                <>
                  <span className="font-semibold text-green">{planLabel(status.plan)}</span>
                  {status.status ? ` · ${status.status.toLowerCase().replace('_', ' ')}` : ''}
                </>
              ) : (
                'Free'
              )
            ) : (
              'Loading…'
            )}
          </p>
        </div>
        {subscribed && (
          <button type="button" onClick={cancel} disabled={busy} className="btn-secondary h-10 text-[13px]">
            Cancel
          </button>
        )}
      </div>

      {!subscribed &&
        (status === null ? (
          <p className="text-[13px] text-fg-3">Loading…</p>
        ) : paymentsClosed ? (
          <p className="rounded-input border border-dashed border-line-2 px-3.5 py-3 text-[13px] text-fg-3">
            {BILLING_UNAVAILABLE_COPY}
          </p>
        ) : (
          <>
            <div className="rounded-card border-2 border-green bg-white/[0.08] p-4 text-left">
              <div className="text-[15px] font-bold text-white">πroka Paid</div>
              <div className="mt-1 text-[20px] font-bold text-green">$12.99/mo</div>
              <p className="mt-1 text-[12px] text-fg-3">
                One single price for everyone. New subscribers start with 1 week free.
              </p>
              <ul className="mt-3 space-y-1 text-[12px] text-fg-3">
                {PAID_FEATURES.map((f) => (
                  <li key={f}>✓ {f}</li>
                ))}
              </ul>
            </div>

            {showButtons ? (
              <div ref={buttonsRef} className="min-h-[48px]" />
            ) : (
              <p className="rounded-input border border-dashed border-line-2 px-3.5 py-3 text-[13px] text-fg-3">
                Billing is not configured yet. Set <code>NEXT_PUBLIC_PAYPAL_CLIENT_ID</code> and the paid plan
                ID.
              </p>
            )}
          </>
        ))}

      {msg && (
        <p role="status" className="text-[13px] text-fg-2">
          {msg}
        </p>
      )}
    </div>
  );
}

'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BILLING_UNAVAILABLE_COPY, billingOff, paypalButtonsAllowed } from '@/lib/billing/checkout-ui';
import { periodByKey, planLabel, type PlanPeriodKey } from '@/lib/billing/plans';
import { useTranslations } from 'next-intl';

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

const PAID_FEATURE_KEYS = ['featureEverything', 'featureAlbum', 'featureFilters', 'featureTravel', 'featurePulse', 'featureSupport'] as const;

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

type CheckoutState = {
  planId: string;
  customId: string;
  period: PlanPeriodKey;
  periodLabel: string;
  price: number;
  priceLabel: string;
};

export function PayPalCheckout({
  userId,
  mode = 'full',
  period = 'month',
}: {
  userId: string;
  mode?: 'full' | 'checkout';
  period?: PlanPeriodKey;
}) {
  const t = useTranslations('plan');
  const router = useRouter();
  const [status, setStatus] = useState<Status | null>(null);
  const [checkout, setCheckout] = useState<CheckoutState | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string>('');
  const buttonsRef = useRef<HTMLDivElement>(null);
  const rendered = useRef<any>(null);
  const periodInfo = periodByKey(period);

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

  // The chosen period flows into the checkout state: the server resolves it to the price and
  // period identity the buttons, the subscribe confirmation and the receipt all carry.
  useEffect(() => {
    if (!showButtons || subscribed) return;
    let cancelled = false;
    setCheckout(null);
    fetch('/api/billing/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ period }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!cancelled && j?.planId) setCheckout(j as CheckoutState);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [showButtons, subscribed, period]);

  useEffect(() => {
    if (!showButtons || subscribed || !checkout || checkout.period !== period || !buttonsRef.current) return;
    let cancelled = false;
    loadPayPalSdk()
      .then(() => {
        if (cancelled || !buttonsRef.current || !window.paypal) return;
        rendered.current?.close?.();
        buttonsRef.current.innerHTML = '';
        rendered.current = window.paypal.Buttons({
          style: { shape: 'rect', color: 'gold', layout: 'vertical', label: 'subscribe' },
          createSubscription: (_data: unknown, actions: any) =>
            actions.subscription.create({ plan_id: checkout.planId, custom_id: checkout.customId }),
          onApprove: async (data: { subscriptionID: string }) => {
            setBusy(true);
            setMsg('');
            const r = await fetch('/api/billing/subscribe', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ subscriptionId: data.subscriptionID, period: checkout.period }),
            });
            const j = await r.json().catch(() => ({}));
            setBusy(false);
            if (r.ok) {
              // Dedicated confirmation screen after an approved payment.
              router.push('/app/me/plan/success');
              return;
            }
            setMsg(j.error ?? t('paypalConfirmFail'));
            refresh();
          },
          onError: (e: unknown) => {
            console.error(e);
            setMsg(t('paypalStartFail'));
          },
        });
        rendered.current.render(buttonsRef.current);
      })
      .catch((e) => setMsg(e.message));
    return () => {
      cancelled = true;
    };
  }, [showButtons, subscribed, userId, checkout, period]);

  const cancel = async () => {
    if (!confirm(t('paypalCancelConfirm'))) return;
    setBusy(true);
    const r = await fetch('/api/billing/cancel', { method: 'POST' });
    const j = await r.json().catch(() => ({}));
    setMsg(r.ok ? t('paypalCancelled') : (j.error ?? t('paypalCancelFail')));
    setBusy(false);
    refresh();
  };

  if (mode === 'checkout') {
    return (
      <div className="flex flex-col gap-3">
        {!subscribed &&
          (status === null ? (
            <p className="text-[13px] text-fg-3">{t('loading')}</p>
          ) : paymentsClosed ? (
            <p className="rounded-input border border-dashed border-line-2 px-3.5 py-3 text-[13px] text-fg-3">
              {BILLING_UNAVAILABLE_COPY}
            </p>
          ) : (
            <>
              <div className="rounded-card border-2 border-sel-border bg-sel-fill p-4 text-left">
                <div className="text-[15px] font-bold text-white">πroka Paid</div>
                <div className="mt-1 text-[20px] font-bold text-green">
                  {periodInfo.priceLabel}
                  <span className="ml-2 text-[14px] font-semibold text-fg-2">
                    {t('perPeriodLabel', { period: periodInfo.label })}
                  </span>
                </div>
                <p className="mt-1 text-[12px] text-fg-3">
                  {t('singlePriceNote')}
                </p>
              </div>
              {showButtons && !checkout ? (
                <p className="text-[13px] text-fg-3">{t('loading')}</p>
              ) : showButtons ? (
                <div ref={buttonsRef} className="min-h-[48px]" />
              ) : (
                <p className="text-[13px] text-fg-3">{t('billingNotConfigured')}</p>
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
          <p className="text-[14px] font-semibold text-green">{t('allAccessHeading')}</p>
          <p className="mt-0.5 text-[13px] text-fg-2">
            {t('allAccessBody')}
            {status.allAccessUntil
              ? ` ${t('allAccessUntil', { date: new Date(status.allAccessUntil).toLocaleDateString(undefined, { month: 'long', day: 'numeric' }) })}`
              : ` ${t('allAccessNow')}`}
            {paymentsClosed ? '.' : ` ${t('allAccessSubscribe')}`}
          </p>
        </div>
      )}

      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[18px] font-bold text-white">{t('yourPlan')}</h2>
          <p className="text-[13px] text-fg-3">
            {status ? (
              subscribed ? (
                <>
                  <span className="font-semibold text-green">{planLabel(status.plan)}</span>
                  {status.status ? ` · ${status.status.toLowerCase().replace('_', ' ')}` : ''}
                </>
              ) : (
                t('free')
              )
            ) : (
              t('loading')
            )}
          </p>
        </div>
        {subscribed && (
          <button type="button" onClick={cancel} disabled={busy} className="btn-secondary h-10 text-[13px]">
            {t('cancel')}
          </button>
        )}
      </div>

      {!subscribed &&
        (status === null ? (
          <p className="text-[13px] text-fg-3">{t('loading')}</p>
        ) : paymentsClosed ? (
          <p className="rounded-input border border-dashed border-line-2 px-3.5 py-3 text-[13px] text-fg-3">
            {BILLING_UNAVAILABLE_COPY}
          </p>
        ) : (
          <>
            <div className="rounded-card border-2 border-green bg-white/[0.08] p-4 text-left">
              <div className="text-[15px] font-bold text-white">πroka Paid</div>
              <div className="mt-1 text-[20px] font-bold text-green">
                {periodInfo.priceLabel}
                <span className="ml-2 text-[14px] font-semibold text-fg-2">
                  {t('perPeriodLabel', { period: periodInfo.label })}
                </span>
              </div>
              <p className="mt-1 text-[12px] text-fg-3">
                {t('singlePriceNote')}
              </p>
              <ul className="mt-3 space-y-1 text-[12px] text-fg-3">
                {PAID_FEATURE_KEYS.map((k) => (
                  <li key={k}>✓ {t(`paid.${k}`)}</li>
                ))}
              </ul>
            </div>

            {showButtons && !checkout ? (
              <p className="text-[13px] text-fg-3">{t('loading')}</p>
            ) : showButtons ? (
              <div ref={buttonsRef} className="min-h-[48px]" />
            ) : (
              <p className="rounded-input border border-dashed border-line-2 px-3.5 py-3 text-[13px] text-fg-3">
                {t('billingNotConfiguredDetail')}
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

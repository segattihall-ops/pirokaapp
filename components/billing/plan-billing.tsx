'use client';

import { useCallback, useEffect, useState } from 'react';
import { PayPalCheckout } from '@/components/billing/paypal-checkout';

import { BILLING_UNAVAILABLE_COPY, billingOff } from '@/lib/billing/checkout-ui';
import {
  PLAN_CATALOG,
  PLAN_PERIODS,
  PLAN_PRICE_USD,
  fmtDay,
  isPaid,
  periodLabel,
  planLabel,
  type PlanPeriodKey,
} from '@/lib/billing/plans';
import { CheckIcon, CrownIcon } from '@/components/map/icons';
import { useTranslations } from 'next-intl';

type Status = {
  configured: boolean;
  billingEnabled?: boolean;
  founding?: boolean;
  schemaPending: boolean;
  plan: 'free' | 'plus' | 'premium' | 'anonymous';
  status: string | null;
  subscriptionId: string | null;
  renewsAt: string | null;
  cancelAt: string | null;
  pausedUntil: string | null;
  comp: { plan: 'plus' | 'premium'; until: string } | null;
  payerEmail: string | null;
  billingEmail: string | null;
  paymentFailedAt: string | null;
};

type Receipt = {
  id: string;
  receiptNo: string;
  date: string;
  plan: string;
  period: string | null;
  amount: number;
  currency: string;
  status: string;
};

const Panel = ({
  children,
  label,
  id,
  delay = 0,
}: {
  children: React.ReactNode;
  label: string;
  id?: string;
  delay?: number;
}) => (
  <section
    id={id}
    aria-label={label}
    className="glass flex animate-in flex-col gap-4 rounded-hero p-5 sm:p-6"
    style={{ animationDelay: `${delay}ms` }}
  >
    {children}
  </section>
);

/**
 * Paid hero (audit §5): dark glass panel with a CSS glow composition, the founding
 * offer crown pill, and one dominant green CTA. Tagline and features come from PLAN_CATALOG.
 * One single paid plan since Dec 20, 2026. Rendered at the top of the plan screen,
 * including while billing status is loading.
 */
function PaidHero({
  cta,
  onStart,
  subscriberLabel,
}: {
  cta: boolean;
  onStart: () => void;
  subscriberLabel: string | null;
}) {
  const t = useTranslations('plan');
  const paid = PLAN_CATALOG.find((p) => p.key !== 'free');
  if (!paid) return null;
  return (
    <section
      aria-label="πroka Paid"
      className="glass-hero relative mt-4 animate-in overflow-hidden rounded-hero p-6 sm:p-7"
      style={{
        background:
          'radial-gradient(120% 90% at 50% 112%, rgba(0,229,160,0.3), rgba(0,229,160,0.05) 55%, transparent 78%), linear-gradient(180deg, rgba(0,214,143,0.07), rgba(7,17,13,0.92) 62%), rgba(7,17,13,0.94)',
      }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 left-1/2 h-56 w-56 -translate-x-1/2 rounded-full border border-[rgba(0,214,143,0.35)]"
        style={{
          boxShadow: '0 0 60px rgba(0,229,160,0.25), inset 0 0 40px rgba(0,229,160,0.12)',
          animation: 'piRingPulse 3.8s ease-in-out infinite',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-40 left-1/2 h-80 w-80 -translate-x-1/2 rounded-full border border-[rgba(0,214,143,0.18)]"
        style={{ animation: 'piRingPulse 3.8s ease-in-out 1.25s infinite' }}
      />
      <div className="relative flex flex-col items-start gap-4">
        <span className="pill-glass px-3.5 py-1.5 text-[13px] font-bold text-green">
          <CrownIcon size={16} />
          {t('heroFounding')}
        </span>
        <h1 className="text-h1">πroka Paid</h1>
        <p className="text-[15px] leading-[1.55] text-fg-2">{paid.tagline}</p>
        <ul className="flex flex-col gap-1.5 text-[14px] leading-[1.5] text-fg-2">
          {paid.features.map((f) => (
            <li key={f} className="flex items-start gap-2">
              <span className="mt-[3px] shrink-0 text-green">
                <CheckIcon size={14} />
              </span>
              {f}
            </li>
          ))}
        </ul>
        {subscriberLabel ? (
          <span className="pill-glass px-3.5 py-1.5 text-[13px] font-bold text-green">
            {subscriberLabel}
          </span>
        ) : cta ? (
          <div className="flex w-full flex-col items-start gap-2.5">
            <button
              type="button"
              onClick={onStart}
              className="btn-primary-glow tap inline-flex h-14 w-full items-center justify-center rounded-full px-6 text-[16px] font-bold text-ink-950 transition-all active:scale-[0.99]"
            >
              {t('heroStart')}
            </button>
            <p className="text-[13px] text-fg-3">{t('heroTrialNote')}</p>
          </div>
        ) : null}
      </div>
    </section>
  );
}

export function PlanBilling({ userId }: { userId: string }) {
  const t = useTranslations('plan');
  const [s, setS] = useState<Status | null>(null);
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [retain, setRetain] = useState(false);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [picking, setPicking] = useState<PlanPeriodKey | null>(null);

  const refresh = useCallback(async () => {
    const [a, b] = await Promise.all([
      fetch('/api/billing/status', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)),
      fetch('/api/billing/receipts', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : { receipts: [] })),
    ]);
    if (a) {
      setS(a);
      setEmail((cur) => cur || a.billingEmail || '');
    }
    setReceipts(b.receipts ?? []);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const post = async (url: string, body: unknown, method = 'POST') => {
    setBusy(true);
    setMsg('');
    const r = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    return { ok: r.ok, j };
  };

  const startPaid = () => {
    setPicking((cur) => cur ?? 'month');
    window.setTimeout(() => {
      document.getElementById('choose-a-plan')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  };

  if (!s)
    return (
      <div className="flex flex-col gap-4">
        <PaidHero cta={false} onStart={() => {}} subscriberLabel={null} />
        <p className="text-[13px] text-fg-3">{t('loadingPlan')}</p>
      </div>
    );

  const paid = isPaid(s.plan) && !s.comp;
  const paymentsClosed = billingOff(s);
  const current = planLabel(s.plan);
  const renew = fmtDay(s.renewsAt);
  const price = isPaid(s.plan) ? t('pricePerMonth', { price: `$${PLAN_PRICE_USD[s.plan]}` }) : t('free');
  const cancelled = Boolean(s.cancelAt);
  const paused = Boolean(s.pausedUntil);

  const statusLine = s.schemaPending
    ? t('statusSchemaPending')
    : s.comp
      ? paymentsClosed
        ? t('statusComp', { plan: planLabel(s.comp.plan), date: fmtDay(s.comp.until) })
        : t('statusCompChoose', { plan: planLabel(s.comp.plan), date: fmtDay(s.comp.until) })
      : !isPaid(s.plan)
        ? paymentsClosed
          ? t('statusFreeForever')
          : t('statusFreeUpgrade')
        : paused
          ? t('statusPaused', { date: fmtDay(s.pausedUntil) })
          : cancelled
            ? t('statusCancelled', { plan: current, date: fmtDay(s.cancelAt) })
            : s.paymentFailedAt
              ? t('statusPaymentFailed')
              : t('statusRenews', { date: renew, price });

  const cancelAction = async () => {
    const { ok, j } = await post('/api/billing/cancel', { action: 'cancel' });
    setMsg(
      ok ? t('cancelDone', { plan: current, date: fmtDay(j.cancelAt) }) : (j.error ?? t('cancelFail')),
    );
    setRetain(false);
    refresh();
  };
  const pauseAction = async () => {
    const { ok, j } = await post('/api/billing/cancel', { action: 'pause' });
    setMsg(
      ok ? t('pauseDone', { date: fmtDay(j.pausedUntil) }) : (j.error ?? t('pauseFail')),
    );
    setRetain(false);
    refresh();
  };
  const resumeAction = async () => {
    const { ok, j } = await post('/api/billing/cancel', { action: 'resume' });
    if (ok) setMsg(t('resumeDone'));
    else if (j.needsCheckout)
      setMsg(
        billingOff(s)
          ? BILLING_UNAVAILABLE_COPY
          : t('resumeEnded'),
      );
    else setMsg(j.error ?? t('resumeFail'));
    refresh();
  };
  const saveEmail = async () => {
    const { ok, j } = await post('/api/billing/email', { email }, 'PATCH');
    setMsg(ok ? t('emailSaved') : (j.error ?? t('emailSaveFail')));
  };
  const redeem = async () => {
    if (!code.trim()) return;
    const { ok, j } = await post('/api/billing/promo', { code });
    setMsg(ok ? j.message : (j.error ?? t('promoInvalid')));
    if (ok) setCode('');
    refresh();
  };

  return (
    <div className="flex flex-col gap-4">
      <PaidHero
        cta={!paymentsClosed && (!s.subscriptionId || Boolean(s.comp))}
        onStart={startPaid}
        subscriberLabel={s.subscriptionId && isPaid(s.plan) ? t('heroSubscriber', { plan: current, price }) : null}
      />

      {!paymentsClosed && (!s.subscriptionId || s.comp) && (
        <Panel label={t('choosePeriod')} id="choose-a-plan" delay={60}>
          <p className="text-[15px] font-semibold">{t('choosePeriod')}</p>
          <p className="text-[13px] text-fg-3">
            {t('choosePeriodBody')}
          </p>
          <div className="grid gap-3">
            {PLAN_PERIODS.map((p) => {
              const selected = picking === p.key;
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => setPicking(p.key)}
                  aria-pressed={selected}
                  className={`relative flex items-center justify-between gap-3 rounded-card border-2 p-5 text-left transition-all active:scale-[0.99] ${
                    selected
                      ? 'border-transparent bg-green text-ink-950 shadow-[0_0_36px_rgba(0,229,160,0.45)]'
                      : 'border-line-2 hover:border-line-3'
                  }`}
                >
                  <span className="flex flex-col gap-1">
                    <span className="text-[15px] font-bold">{p.label}</span>
                    {p.perMonth !== null && p.key !== 'month' && (
                      <span className={`text-[13px] ${selected ? 'text-ink-950/75' : 'text-fg-3'}`}>
                        {t('perMonthLabel', { price: `$${p.perMonth.toFixed(2)}` })}
                      </span>
                    )}
                    {p.saving && (
                      <span className={`text-[13px] ${selected ? 'text-ink-950/75' : 'text-fg-3'}`}>
                        {p.saving}
                      </span>
                    )}
                  </span>
                  <span className={`text-[22px] font-bold ${selected ? 'text-ink-950' : 'text-green'}`}>
                    {p.priceLabel}
                  </span>
                </button>
              );
            })}
          </div>
          {picking && <PayPalCheckout userId={userId} mode="checkout" period={picking} />}
        </Panel>
      )}

      <Panel label={t('currentPlan')} delay={120}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[15px] font-semibold">
              πroka {current}
              {isPaid(s.plan) ? ` · ${price}` : ''}
            </p>
            <p className="mt-1 text-[13px] text-fg-3">{statusLine}</p>
            {s.founding && s.comp && (
              <p className="mt-1.5 text-[13px] text-fg-3">
                {t('foundingCompNote', { date: fmtDay(s.comp.until) })}
              </p>
            )}
          </div>
          {s.comp && (
            <span className="shrink-0 rounded-chip border border-sel-border bg-sel-fill px-2.5 py-1 text-[11px] font-semibold text-green">
              {t('complimentary')}
            </span>
          )}
        </div>

        {paymentsClosed && (
          <p className="rounded-input border border-dashed border-line-2 px-3.5 py-3 text-[13px] text-fg-3">
            {BILLING_UNAVAILABLE_COPY}
          </p>
        )}

        {s.subscriptionId && isPaid(s.plan) && !retain && (
          <div className="flex flex-wrap gap-2">
            {cancelled || paused ? (
              <button type="button" disabled={busy} onClick={resumeAction} className="btn-primary">
                {t('resumeSubscription')}
              </button>
            ) : (
              <button type="button" disabled={busy} onClick={() => setRetain(true)} className="btn-ghost">
                {t('cancelSubscription')}
              </button>
            )}
          </div>
        )}

        {retain && s.subscriptionId && (
          <div className="flex flex-col gap-3 rounded-card border border-line-2 bg-ink-900 p-4">
            <p className="text-[12px] font-bold uppercase tracking-[0.12em] text-fg-3">{t('beforeYouGo')}</p>
            <p className="text-[14px]">
              {t('keepUntil', { plan: current, date: renew })}
            </p>
            <div className="flex flex-col gap-2">
              <button type="button" disabled={busy} onClick={pauseAction} className="btn-primary">
                {t('pauseInstead')}
              </button>
              <button type="button" disabled={busy} onClick={cancelAction} className="btn-ghost text-danger">
                {t('cancelAnyway')}
              </button>
            </div>
          </div>
        )}

        {msg && (
          <p role="status" className="text-[13px] text-fg-2">
            {msg}
          </p>
        )}
      </Panel>

      <Panel label={t('billingDetails')} delay={180}>
        <div className="flex flex-col gap-2">
          <p className="text-[13px] font-semibold">{t('paymentMethod')}</p>
          <p className="text-[13px] text-fg-3">
            {t('paymentMethodBody')}
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="billing-email" className="text-[13px] font-semibold">
            {t('billingEmail')}
          </label>
          <div className="flex gap-2">
            <input
              id="billing-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t('billingEmailPlaceholder')}
              className="input h-12"
            />
            <button type="button" onClick={saveEmail} disabled={busy} className="btn-secondary shrink-0">
              {t('save')}
            </button>
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="promo-code" className="text-[13px] font-semibold">
            {t('promoLabel')}
          </label>
          <div className="flex gap-2">
            <input
              id="promo-code"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 24))}
              onKeyDown={(e) => e.key === 'Enter' && redeem()}
              placeholder="PRIDE26 or PIROKA-…"
              autoCapitalize="characters"
              className="input h-12 uppercase tracking-[0.06em]"
            />
            <button
              type="button"
              onClick={redeem}
              disabled={busy || !code.trim()}
              className="btn-secondary shrink-0"
            >
              {t('redeem')}
            </button>
          </div>
        </div>
        <p className="text-[12px] text-fg-4">
          {t('mobileSubscriptionNote')}
        </p>
      </Panel>

      <Panel label={t('receipts')} delay={240}>
        <p className="text-[13px] font-semibold">{t('receipts')}</p>
        {receipts.length === 0 ? (
          <p className="text-[13px] text-fg-3">{t('receiptsEmpty')}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line-1">
            {receipts.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate text-[14px]">
                    {new Date(r.date).toLocaleDateString([], {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}{' '}
                    · {r.plan}
                    {r.period ? ` · ${periodLabel(r.period)}` : ''}
                  </p>
                  <p className="text-[12px] text-fg-3">
                    {r.receiptNo} · {r.status}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <span className="text-[14px] font-semibold">
                    {r.amount === 0 ? '$0.00' : `$${r.amount.toFixed(2)}`}
                  </span>
                  <a
                    href={`/api/billing/receipts/${encodeURIComponent(r.id)}`}
                    download
                    className="tap-link text-[13px] font-medium text-green"
                  >
                    {t('receiptDownload')}
                  </a>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

'use client';

import { useCallback, useEffect, useState } from 'react';
import { PayPalCheckout } from '@/components/billing/paypal-checkout';

import { BILLING_UNAVAILABLE_COPY, billingOff } from '@/lib/billing/checkout-ui';
import { PLAN_CATALOG, PLAN_PRICE_USD, fmtDay, isPaid, planLabel } from '@/lib/billing/plans';
import { CheckIcon, CrownIcon } from '@/components/map/icons';

type Status = {
  configured: boolean;
  billingEnabled?: boolean;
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
 * Plus hero (audit §5): premium dark glass panel with a CSS glow composition, the founding
 * offer crown pill, and one dominant green CTA. Tagline and features come from PLAN_CATALOG.
 * Rendered at the top of the plan screen, including while billing status is loading.
 */
function PlusHero({
  cta,
  onStart,
  subscriberLabel,
}: {
  cta: boolean;
  onStart: () => void;
  subscriberLabel: string | null;
}) {
  const plus = PLAN_CATALOG.find((p) => p.key === 'plus');
  if (!plus) return null;
  return (
    <section
      aria-label="πroka Plus"
      className="glass-hero relative animate-in overflow-hidden rounded-hero p-6 sm:p-7"
      style={{
        background:
          'radial-gradient(120% 90% at 50% 112%, rgba(1,251,157,0.3), rgba(1,251,157,0.05) 55%, transparent 78%), linear-gradient(180deg, rgba(1,251,157,0.07), rgba(10,10,10,0.92) 62%), rgba(10,10,10,0.94)',
      }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 left-1/2 h-56 w-56 -translate-x-1/2 rounded-full border border-[rgba(1,251,157,0.35)]"
        style={{
          boxShadow: '0 0 60px rgba(1,251,157,0.25), inset 0 0 40px rgba(1,251,157,0.12)',
          animation: 'piRingPulse 3.8s ease-in-out infinite',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-40 left-1/2 h-80 w-80 -translate-x-1/2 rounded-full border border-[rgba(1,251,157,0.18)]"
        style={{ animation: 'piRingPulse 3.8s ease-in-out 1.25s infinite' }}
      />
      <div className="relative flex flex-col items-start gap-4">
        <span className="inline-flex items-center gap-2 rounded-chip border border-sel-border bg-ink-900/80 px-3.5 py-1.5 text-[13px] font-bold text-green shadow-glow">
          <CrownIcon size={16} />
          2 months of Plus free
        </span>
        <h1 className="text-h1">πroka Plus</h1>
        <p className="text-[15px] leading-[1.55] text-fg-2">{plus.tagline}</p>
        <ul className="flex flex-col gap-1.5 text-[14px] leading-[1.5] text-fg-2">
          {plus.features.map((f) => (
            <li key={f} className="flex items-start gap-2">
              <span className="mt-[3px] shrink-0 text-green">
                <CheckIcon size={14} />
              </span>
              {f}
            </li>
          ))}
        </ul>
        {subscriberLabel ? (
          <span className="inline-flex items-center rounded-chip border border-sel-border bg-ink-900/80 px-3.5 py-1.5 text-[13px] font-bold text-green shadow-glow">
            {subscriberLabel}
          </span>
        ) : cta ? (
          <div className="flex w-full flex-col items-start gap-2.5">
            <button
              type="button"
              onClick={onStart}
              className="tap inline-flex h-14 w-full items-center justify-center rounded-full bg-green px-6 text-[16px] font-bold text-ink-950 shadow-glow transition-all hover:bg-green-hover active:scale-[0.99]"
            >
              Start with Plus
            </button>
            <p className="text-[13px] text-fg-3">No card required</p>
          </div>
        ) : null}
      </div>
    </section>
  );
}

export function PlanBilling({ userId }: { userId: string }) {
  const [s, setS] = useState<Status | null>(null);
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [retain, setRetain] = useState(false);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [picking, setPicking] = useState<'plus' | 'premium' | null>(null);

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

  const startWithPlus = () => {
    setPicking('plus');
    window.setTimeout(() => {
      document.getElementById('choose-a-plan')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  };

  if (!s)
    return (
      <div className="flex flex-col gap-4">
        <PlusHero cta={false} onStart={() => {}} subscriberLabel={null} />
        <p className="text-[13px] text-fg-3">Loading your plan…</p>
      </div>
    );

  const paid = isPaid(s.plan) && !s.comp;
  const paymentsClosed = billingOff(s);
  const current = planLabel(s.plan);
  const renew = fmtDay(s.renewsAt);
  const price = isPaid(s.plan) ? `$${PLAN_PRICE_USD[s.plan]}/mo` : 'Free';
  const cancelled = Boolean(s.cancelAt);
  const paused = Boolean(s.pausedUntil);

  const statusLine = s.schemaPending
    ? 'Billing details need a database update. Try again later.'
    : s.comp
      ? paymentsClosed
        ? `Complimentary ${planLabel(s.comp.plan)} until ${fmtDay(s.comp.until)}.`
        : `Complimentary ${planLabel(s.comp.plan)} until ${fmtDay(s.comp.until)}. Choose a plan before then to keep it.`
      : !isPaid(s.plan)
        ? paymentsClosed
          ? 'Core features are free forever.'
          : 'Core features are free forever. Upgrade any time.'
        : paused
          ? `Paused. Resumes ${fmtDay(s.pausedUntil)}. You won't be charged until then.`
          : cancelled
            ? `Cancelled. You keep ${current} until ${fmtDay(s.cancelAt)} and won't be charged again.`
            : s.paymentFailedAt
              ? 'Payment failed. Update your payment method in PayPal to keep your plan.'
              : `Renews ${renew} · ${price}`;

  const cancelAction = async () => {
    const { ok, j } = await post('/api/billing/cancel', { action: 'cancel' });
    setMsg(
      ok ? `Cancelled. You keep ${current} until ${fmtDay(j.cancelAt)}.` : (j.error ?? 'Could not cancel.'),
    );
    setRetain(false);
    refresh();
  };
  const pauseAction = async () => {
    const { ok, j } = await post('/api/billing/cancel', { action: 'pause' });
    setMsg(
      ok ? `Paused. Nothing is charged until ${fmtDay(j.pausedUntil)}.` : (j.error ?? 'Could not pause.'),
    );
    setRetain(false);
    refresh();
  };
  const resumeAction = async () => {
    const { ok, j } = await post('/api/billing/cancel', { action: 'resume' });
    if (ok) setMsg('Subscription resumed.');
    else if (j.needsCheckout)
      setMsg(
        billingOff(s)
          ? BILLING_UNAVAILABLE_COPY
          : 'Your subscription has ended. Choose a plan below to start again.',
      );
    else setMsg(j.error ?? 'Could not resume.');
    refresh();
  };
  const changeAction = async (target: 'plus' | 'premium') => {
    const { ok, j } = await post('/api/billing/change', { plan: target });
    if (!ok) return setMsg(j.error ?? 'Could not change plan.');
    if (j.needsCheckout) return setPicking(target);
    if (j.approveUrl) {
      window.location.href = j.approveUrl;
      return;
    }
    setMsg(`Switched to ${planLabel(target)}. The difference is credited to your next bill.`);
    refresh();
  };
  const saveEmail = async () => {
    const { ok, j } = await post('/api/billing/email', { email }, 'PATCH');
    setMsg(ok ? 'Receipts will go to that address.' : (j.error ?? 'Could not save email.'));
  };
  const redeem = async () => {
    if (!code.trim()) return;
    const { ok, j } = await post('/api/billing/promo', { code });
    setMsg(ok ? j.message : (j.error ?? 'That code is not valid.'));
    if (ok) setCode('');
    refresh();
  };

  return (
    <div className="flex flex-col gap-4">
      <PlusHero
        cta={!paymentsClosed && (!s.subscriptionId || Boolean(s.comp))}
        onStart={startWithPlus}
        subscriberLabel={s.subscriptionId && isPaid(s.plan) ? `You're on πroka ${current} · ${price}` : null}
      />

      {!paymentsClosed && (!s.subscriptionId || s.comp) && (
        <Panel label="Choose a plan" id="choose-a-plan" delay={60}>
          <p className="text-[15px] font-semibold">Choose a plan</p>
          <div className="grid gap-3">
            {PLAN_CATALOG.filter((p) => p.key !== 'free').map((p) => {
              const selected = picking === p.key;
              const isPlus = p.key === 'plus';
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => setPicking(p.key as 'plus' | 'premium')}
                  aria-pressed={selected}
                  className={`relative flex flex-col gap-2.5 rounded-card border-2 text-left transition-all active:scale-[0.99] ${
                    isPlus ? 'p-6' : 'p-5'
                  } ${
                    selected
                      ? 'border-transparent bg-green text-ink-950 shadow-[0_0_36px_rgba(1,251,157,0.45)]'
                      : isPlus
                        ? 'border-[rgba(1,251,157,0.55)] shadow-glow hover:border-green'
                        : 'border-line-2 hover:border-line-3'
                  }`}
                >
                  {isPlus && (
                    <span
                      className={`absolute right-4 top-4 rounded-chip px-2.5 py-1 text-[11px] font-bold ${
                        selected ? 'bg-ink-950 text-green' : 'bg-green text-ink-950 shadow-glow'
                      }`}
                    >
                      Founding offer
                    </span>
                  )}
                  <span className="text-[15px] font-bold">
                    {p.mark} {p.name}
                  </span>
                  <span className={`text-[22px] font-bold ${selected ? 'text-ink-950' : 'text-green'}`}>
                    {p.price}
                  </span>
                  <span className={`text-[13px] ${selected ? 'text-ink-950/75' : 'text-fg-3'}`}>{p.tagline}</span>
                  <ul
                    className={`flex flex-col gap-1 text-[14px] leading-[1.5] ${
                      selected ? 'text-ink-950/80' : 'text-fg-2'
                    }`}
                  >
                    {p.features.map((f) => (
                      <li key={f} className="flex items-start gap-2">
                        <span className={`mt-[3px] shrink-0 ${selected ? '' : 'text-green'}`}>
                          <CheckIcon size={14} />
                        </span>
                        {f}
                      </li>
                    ))}
                  </ul>
                </button>
              );
            })}
          </div>
          {picking && <PayPalCheckout userId={userId} mode="checkout" />}
        </Panel>
      )}

      <Panel label="Current plan" delay={120}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[15px] font-semibold">
              πroka {current}
              {isPaid(s.plan) ? ` · ${price}` : ''}
            </p>
            <p className="mt-1 text-[13px] text-fg-3">{statusLine}</p>
          </div>
          {s.comp && (
            <span className="shrink-0 rounded-chip border border-sel-border bg-sel-fill px-2.5 py-1 text-[11px] font-semibold text-green">
              Complimentary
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
            {!paymentsClosed && s.plan === 'plus' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => changeAction('premium')}
                className="btn-secondary"
              >
                Upgrade to Premium · $10/mo
              </button>
            )}
            {!paymentsClosed && s.plan === 'premium' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => changeAction('plus')}
                className="btn-secondary"
              >
                Switch to Plus · $5/mo
              </button>
            )}
            {cancelled || paused ? (
              <button type="button" disabled={busy} onClick={resumeAction} className="btn-primary">
                Resume subscription
              </button>
            ) : (
              <button type="button" disabled={busy} onClick={() => setRetain(true)} className="btn-ghost">
                Cancel subscription
              </button>
            )}
          </div>
        )}

        {retain && s.subscriptionId && (
          <div className="flex flex-col gap-3 rounded-card border border-line-2 bg-ink-900 p-4">
            <p className="text-[12px] font-bold uppercase tracking-[0.12em] text-fg-3">Before you go</p>
            <p className="text-[14px]">
              You&apos;ll keep {current} until {renew} either way.
            </p>
            <div className="flex flex-col gap-2">
              <button type="button" disabled={busy} onClick={pauseAction} className="btn-primary">
                Pause for 30 days instead
              </button>
              {!paymentsClosed && s.plan === 'premium' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => changeAction('plus')}
                  className="btn-secondary"
                >
                  Switch to Plus · $5/mo
                </button>
              )}
              <button type="button" disabled={busy} onClick={cancelAction} className="btn-ghost text-danger">
                Cancel anyway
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

      <Panel label="Billing details" delay={180}>
        <div className="flex flex-col gap-2">
          <p className="text-[13px] font-semibold">Payment method</p>
          <p className="text-[13px] text-fg-3">
            Your card is held by PayPal, not by πroka. Change it in your PayPal account.
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="billing-email" className="text-[13px] font-semibold">
            Billing email
          </label>
          <div className="flex gap-2">
            <input
              id="billing-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Receipts go here (optional)"
              className="input h-12"
            />
            <button type="button" onClick={saveEmail} disabled={busy} className="btn-secondary shrink-0">
              Save
            </button>
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="promo-code" className="text-[13px] font-semibold">
            Promo or invite code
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
              Redeem
            </button>
          </div>
        </div>
        <p className="text-[12px] text-fg-4">
          Subscribed on iPhone or Android? Manage it in your App Store or Google Play subscription settings.
        </p>
      </Panel>

      <Panel label="Receipts" delay={240}>
        <p className="text-[13px] font-semibold">Receipts</p>
        {receipts.length === 0 ? (
          <p className="text-[13px] text-fg-3">No charges yet.</p>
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
                    Download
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

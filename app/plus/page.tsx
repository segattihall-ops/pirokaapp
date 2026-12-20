import type { Metadata } from 'next';
import Link from 'next/link';
import { Eyebrow, JOIN_URL, PublicShell } from '@/components/public/public-shell';
import { PAID_PLAN_NAME, PLAN_CATALOG, PLAN_PERIODS, PLAN_TRIAL } from '@/lib/billing/plans';

export const metadata: Metadata = {
  title: 'Pricing',
  description:
    'One single price for everyone. Founding waitlist members get 2 months free, then the same single price. No advertising, cancel anytime.',
};

/**
 * /plus — the public pricing page, rebuilt in the app from the Framer capture of Dec 19, 2026.
 * The captured page carried the old Plus $5 / Premium $10 copy; this page carries only the
 * Dec 20, 2026 decision: one plan (πroka Paid), 1 week free trial for new subscribers, and
 * the four period prices from lib/billing/plans.ts. Founding members keep 2 months free,
 * then pay the same single price as everyone.
 */
export default function PlusPage() {
  const paid = PLAN_CATALOG.find((p) => p.key !== 'free');
  const free = PLAN_CATALOG.find((p) => p.key === 'free');

  return (
    <PublicShell>
      <section className="flex flex-col gap-4">
        <Eyebrow>πroka Paid. The founding offer.</Eyebrow>
        <h1 className="text-h1">One price. 2 months free.</h1>
        <p className="max-w-[68ch] text-[15px] leading-[1.65] text-fg-2">
          {PAID_PLAN_NAME} is the one subscription for people who want more from the map, and it is the same
          single price for everyone. The founding offer is exactly 2 months free, no card required. After
          those 2 months, the single price below applies, the same price as everyone. No advertising, cancel
          anytime.
        </p>
        <div>
          <a
            href={JOIN_URL}
            className="btn-primary-glow tap inline-flex h-[44px] items-center rounded-input px-5 text-[14px] font-semibold"
          >
            Join the founding waitlist
          </a>
        </div>
      </section>

      <section className="glass-hero flex flex-col gap-4 rounded-card p-6">
        <div className="flex flex-col gap-1.5">
          <h2 className="text-[20px] font-semibold">{PAID_PLAN_NAME}</h2>
          <p className="text-[14px] text-fg-2">
            New subscribers start with {PLAN_TRIAL.label} free. Paying unlocks everything.
          </p>
        </div>
        <ul className="grid gap-3 sm:grid-cols-2">
          {PLAN_PERIODS.map((period) => (
            <li
              key={period.key}
              className="flex flex-col gap-1 rounded-input border border-line-1 px-4 py-3.5"
            >
              <span className="text-[13px] font-medium text-fg-2">{period.label}</span>
              <span className="text-[20px] font-bold">
                {period.priceLabel}
                {period.perMonth !== null && (
                  <span className="ml-2 text-[13px] font-medium text-fg-3">
                    ${period.perMonth.toFixed(2)}/mo
                  </span>
                )}
              </span>
              {period.saving && <span className="text-[12px] text-green">{period.saving}</span>}
            </li>
          ))}
        </ul>
        {paid && (
          <ul className="flex flex-col gap-2">
            {paid.features.map((feature) => (
              <li key={feature} className="flex gap-2.5 text-[14px] text-fg-2">
                <span aria-hidden className="text-green">
                  ★
                </span>
                {feature}
              </li>
            ))}
          </ul>
        )}
      </section>

      {free && (
        <section className="glass flex flex-col gap-3 rounded-card p-6">
          <h2 className="text-[18px] font-semibold">Free, forever</h2>
          <p className="text-[14px] text-fg-2">{free.tagline}</p>
          <ul className="flex flex-col gap-2">
            {free.features.map((feature) => (
              <li key={feature} className="flex gap-2.5 text-[14px] text-fg-2">
                <span aria-hidden className="text-green">
                  ★
                </span>
                {feature}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-[20px] font-semibold">Honest pricing.</h2>
        <p className="max-w-[68ch] text-[15px] leading-[1.65] text-fg-2">
          One plan, one price, the same for everyone. No hidden lock-ins, no buried auto-renew, no advertising
          at any tier, cancel anytime. Founding waitlist members get 2 months free at launch, and after that
          the same single price as everyone. Read{' '}
          <Link href="/how-it-works" className="text-green">
            how it works
          </Link>
          .
        </p>
      </section>
    </PublicShell>
  );
}

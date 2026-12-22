import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth/server';
import { getTranslations } from 'next-intl/server';
import { billingStatus } from '@/lib/billing/server';
import { listReceipts } from '@/lib/billing/server';
import { checkoutConfigured } from '@/lib/billing/enabled';
import { PAID_PLAN_NAME, periodLabel, planLabel } from '@/lib/billing/plans';
import { CheckIcon } from '@/components/map/icons';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('plan');
  return { title: t('successTitle') };
}

/**
 * Dedicated payment confirmation screen (Dec 22, 2026). The checkout navigates here after an
 * approved payment, in addition to the receipt email and the receipts list. It reads the real
 * billing state and the newest receipt, so what it shows is what was actually recorded.
 */
export default async function PlanSuccessPage() {
  const session = await getSession();
  if (!session) redirect('/');
  const t = await getTranslations('plan');

  const [status, { receipts }] = await Promise.all([
    billingStatus(session.userId, checkoutConfigured()),
    listReceipts(session.userId),
  ]);
  const latest = receipts.find((r) => r.kind === 'payment' && r.status === 'Paid') ?? receipts[0];
  const amount = latest
    ? `${latest.currency === 'USD' ? '$' : `${latest.currency} `}${latest.amount.toFixed(2)}`
    : '';

  return (
    <section className="mx-auto flex w-full max-w-[560px] animate-in flex-col gap-4 px-4 py-6 sm:px-6 sm:py-10">
      <div className="glass-hero flex flex-col items-start gap-4 rounded-hero p-6 sm:p-7">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-green text-ink-950 shadow-[0_0_36px_rgba(0,229,160,0.45)]">
          <CheckIcon size={26} />
        </span>
        <h1 className="text-h1">{t('successTitle')}</h1>
        <p className="text-[15px] leading-[1.55] text-fg-2">{t('successBody')}</p>
        {latest && (
          <div className="w-full rounded-card border border-line-2 bg-ink-900 p-4">
            <p className="text-[15px] font-semibold">
              {t('successReceiptLine', {
                plan: planLabel(status.plan) === 'Free' ? PAID_PLAN_NAME : `πroka ${planLabel(status.plan)}`,
                period: periodLabel(latest.period) || periodLabel('month'),
                amount,
              })}
            </p>
            <p className="mt-1 text-[13px] text-fg-3">{t('successReceiptNo', { receiptNo: latest.receiptNo })}</p>
          </div>
        )}
        <div className="flex w-full flex-col gap-2.5">
          <Link
            href="/app/map"
            className="btn-primary-glow tap inline-flex h-14 w-full items-center justify-center rounded-full px-6 text-[16px] font-bold text-ink-950 transition-all active:scale-[0.99]"
          >
            {t('successOpenMap')}
          </Link>
          <Link href="/app/me/plan" className="tap-link text-center text-[14px] font-medium text-fg-2">
            {t('successBackToPlan')}
          </Link>
        </div>
      </div>
    </section>
  );
}

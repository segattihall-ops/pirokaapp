import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth/server';
import { getTranslations } from 'next-intl/server';
import { PlanBilling } from '@/components/billing/plan-billing';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('plan');
  return { title: t('pageTitle') };
}
export const dynamic = 'force-dynamic';

export default async function PlanPage() {
  const session = await getSession();
  const t = await getTranslations('plan');
  if (!session) redirect('/');
  return (
    <section className="mx-auto flex w-full max-w-[560px] animate-in flex-col gap-4 px-4 py-6 sm:px-6 sm:py-10">
      <Link href="/app/me" className="tap-link text-[13px] font-medium text-fg-3 hover:text-fg">
        ‹ {t('backToMe')}
      </Link>
      <PlanBilling userId={session.userId} />
    </section>
  );
}

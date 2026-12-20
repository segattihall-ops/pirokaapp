import type { ReactNode } from 'react';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { LogoTile, Wordmark } from '@/components/logo';

/**
 * Chrome for the public marketing and legal index pages that moved from Framer into the app
 * (Dec 20, 2026 rebuild). Framer keeps only the homepage and its founding waitlist signup,
 * so the Join call to action points at the Framer home's signup section; everything else
 * here links inside the app.
 */
export const JOIN_URL = 'https://pirokaapp.com/#join';

const NAV: ReadonlyArray<readonly [key: string, href: string]> = [
  ['howItWorks', '/how-it-works'],
  ['pricing', '/plus'],
  ['safety', '/help/safety'],
  ['policies', '/policies'],
  ['help', '/help/help'],
];

const FOOTER: ReadonlyArray<readonly [key: string, href: string]> = [
  ['terms', '/help/terms'],
  ['privacy', '/help/privacy'],
  ['otherPolicies', '/policies'],
  ['guidelines', '/help/guidelines'],
  ['safety', '/help/safety'],
  ['reportContent', '/help/report'],
  ['reportRemoval', '/help/take-it-down'],
  ['usc2257', '/help/2257'],
];

export async function PublicShell({ children }: { children: ReactNode }) {
  const t = await getTranslations('pub');
  return (
    <div className="flex min-h-dvh flex-col bg-ink-950 text-fg">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line-1 px-[clamp(18px,4vw,40px)] py-[18px]">
        <Link href="/" className="flex items-center gap-2.5 rounded-logo">
          <LogoTile size={36} />
          <Wordmark />
        </Link>
        <nav aria-label={t('navLabel')} className="flex flex-wrap items-center gap-1.5">
          {NAV.map(([key, href]) => (
            <Link
              key={href}
              href={href}
              className="tap flex h-[38px] items-center rounded-input px-3 text-[13px] font-medium text-fg-2 hover:text-fg"
            >
              {t(`nav.${key}`)}
            </Link>
          ))}
          <a
            href={JOIN_URL}
            className="btn-primary-glow tap ml-1 flex h-[38px] items-center rounded-input px-4 text-[13px] font-semibold"
          >
            {t('join')}
          </a>
        </nav>
      </header>

      <main className="mx-auto flex w-full max-w-[880px] flex-1 flex-col gap-10 px-[clamp(18px,4vw,40px)] py-10">
        {children}
      </main>

      <footer className="border-t border-line-1 px-[clamp(18px,4vw,40px)] py-7">
        <div className="mx-auto flex w-full max-w-[880px] flex-col gap-4">
          <p className="text-[13px] leading-relaxed text-fg-3">{t('about')}</p>
          <nav aria-label={t('legalLabel')} className="flex flex-wrap gap-x-5 gap-y-2">
            {FOOTER.map(([key, href]) => (
              <Link key={href + key} href={href} className="text-[13px] text-fg-2 hover:text-fg">
                {t(`footer.${key}`)}
              </Link>
            ))}
          </nav>
          <p className="text-[12px] text-fg-4">
            Dallas · Houston · San Francisco · Chicago · Miami · Orlando · New York · Oakland
          </p>
        </div>
      </footer>
    </div>
  );
}

export function Eyebrow({ children }: { children: ReactNode }) {
  return <p className="eyebrow">{children}</p>;
}

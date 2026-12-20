import type { ReactNode } from 'react';
import Link from 'next/link';
import { LogoTile, Wordmark } from '@/components/logo';

/**
 * Chrome for the public marketing and legal index pages that moved from Framer into the app
 * (Dec 20, 2026 rebuild). Framer keeps only the homepage and its founding waitlist signup,
 * so the Join call to action points at the Framer home's signup section; everything else
 * here links inside the app.
 */
export const JOIN_URL = 'https://pirokaapp.com/#join';

const NAV: ReadonlyArray<readonly [label: string, href: string]> = [
  ['How it works', '/how-it-works'],
  ['Pricing', '/plus'],
  ['Safety', '/help/safety'],
  ['Policies', '/policies'],
  ['Help', '/help/help'],
];

const FOOTER: ReadonlyArray<readonly [label: string, href: string]> = [
  ['Terms', '/help/terms'],
  ['Privacy', '/help/privacy'],
  ['Other policies', '/policies'],
  ['Community Guidelines', '/help/guidelines'],
  ['Safety', '/help/safety'],
  ['Report Content', '/help/report'],
  ['Report or Request Removal of Content', '/help/take-it-down'],
  ['18 U.S.C. § 2257', '/help/2257'],
];

export function PublicShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-ink-950 text-fg">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line-1 px-[clamp(18px,4vw,40px)] py-[18px]">
        <Link href="/" className="flex items-center gap-2.5 rounded-logo">
          <LogoTile size={36} />
          <Wordmark />
        </Link>
        <nav aria-label="Public" className="flex flex-wrap items-center gap-1.5">
          {NAV.map(([label, href]) => (
            <Link
              key={href}
              href={href}
              className="tap flex h-[38px] items-center rounded-input px-3 text-[13px] font-medium text-fg-2 hover:text-fg"
            >
              {label}
            </Link>
          ))}
          <a
            href={JOIN_URL}
            className="btn-primary-glow tap ml-1 flex h-[38px] items-center rounded-input px-4 text-[13px] font-semibold"
          >
            Join the founding list
          </a>
        </nav>
      </header>

      <main className="mx-auto flex w-full max-w-[880px] flex-1 flex-col gap-10 px-[clamp(18px,4vw,40px)] py-10">
        {children}
      </main>

      <footer className="border-t border-line-1 px-[clamp(18px,4vw,40px)] py-7">
        <div className="mx-auto flex w-full max-w-[880px] flex-col gap-4">
          <p className="text-[13px] leading-relaxed text-fg-3">
            An independent founding list for adults 18+. Your location is always displaced by a 250–800 metre
            safety margin. Support: support@pirokaapp.com
          </p>
          <nav aria-label="Legal" className="flex flex-wrap gap-x-5 gap-y-2">
            {FOOTER.map(([label, href]) => (
              <Link key={href + label} href={href} className="text-[13px] text-fg-2 hover:text-fg">
                {label}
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

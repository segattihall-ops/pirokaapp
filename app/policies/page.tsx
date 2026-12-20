import type { Metadata } from 'next';
import Link from 'next/link';
import { Eyebrow, PublicShell } from '@/components/public/public-shell';
import { HELP_SECTIONS, HELP_SLUGS } from '@/lib/help';

export const metadata: Metadata = {
  title: 'Policies',
  description: 'Every πroka policy document in one place, operated by X RankFlow Media Group LLC.',
};

/**
 * /policies — the legal index, rebuilt in the app from the Framer capture of Dec 19, 2026.
 * The Framer page linked each document on its own Framer URL; here every document lives in
 * the /help legal system, and this page is the index over it. The Framer /legal page was a
 * two-document subset of this index and redirects here.
 */
export default function PoliciesPage() {
  const policies = HELP_SLUGS.filter((slug) => HELP_SECTIONS[slug].group === 'Policies');
  return (
    <PublicShell>
      <section className="flex flex-col gap-4">
        <Eyebrow>πroka / Founding list</Eyebrow>
        <h1 className="text-h1">Policies</h1>
        <p className="max-w-[68ch] text-[15px] leading-[1.65] text-fg-2">
          Policies for πroka, operated by X RankFlow Media Group LLC. Choose a document below. For support,
          write to support@pirokaapp.com.
        </p>
      </section>
      <ul className="glass flex flex-col rounded-card px-5">
        {policies.map((slug) => (
          <li key={slug} className="border-t border-line-1 first:border-t-0">
            <Link href={`/help/${slug}`} className="flex flex-col gap-0.5 py-4 hover:text-fg">
              <span className="text-[15px] font-semibold">{HELP_SECTIONS[slug].title}</span>
              <span className="text-[13px] text-fg-3">{HELP_SECTIONS[slug].blurb}</span>
            </Link>
          </li>
        ))}
        <li className="border-t border-line-1">
          <Link href="/how-it-works" className="flex flex-col gap-0.5 py-4 hover:text-fg">
            <span className="text-[15px] font-semibold">About πroka</span>
            <span className="text-[13px] text-fg-3">What πroka is, and how it works.</span>
          </Link>
        </li>
      </ul>
    </PublicShell>
  );
}

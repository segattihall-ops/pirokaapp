import type { Metadata } from 'next';
import Link from 'next/link';
import { Eyebrow, JOIN_URL, PublicShell } from '@/components/public/public-shell';

export const metadata: Metadata = {
  title: 'How it works',
  description:
    'From waitlist to map. πroka is a social discovery app for gay men: real intent, right nearby, private by default.',
};

/**
 * /how-it-works — the public About page, rebuilt in the app from the Framer capture of
 * Dec 19, 2026 (Framer keeps only the homepage). Copy follows the captured page, with the
 * two superseded points corrected to the approved live text: the founding offer is
 * 2 months free and then the single price for everyone (Dec 20, 2026 pricing decision),
 * and identity verification is live in the app, not a future launch step.
 */
const STEPS: ReadonlyArray<readonly [title: string, body: string]> = [
  [
    'Join your city',
    'Join the founding waitlist for your city. Entry starts with the 18+ adult confirmation at the gate, and identity verification is what unlocks viewing photos after you register.',
  ],
  [
    'Share your invite',
    'Share your personal invite and bring your people. Every confirmed referral moves you up the priority queue for your city.',
  ],
  [
    'Your city opens',
    'A city opens when 300 verified profiles are ready, with Dallas planned first. Founding waitlist members get 2 months free when their city opens, no card required.',
  ],
  [
    'Switch to Ready',
    'Explore the live map, and choose Date, Connect, or Friends. Verified profiles and approximate location put privacy first.',
  ],
];

const LADDER: ReadonlyArray<readonly [count: string, reward: string]> = [
  ['1 referral', 'Behind-the-scenes updates'],
  ['3 referrals', 'Early beta window'],
  ['5 referrals', 'Founder onboarding'],
  ['10 referrals', 'Founding member status'],
];

const SAFETY: ReadonlyArray<readonly [title: string, body: string]> = [
  [
    'Anonymous browsing. Photos locked.',
    'You can browse anonymously after the 18+ adult confirmation at the gate, with photos locked. Identity verification is what unlocks viewing photos once you have registered, that is the check, nothing more.',
  ],
  [
    'Reports get answered.',
    'That is the standard the founding list is built to. Reports get reviewed, with local anti-scam ambassadors helping flag patterns in their city.',
  ],
  [
    'Private by default.',
    'Your location is always displaced by a 250–800 metre safety margin and controlled by you, and nothing is public unless you open it.',
  ],
  [
    'Real people, ready now.',
    'Each city on the founding list opens when it reaches 300 verified profiles, so the map starts with real people, not fake density. A waitlist signup is not a verified profile.',
  ],
  [
    'Honest pricing.',
    'One single price for everyone, the same on every plan period. No advertising at any tier, cancel anytime.',
  ],
];

const CITIES = ['Dallas', 'Houston', 'San Francisco', 'Chicago', 'Miami', 'Orlando', 'New York', 'Oakland'];

export default function HowItWorksPage() {
  return (
    <PublicShell>
      <section className="flex flex-col gap-4">
        <Eyebrow>How it works. Map, 18+, private.</Eyebrow>
        <h1 className="text-h1">From waitlist to map.</h1>
        <p className="max-w-[68ch] text-[15px] leading-[1.65] text-fg-2">
          A social discovery app for gay men: switch to Ready, explore the live map, and choose Date, Connect,
          or Friends. Verified profiles and approximate location put privacy first. Your location is always
          displaced by a 250–800 metre safety margin and stays private by default.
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

      <section className="flex flex-col gap-4">
        <h2 className="text-[20px] font-semibold">How it works</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {STEPS.map(([title, body], i) => (
            <article key={title} className="glass flex flex-col gap-2 rounded-card p-5">
              <span className="text-[12px] font-bold text-green">{`0${i + 1}`}</span>
              <h3 className="text-[16px] font-semibold">{title}</h3>
              <p className="text-[14px] leading-relaxed text-fg-2">{body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-4">
        <Eyebrow>Good connections get rewarded.</Eyebrow>
        <h2 className="text-[20px] font-semibold">Bring your people.</h2>
        <p className="max-w-[68ch] text-[15px] leading-[1.65] text-fg-2">
          Every confirmed referral moves you up the priority queue for your city. Your city opens at 300
          verified profiles.
        </p>
        <ul className="glass flex flex-col rounded-card px-5">
          {LADDER.map(([count, reward]) => (
            <li
              key={count}
              className="flex items-center justify-between gap-3 border-t border-line-1 py-3.5 first:border-t-0"
            >
              <span className="text-[14px] font-medium">{count}</span>
              <span className="text-[14px] text-fg-2">{reward}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-[20px] font-semibold">Why πroka?</h2>
        <p className="max-w-[68ch] text-[15px] leading-[1.65] text-fg-2">
          Piroka comes from piroca, Brazilian Portuguese slang for the male anatomy, the playful word, the one
          friends joke with. We traded the opening letters for π, the Greek letter pi, and the name stuck. It
          is Brazilian at heart, easy to say in any language, and once someone explains it to you, you never
          forget it.
        </p>
      </section>

      <section className="flex flex-col gap-4">
        <Eyebrow>Less doubt. More real.</Eyebrow>
        <h2 className="text-[20px] font-semibold">Built against scams.</h2>
        <div className="flex flex-col gap-3">
          {SAFETY.map(([title, body], i) => (
            <article key={title} className="glass flex gap-4 rounded-card p-5">
              <span className="text-[12px] font-bold text-green">{`0${i + 1}`}</span>
              <div className="flex flex-col gap-1.5">
                <h3 className="text-[15px] font-semibold">{title}</h3>
                <p className="text-[14px] leading-relaxed text-fg-2">{body}</p>
              </div>
            </article>
          ))}
        </div>
        <p className="text-[14px] text-fg-2">
          Read the full{' '}
          <Link href="/help/safety" className="text-green">
            Safety Center
          </Link>{' '}
          and the{' '}
          <Link href="/plus" className="text-green">
            {' '}
            single price
          </Link>
          .
        </p>
      </section>

      <section className="flex flex-col gap-4">
        <Eyebrow>Eight cities. One new way to connect.</Eyebrow>
        <h2 className="text-[20px] font-semibold">Dallas opens first.</h2>
        <p className="max-w-[68ch] text-[15px] leading-[1.65] text-fg-2">
          Dallas is planned to open first, then the rest of the launch cities. Each city opens when 300
          verified profiles are ready there, and the goal is a target, not a guarantee. Any US city can join
          the list.
        </p>
        <ul className="flex flex-wrap gap-2">
          {CITIES.map((city) => (
            <li
              key={city}
              className="pill-glass flex h-[36px] items-center rounded-full px-4 text-[13px] font-medium"
            >
              {city}
            </li>
          ))}
        </ul>
      </section>
    </PublicShell>
  );
}

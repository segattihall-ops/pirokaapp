'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Intro } from './intro';
import { LiveMap } from './live-map';
import { SignupChat } from './signup-chat';
import { PinIcon, ShieldCheckIcon } from '@/components/map/icons';
import { PI_GLOSSY_SRC } from '@/components/map/pi-glossy';
import { useGeo } from './use-geo';

export function HomeClient({
  gated,
  signup = false,
  demo,
  authError = null,
  nextPath = null,
}: {
  gated: boolean;
  signup?: boolean;
  demo: boolean;
  authError?: string | null;
  nextPath?: string | null;
}) {
  const t = useTranslations('entry');
  const tAge = useTranslations('ageGate');
  const FOOTER: ReadonlyArray<readonly [label: string, href: string, external?: boolean]> = [
    [t('footerAbout'), '/how-it-works'],
    [t('footerTerms'), '/help/terms'],
    [t('footerPrivacy'), '/help/privacy'],
    [t('footerPolicies'), '/policies'],
    [t('footerGuidelines'), '/help/guidelines'],
    [t('footerSafety'), '/help/safety'],
    [t('footerReport'), '/help/report'],
    [t('footerTakeDown'), '/help/take-it-down'],
    [t('footer2257'), '/help/2257'],
  ];
  const { geo, label, city, precise, requestPrecise } = useGeo();
  // Remember an invite code from ?ref= so it survives through sign-up and onboarding attribution.
  useEffect(() => {
    try {
      const ref = new URLSearchParams(window.location.search).get('ref');
      if (ref && /^[A-Za-z0-9]{6,12}$/.test(ref)) localStorage.setItem('piroka_ref', ref.toUpperCase());
    } catch {}
  }, []);
  // Intro plays once per session, never under reduced motion, and never on a gate redirect.
  const [intro, setIntro] = useState(false);
  useEffect(() => {
    if (gated) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    try {
      if (sessionStorage.getItem('piroka_intro')) return;
      sessionStorage.setItem('piroka_intro', '1');
    } catch {}
    setIntro(true);
  }, [gated]);

  return (
    <div
      className="relative h-dvh overflow-hidden text-fg lg:h-auto lg:min-h-dvh"
      style={{
        background: 'radial-gradient(ellipse 80% 70% at 72% 50%, #202925 0%, #0F1A16 45%, #07110D 100%)',
      }}
    >
      <LiveMap geo={geo} />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 z-0"
        style={{
          background:
            'linear-gradient(90deg, rgba(7,17,13,0.92) 0%, rgba(7,17,13,0.55) 38%, rgba(7,17,13,0) 62%), linear-gradient(0deg, rgba(7,17,13,0.9) 0%, rgba(7,17,13,0) 22%)',
        }}
      />
      <div
        aria-hidden
        className="pointer-events-none fixed -bottom-[30vh] -left-[16vw] z-0 h-[65vh] w-[55vw]"
        style={{ background: 'radial-gradient(closest-side, rgba(0,229,160,0.06), rgba(0,229,160,0) 72%)' }}
      />

      <div className="relative z-[1] flex h-dvh min-h-0 flex-col lg:h-auto lg:min-h-dvh">
        <header className="flex animate-[piIn_.7s_ease-out_both] flex-col gap-2.5 px-[clamp(20px,5vw,64px)] pb-3 pt-[calc(14px+var(--safe-top))] sm:flex-row sm:items-center sm:justify-between sm:gap-4 lg:pb-7 lg:pt-[calc(28px+var(--safe-top))]">
          <div className="flex shrink-0 items-center gap-3.5">
            <div className="flex items-baseline gap-3">
              <span
                className="whitespace-nowrap font-semibold tracking-[-0.02em]"
                style={{ fontSize: 26, lineHeight: 1 }}
                aria-label="πroka"
              >
                <img
                  src={PI_GLOSSY_SRC}
                  alt=""
                  aria-hidden
                  draggable={false}
                  className="pointer-events-none select-none"
                  style={{
                    display: 'inline-block',
                    height: 34,
                    width: 'auto',
                    verticalAlign: -4,
                    marginRight: 1,
                    filter: 'drop-shadow(0 2px 10px rgba(0,229,160,0.25))',
                  }}
                />
                <span
                  aria-hidden
                  style={{
                    background:
                      'linear-gradient(180deg,#ffffff 0%,#ececec 42%,#8f8f8f 76%,#d9d9d9 100%)',
                    WebkitBackgroundClip: 'text',
                    backgroundClip: 'text',
                    color: 'transparent',
                  }}
                >
                  roka
                </span>
              </span>
              <span className="hidden h-3.5 w-px self-center bg-[rgba(255,255,255,0.16)] sm:block" />
              <span className="hidden text-[13px] tracking-[0.01em] text-fg-3 sm:block">
                {tAge('headline')}
              </span>
            </div>
          </div>
          {/* Below sm the header stacks and the pills take their own full width row:
              squeezed beside the lockup on one line, the lockup wrapped under the π
              and the 18+ pill ran off the right edge (corrective pass, Dec 19, 2026).
              From sm up the pills sit beside the lockup on one scrollable line instead
              of wrapping into stacked rows, which at phone widths ate ~60px of the
              entry column's height and squeezed the chat card under them. The line
              lays out from its start (no justify-end): with justify-end, an
              overflowing line clips its first pill past the scroll origin where no
              scroll can reach it. */}
          {/* The pills row wraps on phones (sweep fix D6, Dec 20, 2026): on one
              nowrap scrollable line the Demo auth chip started at 354px in a
              390px viewport and clipped 20px past the right edge. Wrapping keeps
              every pill fully on screen; from sm up the row is one line again. */}
          <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto sm:flex-nowrap sm:overflow-x-auto lg:flex-wrap lg:overflow-visible">
            <button
              type="button"
              onClick={requestPrecise}
              title={t('locationTitle')}
              className="flex min-h-[40px] shrink-0 items-center gap-[7px] whitespace-nowrap rounded-chip border border-line-2 bg-white/[0.04] px-3 py-1.5 text-[12px] font-medium text-fg-3 transition-colors hover:border-[rgba(0,214,143,0.45)] hover:text-fg"
            >
              <span className="text-green">
                <PinIcon size={12} />
              </span>
              <span>{label}</span>
              {!precise && <span className="text-green">· {t('usePrecise')}</span>}
            </button>
            <div className="glass flex shrink-0 items-center gap-2 whitespace-nowrap rounded-chip px-3 py-1.5 text-[12px] text-fg-3">
              <span className="text-green">
                <ShieldCheckIcon size={14} />
              </span>
              {/* Below lg the pill carries its short form: the full sentence made the
                  pill the widest item in the header and pushed it off the right edge
                  at phone widths. The full sentence returns at lg, where it fits. */}
              <span>
                <span className="font-semibold text-fg">18+</span>{' '}
                <span className="lg:hidden">{t('adultsOnlyShort')}</span>
                <span className="hidden lg:inline">{t('adultsOnlyFull')}</span>
              </span>
            </div>
            {demo && (
              <span
                title={t('demoAuthTitle')}
                className="rounded-chip border border-warning/40 bg-warning/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.1em] text-warning"
              >
                {t('demoAuth')}
              </span>
            )}
          </div>
        </header>

        <main className="flex min-h-0 flex-1 flex-col overflow-y-auto px-[clamp(16px,5vw,64px)] pb-8 pt-2 lg:overflow-visible">
          {/* No min-h-0 on this column: its minimum height is its content's, so when the
              entry column (spacer, headline, chat card at its floor) is taller than the
              main area, the column grows and main scrolls, instead of the squeeze
              cascading into the chat card and crushing its message list. */}
          <div className="flex flex-1 flex-col lg:my-auto lg:flex-none">
            {/* Fixed 48px, not a viewport fraction: at 22vh this spacer ate 150-190px of the
                column on phones and squeezed the chat card below its fixed rows' minimum
                height, so the card's overflow clipped the message input at its bottom edge. */}
            <div className="h-12 lg:hidden" />
            <div className="mb-5 flex animate-[piIn_.7s_ease-out_both] items-center gap-3 lg:mb-6">
              <span
                aria-hidden
                className="h-2.5 w-2.5 shrink-0 rounded-full bg-green shadow-[0_0_14px_rgba(0,229,160,0.8)]"
              />
              <p
                className="font-semibold tracking-[-0.02em] text-fg"
                style={{ fontSize: 'clamp(26px,4.6vw,42px)', lineHeight: 1.05 }}
              >
                {city ? t('taglineCity', { city }) : t('taglineYourCity')}
              </p>
            </div>
            <SignupChat gated={gated} signup={signup} authError={authError} nextPath={nextPath} />
          </div>
        </main>

        <footer className="flex shrink-0 flex-col gap-1 px-[clamp(20px,5vw,64px)] pb-[calc(8px+var(--safe-bottom))] pt-1 text-[11px] text-fg-3 lg:gap-3 lg:pb-[calc(24px+var(--safe-bottom))] lg:pt-2 lg:text-[12px]">
          {/* The link farm wraps on phones (corrective pass, Dec 19, 2026): the old
              single scrollable line cut the last visible link mid word at the right
              edge. Wrapped rows with a shorter link height keep the footer compact;
              the taller stacked footer the earlier design avoided came from the
              40px link rows plus the legal row, which stays desktop only. */}
          <nav className="flex flex-wrap items-center gap-x-3.5 gap-y-0.5 [&>*]:shrink-0 [&>*]:whitespace-nowrap [&>*]:min-h-[30px] lg:gap-x-4 lg:gap-y-1.5 lg:[&>*]:min-h-[40px]">
            {FOOTER.map(([l, h, external]) =>
              external ? (
                <a
                  key={h}
                  href={h}
                  target="_blank"
                  rel="noreferrer"
                  className="tap-link hover:text-green"
                >
                  {l}
                </a>
              ) : (
                <Link key={h} href={h} className="tap-link hover:text-green">
                  {l}
                </Link>
              ),
            )}
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noreferrer"
              className="tap-link text-fg-4 hover:text-fg-3"
            >
              © OpenStreetMap contributors
            </a>
            <span className="text-fg-4">Esri, HERE, Garmin</span>
          </nav>
          <div className="hidden items-center gap-2 text-fg-4 lg:flex">
            <span className="rounded-[6px] border border-line-2 px-1.5 py-0.5 text-[11px] font-semibold text-fg-2">
              18+
            </span>
            <span>{t('footerLegal')}</span>
          </div>
        </footer>
      </div>

      {intro && <Intro onDone={() => setIntro(false)} />}
    </div>
  );
}

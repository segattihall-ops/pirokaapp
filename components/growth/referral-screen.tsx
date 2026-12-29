'use client';

import { useEffect, useState } from 'react';
import { CheckIcon, CopyIcon, CrownIcon, PinIcon, ShareIcon } from '@/components/map/icons';
import { SkylineArt } from '@/components/map/skyline';
import { GIFT_CARD_MILESTONE, referralMessage } from '@/lib/referrals/message';
import { CityProgressShare, type CityProgressData } from './city-progress';
import { useTranslations } from 'next-intl';

type Invite = {
  code: string | null;
  url: string | null;
  joined: number;
  waitlistJoined: number;
  cityProgress: CityProgressData | null;
};

/**
 * The founding ladder, as defined in the product: referral counts unlock access and status
 * rewards. The founding promise is separate, the founding offer in the hero pill.
 */

/**
 * Dedicated Referrals screen (Mockup 3). Every dynamic value comes from /api/referrals/me,
 * the same source the ME card uses: the member's own code, invite URL and joined count.
 * The founding progress below is the member's own joined count against the real ladder's
 * final stage. The city block (CityProgressShare) shows the separate founding city goal:
 * the real ID verified count for the member's launch city against the 300 profiles a
 * city needs to open, counted server side from the live data model.
 */
export function ReferralScreen() {
  const t = useTranslations('referrals');
  const LADDER: { count: number; reward: string; icon: React.ReactNode }[] = [
    {
      count: 1,
      reward: t('rewardBehindScenes'),
      icon: (
        <>
          <circle cx="12" cy="12" r="2" />
          <path d="M7.5 7.5a6.4 6.4 0 0 0 0 9M16.5 7.5a6.4 6.4 0 0 1 0 9M4.6 4.6a10.5 10.5 0 0 0 0 14.8M19.4 4.6a10.5 10.5 0 0 1 0 14.8" />
        </>
      ),
    },
    {
      count: 3,
      reward: t('rewardEarlyBeta'),
      icon: (
        <>
          <path d="M9 3h6M10 3v5.5L4.8 18a2 2 0 0 0 1.8 3h10.8a2 2 0 0 0 1.8-3L14 8.5V3" />
          <path d="M7.5 14h9" />
        </>
      ),
    },
    {
      count: 5,
      reward: t('rewardFounderOnboarding'),
      icon: <path d="M13 2L4.5 13.5H11L9.5 22 19 10h-6.5L13 2z" />,
    },
    {
      count: 10,
      reward: t('rewardFoundingStatus'),
      icon: <path d="M2.5 18h19M3 18l-1-9 5.5 4L12 5l4.5 8L22 9l-1 9H3z" />,
    },
  ];

  const FOUNDING_MEMBER_COUNT = LADDER[LADDER.length - 1].count;
  const [data, setData] = useState<Invite | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [copied, setCopied] = useState<'code' | 'url' | 'message' | null>(null);

  useEffect(() => {
    fetch('/api/referrals/me', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setData(j))
      .catch(() => setData(null))
      .finally(() => setLoaded(true));
  }, []);

  const url = data?.url ?? null;
  const code = data?.code ?? null;
  const joined = data?.joined ?? 0;
  const waitlistJoined = data?.waitlistJoined ?? 0;
  const message = url ? referralMessage(url) : null;

  const copyText = async (text: string, which: 'code' | 'url' | 'message') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(which);
      setTimeout(() => setCopied(null), 2000);
    } catch {}
  };

  const share = () => {
    if (!url || !message) return;
    if (navigator.share) navigator.share({ title: 'πroka', text: message, url }).catch(() => {});
    else void copyText(message, 'message');
  };

  const nextStage = LADDER.find((stage) => joined < stage.count);
  const progressPct = Math.min(100, (joined / FOUNDING_MEMBER_COUNT) * 100);

  return (
    <div className="flex flex-col gap-5">
      {/* Hero */}
      <section
        aria-label={t('heroAria')}
        className="glass-hero relative mt-4 animate-in overflow-hidden rounded-hero p-6 sm:p-7"
        style={{
          background:
            'radial-gradient(120% 90% at 50% 112%, rgba(0,229,160,0.3), rgba(0,229,160,0.05) 55%, transparent 78%), linear-gradient(180deg, rgba(0,214,143,0.07), rgba(7,17,13,0.92) 62%), rgba(7,17,13,0.94)',
        }}
      >
        {/* The Dallas skyline band from the map, carried into this hero (Tati visual pass,
            Dec 19, 2026): the same original neon art, buildings only, no scene lettering,
            laid along the hero's base behind the content and faded at the top so it reads as
            atmosphere, never as a second focal point. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[104px] opacity-70"
          style={{
            maskImage: 'linear-gradient(180deg, transparent, black 45%)',
            WebkitMaskImage: 'linear-gradient(180deg, transparent, black 45%)',
          }}
        >
          <SkylineArt labelled={false} />
        </div>
        {/* Mockup 3's pin-grid field: a dot grid with breathing pins over the glow. Purely
            decorative — no city, count or people are implied by it. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage: 'radial-gradient(rgba(0,229,160,0.16) 1px, transparent 1.4px)',
            backgroundSize: '22px 22px',
            maskImage: 'linear-gradient(180deg, transparent 30%, black 78%, transparent)',
            WebkitMaskImage: 'linear-gradient(180deg, transparent 30%, black 78%, transparent)',
          }}
        />
        <span aria-hidden="true" className="animate-breathe pointer-events-none absolute bottom-10 right-[16%] text-green/70">
          <PinIcon size={22} />
        </span>
        <span
          aria-hidden="true"
          className="animate-breathe pointer-events-none absolute bottom-20 right-[38%] text-green/45"
          style={{ animationDelay: '1.1s' }}
        >
          <PinIcon size={16} />
        </span>
        <span
          aria-hidden="true"
          className="animate-breathe pointer-events-none absolute bottom-6 right-[58%] text-green/55"
          style={{ animationDelay: '2s' }}
        >
          <PinIcon size={18} />
        </span>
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
          <h1 className="text-h1">
            {t('heroLine1')}
            <span className="block text-green">{t('heroLine2')}</span>
          </h1>
          <span className="pill-glass px-3.5 py-1.5 text-[13px] font-bold text-green">
            <CrownIcon size={16} />
            {t('foundingPill')}
          </span>
          <p className="text-[14px] leading-[1.55] text-fg-2">
            {t('heroSub')}
          </p>
        </div>
      </section>

      {!loaded ? (
        <p className="text-[13px] text-fg-3">{t('loadingInvite')}</p>
      ) : !url ? (
        <p className="text-[13px] text-fg-3">{t('inviteUnavailable')}</p>
      ) : (
        <>
          {/* Founding progress, from the member's real joined count */}
          <section
            aria-label={t('progressAria')}
            className="glass flex animate-in flex-col gap-3 rounded-hero p-5 sm:p-6"
            style={{ animationDelay: '60ms' }}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[16px] font-bold">{t('progressTitle')}</p>
                <p className="mt-0.5 text-[13px] text-fg-3">
                  {t('friendsJoined', { count: joined })}
                </p>
              </div>
              <span className="shrink-0 rounded-chip bg-sel-fill px-2.5 py-1 text-[12px] font-bold text-green">
                {t('joinedBadge', { count: joined })}
              </span>
            </div>
            <div
              role="progressbar"
              aria-valuenow={joined}
              aria-valuemin={0}
              aria-valuemax={FOUNDING_MEMBER_COUNT}
              aria-label={t('progressAriaLabel', { joined, total: FOUNDING_MEMBER_COUNT })}
              className="h-2.5 overflow-hidden rounded-full bg-ink-750"
            >
              <div
                className="h-full rounded-full bg-green shadow-glow transition-all duration-700"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <p className="text-[13px] text-fg-2">
              {nextStage
                ? t('moreToUnlock', { remaining: nextStage.count - joined, reward: nextStage.reward.toLowerCase() })
                : t('unlockedStatus')}
            </p>
          </section>

          {/* City opening progress: the real verified count for the member's
              launch city against the 300 goal, with the share actions beside it */}
          <CityProgressShare progress={data?.cityProgress ?? null} url={url} delay={75} />

          {/* Founding list count toward the gift card milestone */}
          <section
            aria-label={t('giftAria')}
            className="glass flex animate-in flex-col gap-3 rounded-hero p-5 sm:p-6"
            style={{ animationDelay: '90ms' }}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[16px] font-bold">{t('giftTitle')}</p>
                <p className="mt-0.5 text-[13px] text-fg-3">
                  {t('giftSubtitle')}
                </p>
              </div>
              <span className="shrink-0 rounded-chip bg-sel-fill px-2.5 py-1 text-[12px] font-bold text-green">
                {t('giftBadge', { joined: waitlistJoined, total: GIFT_CARD_MILESTONE })}
              </span>
            </div>
            <div
              role="progressbar"
              aria-valuenow={waitlistJoined}
              aria-valuemin={0}
              aria-valuemax={GIFT_CARD_MILESTONE}
              aria-label={t('giftAriaLabel', { joined: waitlistJoined, total: GIFT_CARD_MILESTONE })}
              className="h-2.5 overflow-hidden rounded-full bg-ink-750"
            >
              <div
                className="h-full rounded-full bg-green shadow-glow transition-all duration-700"
                style={{ width: `${Math.min(100, (waitlistJoined / GIFT_CARD_MILESTONE) * 100)}%` }}
              />
            </div>
            <p className="text-[13px] text-fg-2">
              {waitlistJoined >= GIFT_CARD_MILESTONE
                ? t('giftReached')
                : t('giftReach', { total: GIFT_CARD_MILESTONE })}
            </p>
          </section>

          {/* Referral Rewards ladder */}
          <section aria-label={t('rewardsAria')} className="flex flex-col gap-3">
            <div>
              <h2 className="text-[20px] font-bold">{t('rewardsTitle')}</h2>
              <p className="mt-0.5 text-[13px] text-fg-3">{t('rewardsSub')}</p>
            </div>
            <ol className="relative flex flex-col gap-2.5">
              <span
                aria-hidden="true"
                className="absolute bottom-6 left-[13px] top-6 w-px bg-[rgba(0,214,143,0.3)]"
              />
              {LADDER.map((stage, i) => {
                const reached = joined >= stage.count;
                return (
                  <li
                    key={stage.count}
                    className={`glass relative flex animate-in items-center gap-3.5 rounded-card px-4 py-3.5 ${
                      reached ? 'shadow-glow' : ''
                    }`}
                    style={{ animationDelay: `${120 + i * 70}ms` }}
                  >
                    <span
                      aria-hidden="true"
                      className={`relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 ${
                        reached
                          ? 'border-transparent bg-green shadow-[0_0_16px_rgba(0,229,160,0.6)]'
                          : 'border-[rgba(0,214,143,0.55)] bg-ink-900'
                      }`}
                    >
                      {reached && (
                        <svg
                          width="14"
                          height="14"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="#07110D"
                          strokeWidth={3.2}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M20 6L9 17l-5-5" />
                        </svg>
                      )}
                    </span>
                    <span className="w-[104px] shrink-0 text-[14px] font-bold">
                      <span className="text-green">{stage.count}</span>{' '}
                      {stage.count === 1 ? t('referralOne') : t('referralsMany')}
                    </span>
                    <span aria-hidden="true" className="hidden h-8 w-px bg-line-2 sm:block" />
                    <svg
                      aria-hidden="true"
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="#00D68F"
                      strokeWidth={1.8}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="shrink-0"
                    >
                      {stage.icon}
                    </svg>
                    <span className="min-w-0 flex-1 text-[14px] font-medium leading-[1.4] text-fg">
                      {stage.reward}
                    </span>
                    <span
                      className={`shrink-0 text-[11px] font-bold uppercase tracking-[0.08em] ${
                        reached ? 'text-green' : 'text-fg-4'
                      }`}
                    >
                      {reached ? t('unlocked') : t('locked')}
                    </span>
                  </li>
                );
              })}
            </ol>
          </section>

          {/* Referral code card */}
          {code && (
            <section
              aria-label={t('codeAria')}
              className="glass-hero flex animate-in flex-col gap-2 rounded-hero p-5 sm:p-6"
              style={{ animationDelay: '180ms' }}
            >
              <p className="text-[12px] font-semibold uppercase tracking-[0.1em] text-fg-3">{t('codeLabel')}</p>
              <div className="flex items-center justify-between gap-3">
                <span className="min-w-0 truncate text-[28px] font-bold tracking-[0.08em] text-fg">{code}</span>
                <button
                  type="button"
                  onClick={() => copyText(code, 'code')}
                  aria-label={t('copyCodeAria')}
                  className="tap flex shrink-0 items-center gap-2 rounded-btn border border-[rgba(0,214,143,0.4)] bg-white/5 px-3.5 text-[13px] font-semibold text-green shadow-[inset_0_1px_0_rgba(255,255,255,0.15),0_0_14px_rgba(0,229,160,0.10)] backdrop-blur-md transition-all hover:border-green active:scale-95"
                >
                  {copied === 'code' ? <CheckIcon size={16} /> : <CopyIcon size={16} />}
                  {copied === 'code' ? t('copied') : t('copy')}
                </button>
              </div>
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-[12px] text-fg-4">{url}</span>
                <button
                  type="button"
                  onClick={() => copyText(url, 'url')}
                  className="shrink-0 text-[12px] font-semibold text-green"
                >
                  {copied === 'url' ? t('copied') : t('copyLink')}
                </button>
              </div>
            </section>
          )}

          {/* Ready made invite message */}
          {message && (
            <section
              aria-label={t('messageAria')}
              className="glass flex animate-in flex-col gap-3 rounded-hero p-5 sm:p-6"
              style={{ animationDelay: '210ms' }}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[16px] font-bold">{t('messageTitle')}</p>
                  <p className="mt-0.5 text-[13px] text-fg-3">
                    {t('messageSub')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => copyText(message, 'message')}
                  aria-label={t('copyMessageAria')}
                  className="tap flex shrink-0 items-center gap-2 rounded-btn border border-[rgba(0,214,143,0.4)] bg-white/5 px-3.5 py-2 text-[13px] font-semibold text-green shadow-[inset_0_1px_0_rgba(255,255,255,0.15),0_0_14px_rgba(0,229,160,0.10)] backdrop-blur-md transition-all hover:border-green active:scale-95"
                >
                  {copied === 'message' ? <CheckIcon size={16} /> : <CopyIcon size={16} />}
                  {copied === 'message' ? t('copied') : t('copyMessage')}
                </button>
              </div>
              <p className="rounded-card bg-ink-750/60 p-4 text-[14px] leading-[1.6] text-fg-2">{message}</p>
            </section>
          )}

          {/* Actions */}
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={share}
              className="btn-primary-glow tap inline-flex h-14 w-full items-center justify-center gap-2.5 rounded-full px-6 text-[16px] font-bold text-ink-950 transition-all active:scale-[0.99]"
            >
              <ShareIcon size={20} />
              {t('shareInvite')}
            </button>
            <a
              href="https://pirokaapp.com"
              className="tap-link text-[14px] font-medium text-fg-2 underline underline-offset-4 hover:text-fg"
            >
              {t('viewWaitlist')}
            </a>
          </div>
        </>
      )}
    </div>
  );
}

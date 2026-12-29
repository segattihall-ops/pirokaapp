'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { ChatIcon, CheckIcon, CopyIcon, ShareIcon } from '@/components/map/icons';
import { cityShareMessage } from '@/lib/referrals/message';

export type CityProgressData = {
  slug: string;
  name: string;
  verified: number;
  goal: number;
  remaining: number;
};

const SHARE_BTN =
  'tap flex h-10 flex-1 items-center justify-center gap-1.5 rounded-btn border border-[rgba(0,214,143,0.4)] bg-white/5 px-2 text-[13px] font-semibold text-green shadow-[inset_0_1px_0_rgba(255,255,255,0.15),0_0_14px_rgba(0,229,160,0.10)] backdrop-blur-md transition-all hover:border-green active:scale-95';

/**
 * City opening progress with the member's share actions beside it. The count is
 * the real number of ID verified profiles in the member's launch city, served by
 * /api/referrals/me from the live data model; the goal is the founding rule, a
 * city opens at 300 verified profiles. Display only: nothing here grants credit,
 * which stays with the existing referral attribution and its email verification
 * and anti fraud rules.
 */
export function CityProgressShare({
  progress,
  url,
  delay = 0,
}: {
  progress: CityProgressData | null;
  url: string | null;
  delay?: number;
}) {
  const t = useTranslations('referrals');
  const [copied, setCopied] = useState(false);

  if (!progress || !url) return null;
  const { name, verified, goal, remaining } = progress;
  const pct = Math.min(100, (verified / goal) * 100);
  const message = cityShareMessage(url, name);
  const encoded = encodeURIComponent(message);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  return (
    <section
      aria-label={t('cityProgressAria')}
      className="glass flex animate-in flex-col gap-3 rounded-hero p-5 sm:p-6"
      style={{ animationDelay: `${delay}ms` }}
    >
      <div>
        <p className="text-[16px] font-bold leading-[1.35]">
          {remaining > 0 ? t('cityRemaining', { remaining, city: name }) : t('cityOpened', { city: name })}
        </p>
        <p className="mt-0.5 text-[13px] text-fg-3">{t('cityCount', { verified, goal })}</p>
      </div>
      <div
        role="progressbar"
        aria-valuenow={verified}
        aria-valuemin={0}
        aria-valuemax={goal}
        aria-label={t('cityProgressAriaLabel', { verified, goal, city: name })}
        className="h-2.5 overflow-hidden rounded-full bg-ink-750"
      >
        <div
          className="h-full rounded-full bg-green shadow-glow transition-all duration-700"
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="text-[12px] font-semibold uppercase tracking-[0.1em] text-fg-3">{t('cityShareLabel')}</p>
      <div className="flex items-center gap-2">
        <button type="button" onClick={copy} className={SHARE_BTN}>
          {copied ? <CheckIcon size={15} /> : <CopyIcon size={15} />}
          {copied ? t('copied') : t('copyLink')}
        </button>
        <a
          href={`https://wa.me/?text=${encoded}`}
          target="_blank"
          rel="noreferrer"
          className={SHARE_BTN}
        >
          <ChatIcon size={15} />
          {t('shareWhatsApp')}
        </a>
        <a
          href={`https://twitter.com/intent/tweet?text=${encoded}`}
          target="_blank"
          rel="noreferrer"
          className={SHARE_BTN}
        >
          <ShareIcon size={15} />
          {t('shareX')}
        </a>
      </div>
    </section>
  );
}

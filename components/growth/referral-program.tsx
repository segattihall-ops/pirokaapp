'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { CityProgressShare, type CityProgressData } from './city-progress';

type Invite = { code: string | null; url: string | null; joined: number; cityProgress: CityProgressData | null };

/**
 * ME → Invite friends teaser (FEATURES §9). Compact card linking to the dedicated Referrals
 * screen at /app/referrals. Shows the member's own referral code and how many friends have
 * joined through it, both from /api/referrals/me. The founding offer, 2 months free,
 * is separate from the referral ladder: 1, 3, 5 and 10 referrals unlock access and status
 * rewards, shown in full on the Referrals screen. Below the card sits the city opening
 * block (CityProgressShare): the member's launch city progress toward 300 verified
 * profiles, with the copy, WhatsApp and X share actions for their own link.
 */
export function ReferralProgram() {
  const t = useTranslations('me');
  const [data, setData] = useState<Invite | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch('/api/referrals/me', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setData(j))
      .catch(() => setData(null));
  }, []);

  if (!data || !data.url) return null;
  const url = data.url;
  const code = data.code;
  const shown = code ?? url;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shown);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  return (
    <>
    <div className="glass flex flex-col gap-3 rounded-card px-4 py-3.5">
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-fg-3">{t('referralHeading')}</p>
        {data.joined > 0 && (
          <span className="rounded-chip bg-sel-fill px-2 py-0.5 text-[11px] font-semibold text-green">
            {t('referralJoined', { count: data.joined })}
          </span>
        )}
      </div>

      <p className="text-[13px] leading-[1.5] text-fg-4">
        {t('referralBody')}
      </p>

      <div className="glass flex items-center gap-2 rounded-input px-3 py-2">
        <span className="min-w-0 flex-1 truncate text-[13px] text-fg-2">{shown}</span>
        <button type="button" onClick={copy} className="shrink-0 text-[12px] font-semibold text-green">
          {copied ? t('referralCopied') : t('referralCopy')}
        </button>
      </div>

      <Link
        href="/app/referrals"
        className="btn-primary-glow tap inline-flex h-11 items-center justify-center rounded-full px-5 text-[14px] font-bold text-ink-950"
      >
        {t('referralSeeRewards')}
      </Link>
    </div>

    <CityProgressShare progress={data.cityProgress} url={url} />
    </>
  );
}

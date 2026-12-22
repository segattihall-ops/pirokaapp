'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { getPosition } from '@/lib/geo/client';
import { FALLBACK_CITY, nearestLaunchCity, type LaunchCity } from '@/lib/geo/cities';
import { useTranslations } from 'next-intl';

/**
 * The pinned open chat entry at the top of the Chats tab (owner ruling,
 * Dec 19, 2026): one open room per launch city, named for the city the viewer
 * is in. Everyone who passed the consent card can read along, registered
 * members can post, and the card says exactly that before anyone taps in.
 */
export function OpenChatEntryCard() {
  const t = useTranslations('chats');
  const [city, setCity] = useState<LaunchCity>(FALLBACK_CITY);

  useEffect(() => {
    let cancelled = false;
    getPosition({ ask: false })
      .then((p) => {
        if (!cancelled) setCity(nearestLaunchCity(p.lat, p.lon));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Link
      href="/app/open-chat"
      className="glass tap flex items-center gap-3 rounded-card px-4 py-3.5"
      aria-label={t('openEntry.ariaLabel', { city: city.name })}
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[rgba(0,214,143,0.45)] bg-ink-800 text-[17px] font-bold text-green shadow-[0_0_10px_rgba(0,229,160,0.22)]">
        π
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-[15px] font-semibold text-fg">{t('openEntry.title', { city: city.name })}</span>
          <span className="pill-glass px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-green">
            {t('openEntry.openToRead')}
          </span>
        </span>
        <span className="mt-0.5 block text-[12.5px] leading-snug text-fg-2">
          {t('openEntry.body', { city: city.name })}
        </span>
      </span>
      <span aria-hidden className="shrink-0 text-[18px] leading-none text-fg-3">
        ›
      </span>
    </Link>
  );
}

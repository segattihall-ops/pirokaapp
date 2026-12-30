'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { AgeCheck } from '@/components/age/age-check';

type State = { idVerified: boolean; configured: boolean };

/**
 * ME → ID verification (077, Dec 30, 2026). Since the 18+ gate became the member's own
 * confirmation at signup, the provider ID check (Didit) lives here as what it is: an
 * optional unlock for explicit photos, the health card, the verified badge and the
 * verified-humans filter. It is never required to use the app. Renders nothing until
 * the status read lands, and nothing at all when no provider is configured, so it
 * never shows a dead control (the PhotoVerify pattern).
 */
export function IdVerify() {
  const t = useTranslations('settings');
  const [state, setState] = useState<State | null>(null);

  useEffect(() => {
    let alive = true;
    fetch('/api/age/status', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { idVerified?: boolean; configured?: boolean } | null) => {
        if (alive && j) setState({ idVerified: j.idVerified === true, configured: j.configured === true });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  if (!state || !state.configured) return null;

  return (
    <div className="glass flex flex-col gap-2 rounded-card px-4 py-3">
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-fg-3">{t('idHeading')}</p>
        {state.idVerified && (
          <span className="rounded-chip bg-sel-fill px-2 py-0.5 text-[11px] font-semibold text-green">
            {t('verifiedBadge')}
          </span>
        )}
      </div>

      <p className="text-[13px] leading-[1.5] text-fg-2">
        {state.idVerified ? t('idVerifiedBody') : t('idBody')}
      </p>

      {!state.idVerified && (
        <AgeCheck
          onVerified={() => {
            setState((s) => (s ? { ...s, idVerified: true } : s));
          }}
        />
      )}
    </div>
  );
}

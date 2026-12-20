'use client';

import { useTranslations } from 'next-intl';

// Durations state what the moderation backend enforces (app/api/admin/mod-action: limit = 7 days, suspend = 30 days).

/**
 * Account standing (Piroka_Help → Account standing). Until the standing/appeals backend lands this shows the
 * truthful default — good standing, no cases — rather than the prototype's sample warning.
 */
export function AccountStanding() {
  const t = useTranslations('help');
  const LADDER = [
    { n: t('standing.stepLabel', { n: 1 }), t: t('standing.warningTitle'), d: t('standing.warningBody') },
    { n: t('standing.stepLabel', { n: 2 }), t: t('standing.limitedTitle'), d: t('standing.limitedBody') },
    { n: t('standing.stepLabel', { n: 3 }), t: t('standing.suspendedTitle'), d: t('standing.suspendedBody') },
    { n: t('standing.stepLabel', { n: 4 }), t: t('standing.removedTitle'), d: t('standing.removedBody') },
  ];
  return (
    <>
      <h1 className="text-h1">{t('standing.heading')}</h1>
      <div className="flex items-center gap-3.5 rounded-card border border-sel-border bg-sel-fill p-[18px]">
        <span className="h-3 w-3 shrink-0 rounded-chip bg-green" />
        <span className="flex flex-col gap-[3px]">
          <span className="text-[16px] font-semibold">{t('standing.goodStanding')}</span>
          <span className="text-[13px] text-fg-2">{t('standing.noRestrictions')}</span>
        </span>
      </div>
      <div className="flex flex-col gap-2.5">
        <span className="text-[13px] font-semibold text-fg-3">{t('standing.howModeration')}</span>
        <div className="grid gap-2 [grid-template-columns:repeat(auto-fit,minmax(150px,1fr))]">
          {LADDER.map((l) => (
            <div key={l.n} className="flex flex-col gap-1 rounded-btn border border-line-1 bg-ink-850 p-3.5">
              <span className="text-[11px] font-bold text-green">{l.n}</span>
              <span className="text-[14px] font-semibold">{l.t}</span>
              <span className="text-[12px] leading-[1.45] text-fg-3">{l.d}</span>
            </div>
          ))}
        </div>
      </div>
      <p className="text-[13px] text-fg-3">{t('standing.appealNote')}</p>
    </>
  );
}

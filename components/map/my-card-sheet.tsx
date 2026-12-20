'use client';

import Link from 'next/link';
import { intentMeta } from '@/lib/geo/client';
import { fmtDur } from '@/lib/intent';
import { Sheet } from './status-sheet';
import { useTranslations } from 'next-intl';
import type { MyStatus } from './status-sheet';
import { FlameIcon, LockIcon } from './icons';

/** Tapping your own pin opens this card — intent, time left, and the shortcuts the prototype lists. */
export function MyCardSheet({
  handle,
  photo,
  status,
  now,
  onEditIntent,
  onClose,
  desperate,
  onDesperate,
  heat,
  onHeat,
}: {
  handle: string | null;
  photo: string | null;
  status: MyStatus;
  now: number;
  onEditIntent: () => void;
  onClose: () => void;
  /** Desperate alert control, moved off the map's resting screen into this card (round 3). */
  desperate?: { active: boolean; leftMin: number; premium: boolean } | null;
  onDesperate?: () => void;
  /** Heat alert control (Dec 19, 2026): fires from here, shows its remaining
   *  time while live and the honest reopening time while the limits hold. */
  heat?: {
    active: boolean;
    leftMin: number;
    nextLabel: string | null;
    blockedBy: 'cooldown' | 'cap' | null;
    registered: boolean;
  } | null;
  onHeat?: () => void;
}) {
  const t = useTranslations('sheet');
  const meta = intentMeta(status?.intent);
  const left = status ? fmtDur((new Date(status.ends_at).getTime() - now) / 60_000) : '';
  return (
    <Sheet title={t('myCard.title')} onClose={onClose}>
      <div className="flex items-center gap-3">
        <span
          className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-green bg-ink-800 bg-cover bg-center text-[22px] font-bold"
          style={photo ? { backgroundImage: `url('${photo}')` } : undefined}
        >
          {photo ? '' : 'π'}
        </span>
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="truncate text-[18px] font-semibold">{handle ? `@${handle}` : t('profile.anonymous')}</span>
          <span className="text-[12px] font-semibold text-green">
            {meta ? t('myCard.statusLeft', { label: meta.label, left }) : t('myCard.you')}
          </span>
        </span>
      </div>
      {onDesperate && (
        <button
          type="button"
          onClick={onDesperate}
          className={`tap flex h-11 w-full items-center justify-center gap-2 rounded-btn border text-[13px] font-bold ${
            desperate?.active
              ? 'border-danger bg-[rgba(239,68,68,0.16)] text-fg'
              : 'border-line-2 bg-ink-850 text-fg-2 hover:border-line-3'
          }`}
        >
          <span className="text-[#ef4444]">
            <FlameIcon size={16} />
          </span>
          {desperate?.active
            ? t('myCard.desperateActive', { min: desperate.leftMin })
            : t('myCard.desperateSend')}
          {!desperate?.premium && !desperate?.active && (
            <span className="text-fg-4">
              <LockIcon size={13} />
            </span>
          )}
        </button>
      )}
      {onHeat &&
        heat &&
        (heat.active ? (
          <button
            type="button"
            onClick={onHeat}
            className="tap flex h-11 w-full items-center justify-center gap-2 rounded-btn border border-danger bg-[rgba(239,68,68,0.16)] text-[13px] font-bold text-fg"
          >
            <span className="text-[#ef4444]">
              <FlameIcon size={16} />
            </span>
            {t('myCard.heatActive', { min: heat.leftMin })}
          </button>
        ) : heat.blockedBy ? (
          <div className="flex h-11 w-full items-center justify-center gap-2 rounded-btn border border-line-2 bg-ink-850 text-[13px] font-semibold text-fg-3">
            <span className="text-[#ef4444]">
              <FlameIcon size={16} />
            </span>
            {heat.blockedBy === 'cap'
              ? t('myCard.heatCap', { time: heat.nextLabel ?? '' })
              : t('myCard.heatNext', { time: heat.nextLabel ?? '' })}
          </div>
        ) : (
          <button
            type="button"
            onClick={onHeat}
            className="tap flex h-11 w-full items-center justify-center gap-2 rounded-btn border border-line-2 bg-ink-850 text-[13px] font-bold text-fg-2 hover:border-line-3"
          >
            <span className="text-[#ef4444]">
              <FlameIcon size={16} />
            </span>
            {t('myCard.heatSend')}
            {!heat.registered && (
              <span className="text-fg-4">
                <LockIcon size={13} />
              </span>
            )}
          </button>
        ))}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onEditIntent}
          className="btn-primary-glow tap inline-flex h-11 items-center justify-center rounded-btn px-4.5 text-[14px] font-semibold text-ink-950"
        >
          {status ? t('myCard.editIntent') : t('myCard.setIntent')}
        </button>
        <Link href="/app/me/edit" className="btn-secondary h-11">
          {t('myCard.editProfile')}
        </Link>
        <Link href="/help/safety" className="btn-secondary h-11">
          {t('myCard.safetyCenter')}
        </Link>
        <Link href="/app/me#billing" className="btn-secondary h-11">
          {t('myCard.planBilling')}
        </Link>
      </div>
      <Link href="/app/me" className="tap-link text-center text-[13px] font-medium text-green">
        {t('myCard.allSettings')}
      </Link>
    </Sheet>
  );
}

'use client';

import { POSITION_MARKS, canonicalPositionMark, positionEmoji } from '@/lib/design/icon-paths';
import { useTranslations } from 'next-intl';

interface PositionSelectorProps {
  selected?: string | null;
  onSelect?: (position: string | null) => void;
}

/** The same seven semantic glyphs from App v2, each with its emoji alongside the word. */
export function PositionSelector({ selected, onSelect }: PositionSelectorProps) {
  const t = useTranslations('edit');
  const current = selected ? canonicalPositionMark(selected) : null;

  return (
    <div className="glass flex flex-col gap-3 rounded-card p-4">
      <h3 className="text-[14px] font-semibold text-fg">{t('positionHeading')}</h3>
      <div className="grid grid-cols-2 gap-2">
        {POSITION_MARKS.map((position) => (
          <button
            key={position.id}
            type="button"
            aria-pressed={current === position.id}
            onClick={() => onSelect?.(current === position.id ? null : position.id)}
            className={`flex min-h-11 items-center justify-center gap-2 rounded-btn border p-3 text-center text-[12px] font-semibold transition-all ${
              current === position.id
                ? 'border-transparent bg-green text-ink-950 shadow-[0_0_18px_rgba(0,229,160,0.45)]'
                : 'border-[rgba(255,255,255,0.13)] bg-[linear-gradient(160deg,rgba(255,255,255,0.1),rgba(255,255,255,0.025)_55%)] text-fg-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] backdrop-blur-md hover:border-[rgba(0,214,143,0.42)]'
            }`}
          >
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <path d={position.path} />
            </svg>
            <span>
              {positionEmoji(position.id) ? `${positionEmoji(position.id)} ` : ''}
              {position.label}
            </span>
          </button>
        ))}
        <button
          type="button"
          aria-pressed={!current}
          onClick={() => onSelect?.(null)}
          className={`min-h-11 rounded-btn border p-3 text-[12px] font-semibold transition-all ${
            !current
              ? 'border-transparent bg-green text-ink-950 shadow-[0_0_18px_rgba(0,229,160,0.45)]'
              : 'border-[rgba(255,255,255,0.13)] bg-[linear-gradient(160deg,rgba(255,255,255,0.1),rgba(255,255,255,0.025)_55%)] text-fg-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] backdrop-blur-md hover:border-[rgba(0,214,143,0.42)]'
          }`}
        >
          {t('positionPreferNotToSay')}
        </button>
      </div>
    </div>
  );
}

'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';

type Trait = { key: string; label: string; weight: number; flag: 'like' | 'avoid' | null };

/** ★ Your type: what πroka learned from your taps, with ✓ like / ✕ not for me per trait. Part of πroka Paid. */
export function YourType() {
  const tMe = useTranslations('me');
  const [state, setState] = useState<{ locked: boolean; traits: Trait[] } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    fetch('/api/taste', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j && setState(j))
      .catch(() => null);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const setFlag = async (t: Trait, flag: 'like' | 'avoid') => {
    setBusy(true);
    const next = t.flag === flag ? null : flag;
    if (next) {
      await fetch('/api/taste', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trait: t.key, flag: next }),
      });
    } else {
      await fetch(`/api/taste?trait=${encodeURIComponent(t.key)}`, { method: 'DELETE' });
    }
    setBusy(false);
    load();
  };

  const reset = async () => {
    if (!confirm(tMe('yourTypeResetConfirm'))) return;
    setBusy(true);
    await fetch('/api/taste', { method: 'DELETE' });
    setBusy(false);
    load();
  };

  return (
    <section aria-label={tMe('yourTypeHeading')} className="glass flex flex-col gap-3 rounded-card px-4 py-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[14px] font-semibold">★ {tMe('yourTypeHeading')}</p>
          <p className="text-[12px] text-fg-3">{tMe('yourTypeHint')}</p>
        </div>
        {state && !state.locked && state.traits.length > 0 && (
          <button type="button" onClick={reset} disabled={busy} className="btn-ghost h-10 shrink-0 text-[12px]">
            {tMe('yourTypeReset')}
          </button>
        )}
      </div>

      {!state ? (
        <p className="text-[13px] text-fg-3">{tMe('loading')}</p>
      ) : state.locked ? (
        <p className="text-[13px] text-fg-3">
          {tMe('yourTypeLocked')}{' '}
          <a href="/app/me/plan" className="font-semibold text-green">
            {tMe('yourTypeSeePaid')}
          </a>
        </p>
      ) : state.traits.length === 0 ? (
        <p className="text-[13px] text-fg-3">{tMe('yourTypeEmpty')}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {state.traits.map((t) => (
            <li key={t.key} className="flex items-center justify-between gap-2">
              <span className="min-w-0 truncate text-[13px]">{t.label}</span>
              <span className="flex shrink-0 gap-1.5">
                <button
                  type="button"
                  aria-pressed={t.flag === 'like'}
                  onClick={() => setFlag(t, 'like')}
                  disabled={busy}
                  className={`chip h-10 ${t.flag === 'like' ? 'chip-selected' : ''}`}
                >
                  ✓ {tMe('yourTypeLike')}
                </button>
                <button
                  type="button"
                  aria-pressed={t.flag === 'avoid'}
                  onClick={() => setFlag(t, 'avoid')}
                  disabled={busy}
                  className={`chip h-10 ${t.flag === 'avoid' ? 'chip-selected' : ''}`}
                >
                  ✕ {tMe('yourTypeAvoid')}
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

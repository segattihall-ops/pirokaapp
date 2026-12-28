'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';

/**
 * The "Pra você" suggestions switch and clear control (spec section 7,
 * Dec 28, 2026). Off stops the learning as well as the showing, and the
 * profile list returns to the default order. Clear wipes what πroka
 * learned on the spot. Both call the member's own suggestions route;
 * nothing here reads another member's data.
 */
export function SuggestionsPref() {
  const t = useTranslations('settings');
  const [on, setOn] = useState<boolean | null>(null);
  const [hasTaste, setHasTaste] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    fetch('/api/me/suggestions', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        setOn(j ? j.enabled !== false : true);
        setHasTaste(Boolean(j?.hasTaste));
      })
      .catch(() => setOn(true));
  }, []);

  const toggle = async () => {
    if (on === null || saving) return;
    const next = !on;
    setOn(next);
    setSaving(true);
    setNotice('');
    const r = await fetch('/api/me/suggestions', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: next }),
    }).catch(() => null);
    if (!r?.ok) setOn(!next);
    setSaving(false);
  };

  const clear = async () => {
    if (saving) return;
    if (!confirm(t('suggestionsClearConfirm'))) return;
    setSaving(true);
    const r = await fetch('/api/me/suggestions', { method: 'DELETE' }).catch(() => null);
    setSaving(false);
    if (r?.ok) {
      setHasTaste(false);
      setOn(true);
      setNotice(t('suggestionsCleared'));
    }
  };

  return (
    <div className="glass flex flex-col gap-3 rounded-card px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 pr-3">
          <p className="text-[14px] font-medium">{t('suggestions')}</p>
          <p className="text-[12px] leading-snug text-fg-3">{t('suggestionsHint')}</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on === true}
          aria-label={t('suggestions')}
          disabled={on === null || saving}
          onClick={toggle}
          className={`tap-hit relative h-7 w-12 shrink-0 rounded-chip border transition-colors disabled:opacity-40 ${
            on
              ? 'border-sel-border bg-green shadow-[0_0_16px_rgba(0,229,160,0.45)]'
              : 'border-[rgba(255,255,255,0.18)] bg-[rgba(255,255,255,0.08)] shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
          }`}
        >
          <span
            className={`absolute left-0.5 top-0.5 h-[22px] w-[22px] rounded-full bg-white transition-transform ${
              on ? 'translate-x-[22px]' : 'translate-x-0'
            }`}
          />
        </button>
      </div>
      {hasTaste && (
        <button
          type="button"
          onClick={clear}
          disabled={saving}
          className="btn-ghost h-10 self-start text-[12px] disabled:opacity-40"
        >
          {t('suggestionsClear')}
        </button>
      )}
      {notice && <p className="text-[12px] text-fg-3">{notice}</p>}
    </div>
  );
}

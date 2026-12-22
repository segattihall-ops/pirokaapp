'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';

const ROW_KEYS = ['messages', 'match', 'arrival', 'status', 'safety'] as const;

export function NotifPrefs() {
  const t = useTranslations('settings');
  const [prefs, setPrefs] = useState<Record<string, boolean> | null>(null);
  const [saving, setSaving] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/me/prefs', { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => setPrefs(j.notif_prefs ?? {}))
      .catch(() => setPrefs({}));
  }, []);

  const toggle = async (key: string) => {
    if (!prefs) return;
    const next = !prefs[key];
    setSaving(key);
    setPrefs({ ...prefs, [key]: next });
    const r = await fetch('/api/me/prefs', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ [key]: next }),
    });
    if (!r.ok) setPrefs({ ...prefs, [key]: !next });
    setSaving(null);
  };

  return (
    <div className="glass flex flex-col rounded-card px-4 py-2">
      <p className="py-2 text-[11px] font-bold uppercase tracking-[0.12em] text-fg-3">{t('notifHeading')}</p>
      {ROW_KEYS.map((key) => {
        const row = { key, label: t(`notif.${key}Label`), hint: t(`notif.${key}Hint`) };
        const on = prefs?.[row.key] !== false;
        return (
          <div key={row.key} className="flex items-center justify-between border-t border-line-1 py-3">
            <div>
              <p className="text-[14px] font-medium">{row.label}</p>
              <p className="text-[12px] text-fg-3">{row.hint}</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={on}
              aria-label={row.label}
              disabled={!prefs || saving === row.key}
              onClick={() => toggle(row.key)}
              className={`tap-hit h-7 w-12 shrink-0 rounded-chip border transition-colors disabled:opacity-40 ${
                on ? 'border-sel-border bg-green shadow-[0_0_16px_rgba(0,229,160,0.45)]' : 'border-[rgba(255,255,255,0.18)] bg-[rgba(255,255,255,0.08)] shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
              }`}
            >
              <span
                className={`absolute left-0.5 top-0.5 h-[22px] w-[22px] rounded-full bg-white transition-transform ${
                  on ? 'translate-x-[22px]' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        );
      })}
    </div>
  );
}

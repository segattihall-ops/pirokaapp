'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';

/**
 * The heat alert screen pulse switch (Dec 19, 2026). The pulse itself is a
 * soft red glow at the edge of the map when a new heat alert starts near
 * you; this switch is its off control, stored with the notification
 * preferences so it follows the member, not the device.
 */
export function HeatPulsePref() {
  const t = useTranslations('settings');
  const [on, setOn] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch('/api/me/prefs', { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => setOn(j.notif_prefs?.heat_pulse !== false))
      .catch(() => setOn(true));
  }, []);

  const toggle = async () => {
    if (on === null || saving) return;
    const next = !on;
    setOn(next);
    setSaving(true);
    const r = await fetch('/api/me/prefs', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ heat_pulse: next }),
    }).catch(() => null);
    if (!r?.ok) setOn(!next);
    setSaving(false);
  };

  return (
    <div className="glass flex items-center justify-between rounded-card px-4 py-3">
      <div className="min-w-0 pr-3">
        <p className="text-[14px] font-medium">{t('heatPulse')}</p>
        <p className="text-[12px] leading-snug text-fg-3">
          {t('heatPulseHint')}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on === true}
        aria-label={t('heatPulse')}
        disabled={on === null || saving}
        onClick={toggle}
        className={`tap-hit relative h-7 w-12 shrink-0 rounded-chip border transition-colors disabled:opacity-40 ${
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
}

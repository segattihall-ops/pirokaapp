'use client';

import { useEffect, useState } from 'react';
import { currentPushSubscription, pushSupported, subscribeToPush, unsubscribeFromPush } from '@/lib/push/client';
import { useTranslations } from 'next-intl';

export function PushToggle() {
  const t = useTranslations('settings');
  const [supported, setSupported] = useState<boolean | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    const ok = pushSupported();
    setSupported(ok);
    if (!ok) return;
    setDenied(Notification.permission === 'denied');
    currentPushSubscription()
      .then((s) => setEnabled(Boolean(s)))
      .catch(() => {});
  }, []);

  const toggle = async () => {
    setBusy(true);
    try {
      if (enabled) {
        await unsubscribeFromPush();
        setEnabled(false);
      } else {
        const ok = await subscribeToPush();
        setEnabled(ok);
        setDenied(Notification.permission === 'denied');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="glass flex items-center justify-between rounded-card px-4 py-3.5">
      <div>
        <p className="text-[14px] font-medium">{t('pushHeading')}</p>
        <p className="text-[12px] text-fg-3">
          {supported === false
            ? t('pushUnavailable')
            : denied
              ? t('pushBlocked')
              : enabled
                ? t('pushOn')
                : t('pushHint')}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        aria-label={t('pushHeading')}
        disabled={!supported || denied || busy}
        onClick={toggle}
        className={`tap-hit h-7 w-12 shrink-0 rounded-chip border transition-colors disabled:opacity-40 ${
          enabled ? 'border-sel-border bg-green shadow-[0_0_16px_rgba(1,251,157,0.45)]' : 'border-[rgba(255,255,255,0.18)] bg-[rgba(255,255,255,0.08)] shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
        }`}
      >
        <span
          className={`absolute left-0.5 top-0.5 h-[22px] w-[22px] rounded-full bg-white transition-transform ${
            enabled ? 'translate-x-[22px]' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );
}

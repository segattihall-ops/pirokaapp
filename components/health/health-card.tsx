'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

interface HealthStatus {
  lastTested?: Date;
  status: 'negative' | 'positive' | 'undetectable' | 'unknown';
  nextTest?: Date;
}

interface HealthCardProps {
  status?: HealthStatus;
  onUpdate?: (status: HealthStatus) => void;
}

/**
 * Sexual health status card (display only: status in through props, no storage)
 * Visible only to trusted contacts or explicit sharers
 * Testing site directory integration
 */
export function HealthCard({ status, onUpdate }: HealthCardProps) {
  const t = useTranslations('health');
  const [isEditing, setIsEditing] = useState(false);
  const [testDate, setTestDate] = useState(status?.lastTested?.toISOString().split('T')[0] || '');

  const handleUpdate = async () => {
    if (!testDate) return;

    const newStatus: HealthStatus = {
      lastTested: new Date(testDate),
      status: 'undetectable',
      nextTest: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
    };

    onUpdate?.(newStatus);
    setIsEditing(false);
  };

  if (isEditing) {
    return (
      <div className="glass flex flex-col gap-4 rounded-hero p-4">
        <h3 className="text-[14px] font-bold text-white">{t('statusCard.updateHeading')}</h3>

        <div>
          <label className="text-[12px] font-semibold text-fg-2">{t('statusCard.lastTestDate')}</label>
          <input
            type="date"
            value={testDate}
            onChange={e => setTestDate(e.target.value)}
            className="w-full mt-1 p-2 rounded border border-line-2 bg-white/5 text-white text-[12px]"
          />
        </div>

        <div className="text-[12px] text-fg-3">
          <p>{t('statusCard.undetectableNote')}</p>
          <p>{t('statusCard.trustedNote')}</p>
          <p>{t('statusCard.encryptedNote')}</p>
        </div>

        <div className="flex gap-2">
          <button
            onClick={handleUpdate}
            disabled={!testDate}
            className="btn-primary-glow flex-1 py-2 rounded-btn text-ink-950 font-semibold text-[12px] disabled:opacity-50"
          >
            {t('statusCard.save')}
          </button>
          <button
            onClick={() => setIsEditing(false)}
            className="flex-1 py-2 rounded bg-white/10 text-white font-semibold text-[12px]"
          >
            {t('statusCard.cancel')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="glass flex flex-col gap-3 rounded-hero p-4">
      <div className="flex items-center justify-between">
        <h3 className="text-[14px] font-bold text-white">{t('statusCard.heading')}</h3>
        <button
          onClick={() => setIsEditing(true)}
          className="text-[12px] text-green hover:text-green/80"
        >
          {t('statusCard.edit')}
        </button>
      </div>

      {status?.lastTested ? (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-[24px]">🛡️</span>
            <div>
              <p className="text-[12px] font-semibold text-white">{t('statusCard.undetectable')}</p>
              <p className="text-[11px] text-fg-3">
                {t('statusCard.lastTested', { date: new Date(status.lastTested).toLocaleDateString() })}
              </p>
            </div>
          </div>
          {status.nextTest && (
            <p className="text-[11px] text-fg-3">{t('statusCard.nextTestDue', { date: new Date(status.nextTest).toLocaleDateString() })}</p>
          )}
        </div>
      ) : (
        <p className="text-[12px] text-fg-3">{t('statusCard.noStatus')}</p>
      )}

      <button
        onClick={() => setIsEditing(true)}
        className="w-full py-2 rounded border border-line-2 bg-white/5 hover:bg-white/10 text-white text-[12px] font-semibold transition-colors"
      >
        {t('statusCard.addInfo')}
      </button>
    </div>
  );
}

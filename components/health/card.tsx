'use client';

import { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';

interface HealthCard {
  id: string;
  status: 'unverified' | 'pending' | 'verified' | 'rejected';
  hiv_month?: number;
  sti_month?: number;
  prevention?: string[];
  visibility: 'private' | 'verified_only' | 'everyone';
  verified_month?: number;
  verified_tests?: string[];
  created_at: string;
}

export function HealthCardDisplay() {
  const t = useTranslations('health');
  const [card, setCard] = useState<HealthCard | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchCard = async () => {
      try {
        const res = await fetch('/api/health');
        if (res.ok) {
          const data = await res.json();
          setCard(data.card);
        }
      } catch (error) {
        console.error('Failed to load health card:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchCard();
  }, []);

  if (loading) {
    return <div className="text-center text-fg-3">{t('card.loading')}</div>;
  }

  if (!card) {
    return <div className="text-center text-fg-4">{t('card.empty')}</div>;
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'verified':
        return <span className="rounded bg-green/20 px-2 py-1 text-[12px] font-medium text-green">{t('card.verified')}</span>;
      case 'pending':
        return <span className="rounded bg-yellow/20 px-2 py-1 text-[12px] font-medium text-yellow">{t('card.pendingReview')}</span>;
      case 'rejected':
        return <span className="rounded bg-red-400/20 px-2 py-1 text-[12px] font-medium text-red-300">{t('card.rejected')}</span>;
      default:
        return <span className="rounded bg-fg-4/20 px-2 py-1 text-[12px] font-medium text-fg-3">{t('card.unverified')}</span>;
    }
  };

  return (
    <div className="glass rounded-lg p-4">
      <div className="flex items-center justify-between">
        <h3 className="text-[14px] font-semibold text-fg">{t('card.statusHeading')}</h3>
        {getStatusBadge(card.status)}
      </div>

      <div className="mt-4 space-y-3">
        {card.hiv_month !== undefined && (
          <div className="text-[12px]">
            <p className="font-medium text-fg-2">{t('card.hivTest')}</p>
            <p className="text-fg-4">{t('card.lastTestedAgo', { count: card.hiv_month })}</p>
          </div>
        )}

        {card.sti_month !== undefined && (
          <div className="text-[12px]">
            <p className="font-medium text-fg-2">{t('card.stiTest')}</p>
            <p className="text-fg-4">{t('card.lastTestedAgo', { count: card.sti_month })}</p>
          </div>
        )}

        {card.prevention && card.prevention.length > 0 && (
          <div className="text-[12px]">
            <p className="font-medium text-fg-2">{t('card.prevention')}</p>
            <div className="mt-1 flex flex-wrap gap-1">
              {card.prevention.map(p => (
                <span key={p} className="rounded-full bg-green/20 px-2 py-0.5 text-green capitalize">
                  {p}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="text-[11px] text-fg-4">
          {t('card.visibility')}: <span className="capitalize">{card.visibility.replace('_', ' ')}</span>
        </div>
      </div>
    </div>
  );
}

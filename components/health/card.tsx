'use client';

import { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { decodeCardPayload, type HealthCardFacts } from '@/lib/health/card-payload';

/**
 * A health_cards row on the encrypted schema, exactly as GET /api/health
 * returns it: the card facts live inside enc_payload and are decoded with
 * lib/health/card-payload.ts; the rest are the plaintext markers.
 */
interface HealthCardRow {
  enc_payload: string | null;
  visibility: string | null;
  verified_month: string | null;
  verified_tests: string[] | null;
  consent_at: string | null;
  updated_at: string | null;
}

const monthName = (m: number | null) =>
  m === null ? '—' : new Intl.DateTimeFormat(undefined, { month: 'long' }).format(new Date(2026, m, 1));

export function HealthCardDisplay() {
  const t = useTranslations('health');
  const [card, setCard] = useState<HealthCardRow | null>(null);
  const [facts, setFacts] = useState<HealthCardFacts | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchCard = async () => {
      try {
        const res = await fetch('/api/health');
        if (res.ok) {
          const data = await res.json();
          const row = (data.card ?? null) as HealthCardRow | null;
          setCard(row);
          setFacts(row ? decodeCardPayload(row.enc_payload) : null);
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

  if (!card || !facts) {
    return <div className="text-center text-fg-4">{t('card.empty')}</div>;
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'verified':
        return <span className="rounded bg-green/20 px-2 py-1 text-[12px] font-medium text-green">{t('card.verified')}</span>;
      case 'pending':
        return <span className="rounded bg-yellow/20 px-2 py-1 text-[12px] font-medium text-yellow">{t('card.pendingReview')}</span>;
      default:
        return <span className="rounded bg-fg-4/20 px-2 py-1 text-[12px] font-medium text-fg-3">{t('card.unverified')}</span>;
    }
  };

  return (
    <div className="glass rounded-lg p-4">
      <div className="flex items-center justify-between">
        <h3 className="text-[14px] font-semibold text-fg">{t('card.statusHeading')}</h3>
        {getStatusBadge(facts.status)}
      </div>

      <div className="mt-4 space-y-3">
        <div className="text-[12px]">
          <p className="font-medium text-fg-2">{t('card.hivTest')}</p>
          <p className="text-fg-4">{monthName(facts.hivMonth)}</p>
        </div>

        <div className="text-[12px]">
          <p className="font-medium text-fg-2">{t('card.stiTest')}</p>
          <p className="text-fg-4">{monthName(facts.stiMonth)}</p>
        </div>

        {facts.prevention.length > 0 && (
          <div className="text-[12px]">
            <p className="font-medium text-fg-2">{t('card.prevention')}</p>
            <div className="mt-1 flex flex-wrap gap-1">
              {facts.prevention.map(p => (
                <span key={p} className="rounded-full bg-green/20 px-2 py-0.5 text-green capitalize">
                  {p}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="text-[11px] text-fg-4">
          {t('card.visibility')}: <span className="capitalize">{card.visibility ?? 'me'}</span>
        </div>
      </div>
    </div>
  );
}

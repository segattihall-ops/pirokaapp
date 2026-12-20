'use client';

import { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';

/** Anonymous counter for the clinic's partner dashboard (no member data). Fire-and-forget. */
function countPartnerTap(kind: 'call' | 'directions', siteId: string) {
  fetch('/api/partners/metrics', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind, listingKind: 'testing_site', listingId: siteId }),
    keepalive: true,
  }).catch(() => {});
}

interface TestingSite {
  id: string;
  name: string;
  address: string;
  zip?: string | null;
  services?: string[] | null;
  cost?: string | null;
  phone?: string | null;
  notes?: string | null;
  verified?: boolean;
}

/**
 * Sexual health testing site directory
 * Filtered by distance and test type
 * Integration with Google Maps for directions
 * Part of sexual health features
 */
export function TestingDirectory() {
  const t = useTranslations('health');
  const [sites, setSites] = useState<TestingSite[]>([]);
  const [testType, setTestType] = useState<string>('all');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchSites();
  }, []);

  const fetchSites = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/testing-sites');
      if (res.ok) {
        const data = await res.json();
        setSites(data.sites || []);
      }
    } catch (error) {
      console.error('Error fetching sites:', error);
    } finally {
      setLoading(false);
    }
  };

  const filtered = sites.filter((site) => {
    if (testType === 'all') return true;
    return (site.services ?? []).some((t) => t.toLowerCase().includes(testType.toLowerCase()));
  });

  return (
    <div className="glass flex flex-col gap-4 rounded-hero p-6">
      <h2 className="text-[18px] font-bold text-white">{t('directory.heading')}</h2>

      <div className="flex gap-2 overflow-x-auto">
        <button
          onClick={() => setTestType('all')}
          className={`whitespace-nowrap rounded-full px-3 py-2 text-[12px] font-semibold transition-colors ${
            testType === 'all' ? 'bg-green text-ink-950 shadow-[0_0_18px_rgba(1,251,157,0.45)]' : 'border border-[rgba(1,251,157,0.28)] bg-white/5 text-fg-2 hover:bg-white/10'
          }`}
        >
          {t('directory.allTests')}
        </button>
        <button
          onClick={() => setTestType('STI')}
          className={`whitespace-nowrap rounded-full px-3 py-2 text-[12px] font-semibold transition-colors ${
            testType === 'STI' ? 'bg-green text-ink-950 shadow-[0_0_18px_rgba(1,251,157,0.45)]' : 'border border-[rgba(1,251,157,0.28)] bg-white/5 text-fg-2 hover:bg-white/10'
          }`}
        >
          {t('directory.stiTesting')}
        </button>
        <button
          onClick={() => setTestType('HIV')}
          className={`whitespace-nowrap rounded-full px-3 py-2 text-[12px] font-semibold transition-colors ${
            testType === 'HIV' ? 'bg-green text-ink-950 shadow-[0_0_18px_rgba(1,251,157,0.45)]' : 'border border-[rgba(1,251,157,0.28)] bg-white/5 text-fg-2 hover:bg-white/10'
          }`}
        >
          {t('directory.hivTesting')}
        </button>
        <button
          onClick={() => setTestType('PrEP')}
          className={`whitespace-nowrap rounded-full px-3 py-2 text-[12px] font-semibold transition-colors ${
            testType === 'PrEP' ? 'bg-green text-ink-950 shadow-[0_0_18px_rgba(1,251,157,0.45)]' : 'border border-[rgba(1,251,157,0.28)] bg-white/5 text-fg-2 hover:bg-white/10'
          }`}
        >
          PrEP
        </button>
      </div>

      {loading ? (
<div className="py-8 text-center text-fg-3">{t('directory.loading')}</div>
      ) : filtered.length === 0 ? (
        <div className="py-8 text-center text-fg-3">{t('directory.empty')}</div>
      ) : (
        <div className="max-h-[400px] space-y-3 overflow-y-auto">
          {filtered.map((site) => (
            <div key={site.id} className="rounded-lg border border-line-2 bg-white/[0.04] p-3">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-[14px] font-bold text-white">{site.name}</p>
                  <p className="text-[12px] text-fg-3">{site.address}</p>
                  <p className="mt-1 text-[11px] text-fg-4">
                    {(site.services ?? []).join(' · ')}
                    {site.cost ? ` · ${site.cost}` : ''}
                  </p>
                  {site.notes && <p className="mt-1 text-[11px] text-fg-4">{site.notes}</p>}
                </div>
                {site.verified && <p className="text-[12px] font-semibold text-green">{t('directory.verified')}</p>}
              </div>
              <div className="mt-3 flex gap-2">
                <a
                  href={`tel:${site.phone}`}
                  onClick={() => countPartnerTap('call', site.id)}
                  className="flex-1 rounded bg-green py-2 text-center text-[12px] font-semibold text-ink-950"
                >
                  {t('directory.call')}
                </a>
                <a
                  href={`https://maps.google.com/?q=${encodeURIComponent(site.address)}`}
                  onClick={() => countPartnerTap('directions', site.id)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 rounded bg-white/10 py-2 text-center text-[12px] font-semibold text-white"
                >
                  {t('directory.directions')}
                </a>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

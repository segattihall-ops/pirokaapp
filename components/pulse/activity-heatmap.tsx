'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';

type Cell = { lat: number; lon: number; count: number };

/** Live density around the member — real current hotspots, not a stored/empty table. */
export function ActivityHeatmap({ lat, lon }: { lat: number; lon: number }) {
  const t = useTranslations('pulse.heatmap');
  const [cells, setCells] = useState<Cell[] | null>(null);

  useEffect(() => {
    fetch(`/api/pulse/heatmap?lat=${lat}&lon=${lon}&radius=25000`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { cells: [] }))
      .then((j) => setCells(j.cells ?? []))
      .catch(() => setCells([]));
  }, [lat, lon]);

  if (cells === null) {
    return <div className="text-center text-[13px] text-fg-3">{t('loading')}</div>;
  }
  if (cells.length === 0) {
    return (
      <div className="text-center text-[13px] text-fg-3">
        {t('empty')}
      </div>
    );
  }

  const max = Math.max(...cells.map((c) => c.count), 1);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-[12px] font-semibold text-fg-3">{t('heading')}</span>
        <span className="text-[11px] text-fg-4">{t('liveWithin')}</span>
      </div>
      <div className="grid max-h-[300px] gap-2 overflow-y-auto">
        {cells.map((c, i) => {
          const share = c.count / max;
          return (
            <div
              key={`${c.lat},${c.lon},${i}`}
              className="glass flex items-center gap-3 rounded-card px-3 py-2"
            >
              <div className="flex-1">
                <span className="text-[13px] font-semibold text-fg">{t('activeCount', { count: c.count })}</span>
                <span className="ml-2 text-[11px] text-fg-4">
                  {share >= 0.75 ? t('packed') : share >= 0.4 ? t('busy') : t('lively')}
                </span>
              </div>
              <div
                className="h-6 w-10 rounded-input border border-line-1"
                style={{ background: `rgba(0, 214, 143, ${Math.max(0.12, share)})` }}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

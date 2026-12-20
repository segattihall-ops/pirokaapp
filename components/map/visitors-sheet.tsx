'use client';

import type { Visitor } from '@/app/api/nearby/route';
import { UserRow } from '@/components/people/user-row';
import { Sheet } from './status-sheet';
import { useTranslations } from 'next-intl';
import { tripText } from '@/lib/map/pin-anatomy';

/** People who announced a trip to the area you are looking at. */
export function VisitorsSheet({
  visitors,
  onOpen,
  onClose,
}: {
  visitors: Visitor[];
  onOpen: (id: string) => void;
  onClose: () => void;
}) {
  const t = useTranslations('sheet');
  return (
    <Sheet title={t('visitors.title')} onClose={onClose}>
      {visitors.length === 0 ? (
        <p className="py-4 text-center text-[13px] text-fg-3">{t('visitors.empty')}</p>
      ) : (
        <div className="flex flex-col">
          {visitors.map((v) => (
            <UserRow
              key={v.id}
              user={{ id: v.id, handle: v.handle, photo: v.photo, verified: false }}
              sub={`${tripText({ arriveOn: v.arriveOn, nights: v.nights, arrivalTime: v.arrivalTime, departOn: v.departOn, departureTime: v.departureTime })} · ${t('visitors.nights', { count: v.nights })}${v.originCode && /^(?:[a-z]{2}|us-[a-z]{2})$/i.test(v.originCode) ? ` · ${t('visitors.from', { code: v.originCode.toUpperCase() })}` : ''}`}
              onOpen={() => onOpen(v.id)}
            />
          ))}
        </div>
      )}
    </Sheet>
  );
}

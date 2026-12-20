'use client';

import { useCallback, useEffect, useState } from 'react';
import { MEET_TYPE_LABEL, type MeetType } from '@/lib/meet/shared';
import { useTranslations } from 'next-intl';

type Status = {
  name: string;
  contactName: string | null;
  state: 'ok' | 'due' | 'overdue' | 'alert' | 'ended' | 'cancelled';
  meetType: MeetType;
  placeLabel: string | null;
  checkinEvery: number;
  startedAt: string;
  endsAt: string | null;
  lastCheckinAt: string | null;
  nextCheckinAt: string | null;
  alertAt: string | null;
  endedAt: string | null;
  checkins: number;
};

const UI_CLS: Record<Status['state'], { cls: string; bg: string }> = {
  ok: { cls: 'text-green', bg: 'border-green/40' },
  due: { cls: 'text-amber-400', bg: 'border-amber-400/40' },
  overdue: { cls: 'text-danger', bg: 'border-danger/60' },
  alert: { cls: 'text-danger', bg: 'border-danger' },
  ended: { cls: 'text-fg-2', bg: 'border-line-2' },
  cancelled: { cls: 'text-fg-3', bg: 'border-line-2' },
};

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—');

/** Polls the public status every 20 s. */
export function SafeStatus({ token }: { token: string }) {
  const t = useTranslations('meet');
  const [s, setS] = useState<Status | null | undefined>(undefined);
  const load = useCallback(async () => {
    const r = await fetch(`/api/safe/${token}`, { cache: 'no-store' }).catch(() => null);
    setS(r?.ok ? await r.json() : null);
  }, [token]);
  useEffect(() => {
    load();
    const t = setInterval(load, 20_000);
    return () => clearInterval(t);
  }, [load]);

  if (s === undefined) return <p className="text-[13px] text-fg-3">{t('status.loading')}</p>;
  if (s === null) return <p className="text-[14px] text-fg-2">{t('status.invalidLink')}</p>;
  const ui = { ...UI_CLS[s.state], title: t(`status.state.${s.state}.title` as 'status.state.ok.title'), hint: t(`status.state.${s.state}.hint` as 'status.state.ok.hint') };

  return (
    <div className={`glass flex flex-col gap-3 rounded-card border p-5 ${ui.bg}`}>
      <p className="text-[13px] text-fg-3">
        {s.contactName ? t('status.hi', { name: s.contactName }) : ''}
        {s.placeLabel ? t('status.introWithPlace', { name: s.name, place: s.placeLabel, type: MEET_TYPE_LABEL[s.meetType].toLowerCase() }) : t('status.intro', { name: s.name, type: MEET_TYPE_LABEL[s.meetType].toLowerCase() })}
      </p>
      <h1 className={`text-[24px] font-semibold tracking-[-0.02em] ${ui.cls}`} data-state={s.state}>
        {ui.title}
      </h1>
      <p className="text-[14px] text-fg-2">{ui.hint}</p>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 border-t border-line-1 pt-3 text-[13px]">
        <dt className="text-fg-3">{t('status.started')}</dt>
        <dd>{fmt(s.startedAt)}</dd>
        <dt className="text-fg-3">{t('status.lastCheckin')}</dt>
        <dd>{fmt(s.lastCheckinAt)}</dd>
        {s.state !== 'ended' && s.state !== 'cancelled' && (
          <>
            <dt className="text-fg-3">{t('status.nextCheckin')}</dt>
            <dd>{fmt(s.nextCheckinAt)}</dd>
          </>
        )}
        <dt className="text-fg-3">{t('status.plannedEnd')}</dt>
        <dd>{fmt(s.endsAt)}</dd>
        {s.alertAt && (
          <>
            <dt className="text-fg-3">{t('status.alertSent')}</dt>
            <dd className="text-danger">{fmt(s.alertAt)}</dd>
          </>
        )}
        {s.endedAt && (
          <>
            <dt className="text-fg-3">{t('status.ended')}</dt>
            <dd>{fmt(s.endedAt)}</dd>
          </>
        )}
      </dl>
      <p className="text-[11px] text-fg-4">{t('status.updates', { count: s.checkinEvery })}</p>
    </div>
  );
}

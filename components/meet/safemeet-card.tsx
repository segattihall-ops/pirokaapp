'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { MEET_TYPE_LABEL, deriveState, minutesUntil } from '@/lib/meet/shared';
import type { PublicMeet } from '@/lib/meet/server';

const STATE_CLS: Record<string, string> = {
  ok: 'text-green',
  due: 'text-amber-400',
  overdue: 'text-danger',
  alert: 'text-danger',
  ended: 'text-fg-3',
  cancelled: 'text-fg-3',
};

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '');

/** The owner's live SafeMeet: countdown, check-in, alert, end, and the link for the trusted contact. */
export function SafeMeetCard({ meet, onChange, compact = false }: { meet: PublicMeet; onChange: (m: PublicMeet | null) => void; compact?: boolean }) {
  const t = useTranslations('meet');
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState('');
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(t);
  }, []);

  const state = deriveState({ status: meet.status, next_checkin_at: meet.nextCheckinAt, ends_at: meet.endsAt }, now);
  const ui = { label: t(`card.state.${state}` as 'card.state.ok'), cls: STATE_CLS[state] };
  const live = meet.status === 'active' || meet.status === 'alert';
  const mins = minutesUntil(meet.nextCheckinAt, now);
  const link = meet.shareToken && typeof window !== 'undefined' ? `${window.location.origin}/safe/${meet.shareToken}` : '';

  const act = async (action: 'checkin' | 'extend' | 'end' | 'alert' | 'cancel') => {
    if (action === 'alert' && !confirm(t('card.alertConfirm'))) return;
    if (action === 'end' && !confirm(t('card.endConfirm'))) return;
    setBusy(action);
    setErr('');
    const r = await fetch(`/api/meet/${meet.id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) });
    const j = await r.json().catch(() => ({}));
    setBusy('');
    if (!r.ok) return setErr(j.error ?? t('card.updateError'));
    onChange(action === 'end' || action === 'cancel' ? null : j.meet);
  };

  const share = async () => {
    if (!link) return;
    const text = t('card.shareText', { link });
    if (navigator.share) {
      await navigator.share({ title: t('card.shareTitle'), text }).catch(() => {});
      return;
    }
    await navigator.clipboard?.writeText(link).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!meet.mine) {
    return (
      <div className="glass flex items-center gap-3 rounded-card px-4 py-3">
        <span className="text-[18px]">🛡️</span>
        <p className="text-[13px] text-fg-2">
          {meet.boundaries ? t('card.peerSetupWithBoundaries', { boundaries: meet.boundaries }) : t('card.peerSetup')}
        </p>
      </div>
    );
  }

  return (
    <div className={`glass flex flex-col gap-2.5 rounded-card px-4 py-3.5 ${state === 'overdue' || state === 'alert' ? 'border-danger/50' : ''}`}>
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-fg-3">🛡️ SafeMeet · {MEET_TYPE_LABEL[meet.meetType]}</p>
        <span className={`text-[12px] font-semibold ${ui.cls}`}>{ui.label}</span>
      </div>
      {live && (
        <p className="text-[13px] text-fg-2">
          {mins === null ? '' : mins > 0 ? t('card.nextCheckinIn', { count: mins, time: fmt(meet.nextCheckinAt) }) : t('card.checkinDueAt', { time: fmt(meet.nextCheckinAt) })}
          {meet.endsAt ? t('card.endsAt', { time: fmt(meet.endsAt) }) : ''}
          {meet.checkins ? t('card.checkinsCount', { count: meet.checkins }) : ''}
        </p>
      )}
      {err && (
        <p role="alert" className="text-[12px] text-danger">
          {err}
        </p>
      )}
      {live && (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => act('checkin')} disabled={busy !== ''} className="btn-primary h-11 flex-1 bg-green hover:bg-green-hover">
            {busy === 'checkin' ? '…' : t('card.imOk')}
          </button>
          <button type="button" onClick={() => act('alert')} disabled={busy !== ''} className="btn-secondary h-11 border-danger/50 text-danger">
            {t('card.notOk')}
          </button>
          {!compact && (
            <button type="button" onClick={() => act('extend')} disabled={busy !== ''} className="btn-secondary h-11">
              +1 h
            </button>
          )}
          <button type="button" onClick={() => act('end')} disabled={busy !== ''} className="btn-ghost h-11">
            {t('card.end')}
          </button>
        </div>
      )}
      {live && link && (
        <div className="flex items-center justify-between gap-2 border-t border-line-1 pt-2.5">
          <p className="min-w-0 truncate text-[12px] text-fg-3">
            {meet.trustedContact?.name ? t('card.sendTo', { name: meet.trustedContact.name }) : t('card.contactLink')}
            <span className="font-mono text-fg-4">{link.replace(/^https?:\/\//, '')}</span>
          </p>
          <div className="flex shrink-0 gap-1">
            {meet.trustedContact?.phone && (
              <a href={`sms:${meet.trustedContact.phone}?&body=${encodeURIComponent(t('card.smsBody', { link }))}`} className="btn-secondary h-9 px-3 text-[12px]">
                SMS
              </a>
            )}
            <button type="button" onClick={share} className="btn-secondary h-9 px-3 text-[12px]">
              {copied ? t('card.copied') : t('card.share')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

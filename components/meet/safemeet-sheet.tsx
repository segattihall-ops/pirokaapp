'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Sheet } from '@/components/map/status-sheet';
import { CHECKIN_OPTIONS, ETA_OPTIONS, MEET_TYPE_LABEL, type MeetType } from '@/lib/meet/shared';
import type { PublicMeet } from '@/lib/meet/server';

/** Start a SafeMeet for this chat. Boundaries go to the other person; the contact and link stay yours. */
export function SafeMeetSheet({
  conversationId,
  peerHandle,
  onStarted,
  onClose,
}: {
  conversationId: string;
  peerHandle: string | null;
  onStarted: (m: PublicMeet) => void;
  onClose: () => void;
}) {
  const [meetType, setMeetType] = useState<MeetType>('public');
  const [eta, setEta] = useState(120);
  const [every, setEvery] = useState(30);
  const [place, setPlace] = useState('');
  const [boundaries, setBoundaries] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const t = useTranslations('meet');
  const name = peerHandle ? `@${peerHandle}` : t('sheet.them');

  const start = async () => {
    setBusy(true);
    setErr('');
    const r = await fetch('/api/meet', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        conversationId,
        meetType,
        etaMinutes: eta,
        checkinEvery: every,
        placeLabel: place || undefined,
        boundaries: boundaries || undefined,
        trustedContact: contactName.trim() ? { name: contactName.trim(), phone: contactPhone.trim() || undefined } : undefined,
      }),
    });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setErr(j.error ?? t('sheet.startError'));
    onStarted(j.meet);
  };

  const label = (min: number) => (min < 60 ? t('sheet.minutes', { count: min }) : t('sheet.hours', { count: min / 60 }));

  return (
    <Sheet title={t('sheet.title')} onClose={onClose}>
      <p className="text-[13px] text-fg-3">{t('sheet.intro', { name })}</p>

      <div className="flex flex-col gap-1.5">
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-fg-3">{t('sheet.where')}</p>
        <div className="flex gap-1.5">
          {(Object.keys(MEET_TYPE_LABEL) as MeetType[]).map((t) => (
            <button key={t} type="button" aria-pressed={meetType === t} onClick={() => setMeetType(t)} className={`chip flex-1 justify-center ${meetType === t ? 'chip-selected' : ''}`}>
              {MEET_TYPE_LABEL[t]}
            </button>
          ))}
        </div>
        <input value={place} onChange={(e) => setPlace(e.target.value.slice(0, 80))} placeholder={t('sheet.placePlaceholder')} aria-label={t('sheet.placeLabel')} className="input h-11" />
      </div>

      <div className="flex flex-col gap-1.5">
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-fg-3">{t('sheet.howLong')}</p>
        <div className="flex flex-wrap gap-1.5">
          {ETA_OPTIONS.map((m) => (
            <button key={m} type="button" aria-pressed={eta === m} onClick={() => setEta(m)} className={`chip ${eta === m ? 'chip-selected' : ''}`}>
              {label(m)}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-fg-3">{t('sheet.checkInEvery')}</p>
        <div className="flex gap-1.5">
          {CHECKIN_OPTIONS.map((m) => (
            <button key={m} type="button" aria-pressed={every === m} onClick={() => setEvery(m)} className={`chip flex-1 justify-center ${every === m ? 'chip-selected' : ''}`}>
              {t('sheet.minutes', { count: m })}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-fg-3">{t('sheet.boundariesLabel', { name })}</p>
        <textarea value={boundaries} onChange={(e) => setBoundaries(e.target.value.slice(0, 280))} rows={2} placeholder={t('sheet.boundariesPlaceholder')} aria-label={t('sheet.boundariesAria')} className="input" />
      </div>

      <div className="flex flex-col gap-1.5">
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-fg-3">{t('sheet.trustedContact')}</p>
        <div className="flex gap-2">
          <input value={contactName} onChange={(e) => setContactName(e.target.value)} placeholder={t('sheet.contactName')} aria-label={t('sheet.contactNameLabel')} className="input h-11 flex-1" />
          <input value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} placeholder={t('sheet.contactPhone')} aria-label={t('sheet.contactPhoneLabel')} inputMode="tel" className="input h-11 flex-1" />
        </div>
        <p className="text-[12px] text-fg-4">{t('sheet.contactNote')}</p>
      </div>

      {err && (
        <p role="alert" className="text-[12px] text-danger">
          {err}
        </p>
      )}
      <button type="button" onClick={start} disabled={busy} className="btn-primary-glow tap inline-flex h-12 items-center justify-center rounded-btn px-4.5 text-[14px] font-semibold text-ink-950">
        {busy ? '…' : t('sheet.start')}
      </button>
    </Sheet>
  );
}

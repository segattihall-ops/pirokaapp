'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { CONTACT_EMAIL } from '@/lib/contact';
import { AmbassadorKit } from '@/components/me/ambassador-kit';

type Ambassador = {
  id: string;
  city: string;
  status: 'open' | 'active' | 'declined' | 'removed' | string;
  source?: string;
  created_at: string;
};

// Statuses that count as a live application/role — the API blocks a second one, so we show status
// instead of the apply form. Declined/removed are not live, so the member may apply again.
const isLive = (s: string) => s === 'open' || s === 'active';

/**
 * ME → Ambassador. Reads GET /api/ambassadors for the member's own status.
 *
 * Founding members (source 'waitlist') never see the application form: their founding waitlist
 * email is the association itself. They see their founding state instead, pending ID
 * verification until Didit is complete, then pending activation. Everyone else sees the apply
 * form, which POSTs city/hours/why. Approval is handled in the admin console, and activation
 * requires completed ID verification.
 */
export function AmbassadorApply() {
  const t = useTranslations('me');
  const [amb, setAmb] = useState<Ambassador | null | undefined>(undefined); // undefined = loading
  const [idVerified, setIdVerified] = useState(false);
  const [open, setOpen] = useState(false);
  const [city, setCity] = useState('');
  const [hours, setHours] = useState('');
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');

  const load = useCallback(() => {
    fetch('/api/ambassadors', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { ambassador: null }))
      .then((j) => {
        setAmb(j.ambassador ?? null);
        setIdVerified(j.idVerified === true);
      })
      .catch(() => setAmb(null));
  }, []);
  useEffect(load, [load]);

  const submit = async () => {
    if (city.trim().length < 1) return setErr(t('ambassadorCityRequired'));
    if (why.trim().length < 10) return setErr(t('ambassadorWhyShort'));
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      const r = await fetch('/api/ambassadors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ city: city.trim(), hours: hours.trim() || undefined, why: why.trim() }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? t('ambassadorSendFail'));
      setMsg(t('ambassadorSent'));
      setOpen(false);
      load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : t('somethingWentWrong'));
    } finally {
      setBusy(false);
    }
  };

  const live = amb && isLive(amb.status);
  const founding = amb?.source === 'waitlist';

  return (
    <div className="glass flex flex-col gap-2 rounded-card px-4 py-3">
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-fg-3">{t('ambassadorHeading')}</p>
        {live && (
          <span
            className={`rounded-chip px-2 py-0.5 text-[11px] font-semibold ${
              amb.status === 'active' ? 'bg-sel-fill text-green' : 'text-warning'
            }`}
          >
            {amb.status === 'active' ? t('ambassadorActive') : founding ? t('ambassadorFounding') : t('ambassadorUnderReview')}
          </span>
        )}
      </div>

      {amb === undefined ? (
        <p className="py-1 text-[13px] text-fg-4">{t('loading')}</p>
      ) : amb && amb.status === 'active' ? (
        <p className="text-[13px] leading-[1.5] text-fg-2">
          {t('ambassadorActiveBody', { city: amb.city })}
        </p>
      ) : founding && amb && amb.status === 'open' && !idVerified ? (
        <p className="text-[13px] leading-[1.5] text-fg-2">
          {t('ambassadorFoundingPendingId', { city: amb.city })}
        </p>
      ) : founding && amb && amb.status === 'open' ? (
        <p className="text-[13px] leading-[1.5] text-fg-2">
          {t('ambassadorFoundingPendingActivation', { city: amb.city })}
        </p>
      ) : founding && amb ? (
        <p className="text-[13px] leading-[1.5] text-fg-2">
          {t('ambassadorFoundingInactive', { city: amb.city })}
        </p>
      ) : amb && amb.status === 'open' ? (
        <p className="text-[13px] leading-[1.5] text-fg-2">
          {t('ambassadorReviewBody', { city: amb.city })}
        </p>
      ) : (
        <p className="text-[13px] leading-[1.5] text-fg-4">
          {amb && amb.status === 'declined'
            ? t('ambassadorDeclinedBody')
            : t('ambassadorIntro')}
        </p>
      )}

      {amb !== undefined &&
        !live &&
        !founding &&
        (!open ? (
          <button
            type="button"
            onClick={() => {
              setOpen(true);
              setErr('');
              setMsg('');
            }}
            className="btn-secondary mt-1 h-10 text-[13px]"
          >
            {t('ambassadorBecome')}
          </button>
        ) : (
          <div className="mt-1 flex flex-col gap-2 rounded-input border border-line-1 p-3">
            <label className="flex flex-col gap-1 text-[12px] font-semibold text-fg-3">
              {t('ambassadorCity')}
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                maxLength={120}
                placeholder={t('ambassadorCityPlaceholder')}
                className="input h-11 font-normal text-fg"
              />
            </label>
            <label className="flex flex-col gap-1 text-[12px] font-semibold text-fg-3">
              {t('ambassadorHours')} <span className="font-normal text-fg-4">{t('optional')}</span>
              <input
                value={hours}
                onChange={(e) => setHours(e.target.value)}
                maxLength={40}
                placeholder={t('ambassadorHoursPlaceholder')}
                className="input h-11 font-normal text-fg"
              />
            </label>
            <label className="flex flex-col gap-1 text-[12px] font-semibold text-fg-3">
              {t('ambassadorWhy')}
              <textarea
                value={why}
                onChange={(e) => setWhy(e.target.value)}
                maxLength={1000}
                rows={3}
                placeholder={t('ambassadorWhyPlaceholder')}
                className="input py-2 font-normal text-fg"
              />
            </label>
            {err && (
              <p role="alert" className="text-[12px] text-danger">
                {err}
              </p>
            )}
            <p className="text-[12px] leading-[1.5] text-fg-4">
              {t('ambassadorReadBefore')}{' '}
              <a href="/help/ambassador-terms" className="underline hover:text-fg-2">
                {t('ambassadorTerms')}
              </a>{' '}
              {t('ambassadorBeforeApply')}
            </p>
            <p className="text-[12px] leading-[1.5] text-fg-4">
              {t('ambassadorIdRequired')}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="btn-secondary h-10 flex-1 text-[13px]"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                onClick={submit}
                disabled={busy}
                className="btn-primary-glow tap inline-flex h-10 flex-1 items-center justify-center rounded-btn px-4.5 text-[13px] font-semibold text-ink-950"
              >
                {busy ? t('ambassadorSending') : t('ambassadorSend')}
              </button>
            </div>
          </div>
        ))}

      {msg && <p className="text-[12px] text-green">{msg}</p>}

      {live && <AmbassadorKit founding={founding} />}

      <p className="text-[12px] leading-[1.5] text-fg-4">
        {t('ambassadorContact')}{' '}
        <a href={`mailto:${CONTACT_EMAIL.ambassadors}`} className="underline hover:text-fg-2">
          {CONTACT_EMAIL.ambassadors}
        </a>
        .
      </p>
    </div>
  );
}

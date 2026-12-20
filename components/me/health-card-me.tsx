'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { decodeCardPayload } from '@/lib/health/card-payload';

/**
 * A health_cards row on the encrypted schema, exactly as GET /api/health
 * returns it: the card facts live inside enc_payload and are decoded with
 * lib/health/card-payload.ts; the rest are the plaintext markers.
 */
type Card = {
  enc_payload: string | null;
  visibility: string | null;
  verified_month: string | null;
  verified_tests: string[] | null;
  consent_at: string | null;
  updated_at: string | null;
};

const monthLabel = (m: number | null, months: string[]) => (m === null || m < 0 || m > 11 ? '—' : months[m]);
const today = () => new Date().toISOString().slice(0, 10);

const fileToBase64 = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '');
    r.onerror = reject;
    r.readAsDataURL(file);
  });

/**
 * ME → Sexual health card. Reads /api/health; lets you submit a test document, which the API checks
 * with AI (month, test type and prevention methods only — the image is never stored) and either
 * verifies or sends to review. The first save asks for explicit consent to store the card; the
 * server records it as consent_at and never asks again.
 */
export function HealthCardMe() {
  const t = useTranslations('me');
  const months = t.raw('healthMonths') as string[];
  const [card, setCard] = useState<Card | null | undefined>(undefined); // undefined = loading
  const [open, setOpen] = useState(false);
  const [testType, setTestType] = useState<'hiv' | 'sti'>('hiv');
  const [testDate, setTestDate] = useState(today());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [consent, setConsent] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const facts = card ? decodeCardPayload(card.enc_payload) : null;

  const load = useCallback(() => {
    fetch('/api/health', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { card: null }))
      .then((j) => setCard(j.card ?? null))
      .catch(() => setCard(null));
  }, []);
  useEffect(load, [load]);

  const submit = async () => {
    const file = fileRef.current?.files?.[0];
    if (!file) return setErr(t('healthChoosePhoto'));
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      const imageBase64 = await fileToBase64(file);
      const r = await fetch('/api/health', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64, testType, testDate, consent }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? t('healthReadFail'));
      setMsg(j.verified ? t('healthVerifiedMsg') : t('healthReviewMsg'));
      setOpen(false);
      load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : t('somethingWentWrong'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div id="health" className="glass flex flex-col gap-2 rounded-card px-4 py-3">
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-fg-3">{t('healthHeading')}</p>
        {card && (
          <span
            className={`rounded-chip px-2 py-0.5 text-[11px] font-semibold ${
              facts?.status === 'verified' ? 'bg-sel-fill text-green' : 'text-warning'
            }`}
          >
            {facts?.status === 'verified' ? t('healthVerified') : t('healthInReview')}
          </span>
        )}
      </div>

      {card === undefined ? (
        <p className="py-1 text-[13px] text-fg-4">{t('loading')}</p>
      ) : card === null ? (
        <p className="text-[13px] leading-[1.5] text-fg-4">
          {t('healthEmpty')}
        </p>
      ) : (
        <div className="flex flex-col gap-1.5 text-[13px] text-fg-2">
          <div className="flex gap-4">
            <span>
              <span className="text-fg-4">{t('healthLastHiv')}</span> {monthLabel(facts?.hivMonth ?? null, months)}
            </span>
            <span>
              <span className="text-fg-4">{t('healthLastSti')}</span> {monthLabel(facts?.stiMonth ?? null, months)}
            </span>
          </div>
          {facts?.prevention && facts.prevention.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {facts.prevention.map((p) => (
                <span key={p} className="chip">
                  {p}
                </span>
              ))}
            </div>
          )}
          <p className="text-[12px] text-fg-4">
            {t('healthShared', { visibility: !card.visibility || card.visibility === 'me' ? t('healthPrivate') : card.visibility })}
          </p>
        </div>
      )}

      {!open ? (
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            setErr('');
            setMsg('');
          }}
          className="btn-secondary mt-1 h-10 text-[13px]"
        >
          {card ? t('healthAddNewer') : t('healthAdd')}
        </button>
      ) : (
        <div className="mt-1 flex flex-col gap-2 rounded-input border border-line-1 p-3">
          <div className="flex gap-1.5">
            {(['hiv', 'sti'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTestType(t)}
                className={`chip ${testType === t ? 'chip-selected' : ''}`}
              >
                {t.toUpperCase()}
              </button>
            ))}
          </div>
          <label className="flex flex-col gap-1 text-[12px] font-semibold text-fg-3">
            {t('healthTestDate')}
            <input
              type="date"
              max={today()}
              value={testDate}
              onChange={(e) => setTestDate(e.target.value)}
              className="input h-11 font-normal text-fg"
            />
          </label>
          <label className="flex flex-col gap-1 text-[12px] font-semibold text-fg-3">
            {t('healthDocument')}
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="text-[13px] font-normal text-fg-3 file:mr-3 file:rounded-chip file:border-0 file:bg-ink-800 file:px-3 file:py-1.5 file:text-[12px] file:font-semibold file:text-fg"
            />
          </label>
          {!card && (
            <label className="flex items-start gap-2 text-[12px] leading-[1.5] text-fg-3">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[#01FB9D]"
              />
              <span>{t('healthConsent')}</span>
            </label>
          )}
          {err && (
            <p role="alert" className="text-[12px] text-danger">
              {err}
            </p>
          )}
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
              disabled={busy || (!card && !consent)}
              className="btn-primary-glow tap inline-flex h-10 flex-1 items-center justify-center rounded-btn px-4.5 text-[13px] font-semibold text-ink-950"
            >
              {busy ? t('healthChecking') : t('healthSubmit')}
            </button>
          </div>
        </div>
      )}

      {msg && <p className="text-[12px] text-green">{msg}</p>}
    </div>
  );
}

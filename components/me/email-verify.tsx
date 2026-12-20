'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';

type State = { emailVerified: boolean; email: string | null; configured: boolean };

/**
 * ME → earn the email trust badge. Sends a 6-digit code by email (the app's own mailer) and confirms
 * it. Renders nothing until email verification is available, so it never shows a dead control.
 */
export function EmailVerify() {
  const t = useTranslations('settings');
  const [state, setState] = useState<State | null>(null);
  const [step, setStep] = useState<'idle' | 'email' | 'code'>('idle');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');

  const load = () =>
    fetch('/api/me/email', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setState(j))
      .catch(() => setState(null));
  useEffect(() => {
    void load();
  }, []);

  if (!state || !state.configured) return null; // not available in this environment

  const send = async () => {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return setErr(t('emailInvalid'));
    setBusy(true);
    setErr('');
    setMsg('');
    const r = await fetch('/api/me/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'send', email }),
    });
    setBusy(false);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return setErr(typeof j.error === 'string' ? j.error : t('emailSendFail'));
    setStep('code');
    setMsg(t('emailCodeSent'));
  };

  const check = async () => {
    setBusy(true);
    setErr('');
    setMsg('');
    const r = await fetch('/api/me/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'check', email, code }),
    });
    setBusy(false);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return setErr(typeof j.error === 'string' ? j.error : t('emailCheckFail'));
    setStep('idle');
    setCode('');
    setMsg(t('emailVerifiedMsg'));
    void load();
  };

  return (
    <div className="glass flex flex-col gap-2 rounded-card px-4 py-3">
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-fg-3">{t('emailHeading')}</p>
        {state.emailVerified && (
          <span className="rounded-chip bg-sel-fill px-2 py-0.5 text-[11px] font-semibold text-green">
            {t('verifiedBadge')}
          </span>
        )}
      </div>

      {state.emailVerified ? (
        <p className="text-[13px] leading-[1.5] text-fg-2">
          {t('emailVerifiedBody')}
        </p>
      ) : (
        <p className="text-[13px] leading-[1.5] text-fg-4">
          {t('emailBody')}
        </p>
      )}

      {step === 'idle' ? (
        <button
          type="button"
          onClick={() => {
            setStep('email');
            setErr('');
            setMsg('');
          }}
          className="btn-secondary mt-1 h-10 text-[13px]"
        >
          {state.emailVerified ? t('emailVerifyNew') : t('emailVerifyMine')}
        </button>
      ) : (
        <div className="mt-1 flex flex-col gap-2 rounded-input border border-line-1 p-3">
          {step === 'email' ? (
            <>
              <label className="flex flex-col gap-1 text-[12px] font-semibold text-fg-3">
                {t('emailAddressLabel')}
                <input
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  inputMode="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  className="input h-11 font-normal text-fg"
                />
              </label>
              <div className="flex gap-2">
                <button type="button" onClick={() => setStep('idle')} className="btn-secondary h-10 flex-1 text-[13px]">
                  {t('cancel')}
                </button>
                <button
                  type="button"
                  onClick={send}
                  disabled={busy}
                  className="btn-primary-glow tap inline-flex h-10 flex-1 items-center justify-center rounded-btn px-4.5 text-[13px] font-semibold text-ink-950"
                >
                  {busy ? '…' : t('emailSendCode')}
                </button>
              </div>
            </>
          ) : (
            <>
              <label className="flex flex-col gap-1 text-[12px] font-semibold text-fg-3">
                {t('emailCodeSentTo', { email })}
                <input
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="123456"
                  className="input h-11 font-normal tracking-[0.3em] text-fg"
                />
              </label>
              <div className="flex gap-2">
                <button type="button" onClick={() => setStep('email')} className="btn-secondary h-10 flex-1 text-[13px]">
                  {t('back')}
                </button>
                <button
                  type="button"
                  onClick={check}
                  disabled={busy}
                  className="btn-primary-glow tap inline-flex h-10 flex-1 items-center justify-center rounded-btn px-4.5 text-[13px] font-semibold text-ink-950"
                >
                  {busy ? '…' : t('verify')}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {err && (
        <p role="alert" className="text-[12px] text-danger">
          {err}
        </p>
      )}
      {msg && <p className="text-[12px] text-green">{msg}</p>}
    </div>
  );
}

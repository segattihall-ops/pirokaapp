'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

/**
 * Public "Appeal a decision" (Piroka_Help → Appeal a decision). No account
 * needed, because a suspended or removed member cannot sign in at all; posts
 * to /api/appeals/public with the account email as the identity. The answer
 * never confirms whether the email matched an account.
 */
export function AppealForm() {
  const t = useTranslations('help');
  const [email, setEmail] = useState('');
  const [text, setText] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async () => {
    if (!email.trim() || text.trim().length < 4) return setErr(t('appeal.invalid'));
    setErr(null);
    setBusy(true);
    const r = await fetch('/api/appeals/public', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim(), text: text.trim() }),
    }).catch(() => null);
    const j = r ? await r.json().catch(() => null) : null;
    setBusy(false);
    if (r?.ok && j?.ok) setDone(true);
    else setErr(j?.error ?? t('appeal.sendFailed'));
  };

  const field =
    'rounded-btn border border-line-2 bg-ink-850 px-3.5 text-[14px] text-fg outline-none placeholder:text-fg-4 focus:border-sel-border';

  return (
    <>
      <h1 className="text-h1">{t('appeal.heading')}</h1>
      <p className="-mt-2 text-[14px] leading-[1.55] text-fg-3">{t('appeal.intro')}</p>

      {done ? (
        <div className="flex flex-col gap-1.5 rounded-card border border-sel-border bg-sel-fill p-5">
          <span className="text-[16px] font-semibold">{t('appeal.receivedTitle')}</span>
          <span className="text-[14px] leading-[1.5] text-fg-2">{t('appeal.receivedBody')}</span>
        </div>
      ) : (
        <>
          <input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            type="email"
            placeholder={t('appeal.emailPlaceholder')}
            aria-label={t('appeal.emailLabel')}
            className={`h-[46px] ${field}`}
          />
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={4}
            placeholder={t('appeal.textPlaceholder')}
            aria-label={t('appeal.textLabel')}
            className={`resize-y py-3 leading-[1.5] ${field}`}
          />
          <button
            type="button"
            onClick={submit}
            disabled={busy}
            className="tap flex h-[46px] items-center self-start rounded-btn bg-green px-5 text-[14px] font-semibold text-ink-950 disabled:opacity-40"
          >
            {busy ? t('appeal.sending') : t('appeal.send')}
          </button>
          {err && (
            <span role="alert" className="text-[13px] text-danger">
              {err}
            </span>
          )}
        </>
      )}
    </>
  );
}

'use client';

import Link from 'next/link';
import { useState } from 'react';
import { NCII_PUBLIC_LABEL } from '@/lib/legal/tida';
import { PUBLIC_REPORT_TYPES } from '@/lib/safety/reasons';
import { useTranslations } from 'next-intl';

/** Public "Report or request removal" (Piroka_Help → Report content). No account needed; posts to /api/help/report. */
export function ReportForm() {
  const t = useTranslations('help');
  const [type, setType] = useState('');
  const [link, setLink] = useState('');
  const [text, setText] = useState('');
  const [email, setEmail] = useState('');
  const [signature, setSignature] = useState('');
  const [capacity, setCapacity] = useState<'self' | 'authorized'>('self');
  const [goodFaith, setGoodFaith] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [id, setId] = useState<string | null>(null);
  const [deadlineAt, setDeadlineAt] = useState<string | null>(null);

  const ncii = type === NCII_PUBLIC_LABEL;

  const submit = async () => {
    if (!type || text.trim().length < 4) return setErr(t('report.chooseReason'));
    if (ncii && !link.trim()) return setErr(t('report.nciiLocateError'));
    if (ncii && !email.trim()) return setErr(t('report.nciiEmailError'));
    if (ncii && signature.trim().length < 2) return setErr(t('report.nciiSignatureError'));
    if (ncii && !goodFaith) return setErr(t('report.nciiGoodFaithError'));
    setErr(null);
    setBusy(true);
    const r = await fetch('/api/help/report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type,
        link: link.trim() || undefined,
        text: text.trim(),
        email: email.trim() || undefined,
        ...(ncii ? { tida: { signature: signature.trim(), capacity, goodFaith } } : {}),
      }),
    }).catch(() => null);
    const j = r ? await r.json().catch(() => null) : null;
    setBusy(false);
    if (r?.ok && j?.id) {
      setId(j.id);
      setDeadlineAt(typeof j.deadlineAt === 'string' ? j.deadlineAt : null);
    } else setErr(j?.error ?? t('report.sendFailed'));
  };

  const field =
    'rounded-btn border border-line-2 bg-ink-850 px-3.5 text-[14px] text-fg outline-none placeholder:text-fg-4 focus:border-sel-border';

  return (
    <>
      <h1 className="text-h1">{t('report.heading')}</h1>
      <p className="-mt-2 text-[14px] leading-[1.55] text-fg-3">{t('report.intro')}</p>

      {id ? (
        <div className="flex flex-col gap-1.5 rounded-card border border-sel-border bg-sel-fill p-5">
          <span className="text-[16px] font-semibold">{t('report.receivedTitle', { id })}</span>
          <span className="text-[14px] leading-[1.5] text-fg-2">{t('report.receivedBody')}</span>
          {deadlineAt && (
            <span className="text-[13px] leading-[1.5] text-fg-3">
              {t('report.nciiReceivedDeadline', {
                deadline: new Date(deadlineAt).toLocaleString(),
              })}
            </span>
          )}
        </div>
      ) : (
        <>
          <div className="grid gap-2 [grid-template-columns:repeat(auto-fit,minmax(200px,1fr))]">
            {PUBLIC_REPORT_TYPES.map((t) => {
              const on = type === t;
              return (
                <button
                  key={t}
                  type="button"
                  aria-pressed={on}
                  onClick={() => (setType(t), setErr(null))}
                  className={`rounded-btn border p-3.5 text-left text-[13px] font-medium text-fg ${
                    on ? 'border-sel-border bg-sel-fill' : 'border-line-2 bg-transparent'
                  }`}
                >
                  {t}
                </button>
              );
            })}
          </div>
          {ncii && (
            <div className="flex flex-col gap-3 rounded-card border border-sel-border bg-sel-fill/40 p-4">
              <div className="flex flex-col gap-1">
                <span className="text-[14px] font-semibold">{t('report.nciiHeading')}</span>
                <span className="text-[12px] leading-[1.55] text-fg-3">{t('report.nciiIntro')}</span>
              </div>

              <label className="flex flex-col gap-1.5 text-[12px] text-fg-3">
                {t('report.nciiCapacityLabel')}
                <select
                  value={capacity}
                  onChange={(e) => setCapacity(e.target.value as 'self' | 'authorized')}
                  className={`h-[46px] ${field}`}
                >
                  <option value="self">{t('report.nciiCapacitySelf')}</option>
                  <option value="authorized">{t('report.nciiCapacityAuthorized')}</option>
                </select>
              </label>

              <input
                value={signature}
                onChange={(e) => setSignature(e.target.value)}
                placeholder={t('report.nciiSignaturePlaceholder')}
                aria-label={t('report.nciiSignatureLabel')}
                autoComplete="name"
                className={`h-[46px] ${field}`}
              />

              <label className="flex gap-2.5 text-[12px] leading-[1.5] text-fg-2">
                <input
                  type="checkbox"
                  checked={goodFaith}
                  onChange={(e) => setGoodFaith(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-green"
                />
                <span>{t('report.nciiGoodFaith')}</span>
              </label>
            </div>
          )}
          <input
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder={ncii ? t('report.nciiLinkPlaceholder') : t('report.profilePlaceholder')}
            aria-label={t('report.profileLabel')}
            className={`h-[46px] ${field}`}
          />
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={4}
            placeholder={ncii ? t('report.nciiWhatPlaceholder') : t('report.whatPlaceholder')}
            aria-label={t('report.whatLabel')}
            className={`resize-y py-3 leading-[1.5] ${field}`}
          />
          <input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            type="email"
            placeholder={ncii ? t('report.nciiEmailPlaceholder') : t('report.emailPlaceholder')}
            aria-label={t('report.emailLabel')}
            className={`h-[46px] ${field}`}
          />
          <button
            type="button"
            onClick={submit}
            disabled={busy}
            className="tap flex h-[46px] items-center self-start rounded-btn bg-green px-5 text-[14px] font-semibold text-ink-950 disabled:opacity-40"
          >
            {busy ? t('report.sending') : ncii ? t('report.nciiSend') : t('report.send')}
          </button>
          {err && (
            <span role="alert" className="text-[13px] text-danger">
              {err}{' '}
              {err.includes('unavailable') && (
                <Link href="/help/support" className="text-green">
                  {t('report.talkToPerson')}
                </Link>
              )}
            </span>
          )}
        </>
      )}
    </>
  );
}

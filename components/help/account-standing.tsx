'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';

// Durations state what the moderation backend enforces (app/api/admin/mod-action: limit = 7 days, suspend = 30 days).

type StandingData = {
  step: string | null;
  holdActive: boolean;
  deleted: boolean;
  limitedUntil: string | null;
  action: {
    id: string;
    step: string;
    reason: string;
    ruleRef: string;
    createdAt: string;
    expiresAt: string | null;
  } | null;
  appeals: { actionId: string; status: string; createdAt: string }[];
};

/**
 * Account standing (Piroka_Help → Account standing). Reads the member's real
 * standing from /api/me/standing: the governing moderation action with its
 * reason and rule, any protective hold, and the member's appeals. The appeal
 * form files against the governing action (one appeal per action). Members
 * who cannot sign in are pointed at the public appeal form, which needs no
 * session.
 */
export function AccountStanding() {
  const t = useTranslations('help');
  const [state, setState] = useState<'loading' | 'signed-out' | 'ready'>('loading');
  const [data, setData] = useState<StandingData | null>(null);
  const [appealText, setAppealText] = useState('');
  const [appealState, setAppealState] = useState<'idle' | 'busy' | 'filed' | 'error'>('idle');

  useEffect(() => {
    let live = true;
    fetch('/api/me/standing', { cache: 'no-store' })
      .then(async (r) => {
        if (!live) return;
        if (r.status === 401) return setState('signed-out');
        if (!r.ok) return setState('signed-out');
        setData((await r.json()) as StandingData);
        setState('ready');
      })
      .catch(() => live && setState('signed-out'));
    return () => {
      live = false;
    };
  }, []);

  const LADDER = [
    { n: t('standing.stepLabel', { n: 1 }), t: t('standing.warningTitle'), d: t('standing.warningBody') },
    { n: t('standing.stepLabel', { n: 2 }), t: t('standing.limitedTitle'), d: t('standing.limitedBody') },
    { n: t('standing.stepLabel', { n: 3 }), t: t('standing.suspendedTitle'), d: t('standing.suspendedBody') },
    { n: t('standing.stepLabel', { n: 4 }), t: t('standing.removedTitle'), d: t('standing.removedBody') },
  ];

  const fileAppeal = async () => {
    if (appealText.trim().length < 4) return;
    setAppealState('busy');
    const r = await fetch('/api/me/appeals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ body: appealText.trim() }),
    }).catch(() => null);
    if (r?.ok) {
      setAppealState('filed');
    } else {
      setAppealState('error');
    }
  };

  const fmtDate = (iso: string) =>
    new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });

  const stepStateText = (d: StandingData): string | null => {
    switch (d.step) {
      case 'warning':
        return t('standing.stateWarning');
      case 'limited':
        return d.limitedUntil
          ? t('standing.stateLimited', { date: fmtDate(d.limitedUntil) })
          : t('standing.stateLimitedNoDate');
      case 'suspended':
        return t('standing.stateSuspended');
      case 'removed':
        return t('standing.stateRemoved');
      default:
        return null;
    }
  };

  const appealForAction = data?.action
    ? data.appeals.find((a) => a.actionId === data.action?.id)
    : undefined;
  const stateText = data ? stepStateText(data) : null;
  const restricted = Boolean(data && (stateText || data.holdActive));

  return (
    <>
      <h1 className="text-h1">{t('standing.heading')}</h1>

      {state === 'loading' && <p className="text-[14px] text-fg-3">{t('standing.loading')}</p>}

      {state === 'signed-out' && (
        <div className="flex flex-col gap-1.5 rounded-card border border-line-1 bg-ink-850 p-5">
          <span className="text-[14px] leading-[1.5] text-fg-2">{t('standing.signInPrompt')}</span>
          <Link href="/help/appeal" className="text-[14px] font-medium text-green">
            {t('standing.noSignInAppeal')}
          </Link>
        </div>
      )}

      {state === 'ready' && data && !restricted && (
        <div className="flex items-center gap-3.5 rounded-card border border-sel-border bg-sel-fill p-[18px]">
          <span className="h-3 w-3 shrink-0 rounded-chip bg-green" />
          <span className="flex flex-col gap-[3px]">
            <span className="text-[16px] font-semibold">{t('standing.goodStanding')}</span>
            <span className="text-[13px] text-fg-2">{t('standing.noRestrictions')}</span>
          </span>
        </div>
      )}

      {state === 'ready' && data && restricted && (
        <div className="flex flex-col gap-3 rounded-card border border-line-2 bg-ink-850 p-5">
          <span className="text-[13px] font-semibold text-fg-3">{t('standing.yourStanding')}</span>
          {stateText && <span className="text-[15px] font-semibold leading-[1.45]">{stateText}</span>}
          {data.holdActive && (
            <span className="text-[14px] leading-[1.5] text-fg-2">{t('standing.holdState')}</span>
          )}
          {data.action && (
            <dl className="flex flex-col gap-1.5 text-[13px] leading-[1.5]">
              <div className="flex gap-2">
                <dt className="w-16 shrink-0 text-fg-4">{t('standing.reasonLabel')}</dt>
                <dd className="text-fg-2">{data.action.reason}</dd>
              </div>
              <div className="flex gap-2">
                <dt className="w-16 shrink-0 text-fg-4">{t('standing.ruleLabel')}</dt>
                <dd className="text-fg-2">{data.action.ruleRef}</dd>
              </div>
              <div className="flex gap-2">
                <dt className="w-16 shrink-0 text-fg-4">{t('standing.dateLabel')}</dt>
                <dd className="text-fg-2">{fmtDate(data.action.createdAt)}</dd>
              </div>
            </dl>
          )}

          {data.action && appealForAction && (
            <p className="text-[14px] leading-[1.5] text-fg-2">
              {appealForAction.status === 'pending' && t('standing.appealPending')}
              {appealForAction.status === 'granted' && t('standing.appealGranted')}
              {appealForAction.status === 'denied' && t('standing.appealDenied')}
            </p>
          )}

          {data.action && !appealForAction && appealState !== 'filed' && (
            <div className="flex flex-col gap-2.5">
              <span className="text-[14px] font-semibold">{t('standing.appealHeading')}</span>
              <textarea
                value={appealText}
                onChange={(e) => setAppealText(e.target.value)}
                rows={4}
                placeholder={t('standing.appealBodyPlaceholder')}
                aria-label={t('standing.appealBodyPlaceholder')}
                className="resize-y rounded-btn border border-line-2 bg-ink-850 px-3.5 py-3 text-[14px] leading-[1.5] text-fg outline-none placeholder:text-fg-4 focus:border-sel-border"
              />
              <button
                type="button"
                onClick={fileAppeal}
                disabled={appealState === 'busy' || appealText.trim().length < 4}
                className="tap flex h-[42px] items-center self-start rounded-btn bg-green px-5 text-[14px] font-semibold text-ink-950 disabled:opacity-40"
              >
                {appealState === 'busy' ? t('standing.appealSending') : t('standing.appealSubmit')}
              </button>
              {appealState === 'error' && (
                <span role="alert" className="text-[13px] text-danger">
                  {t('standing.appealFailed')}
                </span>
              )}
            </div>
          )}
          {appealState === 'filed' && (
            <p className="text-[14px] leading-[1.5] text-fg-2">{t('standing.appealFiled')}</p>
          )}
        </div>
      )}

      {state === 'ready' && data && data.appeals.length > 0 && (
        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-semibold text-fg-3">{t('standing.yourAppeals')}</span>
          {data.appeals.map((a) => (
            <div
              key={a.actionId}
              className="flex items-center justify-between gap-3 rounded-btn border border-line-1 bg-ink-850 px-3.5 py-2.5 text-[13px]"
            >
              <span className="text-fg-3">{fmtDate(a.createdAt)}</span>
              <span className="font-medium text-fg-2">
                {a.status === 'pending' && t('standing.appealPending')}
                {a.status === 'granted' && t('standing.appealGranted')}
                {a.status === 'denied' && t('standing.appealDenied')}
              </span>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-col gap-2.5">
        <span className="text-[13px] font-semibold text-fg-3">{t('standing.howModeration')}</span>
        <div className="grid gap-2 [grid-template-columns:repeat(auto-fit,minmax(150px,1fr))]">
          {LADDER.map((l) => (
            <div key={l.n} className="flex flex-col gap-1 rounded-btn border border-line-1 bg-ink-850 p-3.5">
              <span className="text-[11px] font-bold text-green">{l.n}</span>
              <span className="text-[14px] font-semibold">{l.t}</span>
              <span className="text-[12px] leading-[1.45] text-fg-3">{l.d}</span>
            </div>
          ))}
        </div>
      </div>
      <p className="text-[13px] text-fg-3">{t('standing.appealNote')}</p>
      <Link href="/help/appeal" className="text-[13px] font-medium text-green">
        {t('standing.noSignInAppeal')}
      </Link>
    </>
  );
}

'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { submitAgeCheck } from '@/lib/auth/client';
import { isDeclinedAgeCheck } from '@/lib/age/check-status';
import type { Session } from '@/lib/auth/types';

/** Persona's browser SDK. Pinned version so a silent upstream change can't alter the flow. */
const PERSONA_SDK = 'https://cdn.withpersona.com/dist/persona-v5.4.0.js';

type PersonaClient = { open: () => void; destroy?: () => void };
type PersonaGlobal = {
  Client: new (options: {
    inquiryId: string;
    environmentId: string;
    onReady: () => void;
    onComplete: (args: { inquiryId: string }) => void;
    onCancel?: () => void;
    onError?: (error: unknown) => void;
  }) => PersonaClient;
};

declare global {
  interface Window {
    Persona?: PersonaGlobal;
  }
}

function loadSdk(): Promise<PersonaGlobal> {
  if (window.Persona) return Promise.resolve(window.Persona);
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = PERSONA_SDK;
    script.async = true;
    // Sentinel messages: start() maps them to the translated catalog strings, so the
    // SDK loader stays locale free and the member never sees a hardcoded language.
    script.onload = () =>
      window.Persona ? resolve(window.Persona) : reject(new Error('persona-not-loaded'));
    script.onerror = () => reject(new Error('persona-load-failed'));
    document.head.appendChild(script);
  });
}

/**
 * Runs the age check with whichever provider the server is configured for.
 * Didit: hosted page; we redirect there and it sends the user back to /age/return.
 * Persona: embedded flow; the result is confirmed on the server before the session updates.
 */
export function AgeCheck({ onVerified }: { onVerified: (session: Session) => void }) {
  const t = useTranslations('entry');
  const tGate = useTranslations('ageGate');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // The declined state (QA matrix scenario 4 gap, Dec 20, 2026): the webhook
  // records the outcome on the member's row, and this step reads it back so a
  // member whose check did not pass is told so, plainly, with the retry right
  // below, instead of silently landing back at an unexplained start button.
  const [declined, setDeclined] = useState(false);
  const clientRef = useRef<PersonaClient | null>(null);

  useEffect(() => () => clientRef.current?.destroy?.(), []);

  useEffect(() => {
    let alive = true;
    fetch('/api/age/status', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { status?: string | null } | null) => {
        if (alive && isDeclinedAgeCheck(j?.status)) setDeclined(true);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const start = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await fetch('/api/age/start', { method: 'POST' });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? t('age.startFailed'));
      const started = (await r.json()) as
        | { provider: 'didit'; url: string; sessionId: string }
        | { provider: 'persona'; inquiryId: string };

      if (started.provider === 'didit') {
        try {
          sessionStorage.setItem('piroka_age_session', started.sessionId);
        } catch {}
        window.location.assign(started.url);
        return;
      }

      const environmentId = process.env.NEXT_PUBLIC_PERSONA_ENVIRONMENT_ID;
      if (!environmentId) throw new Error(t('age.notConfigured'));
      const { inquiryId } = started;

      const Persona = await loadSdk();
      clientRef.current = new Persona.Client({
        inquiryId,
        environmentId,
        onReady: () => clientRef.current?.open(),
        onComplete: async ({ inquiryId: done }) => {
          try {
            onVerified(await submitAgeCheck('id', done));
          } catch (e) {
            setError(e instanceof Error ? e.message : t('age.didNotPass'));
          } finally {
            setBusy(false);
          }
        },
        onCancel: () => setBusy(false),
        onError: () => {
          setError(t('age.interrupted'));
          setBusy(false);
        },
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : '';
      setError(
        msg === 'persona-not-loaded'
          ? t('age.notLoaded')
          : msg === 'persona-load-failed'
            ? t('age.loadFailed')
            : msg || t('age.startFailed'),
      );
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      {declined && (
        <div
          role="status"
          className="flex flex-col gap-1 rounded-input border border-danger/40 bg-danger/10 px-3 py-2.5"
        >
          <p className="text-[13px] font-semibold text-fg">{tGate('declinedTitle')}</p>
          <p className="text-[12px] leading-relaxed text-fg-3">{tGate('declinedBody')}</p>
        </div>
      )}
      <button
        type="button"
        onClick={start}
        disabled={busy}
        className="h-11 rounded-input bg-white text-[14px] font-semibold text-ink-950 disabled:opacity-60"
      >
        {busy ? t('age.opening') : t('age.start')}
      </button>
      {error && <span className="text-[12px] text-fg-3">{error}</span>}
    </div>
  );
}

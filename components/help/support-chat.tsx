'use client';

import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

type Msg = { me: boolean; text: string };

const LANGS = [
  { code: 'en', label: 'English', api: 'EN' },
  { code: 'pt-BR', label: 'Português', api: 'PT' },
  { code: 'es', label: 'Español', api: 'ES' },
] as const;

/**
 * Ana, the guided support helper. Her copy comes from the `support` catalog in the member's
 * chosen language, and the language toggle on this page drives the same global setting as the
 * Settings selector (the `piroka_locale` cookie plus the profile mirror), so the whole screen,
 * chips included, always speaks one language. The app has no assistant backend, so Ana's reply
 * is the honest auto acknowledgement a human team would send; it never pretends a person has
 * already read the message.
 */
export function SupportChat() {
  const locale = useLocale();
  const t = useTranslations('support');
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [msgs, setMsgs] = useState<Msg[]>([{ me: false, text: t('greeting') }]);
  const [draft, setDraft] = useState('');
  const [typing, setTyping] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const openedRef = useRef(false);
  const greetedLocaleRef = useRef(locale);

  const topics = [t('topics.hacked'), t('topics.harassing'), t('topics.banned'), t('topics.billing')];

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [msgs, typing]);

  // A language switch re-renders this screen from the catalog. Until the member has written
  // anything, the lone greeting follows the new language; after that the history stays as it
  // was written, like a real conversation, and new replies arrive in the new language.
  useEffect(() => {
    if (greetedLocaleRef.current !== locale) {
      greetedLocaleRef.current = locale;
      if (!openedRef.current) setMsgs([{ me: false, text: t('greeting') }]);
    }
  }, [locale, t]);

  const changeLanguage = (code: string) => {
    if (code === locale) return;
    try {
      document.cookie = `piroka_locale=${code}; path=/; max-age=31536000; samesite=lax`;
    } catch {}
    fetch('/api/me/language', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ language: code }),
    }).catch(() => {});
    startTransition(() => router.refresh());
  };

  const say = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || typing) return;
    setMsgs((m) => [...m, { me: true, text: trimmed }]);
    setDraft('');
    setTyping(true);
    // Open one real support ticket for the conversation so the team can follow up (fire-and-forget).
    if (!openedRef.current) {
      openedRef.current = true;
      const apiLang = LANGS.find((l) => l.code === locale)?.api ?? 'EN';
      void fetch('/api/support', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: trimmed.slice(0, 120), body: trimmed, lang: apiLang }),
      }).catch(() => {});
    }
    const ack = t('ack');
    setTimeout(() => {
      setTyping(false);
      setMsgs((m) => [...m, { me: false, text: ack }]);
    }, 1200);
  };

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <span className="flex flex-col gap-1">
          <h1 className="text-h1">{t('title')}</h1>
          <span className="text-[14px] text-fg-3">{t('tag')}</span>
        </span>
        <div className="flex gap-1 rounded-input bg-ink-800 p-1" role="tablist" aria-label={t('languageLabel')}>
          {LANGS.map((lang) => (
            <button
              key={lang.code}
              type="button"
              role="tab"
              aria-selected={locale === lang.code}
              onClick={() => changeLanguage(lang.code)}
              className={`h-8 rounded-input px-3 text-[12px] font-semibold text-fg ${locale === lang.code ? 'bg-ink-750' : ''}`}
            >
              {lang.label}
            </button>
          ))}
        </div>
      </div>

      <div className="glass flex flex-col overflow-hidden rounded-card">
        <div className="flex items-center gap-3 border-b border-line-1 px-4 py-3.5">
          <span className="flex h-[38px] w-[38px] items-center justify-center rounded-chip border border-sel-border bg-ink-750 text-[14px] font-bold text-green">
            A
          </span>
          <span className="flex flex-col gap-0.5">
            <span className="text-[14px] font-semibold">{t('anaName')}</span>
            <span className="text-[12px] text-fg-3">{t('status')}</span>
          </span>
        </div>
        <div
          ref={scrollRef}
          className="flex h-[340px] flex-col gap-2.5 overflow-y-auto overflow-x-hidden p-4"
        >
          {msgs.map((m, i) =>
            m.me ? (
              <div
                key={i}
                className="max-w-[80%] self-end rounded-card rounded-br-input bg-green px-3.5 py-2.5 text-[14px] font-medium leading-[1.5] text-ink-950"
              >
                {m.text}
              </div>
            ) : (
              <div
                key={i}
                className="max-w-[80%] self-start rounded-card rounded-bl-input bg-ink-800 px-3.5 py-2.5 text-[14px] leading-[1.5]"
              >
                {m.text}
              </div>
            ),
          )}
          {typing && (
            <div
              className="flex gap-1.5 self-start rounded-card rounded-bl-input bg-ink-800 p-3.5"
              aria-label={t('typing')}
            >
              {[0, 0.15, 0.3].map((d) => (
                <span
                  key={d}
                  className="h-1.5 w-1.5 rounded-chip bg-fg"
                  style={{ animation: `piDot 1.2s ${d}s infinite` }}
                />
              ))}
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5 px-4 pb-2.5">
          {topics.map((topic) => (
            <button key={topic} type="button" onClick={() => say(topic)} className="chip">
              {topic}
            </button>
          ))}
        </div>
        <div className="flex gap-2 border-t border-line-1 px-4 pb-4 pt-3">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && say(draft)}
            placeholder={t('placeholder')}
            aria-label={t('placeholder')}
            className="h-[46px] min-w-0 flex-1 rounded-btn border border-line-2 bg-ink-800 px-3.5 text-[14px] text-fg outline-none placeholder:text-fg-4 focus:border-sel-border"
          />
          <button
            type="button"
            onClick={() => say(draft)}
            className="tap h-[46px] rounded-btn bg-fg px-[18px] text-[14px] font-semibold text-ink-950"
          >
            {t('send')}
          </button>
        </div>
      </div>
      <Link
        href="/help/report"
        className="tap-link flex items-center gap-1.5 text-[13px] font-medium text-green"
      >
        {t('cta')}
      </Link>
      <span className="text-[12px] text-fg-4">{t('note')}</span>
    </>
  );
}

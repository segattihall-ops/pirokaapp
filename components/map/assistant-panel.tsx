'use client';

import { useEffect, useRef, useState } from 'react';
import { MAP_ICON_PATHS } from '@/lib/design/icon-paths';
import type { NearbyPerson } from '@/app/api/nearby/route';
import { distanceLabel, intentMeta } from '@/lib/geo/client';
import { parseSmartQuery, type Filters } from './filters';
import { useTranslations } from 'next-intl';

type Msg = { bot?: boolean; me?: boolean; text: string; cards?: NearbyPerson[] };

const SUGGESTION_KEYS = ['suggestionHosting', 'suggestionVers', 'suggestionOpener', 'suggestionSafe'] as const;

/**
 * The π assistant. It reads your words, sets the map filters (same on-device parser as the Filter sheet),
 * and surfaces the closest matching people as tappable cards. Harm-reduction answers are built in;
 * it never helps find or arrange drugs. Chats are not stored.
 */
export function AssistantPanel({
  people,
  premium,
  onApply,
  onOpenPerson,
  onClose,
}: {
  people: NearbyPerson[];
  premium: boolean;
  onApply: (f: Filters, chip: 'all' | 'now' | 'tonight' | 'hosting' | 'visitors') => void;
  onOpenPerson: (id: string) => void;
  onClose: () => void;
}) {
  const t = useTranslations('assistantPanel');
  const [msgs, setMsgs] = useState<Msg[]>([
    {
      bot: true,
      text: t('greeting'),
    },
  ]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [msgs, busy]);

  const answer = (q: string): Msg => {
    const ql = q.toLowerCase();
    if (/(drug|chems?|\bpnp\b|party ?n ?play|meth|\bghb\b|\btina\b|molly|coke)/.test(ql)) {
      return {
        bot: true,
        text: t('drugsAnswer'),
      };
    }
    if (/(opener|what.*say|message|text|first)/.test(ql)) {
      return {
        bot: true,
        text: t('openerAnswer'),
      };
    }
    if (/(safe|safety|risky|danger)/.test(ql)) {
      return {
        bot: true,
        text: t('safetyAnswer'),
      };
    }
    const parsed = parseSmartQuery(q);
    onApply(parsed.filters, parsed.chip ?? 'all');
    const cards = people
      .filter((p) => p.intent && p.intent !== 'looking')
      .sort((a, b) => a.distanceM - b.distanceM)
      .slice(0, 3);
    const lead = /^try/i.test(parsed.note) ? '' : `${parsed.note}. `;
    return {
      bot: true,
      text: cards.length ? `${lead}${t('closestLead')}` : `${lead}${t('noMatch')}`,
      cards,
    };
  };

  const send = (text: string) => {
    const q = text.trim();
    if (!q || busy) return;
    setMsgs((m) => [...m, { me: true, text: q }]);
    setDraft('');
    setBusy(true);
    // Mirror the prototype's brief "thinking" beat; the reply is computed on-device so nothing leaves the browser.
    window.setTimeout(() => {
      setMsgs((m) => [...m, answer(q)]);
      setBusy(false);
    }, 500);
  };

  return (
    <section
      aria-label={t('aria')}
      className="glass fixed inset-0 z-50 flex h-dvh w-full flex-col overflow-hidden rounded-none shadow-panel rail:inset-x-auto rail:bottom-4 rail:right-4 rail:top-auto rail:h-[min(560px,70dvh)] rail:w-[390px] rail:rounded-sheet"
    >
      <div className="flex items-center justify-between border-b border-line-1 px-4 py-3.5">
        <span className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full border border-sel-border bg-ink-950 font-bold text-green">
            π
          </span>
          <span className="flex flex-col">
            <span className="text-[14px] font-semibold">πroka</span>
            <span className="text-[11px] text-green">{premium ? t('knowsYourType') : t('online')}</span>
          </span>
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('close')}
          className="tap flex h-9 w-9 items-center justify-center rounded-full border border-line-2 text-fg-3 hover:text-fg"
        >
          ×
        </button>
      </div>
      <div ref={scrollRef} className="flex flex-1 flex-col gap-2.5 overflow-y-auto p-4">
        {msgs.map((m, i) => (
          <div key={i} className={`flex flex-col gap-1.5 ${m.me ? 'items-end' : 'items-start'}`}>
            <div
              className={`max-w-[88%] rounded-2xl px-3 py-2 text-[13px] leading-relaxed ${
                m.me
                  ? 'rounded-br-md bg-green font-medium text-ink-950'
                  : 'rounded-bl-md border border-line-1 bg-white/[0.06]'
              }`}
            >
              {m.text}
            </div>
            {m.cards?.map((c) => {
              const meta = intentMeta(c.intent);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onOpenPerson(c.id)}
                  className="tap flex w-full items-center justify-between gap-2.5 rounded-input border border-[rgba(255,255,255,0.1)] bg-[rgba(255,255,255,0.04)] px-3 py-2 text-left text-[13px] shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] backdrop-blur-md transition-colors hover:border-sel-border"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ background: meta?.color ?? '#78847F' }}
                    />
                    <span className="truncate">
                      {c.handle ? `@${c.handle}` : t('anonymous')} · {meta?.label ?? t('nearby')}
                    </span>
                  </span>
                  <span className="shrink-0 text-[12px] text-green">{distanceLabel(c.distanceM)}</span>
                </button>
              );
            })}
          </div>
        ))}
        {busy && (
          <div className="flex gap-1.5 self-start rounded-2xl rounded-bl-md border border-line-1 bg-white/[0.06] px-3.5 py-3">
            {[0, 0.15, 0.3].map((d) => (
              <span
                key={d}
                className="h-1.5 w-1.5 rounded-full bg-fg"
                style={{ animation: `piDot 1.2s ${d}s infinite` }}
              />
            ))}
          </div>
        )}
        {msgs.length === 1 && !busy && (
          <div className="flex flex-wrap gap-1.5">
            {SUGGESTION_KEYS.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => send(t(k))}
                className="rounded-chip border border-line-2 bg-white/[0.04] px-3 py-1.5 text-[12px] font-medium hover:border-sel-border"
              >
                {t(k)}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="flex gap-2 border-t border-line-1 p-3">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && send(draft)}
          placeholder={t('placeholder')}
          aria-label={t('messageAria')}
          className="input h-11 min-w-0 flex-1 rounded-chip"
        />
        <button type="button" aria-label={t('send')} onClick={() => send(draft)} disabled={!draft.trim() || busy} className="group flex h-11 w-11 shrink-0 items-center justify-center rounded-full disabled:opacity-50">
          <span className="btn-primary-glow flex h-10 w-10 items-center justify-center rounded-full text-ink-950"><svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round"><path d={MAP_ICON_PATHS.sendArrow} /></svg></span>
        </button>
      </div>
    </section>
  );
}

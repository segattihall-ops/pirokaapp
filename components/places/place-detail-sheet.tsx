'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Sheet } from '@/components/map/status-sheet';
import type { PlaceDetail } from '@/app/api/places/[id]/route';
import type { PlaceChatMessage } from '@/app/api/places/[id]/chat/route';
import { distanceLabel, timeLeft } from '@/lib/geo/client';
import { useTranslations } from 'next-intl';
import { Flame, KIND_LABEL, PlaceBadge, crowdWord, etaLabel, fmtHour } from './place-glyphs';

const CHAT_POLL_MS = 30_000;

export function PlaceDetailSheet({
  placeId,
  distanceM,
  onClose,
  onCheckin,
  onGoing,
  onLeave,
  onChanged,
  busy,
}: {
  placeId: string;
  distanceM: number | null;
  onClose: () => void;
  onCheckin: () => Promise<void>;
  onGoing: () => void;
  onLeave: () => Promise<void>;
  onChanged?: () => void;
  busy: boolean;
}) {
  const t = useTranslations('placesScreen.detail');
  const [d, setD] = useState<PlaceDetail | null>(null);
  const [err, setErr] = useState('');
  const [msgs, setMsgs] = useState<PlaceChatMessage[] | null>(null);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [chatErr, setChatErr] = useState('');
  const [descDraft, setDescDraft] = useState<string | null>(null);
  const [descBusy, setDescBusy] = useState(false);
  const [descErr, setDescErr] = useState('');
  const [reported, setReported] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const r = await fetch(`/api/places/${placeId}`, { cache: 'no-store' }).catch(() => null);
    if (!r) return setErr(t('couldNotLoad'));
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return setErr(j.error ?? t('couldNotLoad'));
    setD(j as PlaceDetail);
  }, [placeId]);

  const loadChat = useCallback(async () => {
    const r = await fetch(`/api/places/${placeId}/chat`, { cache: 'no-store' }).catch(() => null);
    if (!r?.ok) return setMsgs((m) => m ?? []);
    const j = (await r.json()) as { messages: PlaceChatMessage[] };
    setMsgs(j.messages);
  }, [placeId]);

  useEffect(() => {
    load();
    loadChat();
    const t = setInterval(loadChat, CHAT_POLL_MS);
    return () => clearInterval(t);
  }, [load, loadChat]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [msgs?.length]);

  const vote = async () => {
    if (!d) return;
    const r = await fetch(`/api/places/${placeId}/vote`, { method: d.myVote ? 'DELETE' : 'POST' });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return setErr(j.error ?? t('couldNotVote'));
    setD({ ...d, votes: j.votes, popping: j.popping, myVote: j.mine });
    onChanged?.();
  };

  const send = async () => {
    const body = text.trim();
    if (!body) return;
    setSending(true);
    setChatErr('');
    const r = await fetch(`/api/places/${placeId}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ body }),
    });
    setSending(false);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return setChatErr(j.error ?? t('couldNotSend'));
    setText('');
    loadChat();
  };

  const refreshAfter = async (fn: () => Promise<void>) => {
    await fn();
    load();
  };

  const saveDescription = async () => {
    if (!d || descDraft === null) return;
    setDescBusy(true);
    setDescErr('');
    const r = await fetch(`/api/places/${placeId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ description: descDraft.trim() || null }),
    });
    setDescBusy(false);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return setDescErr(j.error ?? t('couldNotSave'));
    setD({ ...d, description: j.description ?? null });
    setDescDraft(null);
    onChanged?.();
  };

  /** Moderation runs through the existing report flow: the report targets the member who
   *  suggested the place, with the place and its current description named in the details. */
  const reportPlace = async () => {
    if (!d?.createdBy) return;
    const r = await fetch('/api/safety/report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        targetId: d.createdBy,
        reason: 'other',
        details: `Place report: "${d.name}" (${d.id}). Current description: ${d.description ? `"${d.description.slice(0, 500)}"` : '(none)'}`,
      }),
    });
    if (r.ok) setReported(true);
  };

  const mine = d?.my?.kind ?? null;

  return (
    <Sheet onClose={onClose}>
      {err && (
        <p role="alert" className="text-[12px] text-danger">
          {err}
        </p>
      )}
      {!d ? (
        <p className="text-[13px] text-fg-3">{t('loading')}</p>
      ) : (
        <>
          <div className="flex items-start gap-3">
            <PlaceBadge kind={d.kind} here={d.here} going={d.onTheWay} popping={d.popping} size={52} />
            <div className="min-w-0 flex-1">
              <h2 className="flex items-center gap-1.5 text-[20px] font-semibold tracking-[-0.02em]">
                <span className="truncate">{d.name}</span>
                {d.verified ? (
                  <span className="text-[12px] font-bold text-green" aria-label={t('verified')}>
                    ✓
                  </span>
                ) : (
                  <span className="text-[10px] uppercase tracking-[0.1em] text-fg-4">{t('suggested')}</span>
                )}
              </h2>
              <p className="text-[12px] text-fg-3">
                {KIND_LABEL[d.kind] ?? d.kind}
                {distanceM != null ? ` · ${distanceLabel(distanceM)}` : ''}
                {d.address ? ` · ${d.address}` : ''}
              </p>
              <p className="mt-0.5 text-[12px] font-semibold text-fg-2">
                {crowdWord(d.here)}
                {d.popping && (
                  <span className="ml-1.5 inline-flex items-center gap-1 text-danger">
                    <Flame /> {t('popping')}
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {(
              [
                [t('hereNow'), d.here],
                [t('onTheWayLabel'), d.onTheWay],
                [t('visitors'), d.visitors],
                [t('peak'), d.peakHour != null ? fmtHour(d.peakHour) : d.peakHint ?? '—'],
              ] as [string, number | string][]
            ).map(([label, v]) => (
              <div key={label} className="glass flex flex-col items-center rounded-input px-1 py-2 text-center">
                <span className="text-[16px] font-semibold tabular-nums">{v}</span>
                <span className="text-[10px] uppercase tracking-[0.1em] text-fg-4">{label}</span>
              </div>
            ))}
          </div>

          {(d.description || d.mine || d.createdBy) && (
            <section className="flex flex-col gap-1.5">
              <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-fg-3">{t('about')}</p>
              {descDraft !== null && d.mine ? (
                <>
                  <textarea
                    value={descDraft}
                    onChange={(e) => setDescDraft(e.target.value)}
                    placeholder={t('descriptionPlaceholder')}
                    className="input min-h-20 py-2.5 text-[13px]"
                    maxLength={1000}
                    rows={3}
                    autoFocus
                  />
                  {descErr && (
                    <p role="alert" className="text-[12px] text-danger">
                      {descErr}
                    </p>
                  )}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={descBusy}
                      onClick={saveDescription}
                      className="chip chip-selected h-9 flex-1 justify-center"
                    >
                      {descBusy ? t('saving') : t('saveDescription')}
                    </button>
                    <button type="button" onClick={() => setDescDraft(null)} className="chip h-9 flex-1 justify-center">
                      {t('cancel')}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  {d.description ? (
                    <p className="whitespace-pre-wrap text-[13px] leading-snug text-fg-2">{d.description}</p>
                  ) : (
                    <p className="text-[12px] text-fg-4">{t('noDescription')}</p>
                  )}
                  <div className="flex gap-3 text-[12px]">
                    {d.mine && (
                      <button type="button" onClick={() => setDescDraft(d.description ?? '')} className="tap font-semibold text-green">
                        {d.description ? t('editDescription') : t('addDescription')}
                      </button>
                    )}
                    {!d.mine && d.createdBy &&
                      (reported ? (
                        <span className="text-fg-4">{t('reported')}</span>
                      ) : (
                        <button type="button" onClick={reportPlace} className="tap text-fg-4 underline underline-offset-2">
                          {t('reportPlace')}
                        </button>
                      ))}
                  </div>
                </>
              )}
            </section>
          )}

          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => (mine === 'here' ? refreshAfter(onLeave) : refreshAfter(onCheckin))}
              className={`chip h-11 flex-1 justify-center ${mine === 'here' ? 'chip-selected' : ''}`}
            >
              {mine === 'here' ? t('hereWithTime', { time: timeLeft(d.my!.expiresAt) }) : t('checkIn')}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => (mine === 'going' ? refreshAfter(onLeave) : onGoing())}
              className={`chip h-11 flex-1 justify-center ${mine === 'going' ? 'chip-selected' : ''}`}
            >
              {mine === 'going' ? t('goingWithEta', { eta: etaLabel(d.my!.etaAt) }) : t('imGoing')}
            </button>
          </div>
          {mine === 'here' && (
            <button
              type="button"
              onClick={vote}
              aria-pressed={d.myVote}
              className={`tap flex h-11 items-center justify-center gap-2 rounded-btn border text-[13px] font-semibold ${
                d.myVote ? 'border-danger/60 bg-danger/10 text-danger' : 'border-line-3 text-fg'
              }`}
            >
              <Flame size={14} />
              {d.myVote ? t('youSaidPopping') : t('itsPopping')}
              <span className="text-fg-3">
                {t('votesSuffix', { votes: d.votes })}
              </span>
            </button>
          )}

          <section className="flex flex-col gap-2">
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-fg-3">{t('chatHeading')}</p>
            <div ref={listRef} className="flex max-h-56 flex-col gap-1.5 overflow-y-auto rounded-input bg-ink-950/60 p-2">
              {msgs === null ? (
                <p className="text-[12px] text-fg-4">{t('loading')}</p>
              ) : msgs.length === 0 ? (
                <p className="text-[12px] text-fg-4">{t('nobodySaid')}</p>
              ) : (
                msgs.map((m) => (
                  <div key={m.id} className={`flex flex-col ${m.mine ? 'items-end' : 'items-start'}`}>
                    <span
                      className={`max-w-[85%] rounded-[14px] px-3 py-1.5 text-[13px] leading-snug ${
                        m.mine ? 'bg-[linear-gradient(180deg,#63ffc0,#01fb9d_55%,#00e68e)] font-medium text-ink-950 shadow-[inset_0_1px_0_rgba(255,255,255,0.55),0_8px_22px_rgba(0,0,0,0.4),0_0_18px_rgba(1,251,157,0.32)]' : 'glass text-fg'
                      }`}
                    >
                      {m.body}
                    </span>
                    <span className="mt-0.5 text-[10px] text-fg-4">
                      {m.mine ? t('you') : m.name} ·{' '}
                      {new Date(m.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                    </span>
                  </div>
                ))
              )}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                send();
              }}
              className="flex items-center gap-2"
            >
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={280}
                placeholder={t('messagePlaceholder')}
                aria-label={t('messageAria')}
                className="input h-11 flex-1"
              />
              <button
                type="submit"
                disabled={sending || !text.trim()}
                aria-label={t('sendAria')}
                className="btn-primary-glow tap flex h-11 w-11 shrink-0 items-center justify-center rounded-chip text-ink-950 disabled:opacity-40"
              >
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
              </button>
            </form>
            {chatErr && (
              <p role="alert" className="text-[12px] text-danger">
                {chatErr}
              </p>
            )}
            <p className="text-[11px] text-fg-4">{t('chatNote')}</p>
          </section>
        </>
      )}
    </Sheet>
  );
}

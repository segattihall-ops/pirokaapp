'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Avatar } from '@/components/people/user-row';
import { AmbassadorTag } from '@/components/profile/ambassador-tag';
import { getPosition, type Position } from '@/lib/geo/client';

type RoomMessage = {
  id: string;
  userId: string;
  name: string;
  handle: string | null;
  isAmbassador: boolean;
  photo: string | null;
  mine: boolean;
  body: string;
  createdAt: string;
};

type RoomState = {
  city: { slug: string; name: string };
  viewer: { registered: boolean };
  messages: RoomMessage[];
};

const BASE_POLL_MS = 20_000;
const MAX_POLL_MS = 5 * 60_000;
const MAX_FAILURES = 5;

function ago(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}

/**
 * The open city chat room (owner ruling, Dec 19, 2026). Everyone who passed
 * the consent card reads along, anonymous visitors included; the composer is
 * a working input only for registered members. An anonymous visitor gets the
 * register banner in its place, in the same words the map banner uses, and
 * never sees a profile photo: the API already sends none for that viewer, so
 * every avatar here renders as an initial.
 */
export function OpenChatRoom() {
  const tCommon = useTranslations('common');
  const [pos, setPos] = useState<Position | null>(null);
  const [room, setRoom] = useState<RoomState | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [paused, setPaused] = useState(false);

  const posRef = useRef<Position | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const failuresRef = useRef(0);
  const stoppedRef = useRef(false);
  const listRef = useRef<HTMLDivElement | null>(null);

  const scrollToBottom = useCallback(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, []);

  const fetchOnce = useCallback(async (): Promise<boolean> => {
    const p = posRef.current;
    if (!p) return false;
    const r = await fetch(`/api/open-chat?lat=${p.lat}&lon=${p.lon}`, { cache: 'no-store' });
    if (!r.ok) throw new Error(`open chat ${r.status}`);
    const j = (await r.json()) as RoomState;
    setRoom(j);
    return true;
  }, []);

  // Self scheduling poll with backoff, the area board pattern: a flaky
  // network pauses instead of spinning, and the member can resume by hand.
  const schedule = useCallback(
    (delay: number) => {
      if (stoppedRef.current) return;
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(async () => {
        try {
          await fetchOnce();
          failuresRef.current = 0;
          setErr('');
          schedule(BASE_POLL_MS);
        } catch {
          failuresRef.current += 1;
          if (failuresRef.current >= MAX_FAILURES) {
            setPaused(true);
            setErr('Could not reach the room. Updates paused.');
            return;
          }
          schedule(Math.min(BASE_POLL_MS * 2 ** (failuresRef.current - 1), MAX_POLL_MS));
        }
      }, delay);
    },
    [fetchOnce],
  );

  useEffect(() => {
    stoppedRef.current = false;
    let cancelled = false;
    (async () => {
      const p = await getPosition({ ask: false }).catch(() => null);
      if (cancelled || !p) return;
      posRef.current = p;
      setPos(p);
      try {
        await fetchOnce();
        failuresRef.current = 0;
        requestAnimationFrame(scrollToBottom);
      } catch {
        failuresRef.current = 1;
      }
      if (!cancelled) schedule(BASE_POLL_MS);
    })();
    return () => {
      cancelled = true;
      stoppedRef.current = true;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [fetchOnce, schedule, scrollToBottom]);

  const resume = () => {
    failuresRef.current = 0;
    stoppedRef.current = false;
    setPaused(false);
    setErr('');
    schedule(0);
  };

  const send = async () => {
    const body = text.trim();
    if (!pos || !body || busy) return;
    setBusy(true);
    setErr('');
    try {
      const r = await fetch('/api/open-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lat: pos.lat, lon: pos.lon, body }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        setErr(j.error ?? 'Could not post');
        return;
      }
      setText('');
      await fetchOnce();
      requestAnimationFrame(scrollToBottom);
    } catch {
      setErr('Could not post');
    } finally {
      setBusy(false);
    }
  };

  const cityName = room?.city.name ?? 'Dallas';
  const registered = room?.viewer.registered ?? false;

  return (
    <section className="mx-auto flex w-full max-w-[560px] animate-in flex-col gap-4 px-4 py-6 sm:px-6 sm:py-10">
      <span className="eyebrow">Open chat</span>
      <div>
        <h1 className="text-h2 sm:text-h1">{cityName} open chat</h1>
        <p className="mt-1 text-[13px] leading-snug text-fg-2">
          Everyone can read along. Members can post.
        </p>
      </div>

      <div
        ref={listRef}
        className="glass flex max-h-[52vh] flex-col gap-4 overflow-y-auto rounded-card px-4 py-4"
      >
        {room === null ? (
          <p className="text-[13px] text-fg-3">Loading…</p>
        ) : room.messages.length === 0 ? (
          <p className="text-[13px] leading-snug text-fg-3">
            No messages yet. The first post starts it.
          </p>
        ) : (
          room.messages.map((m) => (
            <div key={m.id} className="flex items-start gap-2.5">
              <Avatar user={{ handle: m.handle, photo: m.photo }} size={36} />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-[13px] font-semibold text-fg">{m.name}</span>
                  {m.isAmbassador && <AmbassadorTag label={tCommon('ambassador')} />}
                  <span className="text-[11px] text-fg-3">{ago(m.createdAt)}</span>
                </p>
                <p className="whitespace-pre-wrap break-words text-[14px] leading-snug text-fg-2">
                  {m.body}
                </p>
              </div>
            </div>
          ))
        )}
      </div>

      {err && (
        <p role="alert" className="text-[12px] text-danger">
          {err}{' '}
          {paused && (
            <button type="button" onClick={resume} className="tap font-semibold text-green">
              Resume
            </button>
          )}
        </p>
      )}

      {room !== null && !registered ? (
        <div className="glass flex items-center gap-2 rounded-chip py-2 pl-4 pr-3">
          <p className="min-w-0 flex-1 text-[12.5px] leading-snug text-fg-2">
            You are browsing anonymously.{' '}
            <Link href="/?signup=1" className="font-semibold text-green">
              Create a free account
            </Link>{' '}
            to post here and keep your chats, photos and connections for next time, on any device.
          </p>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
          className="flex gap-2"
        >
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={`Message ${cityName}…`}
            className="input h-11"
            maxLength={500}
            autoComplete="off"
            aria-label={`Message the ${cityName} open chat`}
          />
          <button
            type="submit"
            disabled={busy || !text.trim()}
            className="btn-primary-glow btn-primary h-11 shrink-0"
          >
            {busy ? '…' : 'Send'}
          </button>
        </form>
      )}
    </section>
  );
}

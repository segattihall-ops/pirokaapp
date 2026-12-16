'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Avatar } from '@/components/people/user-row';
import { MAP_ICON_PATHS } from '@/lib/design/icon-paths';
import { decodeEnvelope, encodeEnvelope } from '@/lib/chat/envelope';
import { fromB64 } from '@/lib/encryption/primitives';
import {
  decryptFromConversation,
  encryptForConversation,
  peerIdentityKey,
  type Envelope,
} from '@/lib/encryption/signal-session';
import { cachePlaintext, getCachedPlaintext } from '@/lib/encryption/signal-store';
import { fingerprint } from '@/lib/encryption/x3dh';
import {
  subscribeToMessages,
  subscribeToTyping,
  type MessageRow,
  type TypingController,
} from '@/lib/realtime/messages';
import { SafetyMenu } from './safety-menu';
import { HealthSharedBanner } from './health-shared-banner';
import { MeetPropose } from './meet-propose';
import { VideoCall } from './video-call';
import { SafeMeetBar } from '@/components/meet/safemeet-bar';
import { prepareImage } from '@/lib/upload/client';
import {
  decryptPhotoBlob,
  encryptPhotoBlob,
  parsePhotoDescriptor,
  type PhotoDescriptor,
} from '@/lib/chat/photo-message';

type Msg = {
  id: number;
  mine: boolean;
  text: string | null;
  photo: PhotoDescriptor | null;
  at: string;
  failed?: boolean;
};

/** One photo inside the thread: fetch the signed blob URL, decrypt on-device, render. */
function PhotoBubble({
  conversationId,
  descriptor,
  blurred,
}: {
  conversationId: string;
  descriptor: PhotoDescriptor;
  blurred: boolean;
}) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    let objectUrl: string | null = null;
    (async () => {
      try {
        const r = await fetch(
          `/api/chat/${conversationId}/photo?key=${encodeURIComponent(descriptor.k)}`,
          { cache: 'no-store' },
        );
        const j = (await r.json().catch(() => ({}))) as { url?: string };
        if (!r.ok || !j.url) throw new Error('sign failed');
        const res = await fetch(j.url);
        if (!res.ok) throw new Error('blob failed');
        const plain = decryptPhotoBlob(descriptor, conversationId, new Uint8Array(await res.arrayBuffer()));
        objectUrl = URL.createObjectURL(plain);
        if (alive) setSrc(objectUrl);
      } catch {
        if (alive) setFailed(true);
      }
    })();
    return () => {
      alive = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [conversationId, descriptor]);

  if (failed) return <p className="text-[13px]">Could not load this photo</p>;
  return (
    <div
      className="relative w-[220px] max-w-full overflow-hidden rounded-[10px] bg-ink-900"
      style={{ aspectRatio: `${descriptor.w} / ${descriptor.h}` }}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt="Photo shared in this conversation"
          className="h-full w-full object-cover"
          style={blurred ? { filter: 'blur(22px)', transform: 'scale(1.15)' } : undefined}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-[12px] text-fg-4">Decrypting photo…</div>
      )}
      {blurred && src && (
        <span className="absolute inset-x-0 bottom-0 bg-ink-950/70 px-2 py-1 text-center text-[10px] text-fg-2">
          Locked until you are mutual, like profile photos
        </span>
      )}
    </div>
  );
}

const outgoingKey = (env: Envelope) => `${env.msg.header.dh}:${env.msg.header.n}`;

export function SignalChat({
  conversationId,
  userId,
  peerUserId,
  peerHandle,
  peerPhoto = null,
}: {
  conversationId: string;
  userId: string;
  peerUserId: string;
  peerHandle: string | null;
  peerPhoto?: string | null;
}) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [peerTyping, setPeerTyping] = useState(false);
  const [safety, setSafety] = useState<string | null>(null);
  const [showSafety, setShowSafety] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const typing = useRef<TypingController | null>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout>>();
  const queue = useRef<Promise<void>>(Promise.resolve());
  const pending = useRef(new Map<string, string>());
  const seen = useRef(new Set<number>());
  const latestAt = useRef<string | null>(null);
  const live = useRef(false);

  // Ratchet state must advance in order: every decrypt goes through one serial queue.
  const enqueue = useCallback((job: () => Promise<void>) => {
    queue.current = queue.current.then(job).catch((e) => console.error(e));
    return queue.current;
  }, []);

  const upsert = (m: Msg) =>
    setMessages((prev) => {
      const i = prev.findIndex((x) => x.id === m.id);
      if (i === -1) return [...prev, m].sort((a, b) => a.at.localeCompare(b.at));
      const next = prev.slice();
      next[i] = m;
      return next;
    });

  const ingest = useCallback(
    (row: MessageRow) =>
      enqueue(async () => {
        if (seen.current.has(row.id)) return;
        seen.current.add(row.id);
        if (!latestAt.current || row.created_at > latestAt.current) latestAt.current = row.created_at;
        const mine = row.sender_id === userId;
        // Photo messages carry a PhotoDescriptor JSON as their plaintext; the image itself is an
        // encrypted blob in storage. A photo whose descriptor does not parse renders as failed.
        const emit = (text: string | null, failed = false) => {
          const photo = row.kind === 'photo' ? parsePhotoDescriptor(text) : null;
          upsert({
            id: row.id,
            mine,
            text: row.kind === 'photo' ? null : text,
            photo,
            at: row.created_at,
            failed: failed || (row.kind === 'photo' && text !== null && photo === null),
          });
        };
        const cached = await getCachedPlaintext(conversationId, String(row.id));
        if (cached !== null) return emit(cached);

        const env = decodeEnvelope<Envelope>(row.ciphertext);
        if (!env || env.v !== 1) return emit(null, true);

        if (mine) {
          const text = pending.current.get(outgoingKey(env)) ?? null;
          if (text !== null) {
            pending.current.delete(outgoingKey(env));
            await cachePlaintext(conversationId, String(row.id), text);
          }
          return emit(text);
        }

        try {
          const text = await decryptFromConversation(conversationId, userId, peerUserId, env);
          await cachePlaintext(conversationId, String(row.id), text);
          emit(text);
        } catch (e) {
          console.warn('decrypt failed', e);
          emit(null, true);
        }
      }),
    [conversationId, userId, peerUserId, enqueue],
  );

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/chat/${conversationId}/messages`, { cache: 'no-store' })
      .then((r) => r.json())
      .then(async (j: { messages?: MessageRow[]; error?: string }) => {
        if (cancelled) return;
        if (j.error) return setError(j.error);
        for (const row of j.messages ?? []) await ingest(row);
        peerIdentityKey(conversationId).then((k) => k && setSafety(fingerprint(fromB64(k))));
      })
      .catch(() => setError('Could not load messages'));

    const unsub = subscribeToMessages(conversationId, ingest, (isLive) => (live.current = isLive));
    typing.current = subscribeToTyping(conversationId, userId, (ids) =>
      setPeerTyping(ids.includes(peerUserId)),
    );

    // Fallback when the realtime socket is blocked (corporate proxies etc.): poll for rows newer than the last seen.
    const poll = setInterval(async () => {
      if (live.current || cancelled || document.hidden) return;
      const qs = latestAt.current ? `?after=${encodeURIComponent(latestAt.current)}` : '';
      const r = await fetch(`/api/chat/${conversationId}/messages${qs}`, { cache: 'no-store' }).catch(
        () => null,
      );
      if (!r?.ok) return;
      const j = (await r.json()) as { messages?: MessageRow[] };
      for (const row of j.messages ?? []) await ingest(row);
    }, 4000);

    return () => {
      cancelled = true;
      clearInterval(poll);
      unsub();
      typing.current?.unsubscribe();
    };
  }, [conversationId, userId, peerUserId, ingest]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, peerTyping]);

  const onType = (v: string) => {
    setInput(v);
    typing.current?.setTyping(true);
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => typing.current?.setTyping(false), 1200);
  };

  const sendPlaintext = async (plaintext: string, kind: 'text' | 'photo') => {
    const env = await encryptForConversation(conversationId, peerUserId, plaintext);
    pending.current.set(outgoingKey(env), plaintext);
    const r = await fetch(`/api/chat/${conversationId}/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ciphertext: encodeEnvelope(env), kind }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error ?? 'Send failed');
    await cachePlaintext(conversationId, String(j.id), plaintext);
    pending.current.delete(outgoingKey(env));
    seen.current.add(j.id);
    upsert({
      id: j.id,
      mine: true,
      text: kind === 'photo' ? null : plaintext,
      photo: kind === 'photo' ? parsePhotoDescriptor(plaintext) : null,
      at: j.created_at,
    });
    if (!safety) peerIdentityKey(conversationId).then((k) => k && setSafety(fingerprint(fromB64(k))));
  };

  const send = async () => {
    const text = input.trim();
    if (!text || sending) return;
    setSending(true);
    setError('');
    try {
      await sendPlaintext(text, 'text');
      setInput('');
      typing.current?.setTyping(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Send failed');
    } finally {
      setSending(false);
    }
  };

  const fileRef = useRef<HTMLInputElement>(null);
  const [photoBusy, setPhotoBusy] = useState(false);

  /** Encrypt the photo on-device, upload only the ciphertext blob, then send its descriptor. */
  const sendPhoto = async (file: File) => {
    if (photoBusy || sending) return;
    setPhotoBusy(true);
    setError('');
    try {
      const prepared = await prepareImage(file, 1600);
      let w = 4;
      let h = 3;
      try {
        const bmp = await createImageBitmap(prepared);
        w = bmp.width;
        h = bmp.height;
        bmp.close();
      } catch {
        /* aspect falls back to 4:3; the rendered image still uses its natural size */
      }
      const { blob, key, nonce } = encryptPhotoBlob(
        new Uint8Array(await prepared.arrayBuffer()),
        conversationId,
      );
      const blobCopy = new Uint8Array(blob.length);
      blobCopy.set(blob);
      const form = new FormData();
      form.set('blob', new Blob([blobCopy.buffer as ArrayBuffer], { type: 'application/octet-stream' }));
      const up = await fetch(`/api/chat/${conversationId}/photo`, { method: 'POST', body: form });
      const uj = (await up.json().catch(() => ({}))) as { key?: string; error?: string };
      if (!up.ok || !uj.key) throw new Error(uj.error ?? 'Photo upload failed');
      const descriptor: PhotoDescriptor = { t: 'photo', k: uj.key, key, nonce, w, h };
      await sendPlaintext(JSON.stringify(descriptor), 'photo');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send that photo');
    } finally {
      setPhotoBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  // The server flips `mutual` once both sides have posted; profile photos follow the same rule,
  // so a peer's chat photo stays blurred until then. Own photos are always clear to their sender.
  const bothPosted = messages.some((m) => m.mine) && messages.some((m) => !m.mine);

  return (
    <div className="mx-auto flex h-[calc(100dvh-66px-var(--safe-bottom))] w-full max-w-[720px] flex-col overflow-hidden rail:h-dvh">
      <header className="relative flex items-center gap-2 border-b border-line-1 px-3 py-2 sm:px-4">
        <Link
          href="/app/chats"
          aria-label="Back"
          className="tap flex items-center justify-center text-[22px] text-fg-3 hover:text-fg"
        >
          ‹
        </Link>
        <Avatar user={{ handle: peerHandle, photo: peerPhoto }} size={34} />
        <button
          type="button"
          onClick={() => setShowSafety((s) => !s)}
          aria-expanded={showSafety}
          className="tap min-w-0 flex-1 rounded-[12px] px-1 text-left hover:bg-ink-850"
        >
          <h1 className="truncate text-[15px] font-semibold">
            {peerHandle ? `@${peerHandle}` : 'Anonymous'}
          </h1>
          <p className="truncate text-[12px] text-fg-3">
            <svg aria-hidden="true" className="mr-1 inline-block align-[-2px]" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
            End-to-end encrypted{peerTyping ? ' · typing…' : ''}
          </p>
        </button>
        <VideoCall conversationId={conversationId} userId={userId} peerHandle={peerHandle} />
        <SafetyMenu peerUserId={peerUserId} peerHandle={peerHandle} conversationId={conversationId} />
      </header>

      <SafeMeetBar conversationId={conversationId} peerHandle={peerHandle} />

      <HealthSharedBanner peerUserId={peerUserId} peerHandle={peerHandle} />

      <MeetPropose conversationId={conversationId} meId={userId} peerHandle={peerHandle} />

      {showSafety && (
        <div className="border-b border-line-1 bg-ink-900 px-4 py-3 text-[12px] text-fg-3">
          <p className="mb-1 font-semibold text-fg-2">Safety number</p>
          {safety ? (
            <p className="font-mono tracking-wider text-fg">{safety}</p>
          ) : (
            <p>Available after the first message is exchanged.</p>
          )}
          <p className="mt-1">
            Compare this with {peerHandle ? `@${peerHandle}` : 'them'} in person to verify nobody is in the
            middle.
          </p>
        </div>
      )}

      <div className="flex-1 space-y-2 overflow-y-auto px-4 py-4">
        {messages.length === 0 && !error && (
          <p className="py-10 text-center text-[13px] text-fg-4">
            No messages yet. Say hi — it&apos;s encrypted before it leaves your device.
          </p>
        )}
        {messages.map((m) => (
          <div key={m.id} className={`flex ${m.mine ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`max-w-[78%] rounded-card px-3.5 py-2 text-[14px] ${
                m.mine ? 'bg-green text-ink-950' : 'glass text-fg'
              } ${m.failed ? 'opacity-60' : ''}`}
            >
              {m.photo ? (
                <PhotoBubble conversationId={conversationId} descriptor={m.photo} blurred={!m.mine && !bothPosted} />
              ) : (
                <p className="whitespace-pre-wrap break-words">
                  {m.text ?? (m.failed ? 'Could not decrypt this message' : 'Sent from another device')}
                </p>
              )}
              <p className={`mt-0.5 text-[10px] ${m.mine ? 'text-ink-950/60' : 'text-fg-4'}`}>
                {new Date(m.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </p>
            </div>
          </div>
        ))}
        <div ref={endRef} />
      </div>

      {error && (
        <p role="alert" className="px-4 pb-1 text-[12px] text-danger">
          {error}
        </p>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
        className="flex gap-2 border-t border-line-1 px-3 py-2.5 sm:px-4"
      >
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          aria-hidden="true"
          tabIndex={-1}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void sendPhoto(f);
          }}
        />
        <button
          type="button"
          aria-label="Send a photo"
          disabled={sending || photoBusy}
          onClick={() => fileRef.current?.click()}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-fg-3 transition-colors hover:text-fg disabled:opacity-50"
        >
          {photoBusy ? (
            <span aria-hidden="true">…</span>
          ) : (
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="8.5" cy="10" r="1.5" /><path d="m5 19 5.5-5.5 3 3L17 13l2 2" /></svg>
          )}
        </button>
        <input
          value={input}
          onChange={(e) => onType(e.target.value)}
          placeholder="Message"
          className="input h-11 min-w-0 flex-1 rounded-chip"
          disabled={sending}
          autoComplete="off"
        />
        <button type="submit" aria-label="Send" disabled={sending || !input.trim()} className="group flex h-11 w-11 shrink-0 items-center justify-center rounded-full disabled:opacity-50">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-green text-ink-950 transition-colors group-hover:bg-green-hover">{sending ? <span aria-hidden="true">…</span> : <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round"><path d={MAP_ICON_PATHS.sendArrow} /></svg>}</span>
        </button>
      </form>
    </div>
  );
}

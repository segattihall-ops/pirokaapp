'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Avatar } from '@/components/people/user-row';
import { ChevronLeftIcon, ImageIcon, LockIcon } from '@/components/map/icons';
import { MAP_ICON_PATHS } from '@/lib/design/icon-paths';
import { decodeEnvelope, encodeEnvelope } from '@/lib/chat/envelope';
import { fromB64 } from '@/lib/encryption/primitives';
import {
  decryptFromConversation,
  encryptForConversation,
  isPeerNotReady,
  peerEncryptionReady,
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
  size = 'bubble',
}: {
  conversationId: string;
  descriptor: PhotoDescriptor;
  blurred: boolean;
  size?: 'bubble' | 'thumb' | 'full';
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
      className={`relative max-w-full overflow-hidden border border-[rgba(255,255,255,0.14)] shadow-[0_10px_24px_rgba(0,0,0,0.45)] bg-ink-900 ${
        size === 'thumb'
          ? 'h-16 w-16 rounded-[10px]'
          : size === 'full'
            ? 'w-[min(88vw,520px)] rounded-[14px]'
            : 'w-[220px] rounded-[10px]'
      }`}
      style={size === 'thumb' ? undefined : { aspectRatio: `${descriptor.w} / ${descriptor.h}` }}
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
  viewerAnonymous = false,
}: {
  conversationId: string;
  userId: string;
  peerUserId: string;
  peerHandle: string | null;
  peerPhoto?: string | null;
  // Chat photos do not apply to anonymous sessions (owner order, Dec 20, 2026):
  // an anonymous viewer gets no photo button, no recent photos strip, and a
  // locked placeholder where a photo message sits. Text messaging is open.
  viewerAnonymous?: boolean;
}) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  // Peer encryption readiness: null = not checked yet (send normally), false = the peer
  // has not published keys yet (their app publishes automatically when they open it).
  // While false, sends queue behind a clear waiting state instead of failing raw.
  const [peerReady, setPeerReady] = useState<boolean | null>(null);
  const [queuedText, setQueuedText] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<Msg | null>(null);
  const [error, setError] = useState('');
  const [peerTyping, setPeerTyping] = useState(false);
  const [safety, setSafety] = useState<string | null>(null);
  const [showSafety, setShowSafety] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const typing = useRef<TypingController | null>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout>>();
  const queue = useRef<Promise<void>>(Promise.resolve());
  const pending = useRef(new Map<string, string>());
  // Send idempotency (QA matrix scenario 12, Dec 20, 2026): one client
  // generated id per composed message. The draft entry survives a failed or
  // dropped send, so the restore and resend path (and the queued auto send)
  // reuses the same id and the server answers with the original message
  // instead of storing a second copy. A successful send clears the entry,
  // and a different text never matches it, so a genuinely new message always
  // gets a fresh id.
  const draftClientId = useRef<{ text: string; id: string } | null>(null);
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

  // Readiness: check once on open, then poll while the peer has no keys yet. The check
  // never consumes a pre-key, so polling is safe. A peer session that already has a
  // session with us counts as ready without any check.
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | undefined;
    const check = async () => {
      const ready = await peerEncryptionReady(peerUserId);
      if (cancelled) return;
      setPeerReady(ready);
      if (ready && timer) {
        clearInterval(timer);
        timer = undefined;
      }
    };
    void check();
    timer = setInterval(() => {
      if (peerReadyRef.current === false) void check();
    }, 5000);
    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [peerUserId]);

  const peerReadyRef = useRef<boolean | null>(null);
  useEffect(() => {
    peerReadyRef.current = peerReady;
  }, [peerReady]);

  const onType = (v: string) => {
    setInput(v);
    typing.current?.setTyping(true);
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => typing.current?.setTyping(false), 1200);
  };

  const clientIdFor = (text: string) => {
    if (draftClientId.current?.text === text) return draftClientId.current.id;
    const id = crypto.randomUUID();
    draftClientId.current = { text, id };
    return id;
  };

  const sendPlaintext = async (plaintext: string, kind: 'text' | 'photo', clientMessageId?: string) => {
    const env = await encryptForConversation(conversationId, peerUserId, plaintext);
    pending.current.set(outgoingKey(env), plaintext);
    const r = await fetch(`/api/chat/${conversationId}/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ciphertext: encodeEnvelope(env),
        kind,
        ...(clientMessageId ? { clientMessageId } : {}),
      }),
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

  const deliver = async (text: string) => {
    setSending(true);
    setError('');
    try {
      await sendPlaintext(text, 'text', clientIdFor(text));
      // The send landed: the next message, even with the same words, is a
      // new composed message and gets a fresh id.
      if (draftClientId.current?.text === text) draftClientId.current = null;
      typing.current?.setTyping(false);
    } catch (e) {
      if (isPeerNotReady(e)) {
        // Never surface the raw setup error: hold the message and let the waiting
        // state below the composer explain, then auto-send when the peer is ready.
        setPeerReady(false);
        setQueuedText(text);
        return;
      }
      throw e;
    } finally {
      setSending(false);
    }
  };

  const send = async () => {
    const text = input.trim();
    if (!text || sending) return;
    setInput('');
    if (peerReady === false) {
      setQueuedText(text);
      return;
    }
    try {
      await deliver(text);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Send failed');
      setInput(text);
    }
  };

  // A queued message goes out on its own the moment the peer's keys appear.
  useEffect(() => {
    if (peerReady !== true || !queuedText || sending) return;
    const text = queuedText;
    setQueuedText(null);
    void deliver(text).catch((e) => {
      setError(e instanceof Error ? e.message : 'Send failed');
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [peerReady, queuedText]);

  const fileRef = useRef<HTMLInputElement>(null);
  const [photoBusy, setPhotoBusy] = useState(false);

  /** Encrypt the photo on-device, upload only the ciphertext blob, then send its descriptor. */
  const sendPhoto = async (file: File) => {
    if (viewerAnonymous || photoBusy || sending) return;
    if (peerReady === false) {
      // The waiting state above the composer explains; a picked file is not queued.
      setError('');
      return;
    }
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
      // One client id for this composed photo message, like text sends.
      await sendPlaintext(JSON.stringify(descriptor), 'photo', crypto.randomUUID());
    } catch (e) {
      if (isPeerNotReady(e)) {
        setPeerReady(false);
        setError('');
      } else {
        setError(e instanceof Error ? e.message : 'Could not send that photo');
      }
    } finally {
      setPhotoBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  // The server flips `mutual` once both sides have posted; profile photos follow the same rule,
  // so a peer's chat photo stays blurred until then. Own photos are always clear to their sender.
  const bothPosted = messages.some((m) => m.mine) && messages.some((m) => !m.mine);

  // The conversation keeps its last 10 photos one tap away, in the order they were sent.
  const chatPhotos = messages.filter((m) => m.photo).slice(-10);

  return (
    <div className="mx-auto flex h-[calc(100dvh-66px-var(--safe-bottom))] w-full max-w-[720px] flex-col overflow-hidden rail:h-dvh">
      <header className="relative flex items-center gap-2 border-b border-line-1 px-3 py-2 sm:px-4">
        <Link
          href="/app/chats"
          aria-label="Back"
          className="tap flex items-center justify-center text-fg-3 transition-colors hover:text-fg"
        >
          <ChevronLeftIcon size={22} />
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
            <span className="mr-1 inline-block align-[-2px]">
              <LockIcon size={12} />
            </span>
            End-to-end encrypted{peerTyping ? ' · typing…' : ''}
          </p>
        </button>
        <VideoCall conversationId={conversationId} userId={userId} peerHandle={peerHandle} />
        <SafetyMenu peerUserId={peerUserId} peerHandle={peerHandle} conversationId={conversationId} />
      </header>

      <SafeMeetBar conversationId={conversationId} peerHandle={peerHandle} />

      <HealthSharedBanner peerUserId={peerUserId} peerHandle={peerHandle} />

      <MeetPropose conversationId={conversationId} meId={userId} peerHandle={peerHandle} />

      {!viewerAnonymous && chatPhotos.length > 0 && (
        <section aria-label="Photos in this chat" className="border-b border-line-1 px-3 py-2 sm:px-4">
          <p className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-fg-3">
            Photos in this chat
          </p>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {chatPhotos.map((m) => (
              <button
                key={m.id}
                type="button"
                aria-label="Open photo"
                onClick={() => setLightbox(m)}
                className="shrink-0 overflow-hidden rounded-[10px]"
              >
                <PhotoBubble
                  conversationId={conversationId}
                  descriptor={m.photo!}
                  blurred={!m.mine && !bothPosted}
                  size="thumb"
                />
              </button>
            ))}
          </div>
        </section>
      )}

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
                m.mine
                  ? 'bg-[linear-gradient(180deg,#4DE2B1,#00D68F_55%,#00B87B)] font-medium text-ink-950 shadow-[inset_0_1px_0_rgba(255,255,255,0.55),0_8px_22px_rgba(0,0,0,0.4),0_0_18px_rgba(0,229,160,0.32)]'
                  : 'glass text-fg'
              } ${m.failed ? 'opacity-60' : ''}`}
            >
              {m.photo ? (
                viewerAnonymous ? (
                  <p className="flex items-center gap-1.5 text-[13px]">
                    <span className="shrink-0">
                      <LockIcon size={13} />
                    </span>
                    Photos are not shown on anonymous visits.
                  </p>
                ) : (
                  <PhotoBubble conversationId={conversationId} descriptor={m.photo} blurred={!m.mine && !bothPosted} />
                )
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

      {peerReady === false && (
        <p role="status" className="glass mx-3 mb-1 rounded-[14px] px-3 py-2 text-[12px] leading-[1.5] text-fg-2 sm:mx-4">
          Secure chat is still setting up. {peerHandle ? `@${peerHandle}` : 'This person'} has not opened
          πroka on a device yet, and their app sets up encryption on its own when they do.
          {queuedText
            ? ' Your message is held here and sends by itself as soon as they are ready.'
            : ' Anything you send now is held here and goes out by itself as soon as they are ready.'}
        </p>
      )}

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
        {!viewerAnonymous && (
          <>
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
                <ImageIcon size={20} />
              )}
            </button>
          </>
        )}
        <input
          value={input}
          onChange={(e) => onType(e.target.value)}
          placeholder="Message"
          className="input h-11 min-w-0 flex-1 rounded-chip"
          disabled={sending}
          autoComplete="off"
        />
        <button type="submit" aria-label="Send" disabled={sending || !input.trim()} className="group flex h-11 w-11 shrink-0 items-center justify-center rounded-full disabled:opacity-50">
          <span className="btn-primary-glow flex h-10 w-10 items-center justify-center rounded-full text-ink-950">{sending ? <span aria-hidden="true">…</span> : <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round"><path d={MAP_ICON_PATHS.sendArrow} /></svg>}</span>
        </button>
      </form>

      {lightbox?.photo && (
        <div
          role="dialog"
          aria-label="Photo"
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink-950/90 p-4"
          onClick={() => setLightbox(null)}
        >
          <PhotoBubble
            conversationId={conversationId}
            descriptor={lightbox.photo}
            blurred={!lightbox.mine && !bothPosted}
            size="full"
          />
          <button
            type="button"
            aria-label="Close photo"
            onClick={() => setLightbox(null)}
            className="badge-glass tap absolute right-4 top-4 h-10 w-10"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}

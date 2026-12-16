'use client';

import { useCallback, useEffect, useState } from 'react';
import type { NearbyPerson } from '@/app/api/nearby/route';
import { Wordmark } from '@/components/logo';
import { pinPhotoBlur } from '@/components/map/pins';
import { getPosition } from '@/lib/geo/client';
import { INTENTS } from '@/lib/intent';
import { approx } from '@/lib/map/pin-anatomy';

const RADIUS_M = 5000; // same radius the map screen requests

type Detail = { photoVerified?: boolean; bio?: string | null } | null;

function Shield({ size = 13 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5z" fill="#01FB9D" />
      <path d="M8.6 12.2l2.4 2.4 4.4-5" fill="none" stroke="#070707" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function DiscoveryClient() {
  const [people, setPeople] = useState<NearbyPerson[] | null>(null);
  const [idx, setIdx] = useState(0);
  const [detail, setDetail] = useState<Detail>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  // Same people source as the map: publish the fuzzed position, then read /api/nearby.
  useEffect(() => {
    let dead = false;
    (async () => {
      const p = await getPosition({ ask: false });
      await fetch('/api/me/location', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lat: p.lat, lng: p.lon }),
      }).catch(() => null);
      const r = await fetch(`/api/nearby?lat=${p.lat}&lon=${p.lon}&radius=${RADIUS_M}`, {
        cache: 'no-store',
      }).catch(() => null);
      const j = r?.ok ? await r.json().catch(() => null) : null;
      if (dead) return;
      // configured:false (no backend) and an empty result both land on the honest empty state.
      setPeople(j?.configured ? (j.people ?? []) : []);
    })();
    return () => {
      dead = true;
    };
  }, []);

  const current = people?.[idx] ?? null;

  // Extra real verification flag (photoVerified) from the same profile endpoint the profile sheet uses.
  useEffect(() => {
    setDetail(null);
    if (!current) return;
    let dead = false;
    fetch(`/api/users/${current.id}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => !dead && setDetail(j))
      .catch(() => null);
    return () => {
      dead = true;
    };
  }, [current]);

  const next = useCallback(() => {
    setNotice('');
    setIdx((i) => i + 1);
  }, []);

  // Like wires to the existing /api/interest endpoint (same one the profile sheet uses), then advances.
  const like = async () => {
    if (!current || busy) return;
    setBusy(true);
    const r = await fetch('/api/interest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: current.id }),
    }).catch(() => null);
    setBusy(false);
    if (r && !r.ok) {
      setNotice('Could not send. Try again.');
      return;
    }
    next();
  };

  // Centre π action wires to the existing /api/favorites endpoint; it does not advance the stack.
  const favourite = async () => {
    if (!current || busy) return;
    setBusy(true);
    const r = await fetch('/api/favorites', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: current.id }),
    }).catch(() => null);
    setBusy(false);
    setNotice(r?.ok ? 'Saved to favourites.' : 'Could not save favourite.');
  };

  // Pass has no endpoint in the product: it only advances locally, nothing is persisted.

  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col gap-4 px-4 py-[calc(20px+var(--safe-top))] pb-6">
      <header className="flex items-center justify-between">
        <Wordmark size={22} />
        <span className="glass rounded-chip px-3 py-1.5 text-[12px] font-semibold text-fg">Intent first</span>
      </header>

      {people === null ? (
        <p className="py-16 text-center text-sm text-fg-3">Loading…</p>
      ) : !current ? (
        <section className="glass flex flex-col items-center gap-3 rounded-hero px-6 py-14 text-center">
          <Wordmark size={30} />
          <h1 className="text-xl font-semibold tracking-[-0.02em]">No one nearby yet</h1>
          <p className="max-w-[320px] text-sm leading-relaxed text-fg-3">
            Discovery shows real people near you, with photos private by default. When someone is nearby and
            live, they will appear here.
          </p>
          <div className="mt-2 grid w-full gap-2 sm:grid-cols-2">
            <TrustCard title="Private by default" body="Photos stay locked until it is mutual." />
            <TrustCard title="Approximate location" body="Only an approximate distance is ever shown." />
          </div>
        </section>
      ) : (
        <>
          <section className="glass relative overflow-hidden rounded-hero">
            <div className="relative aspect-[3/4] w-full bg-ink-800">
              {current.photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={current.photo}
                  alt=""
                  className="h-full w-full object-cover"
                  style={{ filter: `blur(${pinPhotoBlur(current)}px)` }}
                />
              ) : (
                <span className="flex h-full w-full items-center justify-center text-[64px] font-bold text-fg-4">π</span>
              )}
              {pinPhotoBlur(current) > 0 && (
                <span className="absolute inset-x-0 top-1/2 -translate-y-1/2 text-center text-[12px] font-semibold text-fg-2">
                  Locked until mutual
                </span>
              )}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-black/85 to-transparent" />
              {current.verified && (
                <span className="glass absolute left-3 top-3 flex items-center gap-1.5 rounded-chip px-3 py-1.5 text-[12px] font-bold text-fg">
                  <Shield /> Verified
                </span>
              )}
              <div className="absolute inset-x-0 bottom-0 flex flex-col gap-2.5 p-5">
                <h1 className="text-[32px] font-bold leading-none tracking-[-0.03em]">
                  {current.handle ? `@${current.handle}` : 'Anonymous'}
                  {current.age != null && <span className="text-fg-2">, {current.age}</span>}
                </h1>
                <div className="flex flex-wrap gap-1.5">
                  {current.verified && (
                    <span className="flex items-center gap-1.5 rounded-chip bg-green px-2.5 py-1 text-[11px] font-bold text-ink-950">
                      <Shield size={11} /> ID Verified
                    </span>
                  )}
                  {detail?.photoVerified && (
                    <span className="glass flex items-center gap-1.5 rounded-chip px-2.5 py-1 text-[11px] font-bold text-fg">
                      <Shield size={11} /> Photo Verified
                    </span>
                  )}
                  <span className="glass rounded-chip px-2.5 py-1 text-[11px] font-semibold text-fg-2">
                    {approx(current.distanceM)} away
                  </span>
                  <span className="glass rounded-chip px-2.5 py-1 text-[11px] font-semibold text-fg-2">
                    Private by default
                  </span>
                </div>
                {detail?.bio && <p className="text-sm leading-relaxed text-fg-2">{detail.bio}</p>}
                {/* Intent row: the real intent values from lib/intent.ts; this profile's intent is filled green. */}
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(INTENTS).map(([key, meta]) => (
                    <span
                      key={key}
                      className={
                        current.intent === key
                          ? 'rounded-chip bg-green px-3 py-1.5 text-[12px] font-bold text-ink-950 shadow-[0_0_18px_rgba(1,251,157,0.45)]'
                          : 'glass rounded-chip px-3 py-1.5 text-[12px] font-medium text-fg-3'
                      }
                    >
                      {meta.label}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </section>

          <div className="flex items-center justify-center gap-5">
            <button
              type="button"
              onClick={next}
              aria-label="Pass"
              className="glass tap flex h-14 w-14 items-center justify-center rounded-full text-[20px] text-fg-2 transition-colors hover:text-fg"
            >
              ✕
            </button>
            <button
              type="button"
              onClick={favourite}
              disabled={busy}
              aria-label="Save to favourites"
              className="flex h-[68px] w-[68px] items-center justify-center rounded-full bg-green text-[30px] font-bold text-ink-950 shadow-glow transition-colors hover:bg-green-hover disabled:opacity-60"
            >
              π
            </button>
            <button
              type="button"
              onClick={like}
              disabled={busy}
              aria-label="Interested"
              className="glass tap flex h-14 w-14 items-center justify-center rounded-full text-[20px] text-green transition-colors hover:text-fg"
            >
              ♥
            </button>
          </div>
          {notice && <p className="text-center text-xs text-fg-3">{notice}</p>}

          <div className="grid gap-2 sm:grid-cols-2">
            <TrustCard title="Private by default" body="Photos stay blurred and locked until it is mutual." />
            <TrustCard title="Approximate location" body="You only ever see an approximate distance, never an exact place." />
          </div>
        </>
      )}
    </div>
  );
}

function TrustCard({ title, body }: { title: string; body: string }) {
  return (
    <div className="glass rounded-card px-4 py-3.5 text-left">
      <p className="flex items-center gap-1.5 text-[13px] font-bold text-fg">
        <Shield size={12} /> {title}
      </p>
      <p className="mt-1 text-[12px] leading-relaxed text-fg-3">{body}</p>
    </div>
  );
}

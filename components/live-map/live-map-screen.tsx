'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { pirokaStyle } from './basemap-style';
import { detectQuality, type QualitySettings } from './quality';
import { personPinElement, selfPinElement } from './elements';
import { Wordmark } from '@/components/logo';
import { INTENTS } from '@/lib/intent';
import { getPosition } from '@/lib/geo/client';
import { PRESENCE_HEARTBEAT_MS } from '@/lib/geo/presence';
import { pinPhotoBlur } from '@/components/map/pins';
import type { NearbyPerson } from '@/app/api/nearby/route';

/**
 * The immersive live map at /live-map: the Framer immersive build
 * (piroka-finish/immersive) ported into the app after Framer's published
 * runtime proved it cannot composite MapLibre's WebGL canvas. Same visual
 * composition — dark 3D vector map, glass header pill, share-location card,
 * glossy π self pin with radar — and the marketing Home's effects language
 * (liquid glass panels, the chrome wordmark, neon glow actions, piIn/piFade
 * panel entrances) — on the app's own data paths: people from
 * /api/nearby (public fuzzed points only), presence through /api/me/location
 * (server-side fuzz, the public point is all that ever comes back).
 */

const RADIUS_M = 25000;
const FALLBACK_CENTER = { lat: 32.7767, lon: -96.797 }; // launch market: Dallas

type Center = { lat: number; lon: number };

function formatDistance(meters: number): string {
  if (meters < 1000) return 'Under 1 km away';
  const km = meters / 1000;
  return (km < 10 ? km.toFixed(1) : Math.round(km).toString()) + ' km away';
}

function activityLabel(activity: NearbyPerson['activity']): string {
  if (activity === 'active') return 'Active now';
  if (activity === 'recent') return 'Active in the last hour';
  return 'Active earlier today';
}

function VerifiedShield({ size = 17 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" className="shrink-0">
      <path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5z" fill="#01FB9D" />
      <path
        d="M8.6 12.2l2.4 2.4 4.4-5"
        fill="none"
        stroke="#070707"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function LiveMapScreen({ userId }: { userId: string }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<Map<string, maplibregl.Marker>>(new Map());
  const selfMarkerRef = useRef<maplibregl.Marker | null>(null);
  const centerRef = useRef<Center>(FALLBACK_CENTER);
  const sharedRef = useRef(false);

  const [quality] = useState<QualitySettings>(() => detectQuality());
  const [people, setPeople] = useState<NearbyPerson[]>([]);
  const [selected, setSelected] = useState<NearbyPerson | null>(null);
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [interestsSent, setInterestsSent] = useState<Set<string>>(new Set());
  const [publicPoint, setPublicPoint] = useState<Center | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);

  const loadPeople = useCallback(async (center: Center) => {
    const r = await fetch(`/api/nearby?lat=${center.lat}&lon=${center.lon}&radius=${RADIUS_M}`, {
      cache: 'no-store',
    }).catch(() => null);
    if (!r?.ok) {
      setNotice('The map could not load people right now.');
      return;
    }
    const j = (await r.json()) as { configured: boolean; people: NearbyPerson[] };
    if (!j.configured) {
      setPeople([]);
      return;
    }
    setPeople(j.people.filter((p) => p.id !== userId));
  }, [userId]);

  // Map creation: centre on the best position we may read without asking
  // (cached fix, else IP, else Dallas), then load people around it. Nothing
  // is published until the member taps Share my location.
  useEffect(() => {
    let alive = true;
    let map: maplibregl.Map | null = null;
    (async () => {
      const pos = await getPosition({ ask: false });
      if (!alive || !containerRef.current) return;
      const center = { lat: pos.lat, lon: pos.lon };
      centerRef.current = center;
      map = new maplibregl.Map({
        container: containerRef.current,
        style: pirokaStyle(quality.buildings3d),
        center: [center.lon, center.lat],
        zoom: 14.5,
        pitch: quality.pitch,
        bearing: -12,
        maxPitch: 60,
        maxZoom: 17.5,
        minZoom: 10,
        attributionControl: { compact: true },
        pixelRatio: quality.maxPixelRatio,
      });
      map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
      mapRef.current = map;
      void loadPeople(center);
    })();
    return () => {
      alive = false;
      map?.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // People markers, synced against the fetched set.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const seen = new Set<string>();
    people.forEach((person, index) => {
      seen.add(person.id);
      if (markersRef.current.has(person.id)) return;
      const el = personPinElement(person, index);
      el.addEventListener('click', () => setSelected(person));
      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([person.lon, person.lat])
        .addTo(map);
      markersRef.current.set(person.id, marker);
    });
    for (const [id, marker] of markersRef.current.entries()) {
      if (!seen.has(id)) {
        marker.remove();
        markersRef.current.delete(id);
      }
    }
  }, [people]);

  // Self marker at the member's public point only.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !publicPoint) return;
    if (!selfMarkerRef.current) {
      selfMarkerRef.current = new maplibregl.Marker({ element: selfPinElement(quality.radar) })
        .setLngLat([publicPoint.lon, publicPoint.lat])
        .addTo(map);
    } else {
      selfMarkerRef.current.setLngLat([publicPoint.lon, publicPoint.lat]);
    }
  }, [publicPoint, quality.radar]);

  // Favourites the member already has, so the card opens in the right state.
  useEffect(() => {
    (async () => {
      const r = await fetch('/api/favorites', { cache: 'no-store' }).catch(() => null);
      if (!r?.ok) return;
      const j = (await r.json()) as { favorites?: Array<{ id?: string; userId?: string }> };
      const ids = (j.favorites ?? [])
        .map((f) => f.id ?? f.userId)
        .filter((x): x is string => Boolean(x));
      if (ids.length) setFavorites(new Set(ids));
    })();
  }, []);

  const publish = useCallback(async (): Promise<boolean> => {
    const pos = await getPosition({ ask: true, fresh: true });
    if (!pos.precise) {
      setNotice('Location is off. Turn it on to appear on the map.');
      return false;
    }
    const r = await fetch('/api/me/location', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lat: pos.lat, lng: pos.lon }),
    }).catch(() => null);
    if (!r?.ok) {
      const j = r ? ((await r.json().catch(() => null)) as { error?: string } | null) : null;
      setNotice(
        j?.error === 'Age verification required'
          ? 'Finish the 18+ check in the app to appear on the map.'
          : 'We could not place you on the map. Try again in a moment.',
      );
      return false;
    }
    // The location API names the field `lng`; the screen works in `lon`.
    const j = (await r.json()) as { public?: { lat: number; lng: number } };
    if (j.public) {
      const pub: Center = { lat: j.public.lat, lon: j.public.lng };
      sharedRef.current = true;
      setPublicPoint(pub);
      centerRef.current = pub;
      setNotice(null);
      mapRef.current?.flyTo({ center: [pub.lon, pub.lat], zoom: 14.5, duration: 1200 });
      void loadPeople(pub);
      return true;
    }
    return false;
  }, [loadPeople]);

  const shareMyLocation = useCallback(async () => {
    if (sharing) return;
    setSharing(true);
    await publish();
    setSharing(false);
  }, [publish, sharing]);

  // Presence heartbeat on the app's own cadence: renew, republish only when
  // the server says the capture has aged out, and refresh the people set.
  useEffect(() => {
    const id = window.setInterval(async () => {
      if (!sharedRef.current) return;
      const r = await fetch('/api/me/location', { method: 'PATCH', cache: 'no-store' }).catch(
        () => null,
      );
      const j = r?.ok
        ? ((await r.json()) as { locationRefreshRequired?: boolean })
        : null;
      if (j?.locationRefreshRequired) await publish();
      void loadPeople(centerRef.current);
    }, PRESENCE_HEARTBEAT_MS);
    return () => window.clearInterval(id);
  }, [publish, loadPeople]);

  async function toggleFavorite(person: NearbyPerson) {
    const isFav = favorites.has(person.id);
    const r = isFav
      ? await fetch(`/api/favorites/${person.id}`, { method: 'DELETE' }).catch(() => null)
      : await fetch('/api/favorites', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: person.id }),
        }).catch(() => null);
    if (!r?.ok) {
      setNotice('That did not save. Try again.');
      return;
    }
    setFavorites((prev) => {
      const next = new Set(prev);
      if (isFav) next.delete(person.id);
      else next.add(person.id);
      return next;
    });
  }

  async function sendInterest(person: NearbyPerson) {
    const r = await fetch('/api/interest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: person.id }),
    }).catch(() => null);
    if (!r?.ok) {
      setNotice('Interest could not be sent. Try again.');
      return;
    }
    const result = (await r.json()) as { mutual?: boolean; alreadySent?: boolean };
    setInterestsSent((prev) => new Set(prev).add(person.id));
    if (result.mutual) setNotice('It is mutual. Say hello in the app.');
  }

  const selectedBlur = selected ? pinPhotoBlur(selected) : 11;

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-ink-950 font-sans">
      {/* The positioning wrapper stays separate from the MapLibre container:
          maplibre-gl.css sets position:relative on the container it claims,
          which would override an absolute utility on the same element and
          collapse it to zero height. The inner div fills the wrapper. */}
      <div className="absolute inset-0">
        <div ref={containerRef} className="h-full w-full" />
      </div>

      <div className="absolute left-3.5 top-[max(14px,var(--safe-top))] z-[5] animate-[piFade_.5s_ease-out_both]">
        <div className="glass-liquid flex items-center gap-3 rounded-chip px-4 py-2.5">
          <Wordmark size={20} />
          {/* No people count on this surface (owner rule, no public people counts): the
              pill carries a plain Live marker instead of the number it used to show. */}
          <span className="flex items-center gap-1.5 text-[12.5px] font-medium text-fg-2">
            <span
              className="h-[7px] w-[7px] rounded-full bg-green"
              style={{ boxShadow: '0 0 7px rgba(1,251,157,0.9)' }}
            />
            Live
          </span>
        </div>
      </div>

      {!publicPoint ? (
        <div className="absolute bottom-[max(14px,var(--safe-bottom))] left-3.5 z-[5] max-w-[360px] animate-[piIn_.55s_ease-out_.12s_both]">
          <div className="glass-liquid rounded-card p-4">
            <div className="eyebrow">Your place on the map</div>
            <p className="mb-3 mt-2 text-[13.5px] leading-relaxed text-fg-2">
              Share your location to appear. Your exact spot is never shown. The map places you
              inside a wide ring around it, the same privacy rule as the app.
            </p>
            <button
              type="button"
              onClick={shareMyLocation}
              disabled={sharing}
              className="btn-primary-glow min-h-[44px] w-full rounded-btn px-5 text-[15px] font-semibold text-ink-950 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {sharing ? 'Placing you…' : 'Share my location'}
            </button>
          </div>
        </div>
      ) : null}

      {publicPoint && people.length === 0 ? (
        <div className="absolute bottom-[max(14px,var(--safe-bottom))] left-3.5 z-[5] max-w-[360px] animate-[piIn_.55s_ease-out_.12s_both]">
          <div className="glass-liquid rounded-card p-4">
            <div className="eyebrow">Quiet right now</div>
            <p className="mt-2 text-[13.5px] leading-relaxed text-fg-2">
              Nobody is on the map near you yet. Dallas opens first, one neighborhood at a time.
              Your pin is live, and people nearby can find you.
            </p>
          </div>
        </div>
      ) : null}

      {notice ? (
        <div className="absolute bottom-[max(14px,var(--safe-bottom))] right-3.5 z-[6] max-w-[320px] animate-[piFade_.4s_ease-out_both]">
          <div className="glass-liquid rounded-card px-3.5 py-2.5 text-[13px] text-warning">{notice}</div>
        </div>
      ) : null}

      {selected ? (
        <div className="absolute bottom-[max(16px,var(--safe-bottom))] left-1/2 z-[7] w-[min(430px,calc(100%-28px))] -translate-x-1/2 animate-[discCardIn_0.35s_ease-out_both]">
          {/* glass-solid, not glass-hero: this card floats directly over the share
              card and its bright text ghosted through the translucent hero base
              (corrective pass, Dec 19, 2026). */}
          <div className="glass-solid rounded-hero p-[18px]">
            <div className="flex items-center gap-3.5">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-ink-800">
                {selected.photo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={selected.photo}
                    alt=""
                    className="h-full w-full object-cover"
                    style={{ filter: `blur(${selectedBlur}px)`, transform: 'scale(1.25)' }}
                  />
                ) : (
                  <svg
                    width="26"
                    height="26"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="#666"
                    strokeWidth="2"
                    strokeLinecap="round"
                    aria-hidden="true"
                  >
                    <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0" />
                  </svg>
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-[7px]">
                  <span className="truncate text-[17px] font-semibold text-fg">
                    {selected.handle ?? 'πroka member'}
                  </span>
                  {selected.verified ? <VerifiedShield size={17} /> : null}
                </div>
                <div className="mt-[3px] text-[13px] text-fg-2">
                  {formatDistance(selected.distanceM)} · {activityLabel(selected.activity)}
                </div>
                {selected.intent ? (
                  <div
                    className="mt-[3px] text-[13px]"
                    style={{ color: INTENTS[selected.intent]?.color ?? '#cccccc' }}
                  >
                    {INTENTS[selected.intent]?.label ?? selected.intent}
                  </div>
                ) : null}
              </div>
            </div>
            {/* Trust chip row (finishing pass, Dec 19, 2026, per the generated
                reference): the three standing claims of this surface as small
                glass pills above the registration line. */}
            <div className="mt-3 flex flex-wrap gap-1.5">
              <span className="pill-glass">
                <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="#01FB9D" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
                Anonymous pins
              </span>
              <span className="pill-glass">
                <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="#01FB9D" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="4" y="11" width="16" height="10" rx="2" />
                  <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                </svg>
                No photos shown
              </span>
              <span className="pill-glass">
                <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="#01FB9D" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5z" />
                  <path d="M8.6 12.2l2.4 2.4 4.4-5" />
                </svg>
                You control visibility
              </span>
            </div>
            <p className="mt-3 text-[12.5px] leading-relaxed text-fg-3">
              Photos unlock in the app after registration and ID verification.
            </p>
            <div className="mt-3.5 flex gap-2.5">
              <button
                type="button"
                onClick={() => void toggleFavorite(selected)}
                className="btn-secondary flex-1 whitespace-nowrap"
              >
                {favorites.has(selected.id) ? 'Saved' : 'Save'}
              </button>
              <button
                type="button"
                onClick={() => void sendInterest(selected)}
                disabled={interestsSent.has(selected.id)}
                className="btn-primary-glow min-h-[44px] flex-1 whitespace-nowrap rounded-btn px-4.5 text-[14px] font-semibold text-ink-950 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {interestsSent.has(selected.id) ? 'Interest sent' : 'Show interest'}
              </button>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="btn-secondary whitespace-nowrap"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

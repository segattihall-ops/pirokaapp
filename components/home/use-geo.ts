'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';

export type Geo = { lat: number; lon: number };

/** Launch market. Used when neither the device nor the IP lookup gives a position. */
const FALLBACK: Geo = { lat: 32.7767, lon: -96.797 }; // Dallas, TX

/**
 * City name for a device position, from the free keyless BigDataCloud client
 * endpoint. Null when the lookup fails or names no city.
 */
async function reverseGeocodeCity(lat: number, lon: number): Promise<string | null> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`,
      { signal: ctl.signal },
    );
    if (!r.ok) return null;
    const d = (await r.json()) as Record<string, unknown>;
    return (d.city as string) || (d.locality as string) || null;
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

/** One device position fix, or null when geolocation is unavailable, denied or times out. */
function devicePosition(): Promise<Geo | null> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 600000 },
    );
  });
}

/**
 * Location for the homepage map and the city headline. The device position
 * comes first (the browser asks the visitor's permission) and its city is
 * reverse geocoded, so the headline names the city the visitor is really in.
 * When the device gives nothing, a coarse IP lookup, then the launch-market
 * fallback. The precise fix is jittered (~400 m) before it ever touches the
 * canvas.
 */
export function useGeo() {
  const t = useTranslations('entry');
  const locating = t('geoLocating');
  const [geo, setGeo] = useState<Geo | null>(null);
  const [label, setLabel] = useState(locating);
  /** City name from the device reverse geocode or the coarse IP lookup (or the launch-market fallback); null until known. */
  const [city, setCity] = useState<string | null>(null);
  const [precise, setPrecise] = useState(false);
  const alive = useRef(true);

  const set = useCallback((lat: number, lon: number, l: string, p: boolean, c?: string | null) => {
    if (!alive.current) return;
    const j = p ? 0.004 : 0;
    setGeo({ lat: lat + (Math.random() - 0.5) * j, lon: lon + (Math.random() - 0.5) * j });
    setLabel(l);
    if (c) setCity(c);
    setPrecise(p);
  }, []);

  const requestPrecise = useCallback(() => {
    if (!navigator.geolocation) return;
    setLabel((prev) => {
      const restore = prev === locating ? t('geoNearby') : prev;
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const la = pos.coords.latitude;
          const lo = pos.coords.longitude;
          void reverseGeocodeCity(la, lo).then((c) =>
            set(la, lo, c ? t('geoNearCity', { city: c }) : t('geoYourArea'), true, c),
          );
        },
        () => alive.current && setLabel(restore),
        { enableHighAccuracy: false, timeout: 8000, maximumAge: 600000 },
      );
      return locating;
    });
  }, [set, t, locating]);

  useEffect(() => {
    alive.current = true;
    (async () => {
      const tries: [string, (d: Record<string, unknown>) => [number, number, string | undefined]][] = [
        [
          'https://ipapi.co/json/',
          (d) => [Number(d.latitude), Number(d.longitude), d.city as string | undefined],
        ],
        [
          'https://get.geojs.io/v1/ip/geo.json',
          (d) => [Number(d.latitude), Number(d.longitude), d.city as string | undefined],
        ],
      ];
      const dev = await devicePosition();
      if (!alive.current) return;
      if (dev) {
        const c = await reverseGeocodeCity(dev.lat, dev.lon);
        if (!alive.current) return;
        set(dev.lat, dev.lon, c ? t('geoNearCity', { city: c }) : t('geoYourArea'), true, c);
        if (!c) {
          // The position is exact but the reverse lookup named no city; borrow
          // the city from the coarse IP lookup for the headline only, never
          // the position.
          for (const [u, f] of tries) {
            try {
              const r = await fetch(u);
              if (!r.ok) continue;
              const [, , ic] = f(await r.json());
              if (ic) {
                if (alive.current) setCity(ic);
                break;
              }
            } catch {}
          }
        }
        return;
      }
      for (const [u, f] of tries) {
        try {
          const r = await fetch(u);
          if (!r.ok) continue;
          const [la, lo, c] = f(await r.json());
          if (Number.isFinite(la) && Number.isFinite(lo) && la)
            return set(la, lo, c ? t('geoNearCity', { city: c }) : t('geoNearYou'), false, c ?? null);
        } catch {}
      }
      set(FALLBACK.lat, FALLBACK.lon, 'Dallas', false, 'Dallas');
    })();
    return () => {
      alive.current = false;
    };
  }, [set, t]);

  return { geo, label, city, precise, requestPrecise };
}

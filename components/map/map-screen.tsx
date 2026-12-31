'use client';

import maplibregl from 'maplibre-gl';
import { CARTO_FALLBACK_STYLE, PIROKA_BASEMAP_STYLE } from './basemap-style';
import 'maplibre-gl/dist/maplibre-gl.css';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getPosition, intentMeta, type Position } from '@/lib/geo/client';
import { HEAT_REGISTER_ERROR, type HeatAlertCard, type HeatState } from '@/lib/heat-alert';
import { LOCATION_REFRESH_MS, PRESENCE_HEARTBEAT_MS } from '@/lib/geo/presence';
import { INTENT_CHIPS, fmtDur, matchesIntentChip, type IntentChip } from '@/lib/intent';
import { useFlag } from '@/lib/flags/client';
import type { NearbyPerson, Visitor } from '@/app/api/nearby/route';
import { ProfileSheet } from './profile-sheet';
import { StatusSheet, type MyStatus } from './status-sheet';
import { FilterSheet } from './filter-sheet';
import { MyCardSheet } from './my-card-sheet';
import { TravelSheet, type TravelView } from './travel-sheet';
import { VisitorsSheet } from './visitors-sheet';
import { AssistantPanel } from './assistant-panel';
import { EMPTY_FILTERS, POSITION_LABEL, activeFilterCount, matchesFilters, type Filters } from './filters';
import { distanceLabel } from '@/lib/geo/client';
import { NAV_ICON_PATHS } from '@/lib/design/icon-paths';
import { approx, tripText, isPopping, isSelfPinVisible } from '@/lib/map/pin-anatomy';
import {
  pinElement,
  updatePinElement,
  clusterElement,
  youElement,
  updateYouElement,
  pinRingDegrees,
  pinPhotoBlur,
  timeLeftLabel,
} from './pins';
import { Wordmark } from '@/components/logo';
import { AmbassadorTag } from '@/components/profile/ambassador-tag';
import { useTranslations } from 'next-intl';
import { NotificationBell } from '@/components/notifications/bell';
import {
  BoltIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  CloseIcon,
  FlameIcon,
  MinusIcon,
  PeopleIcon,
  PinIcon,
  PlusIcon,
  SlidersIcon,
  TargetIcon,
} from './icons';
import {
  placePinElement,
  eventPinElement,
  groupPinElement,
  arrivalPinElement,
  hotspotLabelElement,
  flagUrl,
} from './place-pins';
import type { MapGroup } from '@/app/api/groups/map/route';
import type { DemoArrival, DemoEvent, DemoPlace } from '@/lib/demo/presence';
import { promosFor, type Promo } from './promos';

const ESRI_STYLE = PIROKA_BASEMAP_STYLE;
const CARTO_STYLE = CARTO_FALLBACK_STYLE;
/** The launch market. The Dallas label is only honest while the map is on Dallas. */
const DALLAS_CENTER = { lat: 32.7767, lon: -96.797 };
const RADIUS_M = 5000;
const FREE_M = 3219; // 2 miles — Free members open profiles within this ring (prototype FREE_M).
const REFRESH_MS = 60_000;
const RING_TICK_MS = 30_000;

type MapLayers = { people: boolean; activity: boolean; labels: boolean };

/** Header segmented control: Map shows everyone, Nearby keeps the 2-mile reach, Online keeps live presence. */
type MapMode = 'map' | 'nearby' | 'online';
const MAP_MODES: MapMode[] = ['map', 'nearby', 'online'];
// Labels default off: the prototype keeps map pins clean (name/time surface in the hover card and profile).
const DEFAULT_LAYERS: MapLayers = { people: true, activity: true, labels: false };

type DesperateState = {
  allowed: boolean;
  active: { until: string; reached: number } | null;
  nextAt: string | null;
};

/** Great-circle distance in metres, for the pan-refetch threshold. */
function haversineM(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(a));
}

/** At a scrubbed time T, is this person on the map? Looking people always; others when their window covers T. */
function availableAt(p: NearbyPerson, T: number, scrubbed: boolean): boolean {
  if (!scrubbed) return true;
  if (p.intent === 'looking') return true;
  if (!p.intentEndsAt) return false;
  const end = new Date(p.intentEndsAt).getTime();
  const start = p.intentStartsAt ? new Date(p.intentStartsAt).getTime() : end - 2 * 60 * 60_000;
  return start <= T && T < end;
}

const EMPTY_ATTRS = {
  gender: [],
  orientation: [],
  communities: [],
  ethnicity: [],
  position: [],
  origin: null,
  heightIn: null,
  weightLb: null,
  endowmentIn: null,
  cutStatus: null,
  practices: [],
  comfortLevels: [],
  kinks: [],
  into: [],
  visitingFrom: null,
};
/** Pin builders read attrs; tolerate a partial person (e.g. a test mock) and honour the position toggle. */
/** Map the backend place kinds onto the six glyphs the pin builder draws. */
function normalizeKind(kind: string): DemoPlace['kind'] {
  const k = kind.toLowerCase();
  if (k === 'club') return 'club';
  if (k === 'sauna') return 'sauna';
  if (k === 'park' || k === 'beach' || k === 'cruising') return 'park';
  if (k === 'cafe' || k === 'restaurant' || k === 'shop' || k === 'adult') return 'cafe';
  if (k === 'gym') return 'gym';
  return 'bar';
}

function withPos(p: NearbyPerson, showPosition: boolean): NearbyPerson {
  const attrs = p.attrs ?? EMPTY_ATTRS;
  return { ...p, attrs: { ...attrs, position: showPosition ? (attrs.position ?? []) : [] } };
}

export function MapScreen({ userId, anonymous = false }: { userId: string; anonymous?: boolean }) {
  const t = useTranslations('map');
  const tNav = useTranslations('nav');
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<Map<string, maplibregl.Marker>>(new Map());
  const clusterMarkersRef = useRef<Map<string, maplibregl.Marker>>(new Map());
  // People the user expanded out of a cluster badge at street level; they render
  // as individual pins until the density pass turns off (zoom or count change).
  const expandedRef = useRef<Set<string>>(new Set());
  const [expandTick, setExpandTick] = useState(0);
  const placeMarkersRef = useRef<Map<string, maplibregl.Marker>>(new Map());
  const hotspotMarkersRef = useRef<Map<string, maplibregl.Marker>>(new Map());
  // Last "lng,lat" each person marker was positioned at, so a re-render only calls setLngLat on
  // pins that actually moved (setLngLat re-projects the marker on the map canvas).
  const pinPosRef = useRef<Map<string, string>>(new Map());
  // The centre the nearby data on screen was fetched for; pan refetches and the periodic refresh
  // both key off it, so the data follows where the user is actually looking.
  const fetchCenterRef = useRef<{ lat: number; lon: number } | null>(null);
  const refreshRef = useRef<(p: { lat: number; lon: number } | null) => Promise<void>>(async () => {});
  const youRef = useRef<maplibregl.Marker | null>(null);
  const [pos, setPos] = useState<Position | null>(null);
  const [people, setPeople] = useState<NearbyPerson[]>([]);
  const [hotspots, setHotspots] = useState<{ lat: number; lon: number; count: number; up?: boolean }[]>([]);
  const [places, setPlaces] = useState<DemoPlace[]>([]);
  const [mapGroups, setMapGroups] = useState<MapGroup[]>([]);
  const [events, setEvents] = useState<DemoEvent[]>([]);
  const [arrivals, setArrivals] = useState<DemoArrival[]>([]);
  const [realInterest, setRealInterest] = useState(0);
  const [selfCard, setSelfCard] = useState<{
    handle: string | null;
    photo: string | null;
    visibility: string | null;
  }>({
    handle: null,
    photo: null,
    visibility: null,
  });
  const [chip, setChip] = useState<IntentChip>('all');
  const [mode, setMode] = useState<MapMode>('map');
  const [loaded, setLoaded] = useState(false);
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  // The nearby refresh reads the verified only toggle through this ref (its
  // callback is built once), so the server honours the toggle on every poll,
  // not only on the refetch the toggle itself triggers below.
  const filtersRef = useRef(filters);
  const [showPosition, setShowPosition] = useState(true);
  const [layers, setLayers] = useState<MapLayers>(DEFAULT_LAYERS);
  const [demand, setDemand] = useState(false);
  const [showPlaces, setShowPlaces] = useState(true);
  const router = useRouter();
  const [filtersOpen, setFiltersOpen] = useState(false);
  // Declutter (round 3): the intent prompt and the zero state card are dismissible and never
  // permanently occupy the map once dismissed (per session).
  const [intentDismissed, setIntentDismissed] = useState(false);
  const [zeroDismissed, setZeroDismissed] = useState(false);
  // Fix round 2: the merged location prompt is dismissible too (per session, like the others).
  const [locDismissed, setLocDismissed] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [scrub, setScrub] = useState(0); // minutes 0..360
  const [scrubOpen, setScrubOpen] = useState(false);
  const [status, setStatus] = useState<MyStatus>(null);
  const [plan, setPlan] = useState('free');
  const [desperate, setDesperate] = useState<DesperateState | null>(null);
  const [heatAlerts, setHeatAlerts] = useState<HeatAlertCard[]>([]);
  const [heatMine, setHeatMine] = useState<HeatState | null>(null);
  const [heatPulse, setHeatPulse] = useState(false);
  // Heat pulse bookkeeping: the ids this visit has already seen (the first
  // read primes the set, so alerts already live when the map opens never
  // pulse), the last glow time (one glow every few minutes at most, however
  // many alerts fire together) and the member's switch from Settings.
  const heatSeenRef = useRef<Set<string> | null>(null);
  const heatLastPulseRef = useRef(0);
  const heatPulsePrefRef = useRef(true);
  const heatPulseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [despFlash, setDespFlash] = useState(false);
  const [alertSent, setAlertSent] = useState<{ reached: number } | null>(null);
  const [selected, setSelected] = useState<{ id: string; distanceM: number | null } | null>(null);
  const [showStatus, setShowStatus] = useState(false);
  const [showMyCard, setShowMyCard] = useState(false);
  const [notice, setNotice] = useState('');
  const [configured, setConfigured] = useState(true);
  // The map's real centre (updated once per pan gesture) and the reverse-geocoded city name for
  // it. The city pill and the skyline key off these, never off a hard-coded launch city.
  const [mapCenter, setMapCenter] = useState<{ lat: number; lon: number } | null>(null);
  const [areaLabel, setAreaLabel] = useState<string | null>(null);
  const areaPointRef = useRef<{ lat: number; lon: number } | null>(null);
  const [view, setView] = useState<TravelView | null>(null);
  const viewRef = useRef<TravelView | null>(null);
  const [showTravel, setShowTravel] = useState(false);
  const [visitors, setVisitors] = useState<Visitor[]>([]);
  const [showVisitors, setShowVisitors] = useState(false);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [promo, setPromo] = useState<Promo | null>(null);
  // Owner declutter, Dec 30, 2026: dismissing a promo with the X ends promos for the
  // whole session, and the bottom panel is born collapsed as a thin Ready now bar
  // that only opens on tap.
  const [promoGone, setPromoGone] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [anonBannerGone, setAnonBannerGone] = useState(false);
  const promoSeenRef = useRef<Set<string>>(new Set());
  const ethnicityEnabled = useFlag('ethnicity_filter', true);
  const params = useSearchParams();
  // The map is live-only: it renders real people from /api/nearby and nothing else. There is no
  // demo mode, no query param and no fallback that can paint simulated people (owner decision,
  // 2026-12-15: "não quero mais com demo").

  const scrubbed = scrub > 0;
  const T = now + scrub * 60_000;
  const free = plan === 'free' || plan === 'anonymous';
  const premium = plan === 'premium';

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), RING_TICK_MS);
    return () => clearInterval(timer);
  }, []);

  // Deep links: ?user=<id> opens a profile (from a notification), ?travel=1 opens travel mode.
  useEffect(() => {
    const u = params.get('user');
    if (u && /^[0-9a-f-]{36}$/i.test(u)) setSelected({ id: u, distanceM: null });
    if (params.get('travel') === '1') setShowTravel(true);
  }, [params]);

  // 1) position → publish (fuzzed server-side) → fetch nearby
  const locate = useCallback(async (ask: boolean) => {
    const p = await getPosition({ ask, fresh: true });
    setPos(p);
    // Fix round 2: an imprecise position no longer writes the location-denied text into the
    // generic notice line (that stacked a third element on top of the intent pill and the
    // "Use my location" button). The merged location prompt in the top slot derives straight
    // from pos.precise instead.
    const r = await fetch('/api/me/location', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lat: p.lat, lng: p.lon }),
    }).catch(() => null);
    if (r?.status === 503) setConfigured(false);
    return p;
  }, []);

  const heartbeat = useCallback(async () => {
    const r = await fetch('/api/me/location', { method: 'PATCH', cache: 'no-store' }).catch(() => null);
    if (r?.status === 503) setConfigured(false);
  }, []);

  // Heat alerts ride the same refresh cycle as the nearby read: the area's
  // live alerts for the banner and the red pins, plus my own heat state for
  // the fire button. A genuinely new alert (one this visit has not seen)
  // pulses the edge of the screen once, subject to the member's switch, the
  // few minute rate limit and the system's reduced motion setting.
  const fetchHeat = useCallback(async (c: { lat: number; lon: number }) => {
    const r = await fetch(`/api/heat-alerts?lat=${c.lat}&lon=${c.lon}&radius=${RADIUS_M}`, {
      cache: 'no-store',
    }).catch(() => null);
    if (!r?.ok) return;
    const j = (await r.json().catch(() => null)) as { alerts: HeatAlertCard[]; mine: HeatState } | null;
    if (!j) return;
    setHeatAlerts(j.alerts);
    setHeatMine(j.mine);
    const ids = new Set(j.alerts.filter((a) => !a.mine).map((a) => a.id));
    if (heatSeenRef.current === null) {
      heatSeenRef.current = ids;
      return;
    }
    const fresh = [...ids].filter((id) => !heatSeenRef.current!.has(id));
    heatSeenRef.current = ids;
    if (!fresh.length) return;
    const nowMs = Date.now();
    if (nowMs - heatLastPulseRef.current < 3 * 60_000) return;
    if (!heatPulsePrefRef.current) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    heatLastPulseRef.current = nowMs;
    setHeatPulse(true);
    if (heatPulseTimerRef.current) clearTimeout(heatPulseTimerRef.current);
    heatPulseTimerRef.current = setTimeout(() => setHeatPulse(false), 1600);
  }, []);

  const refresh = useCallback(async (p: { lat: number; lon: number } | null) => {
    const c = viewRef.current ?? p;
    if (!c) return;
    fetchCenterRef.current = { lat: c.lat, lon: c.lon };
    void fetchHeat(c);
    const verifiedParam = filtersRef.current.verifiedOnly ? '&verifiedOnly=1' : '';
    const r = await fetch(`/api/nearby?lat=${c.lat}&lon=${c.lon}&radius=${RADIUS_M}${verifiedParam}`, {
      cache: 'no-store',
    }).catch(() => null);
    const j = r?.ok
      ? ((await r.json()) as {
          configured: boolean;
          people: NearbyPerson[];
          hotspots: typeof hotspots;
          visitors?: Visitor[];
        })
      : { configured: false, people: [], hotspots: [], visitors: [] };

    // Backend unconfigured (or the fetch failed): the map stays honestly empty and the notice
    // explains why. Nothing simulated is ever painted in its place.
    if (!j.configured) {
      setConfigured(false);
      setPeople([]);
      setHotspots([]);
      setPlaces([]);
      setMapGroups([]);
      setEvents([]);
      setArrivals([]);
      setVisitors([]);
      setLoaded(true);
      return;
    }

    setConfigured(true);
    setPeople(j.people);
    setHotspots(j.hotspots);
    setVisitors(j.visitors ?? []);
    setArrivals(
      (j.visitors ?? [])
        .filter((v) => v.lat != null && v.lon != null)
        .map((v) => ({
          id: v.id,
          handle: v.handle ?? '',
          lat: v.lat as number,
          lon: v.lon as number,
          originCode: v.originCode ?? null,
          when: tripText({
            arriveOn: v.arriveOn,
            nights: v.nights,
            arrivalTime: v.arrivalTime,
            departOn: v.departOn,
            departureTime: v.departureTime,
          }),
        })),
    );
    setNow(Date.now());
    setLoaded(true);

    // Real place and event pins, from the APIs that already carry coordinates. Fire-and-forget so this never
    // delays the caller (the startup sequence attaches the visibilitychange listener right after refresh).
    void (async () => {
      const [pr, ev, gr] = await Promise.all([
        fetch(`/api/places?lat=${c.lat}&lon=${c.lon}&radius=${RADIUS_M}`, { cache: 'no-store' }).catch(
          () => null,
        ),
        fetch(`/api/events?lat=${c.lat}&lon=${c.lon}&radius=6`, { cache: 'no-store' }).catch(() => null),
        fetch(`/api/groups/map?lat=${c.lat}&lng=${c.lon}&radius=${Math.ceil(RADIUS_M / 1000)}`, {
          cache: 'no-store',
        }).catch(() => null),
      ]);
      if (gr?.ok) {
        const gj = (await gr.json().catch(() => ({}))) as { groups?: MapGroup[] };
        setMapGroups(gj.groups ?? []);
      } else {
        setMapGroups([]);
      }
      if (pr?.ok) {
        const pj = (await pr.json().catch(() => ({}))) as {
          places?: {
            id: string;
            name: string;
            kind: string;
            lat: number;
            lon: number;
            here: number;
            going: number;
            popVotes?: number;
            votes?: number;
            peakHint?: string | null;
          }[];
        };
        setPlaces(
          (pj.places ?? []).map((x) => ({
            id: x.id,
            name: x.name,
            kind: normalizeKind(x.kind),
            lat: x.lat,
            lon: x.lon,
            here: x.here,
            arriving: x.going,
            popping: isPopping(x.popVotes ?? x.votes ?? 0),
            popCount: x.popVotes ?? x.votes ?? 0,
            peak: x.peakHint ?? '',
          })),
        );
      } else {
        setPlaces([]);
      }
      if (ev?.ok) {
        const ej = (await ev.json().catch(() => ({}))) as {
          events?: {
            id: string;
            title: string;
            lat?: number;
            lon?: number;
            starts_at: string;
            attendee_count?: number;
          }[];
        };
        const today = new Date().toDateString();
        setEvents(
          (ej.events ?? [])
            .filter((e) => e.lat != null && e.lon != null && new Date(e.starts_at).toDateString() === today)
            .map((e) => ({
              id: e.id,
              name: e.title,
              lat: e.lat as number,
              lon: e.lon as number,
              time: new Date(e.starts_at).toLocaleTimeString([], { hour: 'numeric' }),
              going: e.attendee_count ?? 0,
            })),
        );
      } else {
        setEvents([]);
      }
    })();
  }, []);

  const travelTo = useCallback(
    (v: TravelView | null) => {
      viewRef.current = v;
      setView(v);
      const map = mapRef.current;
      const target = v ?? pos;
      if (map && target) map.flyTo({ center: [target.lon, target.lat], zoom: v ? 12 : 13, duration: 900 });
      refresh(pos);
    },
    [pos, refresh],
  );

  useEffect(() => {
    let alive = true;
    let refreshTimer: ReturnType<typeof setInterval> | undefined;
    let heartbeatTimer: ReturnType<typeof setInterval> | undefined;
    let locationTimer: ReturnType<typeof setInterval> | undefined;
    let currentPosition: Position | null = null;

    const refreshVisible = () => {
      // Refetch for the centre on screen (which follows pans), falling back to the device position.
      if (alive && document.visibilityState === 'visible')
        void refresh(fetchCenterRef.current ?? currentPosition);
    };
    const heartbeatVisible = () => {
      if (alive && document.visibilityState === 'visible') void heartbeat();
    };
    const republishLocationVisible = async () => {
      if (!alive || document.visibilityState !== 'visible') return;
      const p = await locate(false);
      if (!alive) return;
      currentPosition = p;
      await refresh(p);
    };
    const resumeVisible = () => {
      if (document.visibilityState === 'visible') void republishLocationVisible();
    };

    (async () => {
      // Prompt on first entry if location permission has not been decided.
      // Do not reprompt denied locations or during background refresh.
      let askOnLoad = true;
      try {
        if (navigator.permissions) {
          const st = (await navigator.permissions.query({ name: 'geolocation' })).state;
          askOnLoad = st !== 'denied' && st !== 'granted';
        }
      } catch {
        askOnLoad = true;
      }
      const p = await locate(askOnLoad);
      if (!alive) return;
      currentPosition = p;
      await refresh(p);
      refreshTimer = setInterval(refreshVisible, REFRESH_MS);
      heartbeatTimer = setInterval(heartbeatVisible, PRESENCE_HEARTBEAT_MS);
      locationTimer = setInterval(() => void republishLocationVisible(), LOCATION_REFRESH_MS);
      document.addEventListener('visibilitychange', resumeVisible);
    })();
    fetch('/api/me/status', { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => alive && setStatus(j.status ?? null))
      .catch(() => {});
    fetch('/api/billing/status', { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => alive && setPlan(j.plan ?? 'free'))
      .catch(() => {});
    fetch('/api/me/desperate', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => alive && j && setDesperate(j))
      .catch(() => {});
    fetch('/api/me/prefs', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j) heatPulsePrefRef.current = j.notif_prefs?.heat_pulse !== false;
      })
      .catch(() => {});
    // Your own handle and main photo, for the self-pin "Your profile" card. A fresh anonymous session's
    // users row is created lazily (ensureUserRow, via the parallel status call), so a first 404 is
    // retried once before giving up; the self pin itself no longer waits on this fetch (see below).
    const loadSelfCard = async (attempt: number): Promise<void> => {
      const r = await fetch(`/api/users/${userId}`, { cache: 'no-store' }).catch(() => null);
      if (!alive) return;
      if (!r?.ok) {
        if (attempt === 0) setTimeout(() => void loadSelfCard(1), 1500);
        return;
      }
      const j = await r.json().catch(() => null);
      if (!alive || !j) return;
      const main = (j.photos ?? []).find((x: { slot: number }) => x.slot === 0);
      setSelfCard({ handle: j.handle ?? null, photo: main?.url ?? null, visibility: j.visibility ?? null });
    };
    void loadSelfCard(0);
    return () => {
      alive = false;
      if (refreshTimer) clearInterval(refreshTimer);
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      if (locationTimer) clearInterval(locationTimer);
      document.removeEventListener('visibilitychange', resumeVisible);
    };
  }, [heartbeat, locate, refresh, userId]);

  // Keep a live handle on refresh for the map's own move handler (the init effect below runs once).
  useEffect(() => {
    refreshRef.current = refresh;
  }, [refresh]);

  // The verified only toggle is honoured server-side too, so flipping it
  // refetches at once: the people payload and the visitors list arrive
  // already filtered instead of waiting for the next poll or pan.
  const verifiedOnlyWas = useRef(filters.verifiedOnly);
  useEffect(() => {
    filtersRef.current = filters;
    if (verifiedOnlyWas.current === filters.verifiedOnly) return;
    verifiedOnlyWas.current = filters.verifiedOnly;
    if (pos) void refresh(pos);
  }, [filters, pos, refresh]);

  // Name the city the map is centred on (reverse geocode, city level). Refetched only when the
  // centre has moved more than 5 km from the last named point; in a travel view the view's own
  // label is the city, so no lookup runs.
  useEffect(() => {
    if (view || !mapCenter) return;
    const last = areaPointRef.current;
    if (last && haversineM(last.lat, last.lon, mapCenter.lat, mapCenter.lon) < 5000) return;
    areaPointRef.current = mapCenter;
    let cancelled = false;
    void (async () => {
      const r = await fetch(`/api/geocode?lat=${mapCenter.lat}&lon=${mapCenter.lon}`, {
        cache: 'no-store',
      }).catch(() => null);
      if (cancelled || !r?.ok) return;
      const j = (await r.json().catch(() => null)) as { name?: string | null } | null;
      if (!cancelled && j?.name) setAreaLabel(j.name);
    })();
    return () => {
      cancelled = true;
    };
  }, [mapCenter, view]);

  // 2) map
  useEffect(() => {
    if (!containerRef.current || mapRef.current || !pos) return;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: ESRI_STYLE,
      center: [pos.lon, pos.lat],
      zoom: 13,
      attributionControl: false,
      pitchWithRotate: false,
    });
    // Bottom-left, not bottom-right: at wide viewports the bottom-right pill was clipped by the
    // viewport edge and covered by the Ask πroka button (round 1c). globals.css insets the corner.
    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left');
    map.on('error', (e) => {
      if (
        String(e.error?.message ?? '').includes('style') &&
        map.getStyle()?.name === 'Piroka Esri Dark Gray'
      )
        map.setStyle(CARTO_STYLE);
    });
    map.on('load', () => {
      // Neon street grid: a faint emerald lattice regenerated around the map centre as it moves, the code
      // side of the mockup's neon street treatment over the dark basemap.
      map.addSource('neon-grid', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({
        id: 'neon-grid-lines',
        type: 'line',
        source: 'neon-grid',
        paint: { 'line-color': '#00D68F', 'line-opacity': 0.05, 'line-width': 1 },
      });
      const paintGrid = () => {
        const src = map.getSource('neon-grid') as maplibregl.GeoJSONSource | undefined;
        if (!src) return;
        const c = map.getCenter();
        const step = 0.0045;
        const span = 11;
        const features: GeoJSON.Feature[] = [];
        for (let i = -span; i <= span; i++) {
          const lon = c.lng + i * step;
          const lat = c.lat + i * step;
          features.push({
            type: 'Feature',
            properties: {},
            geometry: {
              type: 'LineString',
              coordinates: [
                [lon, c.lat - span * step],
                [lon, c.lat + span * step],
              ],
            },
          });
          features.push({
            type: 'Feature',
            properties: {},
            geometry: {
              type: 'LineString',
              coordinates: [
                [c.lng - span * step, lat],
                [c.lng + span * step, lat],
              ],
            },
          });
        }
        src.setData({ type: 'FeatureCollection', features });
      };
      paintGrid();
      map.on('moveend', paintGrid);
      map.addSource('hotspots', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({
        id: 'hotspots-glow',
        type: 'circle',
        source: 'hotspots',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['get', 'count'], 3, 26, 30, 70],
          'circle-color': '#00D68F',
          'circle-opacity': 0.14,
          'circle-blur': 0.6,
        },
      });
      map.addSource('demand', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({
        id: 'demand-heat',
        type: 'circle',
        source: 'demand',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['get', 'weight'], 1, 30, 8, 90],
          'circle-color': '#00D68F',
          'circle-opacity': ['interpolate', ['linear'], ['get', 'weight'], 1, 0.06, 8, 0.4],
          'circle-blur': 1,
        },
      });
    });
    const you = youElement();
    // The self pin and its label pill always paint above every other marker family
    // (owner declutter, Dec 30, 2026: a place pin sat on the "your · 2h 0m" label).
    // Markers created later in this file would otherwise win by DOM order alone.
    you.style.zIndex = '30';
    // Painted immediately at the product-default visibility; the self-pin effect below re-applies the
    // loaded preference (an explicit Hidden choice hides it) as soon as the self profile lands.
    you.style.display = isSelfPinVisible(selfCard.visibility) ? '' : 'none';
    youRef.current = new maplibregl.Marker({ element: you }).setLngLat([pos.lon, pos.lat]).addTo(map);
    you.setAttribute('aria-label', t('youApprox'));
    you.addEventListener('click', (e) => {
      e.stopPropagation();
      setShowMyCard(true);
    });
    // Pan refetch: when the user explores, the nearby data follows the map centre. moveend only
    // fires once per gesture (never per pixel), the handler is debounced, and it refetches only
    // when the centre has moved more than 1 km from the centre the data was fetched for. In a
    // travel view the viewed city owns the centre, so pans there do not refetch.
    let panTimer: ReturnType<typeof setTimeout> | undefined;
    map.on('moveend', () => {
      const center = map.getCenter();
      // The displayed city follows the map's real centre (label + skyline derive from this).
      setMapCenter({ lat: center.lat, lon: center.lng });
      if (viewRef.current) return;
      if (panTimer) clearTimeout(panTimer);
      panTimer = setTimeout(() => {
        const last = fetchCenterRef.current;
        if (last && haversineM(last.lat, last.lon, center.lat, center.lng) < 1000) return;
        void refreshRef.current({ lat: center.lat, lon: center.lng });
      }, 600);
    });
    setMapCenter({ lat: pos.lat, lon: pos.lon });
    mapRef.current = map;
    return () => {
      if (panTimer) clearTimeout(panTimer);
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pos !== null]);

  useEffect(() => {
    if (mapRef.current && pos) youRef.current?.setLngLat([pos.lon, pos.lat]);
  }, [pos]);

  // Self pin reflects your current intent ring and the red Desperate ring.
  // An explicit Hidden location choice shows no pin at all; an unknown visibility (profile still
  // loading, or the row not yet created for a fresh anonymous session) falls back to the product
  // default and the hero pin renders at the approximate position. The pin is a local marker: what
  // other members see stays governed server-side by nearby_users and the visibility value.
  useEffect(() => {
    const el = youRef.current?.getElement();
    if (!el) return;
    el.style.display = isSelfPinVisible(selfCard.visibility) ? '' : 'none';
    const meta = intentMeta(status?.intent);
    const degrees = status
      ? pinRingDegrees(
          {
            intent: status.intent as NearbyPerson['intent'],
            intentStartsAt: status.starts_at,
            intentEndsAt: status.ends_at,
          } as NearbyPerson,
          now,
        )
      : 360;
    const left = status?.ends_at ? timeLeftLabel(status.ends_at, now) : '';
    const label = meta ? meta.label + (left ? ` · ${left}` : '') : t('you');
    updateYouElement(el, {
      color: '#00D68F',
      degrees,
      photo: selfCard.photo,
      desperate: Boolean(desperate?.active) || Boolean(heatMine?.active),
      alertLabel: desperate?.active ? t('desperateLabel') : heatMine?.active ? t('heatAlertLabel') : undefined,
      label,
    });
  }, [status, now, desperate, heatMine, selfCard.photo, selfCard.visibility]);

  const searchFiltered = useMemo(() => people.filter((p) => matchesFilters(p, filters)), [people, filters]);
  const shown = useMemo(
    () =>
      searchFiltered.filter((p) => {
        if (!matchesIntentChip(p.intent, chip) || !availableAt(p, T, scrubbed)) return false;
        if (mode === 'nearby') return p.distanceM <= FREE_M;
        if (mode === 'online') return p.activity === 'active';
        return true;
      }),
    [searchFiltered, chip, T, scrubbed, mode],
  );

  // 3) pins + layers. All coordinates below come from public_geo via nearby_users.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    // Density pass (owner ruling, Dec 17, 2026: the map must stay readable with
    // ~300 people on it). Below zoom 15.5, with more than 40 people shown, people
    // sharing a ~72px screen cell collapse into ONE glass count badge; tapping a
    // badge zooms toward the cell, and at street level it expands into its pins.
    // Above zoom 15.5, or at low counts, everyone renders as an individual pin.
    // Rendered markers (pins + badges) are capped at ~60 by widening the cell
    // until they fit. Clusters carry no photos; the nearby data path, the
    // 250–800 m fuzz and the photo rules are untouched.
    type Cluster = { key: string; lat: number; lon: number; members: NearbyPerson[] };
    let singles: NearbyPerson[] = layers.people ? shown : [];
    let clusters: Cluster[] = [];
    if (layers.people && shown.length > 40 && map.getZoom() < 15.5) {
      const expanded = expandedRef.current;
      const rest = shown.filter((p) => !expanded.has(p.id));
      let cell = 72;
      let cells = new Map<string, NearbyPerson[]>();
      for (let attempt = 0; attempt < 4; attempt++) {
        cells = new Map();
        for (const p of rest) {
          const pt = map.project([p.lon, p.lat]);
          const key = `${Math.floor(pt.x / cell)},${Math.floor(pt.y / cell)}`;
          const list = cells.get(key) ?? [];
          list.push(p);
          cells.set(key, list);
        }
        const markerCount =
          expanded.size + [...cells.values()].reduce((n, l) => n + (l.length > 1 ? 1 : l.length), 0);
        if (markerCount <= 60) break;
        cell *= 1.6;
      }
      singles = shown.filter((p) => expanded.has(p.id));
      for (const [key, members] of cells) {
        if (members.length === 1) singles.push(members[0]);
        else
          clusters.push({
            key,
            lat: members.reduce((s, p) => s + p.lat, 0) / members.length,
            lon: members.reduce((s, p) => s + p.lon, 0) / members.length,
            members,
          });
      }
    } else if (expandedRef.current.size) {
      expandedRef.current.clear();
    }

    const visibleIds = new Set(singles.map((p) => p.id));
    for (const [id, marker] of markersRef.current) {
      if (!visibleIds.has(id)) {
        marker.remove();
        markersRef.current.delete(id);
        pinPosRef.current.delete(id);
      }
    }

    if (layers.people) {
      // New pins in this pass drop in with a slight stagger (capped), never all in one pop.
      let enterIndex = 0;
      for (const p of singles) {
        const existing = markersRef.current.get(p.id);
        if (existing) {
          const el = existing.getElement() as HTMLButtonElement;
          updatePinElement(el, withPos(p, showPosition), now, layers.labels);
          // Reposition only when the public position actually changed; setLngLat re-projects.
          const key = `${p.lon},${p.lat}`;
          if (pinPosRef.current.get(p.id) !== key) {
            pinPosRef.current.set(p.id, key);
            existing.setLngLat([p.lon, p.lat]);
          }
          continue;
        }
        const el = pinElement(withPos(p, showPosition), now, layers.labels, Math.min(enterIndex++ * 45, 540));
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          const target = e.currentTarget as HTMLButtonElement;
          const distanceM = Number(target.dataset.distanceM);
          setSelected({
            id: target.dataset.userId ?? p.id,
            distanceM: viewRef.current || !Number.isFinite(distanceM) ? null : distanceM,
          });
        });
        el.addEventListener('mouseenter', () => {
          if (window.matchMedia?.('(hover: hover)').matches) setHoverId(p.id);
        });
        el.addEventListener('mouseleave', () => setHoverId((cur) => (cur === p.id ? null : cur)));
        const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
          .setLngLat([p.lon, p.lat])
          .addTo(map);
        pinPosRef.current.set(p.id, `${p.lon},${p.lat}`);
        markersRef.current.set(p.id, marker);
      }
    }

    // Cluster badges are rebuilt each pass: they are cheap glass discs and their
    // cells move with the viewport, so there is nothing worth diffing.
    for (const [, marker] of clusterMarkersRef.current) marker.remove();
    clusterMarkersRef.current.clear();
    for (const c of clusters) {
      const lead = c.members.find((p) => p.intent && p.intent !== 'looking') ?? c.members[0];
      const color = intentMeta(lead?.intent)?.color ?? '#00D68F';
      const el = clusterElement(c.members.length, color);
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        const z = map.getZoom();
        if (z >= 16.5) {
          for (const m of c.members) expandedRef.current.add(m.id);
          setExpandTick((t) => t + 1);
        } else {
          map.easeTo({ center: [c.lon, c.lat], zoom: Math.min(z + 1.5, 17) });
        }
      });
      const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat([c.lon, c.lat])
        .addTo(map);
      clusterMarkersRef.current.set(c.key, marker);
    }

    const hs = map.getSource('hotspots') as maplibregl.GeoJSONSource | undefined;
    hs?.setData({
      type: 'FeatureCollection',
      features: layers.activity
        ? hotspots.map((h) => ({
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [h.lon, h.lat] },
            properties: { count: h.count },
          }))
        : [],
    });

    // Demand heat map: green intensity binned from live people, transparent where empty, off by default.
    const dm = map.getSource('demand') as maplibregl.GeoJSONSource | undefined;
    if (dm) {
      let features: GeoJSON.Feature[] = [];
      if (demand) {
        const cells = new Map<string, { lat: number; lon: number; n: number }>();
        for (const p of shown) {
          if (p.intent === 'looking') continue;
          const key = `${Math.round(p.lat / 0.004)},${Math.round(p.lon / 0.005)}`;
          const c = cells.get(key) ?? { lat: 0, lon: 0, n: 0 };
          c.lat += p.lat;
          c.lon += p.lon;
          c.n += 1;
          cells.set(key, c);
        }
        features = [...cells.values()].map((c) => ({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [c.lon / c.n, c.lat / c.n] },
          properties: { weight: c.n },
        }));
      }
      dm.setData({ type: 'FeatureCollection', features });
    }
  }, [shown, hotspots, layers, demand, showPosition, now, mapCenter, expandTick]);

  // Selected pin: the .pin-root rule eases its scale and glow in (globals.css); this only flips
  // the marker's data attribute and stacking, no element is rebuilt.
  useEffect(() => {
    for (const [id, marker] of markersRef.current) {
      const el = marker.getElement() as HTMLButtonElement;
      const on = selected?.id === id;
      el.dataset.selectedPin = on ? 'true' : 'false';
      el.style.zIndex = on ? '6' : '';
    }
  }, [selected, shown]);

  // Place / event / arrival markers + hotspot count labels. Gated behind the "Places & events" layer so the
  // design's neutral white place pins, tonight's events and traveler arrivals sit beside the person pins.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    type Spec = {
      id: string;
      lat: number;
      lon: number;
      label: string;
      build: () => HTMLButtonElement;
      onClick: () => void;
    };
    const specs: Spec[] = [];
    if (showPlaces) {
      for (const pl of places)
        specs.push({
          id: pl.id,
          lat: pl.lat,
          lon: pl.lon,
          label: t('placeHere', { name: pl.name, count: pl.here }),
          build: () => placePinElement(pl),
          onClick: () => router.push('/app/places'),
        });
      for (const ev of events)
        specs.push({
          id: ev.id,
          lat: ev.lat,
          lon: ev.lon,
          label: t('eventGoing', { name: ev.name, time: ev.time, count: ev.going }),
          build: () => eventPinElement(ev),
          onClick: () => router.push('/app/places?tab=events'),
        });
      for (const g of mapGroups)
        specs.push({
          id: `group:${g.id}`,
          lat: g.lat,
          lon: g.lon,
          label: t('groupMembers', { name: g.name, count: g.members }),
          build: () => groupPinElement(g),
          onClick: () => router.push(`/app/groups/${g.id}`),
        });
    }
    for (const a of arrivals)
      specs.push({
        id: a.id,
        lat: a.lat,
        lon: a.lon,
        label: `${a.handle || t('traveler')} · ${a.when}`,
        build: () => arrivalPinElement(a),
        onClick: () => setShowVisitors(true),
      });

    const wanted = new Set(specs.map((s) => s.id));
    for (const [id, marker] of placeMarkersRef.current) {
      if (!wanted.has(id)) {
        marker.remove();
        placeMarkersRef.current.delete(id);
      }
    }
    for (const s of specs) {
      if (placeMarkersRef.current.has(s.id)) {
        placeMarkersRef.current.get(s.id)!.setLngLat([s.lon, s.lat]);
        continue;
      }
      const el = s.build();
      // Place pins stay under the people pins and far under the self pin (z 30).
      el.style.zIndex = '4';
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        s.onClick();
      });
      const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat([s.lon, s.lat])
        .addTo(map);
      // MapLibre overwrites aria-label with a generic "Map marker" during addTo(); restore the descriptive one.
      el.setAttribute('aria-label', s.label);
      placeMarkersRef.current.set(s.id, marker);
    }

    // Hotspot count labels are diffed by position + count + direction, like the other markers:
    // an unchanged label keeps its marker instead of being torn down and rebuilt every pass.
    const wantedLabels = new Map<string, { lat: number; lon: number; count: number; up: boolean }>();
    if (layers.activity) {
      for (const h of hotspots) {
        if ((h.count ?? 0) < 3) continue;
        const up = h.up ?? true;
        wantedLabels.set(`${h.lon.toFixed(4)},${h.lat.toFixed(4)}|${h.count}|${up}`, {
          lat: h.lat,
          lon: h.lon,
          count: h.count,
          up,
        });
      }
    }
    for (const [key, marker] of hotspotMarkersRef.current) {
      if (!wantedLabels.has(key)) {
        marker.remove();
        hotspotMarkersRef.current.delete(key);
      }
    }
    for (const [key, h] of wantedLabels) {
      if (hotspotMarkersRef.current.has(key)) continue;
      const marker = new maplibregl.Marker({
        element: hotspotLabelElement(h.count, h.up),
        anchor: 'center',
      })
        .setLngLat([h.lon, h.lat])
        .addTo(map);
      hotspotMarkersRef.current.set(key, marker);
    }
  }, [places, events, mapGroups, arrivals, hotspots, showPlaces, layers.activity, router]);

  // Free members see their 2-mile reach ring; it clears when travelling.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !pos) return;
    const draw = () => {
      const circle = freeRing(pos.lon, pos.lat, FREE_M);
      const src = map.getSource('free-ring') as maplibregl.GeoJSONSource | undefined;
      const on = free && !view;
      if (!src) {
        map.addSource('free-ring', { type: 'geojson', data: circle });
        map.addLayer({
          id: 'free-ring-line',
          type: 'line',
          source: 'free-ring',
          paint: {
            'line-color': '#00D68F',
            'line-width': 1.5,
            'line-dasharray': [2, 2],
            'line-opacity': 0.5,
          },
        });
      } else {
        src.setData(circle);
      }
      map.setLayoutProperty('free-ring-line', 'visibility', on ? 'visible' : 'none');
    };
    if (map.isStyleLoaded()) draw();
    else map.once('load', draw);
  }, [pos, free, view]);

  // Desperate flash: a red vignette for ~3s after sending, then it fades.
  useEffect(() => {
    if (!despFlash) return;
    const t = setTimeout(() => setDespFlash(false), 2800);
    return () => clearTimeout(t);
  }, [despFlash]);

  useEffect(() => {
    if (!alertSent) return;
    const t = setTimeout(() => setAlertSent(null), 5000);
    return () => clearTimeout(t);
  }, [alertSent]);

  // Growth banners: never in the first ~20s, one at a time, each shown once per session, auto-dismiss after 12s.
  // Once the member dismisses one with the X, no promo returns this session (owner declutter, Dec 30, 2026).
  useEffect(() => {
    if (promo || promoGone || aiOpen || showStatus || filtersOpen || selected) return;
    const pool = promosFor(plan).filter((p) => !promoSeenRef.current.has(p.id));
    if (!pool.length) return;
    const t = setTimeout(() => {
      const next = pool[0];
      promoSeenRef.current.add(next.id);
      setPromo(next);
    }, 20_000);
    return () => clearTimeout(t);
  }, [promo, promoGone, aiOpen, showStatus, filtersOpen, selected, plan]);

  useEffect(() => {
    if (!promo) return;
    const t = setTimeout(() => setPromo(null), 12_000);
    return () => clearTimeout(t);
  }, [promo]);

  // An anonymous nudge when members have liked me. Count only — the identities live behind
  // the premium "who liked you" screen, so the nudge taps through there instead of revealing anyone.
  const interestNudgedRef = useRef(false);
  useEffect(() => {
    if (!configured || interestNudgedRef.current || selected || aiOpen) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      const r = await fetch('/api/interest/received', { cache: 'no-store' }).catch(() => null);
      if (!r?.ok || cancelled) return;
      const j = (await r.json().catch(() => ({}))) as { count?: number };
      if ((j.count ?? 0) > 0) {
        interestNudgedRef.current = true;
        setRealInterest(j.count ?? 0);
      }
    }, 22_000);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [configured, selected, aiOpen]);

  useEffect(() => {
    if (!realInterest) return;
    const t = setTimeout(() => setRealInterest(0), 12_000);
    return () => clearTimeout(t);
  }, [realInterest]);

  const filterCount = activeFilterCount(filters);
  // Per-chip counts for the intent chips, which now live in the FilterSheet (round 3 declutter).
  const chipCounts = useMemo(() => {
    const counts = {} as Record<IntentChip, number>;
    for (const c of INTENT_CHIPS)
      counts[c.key] = searchFiltered.filter(
        (p) =>
          matchesIntentChip(p.intent, c.key) &&
          availableAt(p, T, scrubbed) &&
          (c.key !== 'all' || p.intent !== 'looking'),
      ).length;
    return counts;
  }, [searchFiltered, T, scrubbed]);
  const hovered = hoverId ? shown.find((p) => p.id === hoverId) : null;
  // The displayed city tracks the map's real centre: the pill names the viewed city, else the
  // reverse-geocoded city the map is on, else Dallas only when the centre is Dallas, else a
  // neutral label. The pill never claims a city the map is not showing.
  const areaCenter = view ?? mapCenter ?? pos;
  const onDallas = areaCenter
    ? haversineM(areaCenter.lat, areaCenter.lon, DALLAS_CENTER.lat, DALLAS_CENTER.lon) < 40_000
    : true;
  const cityLabel = view
    ? view.label.split(',')[0]
    : areaLabel
      ? areaLabel.split(',')[0]
      : onDallas
        ? 'Dallas'
        : t('yourArea');

  const sendDesperate = async () => {
    if (!premium) {
      setNotice(t('desperatePaid'));
      return;
    }
    const r = await fetch('/api/me/desperate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(pos ? { lat: pos.lat, lng: pos.lon } : {}),
    }).catch(() => null);
    const j = r ? await r.json().catch(() => null) : null;
    if (r?.ok && j) {
      setDesperate(j);
      setDespFlash(true);
      setAlertSent({ reached: j.active?.reached ?? 0 });
    } else if (j?.error) {
      setDesperate((d) => ({
        allowed: true,
        active: j.active ?? d?.active ?? null,
        nextAt: j.nextAt ?? d?.nextAt ?? null,
      }));
      setNotice(j.error);
    }
  };

  const stopDesperate = async () => {
    const r = await fetch('/api/me/desperate', { method: 'DELETE' }).catch(() => null);
    if (r?.ok) setDesperate(await r.json());
  };

  const sendHeat = async () => {
    if (anonymous) {
      setNotice(HEAT_REGISTER_ERROR);
      return;
    }
    const r = await fetch('/api/heat-alerts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(pos ? { lat: pos.lat, lon: pos.lon } : {}),
    }).catch(() => null);
    const j = r ? await r.json().catch(() => null) : null;
    if (r?.ok && j?.mine) {
      setHeatMine(j.mine);
      setShowMyCard(false);
    } else if (j?.error) {
      if (j.mine) setHeatMine(j.mine);
      setNotice(j.error);
      setShowMyCard(false);
    }
    if (pos) void fetchHeat(pos);
  };

  const stopHeat = async () => {
    const r = await fetch('/api/heat-alerts', { method: 'DELETE' }).catch(() => null);
    const j = r?.ok ? await r.json().catch(() => null) : null;
    if (j?.mine) setHeatMine(j.mine);
    if (pos) void fetchHeat(pos);
  };

  const reportHeat = async (alertId: string) => {
    const r = await fetch('/api/heat-alerts/report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ alertId }),
    }).catch(() => null);
    const j = r ? await r.json().catch(() => null) : null;
    if (r?.ok) {
      setNotice(t('reportSent'));
      if (j?.hidden) setHeatAlerts((list) => list.filter((a) => a.id !== alertId));
    } else if (j?.error) {
      setNotice(j.error);
    }
  };

  const applySmart = (f: Filters, c: IntentChip) => {
    setFilters(f);
    setChip(c);
  };

  const zeroVisible = Boolean(pos && loaded && configured && people.length === 0 && !zeroDismissed);
  // Fix round 2: the top notice slot holds ONE slim element at a time. The intent prompt takes
  // precedence while no intent is set; the merged location prompt (approximate-area state plus
  // the "Use my location" action, in one dismissible pill) takes the slot only once the intent
  // prompt is set or dismissed. In a travel view your pin stays home, so no location prompt.
  const showIntentPrompt = !status?.intent && !intentDismissed;
  const showLocPrompt = !showIntentPrompt && Boolean(pos && !pos.precise && !view && !locDismissed);
  const despActive = Boolean(desperate?.active);
  const despLeftMin = desperate?.active
    ? Math.max(0, Math.ceil((new Date(desperate.active.until).getTime() - now) / 60_000))
    : 0;
  const heatActive = Boolean(heatMine?.active);
  const heatLeftMin = heatMine?.active
    ? Math.max(0, Math.ceil((new Date(heatMine.active.expiresAt).getTime() - now) / 60_000))
    : 0;
  const heatNextLabel = heatMine?.nextAt
    ? new Date(heatMine.nextAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : null;
  // The banner names the nearest live alert that is not my own; my own alert
  // gets its own strip with the stop control, below.
  const heatBanner = heatAlerts.find((a) => !a.mine) ?? null;
  const heatBannerLeftMin = heatBanner
    ? Math.max(0, Math.ceil((new Date(heatBanner.expiresAt).getTime() - now) / 60_000))
    : 0;

  return (
    <div
      data-map-user={userId}
      className="relative h-[calc(100dvh-92px-var(--safe-bottom))] w-full overflow-hidden bg-ink-900 rail:h-dvh"
    >
      <div className="absolute inset-0">
        <div ref={containerRef} className="h-full w-full" />
      </div>
      {!pos && (
        <div className="absolute inset-0 flex items-center justify-center text-[13px] text-fg-3">
          {t('findingArea')}
        </div>
      )}

      {despFlash && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 z-[60]"
          style={{
            boxShadow: 'inset 0 0 0 4px rgba(255,255,255,0.95), inset 0 0 180px rgba(255,255,255,0.45)',
            animation: 'piFade .4s ease-out both',
          }}
        />
      )}

      {/* Heat pulse: a soft red glow at the edges of the screen for about a
          second and a half when a new heat alert fires in the area, so
          everyone nearby knows. Once per new alert, rate limited in
          fetchHeat, off when the member switched it off in Settings, and
          never under reduced motion. The banner below stays either way. */}
      {heatPulse && (
        <div
          aria-hidden
          data-heat-pulse="true"
          className="pointer-events-none absolute inset-0 z-[60]"
          style={{
            boxShadow:
              'inset 0 0 0 3px rgba(239,68,68,0.55), inset 0 0 130px rgba(239,68,68,0.5)',
            animation: 'piHeatPulse 1.5s ease-out both',
          }}
        />
      )}

      {alertSent && (
        <div
          role="status"
          className="glass pointer-events-none absolute left-1/2 top-[18%] z-[61] flex -translate-x-1/2 flex-col items-center gap-1 rounded-card px-5 py-3.5 text-center"
        >
          <p className="text-[12px] font-bold uppercase tracking-[0.2em] text-danger">{t('alertSentTitle')}</p>
          <p className="text-[13px] text-fg-2">{t('alertSentBody', { count: alertSent.reached })}</p>
        </div>
      )}

      {/* Top overlay. Its z-20 keeps the chrome above the map markers: a selected
          pin raises its own element to z-index 6 inside the map's stacking, which
          otherwise painted the pin card over the anonymous register banner at
          phone widths (sweep defect D5, Dec 20, 2026). */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex animate-[piFade_.5s_ease-out_both] flex-col gap-2.5 p-3.5 pt-[calc(14px+var(--safe-top))]">
        {/* Brand header: round glass bell at the left, the centred chrome wordmark, round glass tune at the right. */}
        <div className="pointer-events-none relative flex items-start justify-between">
          <NotificationBell className="pointer-events-auto" />
          <span className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
            <Wordmark size={25} />
          </span>
          <button
            type="button"
            aria-expanded={filtersOpen}
            aria-label={t('tuneAria')}
            onClick={() => setFiltersOpen(true)}
            className="glass-liquid tap pointer-events-auto relative flex h-11 w-11 items-center justify-center rounded-full text-fg-2 hover:text-fg"
          >
            <SlidersIcon size={19} />
            {filterCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-green px-1 text-[10px] font-bold text-ink-950">
                {filterCount}
              </span>
            )}
          </button>
        </div>

        {/* Segmented control: Map / Nearby / Online, the active segment filled with glowing green. */}
        <div
          className="glass-liquid pointer-events-auto mx-auto flex rounded-chip p-1"
          role="tablist"
          aria-label={t('mapModeAria')}
        >
          {MAP_MODES.map((key) => {
            const m = { key };
            const active = mode === m.key;
            return (
              <button
                key={m.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setMode(m.key)}
                className={`tap flex min-h-[40px] items-center gap-1.5 rounded-chip px-4 text-[13px] font-semibold transition-all duration-200 ${
                  active
                    ? 'bg-green text-ink-950 shadow-[0_0_18px_rgba(0,229,160,0.45)]'
                    : 'text-fg-3 hover:text-fg'
                }`}
              >
                {m.key === 'map' ? (
                  <PinIcon size={14} />
                ) : m.key === 'nearby' ? (
                  <PeopleIcon size={15} />
                ) : (
                  <BoltIcon size={14} />
                )}
                {key === 'map' ? tNav('map') : t(`modes.${key}`)}
              </button>
            );
          })}
        </div>

        {/* Notice slot (fix round 2): exactly one slim element at a time. The intent prompt
            takes the slot while no intent is set (round 3 declutter: it never permanently
            occupies the map; your live intent rides on your own pin's label and is edited from
            your profile card). Once the intent prompt is set or dismissed, the merged location
            prompt takes the slot: ONE compact dismissible pill that states the approximate-area
            situation and carries the "Use my location" action. The old layout stacked the
            intent pill, a separate location button and the location-denied banner together. */}
        {showIntentPrompt ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="glass pointer-events-auto flex items-center gap-1 rounded-chip py-1 pl-4 pr-1.5">
              <button
                type="button"
                onClick={() => setShowStatus(true)}
                className="tap-link text-[13px] font-semibold"
              >
                {t('setIntent')}
              </button>
              <button
                type="button"
                onClick={() => setIntentDismissed(true)}
                aria-label={t('dismissIntent')}
                className="tap flex h-8 w-8 items-center justify-center rounded-full text-fg-3 hover:text-fg"
              >
                <CloseIcon size={13} />
              </button>
            </span>
          </div>
        ) : showLocPrompt ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="glass pointer-events-auto flex items-center gap-1.5 rounded-chip py-1 pl-4 pr-1.5">
              <span className="text-[13px] text-fg-2">{t('approxArea')}</span>
              <button
                type="button"
                onClick={() => locate(true).then(refresh)}
                className="tap-link text-[13px] font-semibold text-green"
              >
                {t('useMyLocation')}
              </button>
              <button
                type="button"
                onClick={() => setLocDismissed(true)}
                aria-label={t('dismissLocation')}
                className="tap flex h-8 w-8 items-center justify-center rounded-full text-fg-3 hover:text-fg"
              >
                <CloseIcon size={13} />
              </button>
            </span>
          </div>
        ) : null}

        {/* Anonymous register banner (Dec 19, 2026): a slim strip at the top of the
            map, anonymous guests only, in πroka's own words. It carries the one fact
            an anonymous visit cannot do for itself, that an account is what keeps
            chats, photos and connections for next time, on any device. Dismissible
            for the session. The link carries the create-account intent (/?signup=1):
            a bare / resumed the guest as a returning visitor whose only account
            action was Log in, so the tap landed on the login page instead of sign
            up (owner report, Dec 20, 2026). */}
        {anonymous && !anonBannerGone && (
          <div className="glass pointer-events-auto flex items-center gap-2 rounded-chip py-1.5 pl-4 pr-1.5">
            <p className="min-w-0 flex-1 text-[12.5px] leading-snug text-fg-2">
              {t.rich('anonBody', {
                link: (chunks) => (
                  <Link href="/?signup=1" className="font-semibold text-green">
                    {chunks}
                  </Link>
                ),
              })}
            </p>
            <button
              type="button"
              onClick={() => setAnonBannerGone(true)}
              aria-label={t('dismissAnon')}
              className="tap flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-fg-3 hover:text-fg"
            >
              <CloseIcon size={13} />
            </button>
          </div>
        )}

        <div className="pointer-events-auto flex items-center gap-2">
          {/* City selector pill: names the city the map is actually on (see cityLabel) and opens
              the city picker. It is the only element left in this row (round 3 declutter): the
              Layers menu and the approximate-locations note moved into the FilterSheet. */}
          <button
            type="button"
            onClick={() => setShowTravel(true)}
            aria-label={t('chooseCity')}
            className="glass tap flex h-10 shrink-0 items-center gap-1.5 rounded-chip px-3.5 text-[12.5px] font-semibold"
          >
            <span className="text-green">
              <PinIcon size={14} />
            </span>
            <span className="max-w-[130px] truncate">{cityLabel}</span>
            <span className="text-fg-3">
              <ChevronDownIcon size={13} />
            </span>
          </button>
        </div>

        {view && (
          <div className="glass pointer-events-auto flex items-center justify-between rounded-input px-3 py-2 text-[12px]">
            <span className="truncate">{t('browsing', { label: view.label })}</span>
            <button
              type="button"
              onClick={() => travelTo(null)}
              className="tap-link ml-3 shrink-0 font-semibold text-green"
            >
              {t('backToMe')}
            </button>
          </div>
        )}

        {despActive && (
          <div className="pointer-events-auto flex items-center gap-2.5 self-start rounded-input border border-danger bg-[rgba(239,68,68,0.16)] px-3 py-2 text-[12px] backdrop-blur-md">
            <span className="font-bold">{t('youDesperate')}</span>
            <span className="text-fg-2">
              {t('desperateMeta', { min: despLeftMin, count: desperate?.active?.reached ?? 0 })}
            </span>
            <button type="button" onClick={stopDesperate} className="tap-link font-semibold text-green">
              {t('stop')}
            </button>
          </div>
        )}

        {heatActive && (
          <div className="pointer-events-auto flex items-center gap-2.5 self-start rounded-input border border-danger bg-[rgba(239,68,68,0.16)] px-3 py-2 text-[12px] backdrop-blur-md">
            <span className="text-[#ef4444]">
              <FlameIcon size={14} />
            </span>
            <span className="font-bold">{t('heatLive')}</span>
            <span className="text-fg-2">{t('minutesLeft', { min: heatLeftMin })}</span>
            <button type="button" onClick={stopHeat} className="tap-link font-semibold text-green">
              {t('stop')}
            </button>
          </div>
        )}

        {/* Heat banner: the nearest live alert in the area, naming the person.
            Tapping it opens their profile. It carries only what the profile
            already shows, and for an anonymous viewer the photo is absent
            because the API never sent one. */}
        {heatBanner && (
          <div className="pointer-events-auto flex items-center gap-2.5 self-start rounded-input border border-danger bg-[rgba(239,68,68,0.16)] py-2 pl-3 pr-2 text-[12px] backdrop-blur-md">
            <button
              type="button"
              onClick={() => setSelected({ id: heatBanner.userId, distanceM: heatBanner.distanceM })}
              className="tap flex min-w-0 items-center gap-2.5 text-left"
            >
              <span className="text-[#ef4444]">
                <FlameIcon size={14} />
              </span>
              <span className="min-w-0">
                <span className="block truncate font-bold">
                  {t('heatReady', { name: heatBanner.name })}
                  {heatBanner.positionEmoji ? ` ${heatBanner.positionEmoji}` : ''}
                </span>
                <span className="block text-fg-2">
                  {[
                    intentMeta(heatBanner.intent)?.label,
                    heatBanner.distanceM != null && Number.isFinite(heatBanner.distanceM)
                      ? distanceLabel(heatBanner.distanceM)
                      : null,
                    t('minutesLeft', { min: heatBannerLeftMin }),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => reportHeat(heatBanner.id)}
              aria-label={t('reportHeatAria', { name: heatBanner.name })}
              className="tap-link shrink-0 px-1 font-semibold text-fg-3 hover:text-fg"
            >
              {t('report')}
            </button>
          </div>
        )}

        {realInterest > 0 && (
          <button
            type="button"
            onClick={() => {
              setRealInterest(0);
              router.push('/app/me');
            }}
            className="glass pointer-events-auto flex items-center gap-3 self-start rounded-card px-3 py-2 text-left"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink-800 text-[16px] font-bold text-fg-3">
              ?
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="text-[13px] font-bold">{t('interestedTitle')}</span>
              <span className="text-[12px] text-fg-3">{t('seeWhoLiked')}</span>
            </span>
            <span className="shrink-0 text-[12px] font-semibold text-green">{t('see')}</span>
          </button>
        )}

        {(notice || !configured) && (
          <p className="glass pointer-events-auto w-fit max-w-full self-start rounded-chip px-3 py-2 text-[12px] text-fg-3">
            {!configured ? t('discoveryNeeds') : notice}
          </p>
        )}
      </div>

      {/* Right controls: one glass cluster — zoom pair, locate, and Ask πroka as a compact round
          button (round 3: it no longer floats over the map as a wide pill). All three share the
          .glass treatment and the map icon family. Recentering and zoom ease (explicit durations)
          instead of jumping. Declutter pass (Dec 29, 2026): the cluster drops to 40px buttons
          with tighter spacing and a softer π glow, so the rail reads lighter than the header's
          44px round buttons while every control keeps its exact action. Owner declutter
          (Dec 30, 2026): the cluster leaves the vertical centre, where it sat on the self
          pin's radar rings, and anchors under the header at the top right, at 36px. */}
      <div className="pointer-events-auto absolute right-3 top-[calc(170px+var(--safe-top))] flex flex-col items-center gap-1.5">
        <div className="glass-liquid flex flex-col overflow-hidden rounded-[14px]">
          <button
            type="button"
            aria-label={t('zoomIn')}
            onClick={() => mapRef.current?.zoomIn({ duration: 350 })}
            className="tap flex h-9 w-9 items-center justify-center text-fg-2 hover:text-fg"
          >
            <PlusIcon size={16} />
          </button>
          <span className="h-px bg-line-1" />
          <button
            type="button"
            aria-label={t('zoomOut')}
            onClick={() => mapRef.current?.zoomOut({ duration: 350 })}
            className="tap flex h-9 w-9 items-center justify-center text-fg-2 hover:text-fg"
          >
            <MinusIcon size={16} />
          </button>
        </div>
        <button
          type="button"
          aria-label={t('locateMe')}
          onClick={() =>
            pos && mapRef.current?.flyTo({ center: [pos.lon, pos.lat], zoom: 14, duration: 700 })
          }
          className="glass-liquid tap flex h-9 w-9 items-center justify-center rounded-full text-green"
        >
          <TargetIcon size={16} />
        </button>
        {!aiOpen && (
          <button
            type="button"
            onClick={() => setAiOpen(true)}
            aria-label={t('chatWith')}
            className="glass-liquid tap flex h-9 w-9 items-center justify-center rounded-full"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-green text-[14px] font-bold text-ink-950 shadow-[0_0_10px_rgba(0,229,160,0.35)]">
              π
            </span>
          </button>
        )}
      </div>

      {/* Desktop hover preview */}
      {hovered && !selected && !showMyCard && !filtersOpen && !showStatus && (
        <HoverPreview
          person={hovered}
          now={now}
          premium={premium}
          anchor={mapRef.current?.project([hovered.lon, hovered.lat]) ?? null}
          mapWidth={containerRef.current?.clientWidth ?? 0}
          mapHeight={containerRef.current?.clientHeight ?? 0}
        />
      )}

      {/* Bottom composition: the zero state and growth banner stack above the merged bottom
          panel (Ready now + Nearby summary in one container, declutter pass Dec 29, 2026).
          bottom-8 (not bottom-5) so the panel's lower corners clear the MapLibre attribution
          pill, which hugs the map's bottom-left corner at ~27px tall. */}
      <div className="pointer-events-none absolute inset-x-0 bottom-8 flex animate-[piIn_.5s_ease-out_.08s_both] flex-col items-center gap-2.5 px-3">
        {/* Branded zero state, in flow as the stack's first element (owner field report, 2026-12-15):
            as a free-floating card anchored above the map centre it rose into the header composition
            on phone-height viewports and the intent and Desperate pills painted over its title and
            text. In the stack nothing can overlap it at any height; it renders fully readable above
            the Ready now pill. Its width also leaves a 64px right rail free: as the stack's tallest
            first element it is the only one that can reach the vertically centred right control
            cluster, and at full width its top corner painted over the Ask πroka button (phone-fit
            audit, Dec 17, 2026). */}
        {zeroVisible && (
          <div className="glass pointer-events-auto relative flex w-[min(520px,calc(100%-64px))] animate-[piIn_.45s_ease-out_both] flex-col items-center gap-1.5 self-start rounded-card px-5 py-4 text-center">
            <button
              type="button"
              onClick={() => setZeroDismissed(true)}
              aria-label={t('dismiss')}
              className="tap absolute right-1.5 top-1.5 flex h-8 w-8 items-center justify-center rounded-full text-fg-3 hover:text-fg"
            >
              <CloseIcon size={13} />
            </button>
            <Wordmark size={19} />
            <p className="text-[13px] text-fg-2">{t('zeroBody')}</p>
            <button
              type="button"
              onClick={() => setShowStatus(true)}
              className="tap-link text-[13px] font-semibold text-green"
            >
              {t('setIntent')}
            </button>
          </div>
        )}

        {/* Growth banner (fix round 2): in flow in this bottom stack, in the same slot family
            as the zero state card above. It used to float absolutely over the map with magic
            bottom offsets, where it covered the self pin's "You" label and reached the locate
            and Ask πroka buttons before disappearing. In flow it can never cover the pin or
            the right control cluster, and its auto-dismiss never shifts any control. */}
        {!zeroVisible && promo && (
          <div
            role="status"
            className="glass pointer-events-auto flex w-[min(460px,100%)] animate-[piIn_.45s_ease-out_both] items-center gap-3 rounded-sheet border-sel-border p-3"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-green text-ink-950">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d={promo.d} />
              </svg>
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-[13px] font-bold">{promo.title}</span>
              <span className="text-[12px] leading-snug text-fg-2">{promo.sub}</span>
            </span>
            <a
              href={promo.go === 'testing' ? '/app/places?tab=testing' : '/app/me#billing'}
              className="shrink-0 rounded-[10px] bg-white px-3 py-2 text-[12px] font-semibold text-ink-950"
              onClick={() => setPromo(null)}
            >
              {promo.cta}
            </a>
            <button
              type="button"
              onClick={() => {
                setPromo(null);
                setPromoGone(true);
              }}
              aria-label={t('dismiss')}
              className="tap shrink-0 text-[18px] text-fg-3"
            >
              ×
            </button>
          </div>
        )}

        {/* Merged bottom panel (declutter pass, Dec 29, 2026): the Ready now action and the
            Nearby / Online now summary used to be two separate floating glass pieces stacked
            over the map. They now share ONE glass container: Ready now stays the primary row
            on top (same tap, opens the same time scrubber in place of the row), and the summary
            becomes a compact single line underneath. Tapping the summary line switches to
            Nearby mode, the same nearby list the segmented control opens. No people counts are
            displayed here (owner rule, Tati visual pass, Dec 19, 2026): the line keeps the
            stacked avatars and the labels and drops every number. Owner declutter
            (Dec 30, 2026): the panel is born collapsed as one thin Ready now bar, the summary
            line stays hidden until the bar is tapped open, and the whole panel leaves the
            stack while a promo card or the zero state holds the slot, so the map never
            carries two cards at once. */}
        {!zeroVisible && !promo && (
        <div className="glass-liquid pointer-events-auto flex w-[min(520px,100%)] flex-col gap-1 rounded-sheet px-3 py-2">
          {scrubOpen ? (
            <div className="flex w-full flex-col gap-2 px-1 py-1">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold">{scrubbed ? t('inDuration', { duration: fmtDur(scrub) }) : t('rightNow')}</span>
                <div className="flex items-center gap-2">
                  {scrubbed && (
                    <button
                      type="button"
                      onClick={() => setScrub(0)}
                      className="tap-link text-[11px] font-semibold text-green"
                    >
                      {t('backToNow')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setScrubOpen(false);
                      setPanelOpen(false);
                    }}
                    aria-label={t('closeScrubber')}
                    className="tap-link text-[16px] text-fg-3"
                  >
                    ×
                  </button>
                </div>
              </div>
              <input
                type="range"
                min={0}
                max={360}
                step={15}
                value={scrub}
                onChange={(e) => setScrub(Number(e.target.value))}
                aria-label={t('timeFromNow')}
                className="w-full"
              />
              <div className="flex justify-between text-[10px] text-fg-4">
                <span>{t('nowLabel')}</span>
                <span>+2h</span>
                <span>+4h</span>
                <span>+6h</span>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (panelOpen) {
                  setPanelOpen(false);
                } else {
                  setPanelOpen(true);
                  setScrubOpen(true);
                }
              }}
              aria-label={t('readyNowAria')}
              aria-expanded={panelOpen}
              className="tap flex w-full items-center gap-3 px-1 py-0.5"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-green shadow-[0_0_16px_rgba(0,229,160,0.65)]">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="#07110D" aria-hidden="true">
                  <path d="M13 2 4.6 13.4h6L9.4 22 19 10.2h-6.2L13 2z" />
                </svg>
              </span>
              <span className="flex flex-col items-start leading-tight">
                <span className="text-[14px] font-bold">{scrubbed ? t('inDuration', { duration: fmtDur(scrub) }) : t('readyNow')}</span>
              </span>
              <span className="ml-auto text-green">
                {panelOpen ? <ChevronDownIcon size={15} /> : <ChevronUpIcon size={15} />}
              </span>
            </button>
          )}

          {panelOpen && (
          <div className="flex items-center gap-2.5 border-t border-line-1 px-1 pb-0.5 pt-1.5">
            <button
              type="button"
              onClick={() => setMode('nearby')}
              aria-label={t('modes.nearby')}
              className="tap flex min-w-0 flex-1 items-center gap-2.5"
            >
              <span className="flex shrink-0 -space-x-2" aria-hidden="true">
                {shown.length === 0 ? (
                  <span className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-ink-900 bg-ink-800 text-[13px] font-bold text-green">
                    π
                  </span>
                ) : (
                  shown.slice(0, 4).map((p) => (
                    <span
                      key={p.id}
                      className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-full border-2 border-ink-900 bg-ink-800"
                      style={
                        p.photo
                          ? {
                              backgroundImage: `url('${p.photo.replace(/[()'"]/g, '')}')`,
                              backgroundSize: 'cover',
                              backgroundPosition: 'center',
                              filter: `blur(${pinPhotoBlur(p)}px)`,
                            }
                          : undefined
                      }
                    >
                      {!p.photo && (
                        <svg
                          width="13"
                          height="13"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="#78847F"
                          strokeWidth={2}
                          strokeLinecap="round"
                          aria-hidden="true"
                        >
                          <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0" />
                        </svg>
                      )}
                    </span>
                  ))
                )}
              </span>
              <span className="flex min-w-0 items-center gap-3 text-[12px] font-semibold text-fg-2">
                <span>{t('modes.nearby')}</span>
                <span className="flex items-center gap-1.5">
                  <span
                    className="h-[7px] w-[7px] rounded-full bg-green"
                    style={{ boxShadow: '0 0 7px rgba(0,229,160,0.9)' }}
                  />
                  <span>{t('onlineNow')}</span>
                </span>
              </span>
            </button>
            {visitors.length > 0 && (
              <button
                type="button"
                onClick={() => setShowVisitors(true)}
                className="glass tap flex shrink-0 items-center gap-1.5 rounded-chip px-3 py-1.5 text-[12px] font-medium"
              >
                <PlaneIcon /> {t('visiting')}
              </button>
            )}
          </div>
          )}
        </div>
        )}
      </div>

      {/* π assistant: opened from the round π button in the right control cluster. */}
      {aiOpen && (
        <AssistantPanel
          people={shown}
          premium={premium}
          onApply={applySmart}
          onOpenPerson={(id) => {
            setAiOpen(false);
            setSelected({ id, distanceM: null });
          }}
          onClose={() => setAiOpen(false)}
        />
      )}

      {showStatus && (
        <StatusSheet
          status={status}
          onChange={(s) => {
            setStatus(s);
            refresh(pos);
          }}
          onClose={() => setShowStatus(false)}
        />
      )}
      {filtersOpen && (
        <FilterSheet
          filters={filters}
          ethnicityEnabled={ethnicityEnabled}
          visibleCount={shown.length}
          showPosition={showPosition}
          onShowPosition={setShowPosition}
          onChange={(next, c) => {
            setFilters(next);
            if (c) setChip(c);
          }}
          onClose={() => setFiltersOpen(false)}
          chip={chip}
          chipCounts={chipCounts}
          onChip={setChip}
          layers={layers}
          onLayers={setLayers}
          showPlaces={showPlaces}
          onShowPlaces={setShowPlaces}
          demand={demand}
          onDemand={setDemand}
          onTravel={() => {
            setFiltersOpen(false);
            setShowTravel(true);
          }}
        />
      )}
      {showMyCard && (
        <MyCardSheet
          handle={selfCard.handle}
          photo={selfCard.photo}
          status={status}
          now={now}
          onEditIntent={() => {
            setShowMyCard(false);
            setShowStatus(true);
          }}
          onClose={() => setShowMyCard(false)}
          desperate={{ active: despActive, leftMin: despLeftMin, premium }}
          onDesperate={despActive ? stopDesperate : sendDesperate}
          heat={{
            active: heatActive,
            leftMin: heatLeftMin,
            nextLabel: heatNextLabel,
            blockedBy:
              heatMine?.blockedBy === 'cooldown' || heatMine?.blockedBy === 'cap'
                ? heatMine.blockedBy
                : null,
            registered: !anonymous,
          }}
          onHeat={heatActive ? stopHeat : sendHeat}
        />
      )}
      {showTravel && <TravelSheet view={view} onView={travelTo} onClose={() => setShowTravel(false)} />}
      {showVisitors && (
        <VisitorsSheet
          visitors={visitors}
          onOpen={(id) => {
            setShowVisitors(false);
            setSelected({ id, distanceM: null });
          }}
          onClose={() => setShowVisitors(false)}
        />
      )}
      {selected && (
        <ProfileSheet userId={selected.id} distanceM={selected.distanceM} onClose={() => setSelected(null)} />
      )}
    </div>
  );
}

/** A dashed circle polygon around a point, in GeoJSON, for the Free 2-mile reach ring. */
function freeRing(lon: number, lat: number, radiusM: number): GeoJSON.Feature {
  const points = 64;
  const coords: [number, number][] = [];
  const dLat = radiusM / 111_320;
  const dLon = radiusM / (111_320 * Math.cos((lat * Math.PI) / 180));
  for (let i = 0; i <= points; i++) {
    const a = (i / points) * 2 * Math.PI;
    coords.push([lon + Math.cos(a) * dLon, lat + Math.sin(a) * dLat]);
  }
  return { type: 'Feature', geometry: { type: 'Polygon', coordinates: [coords] }, properties: {} };
}

/** The card flips to the left of a pin when the right edge would clip it. */
export function hoverCardPosition(
  anchor: { x: number; y: number },
  width: number,
  height: number,
): { left: number; top: number; flipped: boolean } {
  const cardWidth = 224;
  const estimatedHeight = 340;
  const rightWouldClip = anchor.x + 28 + cardWidth > width - 12;
  const left = rightWouldClip ? anchor.x - cardWidth - 28 : anchor.x + 28;
  return {
    left: Math.max(12, Math.min(left, Math.max(12, width - cardWidth - 12))),
    top: Math.max(12, Math.min(anchor.y - 160, Math.max(12, height - estimatedHeight - 12))),
    flipped: rightWouldClip,
  };
}

/** Desktop pointer-hover card; data appears only if the member shared it or the backend computed it. */
function HoverPreview({
  person,
  now,
  premium,
  anchor,
  mapWidth,
  mapHeight,
}: {
  person: NearbyPerson;
  now: number;
  premium: boolean;
  anchor: { x: number; y: number } | null;
  mapWidth: number;
  mapHeight: number;
}) {
  const t = useTranslations('map');
  const tCommon = useTranslations('common');
  const meta = intentMeta(person.intent);
  const time = person.intentEndsAt
    ? fmtDur(Math.max(0, (new Date(person.intentEndsAt).getTime() - now) / 60_000))
    : '';
  const state = person.relationship ?? 'stranger';
  const blur =
    person.photoRevealed && (state === 'mutual' || state === 'meet') ? 0 : state === 'chatted' ? 5 : 11;
  const position = person.attrs?.position?.map((p) => POSITION_LABEL[p] ?? p).find(Boolean);
  const country = person.attrs?.origin;
  const flag = country && /^(?:[a-z]{2}|us-[a-z]{2})$/i.test(country) ? flagUrl(country.toLowerCase()) : null;
  const hasScore = premium && typeof person.matchScore === 'number' && Number.isFinite(person.matchScore);
  const pos = anchor ? hoverCardPosition(anchor, mapWidth, mapHeight) : null;
  if (!pos || mapWidth < 260 || mapHeight < 340) return null;
  return (
    <div
      data-testid="person-hover-card"
      data-flipped={pos.flipped ? 'true' : 'false'}
      aria-hidden="true"
      className="glass-solid piroka-hover-card pointer-events-none absolute z-30 hidden w-[224px] overflow-hidden rounded-card shadow-float motion-reduce:animate-none rail:block"
      style={{ left: pos.left, top: pos.top }}
    >
      <div className="relative flex h-[210px] items-center justify-center overflow-hidden bg-ink-800">
        {person.photo ? (
          // The URL is pre-authorized server-side and only yields clear pixels to mutual/Meet connections.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={person.photo}
            alt=""
            className="h-full w-full object-cover"
            style={{ filter: `blur(${blur}px)` }}
          />
        ) : (
          <svg
            aria-hidden="true"
            width="64"
            height="64"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#78847F"
            strokeWidth={1.4}
            strokeLinecap="round"
          >
            <path d={NAV_ICON_PATHS.me} />
          </svg>
        )}
        <span className="absolute left-2.5 top-2.5 flex max-w-[calc(100%-20px)] items-center gap-1.5 rounded-chip bg-ink-950/80 px-2.5 py-1 text-[11px] font-semibold text-fg">
          <span
            aria-hidden
            className="h-[7px] w-[7px] shrink-0 rounded-full"
            style={{ background: meta?.color ?? '#78847F' }}
          />
          <span className="truncate">
            {meta?.label ?? t('onTheMap')}
            {time && ` · ${time}`}
          </span>
        </span>
        {hasScore && (
          <span className="absolute right-2.5 top-10 rounded-chip bg-green px-2 py-1 text-[11px] font-bold text-ink-950">
            {t('yourType', { score: Math.round(person.matchScore! * 100) })}
          </span>
        )}
        {blur > 0 && person.photo && (
          <span className="absolute bottom-2.5 left-2.5 rounded-chip bg-ink-950/80 px-2 py-1 text-[10px] text-fg-2">
            {t('blurredUntilMutual')}
          </span>
        )}
      </div>
      <div className="flex flex-col gap-1 px-[14px] pb-[14px] pt-3">
        <div className="flex items-center gap-2 text-[15px] font-semibold">
          <span className="truncate">
            {person.handle ? `@${person.handle}` : t('anonymous')}
            {typeof person.age === 'number' && person.age >= 18 ? `, ${person.age}` : ''}
          </span>
          {flag && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={flag}
              alt={t('originAlt')}
              width={20}
              height={14}
              className="h-[14px] w-5 rounded-[3px] object-cover"
            />
          )}
          {person.isAmbassador && <AmbassadorTag label={tCommon('ambassador')} />}
        </div>
        <span className="text-[12px] text-fg-2">
          {[position, person.body, approx(person.distanceM)].filter(Boolean).join(' · ')}
        </span>
        {typeof person.responseMinutes === 'number' && person.responseMinutes >= 0 && (
          <span className="text-[11px] text-fg-3">
            {person.responseMinutes <= 5
              ? t('repliesMinutes')
              : t('repliesIn', { min: person.responseMinutes })}
          </span>
        )}
        <span className="text-[11px] text-fg-4">{t('clickToOpen')}</span>
      </div>
    </div>
  );
}

/** Inline SVG, never an emoji: icons follow the fixed semantic token system. */
function PlaneIcon() {
  return (
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z" />
    </svg>
  );
}

'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { PhotoUploadFlow } from '@/components/me/photo-upload-flow';
import {
  COMM,
  COMFORT_LEVELS,
  CUT_STATUS,
  GENDER,
  HANDLE_RE,
  ICONS,
  INTO,
  KINKS,
  ORIENT,
  PRACTICES,
  PRONOUNS,
  SHOW_ME,
  VIS_OPTS,
} from '@/lib/profile/options';
import {
  ENDOWMENT_IN_MAX,
  ENDOWMENT_IN_MIN,
  WEIGHT_LB_MAX,
  WEIGHT_LB_MIN,
  formatEndowmentIn,
  formatHeightIn,
  joinHeight,
  splitHeight,
} from '@/lib/profile/units';
import { PositionSelector } from '@/components/profile/position-selector';
import { EthnicityFilter } from '@/components/profile/ethnicity-filter';
import { OriginSelector } from '@/components/profile/origin-selector';
import { isPaid, planLabel } from '@/lib/billing/plans';
import { INTENTS, timeLeft } from '@/lib/geo/client';
import { ChevronDownIcon, GlobeIcon, ImageIcon, LockIcon, PersonIcon, PlusIcon, ShieldCheckIcon, SwapIcon, TrashIcon } from '@/components/map/icons';
import { POSITION_MARKS, canonicalPositionMark } from '@/lib/design/icon-paths';
import { useTranslations } from 'next-intl';

type MyStatus = { intent: string; starts_at: string; ends_at: string; travel_mi: number | null } | null;
type MyLocation = { lat: number; lng: number; updatedAt: string } | null;

/** One shared section-heading style for the whole editor. */
const HEADING = 'text-[11px] font-bold uppercase tracking-[0.12em] text-fg-3';

type Profile = {
  handle: string | null;
  pronouns: string[];
  gender: string[];
  orientation: string[];
  communities: string[];
  showMe: string[];
  bio: string;
  visibility: 'neighborhood' | 'area' | 'hidden';
  disguiseIcon: string;
  safetyPrefs: { blurPhotos: boolean; verifiedOnly: boolean; strangerFilter: boolean };
  plan: string;
  verified: boolean;
  /** Profile stats (058). Optional; the birth date is stored server-side only and shown here to its owner alone. */
  stats: {
    heightIn: number | null;
    weightLb: number | null;
    endowmentIn: number | null;
    cutStatus: string | null;
    practices: string[];
    comfortLevels: string[];
    kinks: string[];
    into: string[];
    visitingFrom: string;
    birthDate: string | null;
    age: number | null;
  };
};
type Photo = {
  slot: number;
  url: string | null;
  isExplicit: boolean;
  isPublic: boolean;
  /** Set when moderation removed this photo (070): the file is gone, the slot shows the removal state. */
  moderationRemoved?: boolean;
};

const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

/** Everything set during onboarding, editable afterwards. Saves field groups on "Save"; photos save immediately. */
export function EditProfile({
  ageVerified = false,
  accountAnonymous = false,
}: {
  ageVerified?: boolean;
  /** True when the session itself is anonymous: photos stay locked until the member registers. */
  accountAnonymous?: boolean;
}) {
  const t = useTranslations('edit');
  const tp = useTranslations('profile');
  const router = useRouter();
  const [p, setP] = useState<Profile | null>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [limit, setLimit] = useState(3);
  const [anonymous, setAnonymous] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [err, setErr] = useState('');
  const [photoErr, setPhotoErr] = useState('');
  const [uploading, setUploading] = useState<number | null>(null);
  const [positionMark, setPositionMark] = useState<string | null>(null);
  const [ethnicity, setEthnicity] = useState<string[]>([]);
  const [origin, setOrigin] = useState<string | null>(null);
  const [flowSlot, setFlowSlot] = useState<number | null>(null);
  // Intent and published location live outside the profile document (the statuses
  // table and the locations table), so they load and save through their own routes,
  // the same storage onboarding writes to (Dec 19, 2026 Edit Profile completion).
  const [myStatus, setMyStatus] = useState<MyStatus>(null);
  const [myLocation, setMyLocation] = useState<MyLocation>(null);
  const [intentBusy, setIntentBusy] = useState(false);
  const [locBusy, setLocBusy] = useState(false);
  const [placeErr, setPlaceErr] = useState('');
  const [customPronoun, setCustomPronoun] = useState('');
  // Parity pass (Dec 21, 2026): tap-and-hold rearrange state, inline bio editing
  // and the home location row expansion on the info card.
  const [reorderMode, setReorderMode] = useState(false);
  const [reorderPick, setReorderPick] = useState<number | null>(null);
  const [reorderBusy, setReorderBusy] = useState(false);
  const [bioEditing, setBioEditing] = useState(false);
  const [locOpen, setLocOpen] = useState(false);
  const holdTimer = useRef<number | null>(null);
  const dragSlot = useRef<number | null>(null);
  // The click that lands right after a hold must not cancel the pick the hold
  // just made; the hold sets this and the next click consumes it.
  const holdFired = useRef(false);

  const load = useCallback(async () => {
    const r = await fetch('/api/me/profile', { cache: 'no-store' }).catch(() => null);
    if (!r?.ok) return setErr(t('loadFail'));
    const j = (await r.json()) as { profile: Profile; photos: Photo[]; photoLimit: number };
    // Load the extra attributes (position, ethnicity, origin) before revealing the form, so the
    // orphan-until-now editors mount with their real initial values (they read initial props once).
    const [attrsR, originR] = await Promise.all([
      fetch('/api/me/profile-attrs', { cache: 'no-store' }).catch(() => null),
      fetch('/api/me/origin', { cache: 'no-store' }).catch(() => null),
    ]);
    if (attrsR?.ok) {
      const a = (await attrsR.json()) as { positionMarks?: string[]; ethnicity?: string[] };
      setPositionMark(a.positionMarks?.[0] ?? null);
      setEthnicity(a.ethnicity ?? []);
    }
    if (originR?.ok) {
      const o = (await originR.json()) as { origin?: string | null };
      setOrigin(o.origin ?? null);
    }
    const [statusR, locationR] = await Promise.all([
      fetch('/api/me/status', { cache: 'no-store' }).catch(() => null),
      fetch('/api/me/location', { cache: 'no-store' }).catch(() => null),
    ]);
    if (statusR?.ok) {
      const s = (await statusR.json()) as { status: MyStatus };
      setMyStatus(s.status ?? null);
    }
    if (locationR?.ok) {
      const l = (await locationR.json()) as { location: MyLocation };
      setMyLocation(l.location ?? null);
    }
    setAnonymous(j.profile.handle === null);
    setPhotos(j.photos);
    setLimit(j.photoLimit);
    setP(j.profile);
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const save = async () => {
    if (!p) return;
    setSaving(true);
    setErr('');
    setSaved(false);
    const handle = anonymous ? null : (p.handle ?? '').replace(/^@/, '');
    if (!anonymous && !HANDLE_RE.test(handle ?? '')) {
      setSaving(false);
      return setErr(t('nameInvalid'));
    }
    const r = await fetch('/api/me/profile', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        handle,
        pronouns: p.pronouns,
        gender: p.gender,
        orientation: p.orientation,
        communities: p.communities,
        showMe: p.showMe,
        bio: p.bio,
        visibility: p.visibility,
        disguiseIcon: p.disguiseIcon,
        safetyPrefs: p.safetyPrefs,
        heightIn: p.stats.heightIn,
        weightLb: p.stats.weightLb,
        endowmentIn: p.stats.endowmentIn,
        cutStatus: p.stats.cutStatus,
        practices: p.stats.practices,
        comfortLevels: p.stats.comfortLevels,
        kinks: p.stats.kinks,
        into: p.stats.into,
        visitingFrom: p.stats.visitingFrom.trim() || null,
        birthDate: p.stats.birthDate,
      }),
    });
    const j = await r.json().catch(() => ({}));
    setSaving(false);
    if (!r.ok) return setErr(j.error ?? t('saveFail'));
    setSaved(true);
    router.refresh();
  };

  // Intent saves immediately through the same route and storage onboarding uses
  // (POST /api/me/status, 2 hour window, the statuses table). Clearing sends DELETE.
  const saveIntent = async (intent: string | null) => {
    setIntentBusy(true);
    setPlaceErr('');
    try {
      if (!intent) {
        const r = await fetch('/api/me/status', { method: 'DELETE' });
        if (!r.ok) throw new Error(t('intentClearFail'));
        setMyStatus(null);
      } else {
        const r = await fetch('/api/me/status', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ intent, hours: 2, travelMi: intent === 'travel' ? 5 : undefined }),
        });
        const j = (await r.json().catch(() => ({}))) as { status?: MyStatus; error?: string };
        if (!r.ok) throw new Error(j.error ?? t('intentSetFail'));
        setMyStatus(j.status ?? null);
      }
    } catch (e) {
      setPlaceErr(e instanceof Error ? e.message : t('intentUpdateFail'));
    }
    setIntentBusy(false);
  };

  // Location republishes from this device through the same route onboarding uses;
  // the server stores the true fix and returns only the fuzzed public point.
  const updateLocation = async () => {
    setLocBusy(true);
    setPlaceErr('');
    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 10_000,
        }),
      );
      const r = await fetch('/api/me/location', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      });
      const j = (await r.json().catch(() => ({}))) as {
        public?: { lat: number; lng: number };
        error?: string;
      };
      if (!r.ok) throw new Error(j.error ?? t('locationUpdateFail'));
      if (j.public)
        setMyLocation({ lat: j.public.lat, lng: j.public.lng, updatedAt: new Date().toISOString() });
    } catch {
      setPlaceErr(t('locationDeviceFail'));
    }
    setLocBusy(false);
  };

  const removeLocation = async () => {
    setLocBusy(true);
    setPlaceErr('');
    await fetch('/api/me/location', { method: 'DELETE' }).catch(() => {});
    setMyLocation(null);
    setLocBusy(false);
  };

  // Position saves immediately (like ethnicity/origin and photos), not with the main Save button.
  const savePosition = async (pos: string | null) => {
    setPositionMark(pos);
    await fetch('/api/me/profile-attrs', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ positionMarks: pos ? [pos] : [] }),
    }).catch(() => {});
  };

  const pick = (slot: number) => {
    if (accountAnonymous) {
      return setPhotoErr(
        t('photosLocked'),
      );
    }
    setPhotoErr('');
    setFlowSlot(slot);
  };

  const remove = async (slot: number) => {
    if (!confirm(slot === 0 ? t('photoRemoveMainConfirm') : t('photoRemoveAlbumConfirm'))) return;
    setUploading(slot);
    await fetch('/api/me/photos', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slot }),
    }).catch(() => {});
    setUploading(null);
    load();
  };

  // Visibility rule (062): flag changes save immediately, like photo add and remove.
  const patchPhoto = async (
    slot: number,
    body: { isExplicit?: boolean; isPublic?: boolean },
  ) => {
    setUploading(slot);
    setPhotoErr('');
    const r = await fetch('/api/me/photos', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slot, ...body }),
    }).catch(() => null);
    setUploading(null);
    if (!r?.ok) {
      const j = (await r?.json().catch(() => ({}))) as { error?: string };
      return setPhotoErr(j.error ?? t('photoUpdateFail'));
    }
    load();
  };

  // Rearrange (parity pass): POST /api/me/photos applies the full new order; a
  // swap is the two slot case of the same call. Tap and hold enters reorder mode;
  // in it, tapping two photos swaps them, and desktop drag does the same.
  const applyOrder = async (order: number[]) => {
    setReorderBusy(true);
    setPhotoErr('');
    const r = await fetch('/api/me/photos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ order }),
    }).catch(() => null);
    setReorderBusy(false);
    if (!r?.ok) {
      const j = (await r?.json().catch(() => ({}))) as { error?: string };
      return setPhotoErr(j.error ?? t('photoUpdateFail'));
    }
    setReorderPick(null);
    load();
  };

  const swapSlots = (a: number, b: number) => {
    if (a === b || reorderBusy) return;
    const order = photos.map((x) => x.slot).sort((x, y) => x - y);
    const ia = order.indexOf(a);
    const ib = order.indexOf(b);
    if (ia < 0 || ib < 0) return;
    [order[ia], order[ib]] = [order[ib], order[ia]];
    void applyOrder(order);
  };

  const startHold = (slot: number) => {
    if (accountAnonymous || reorderMode) return;
    cancelHold();
    holdTimer.current = window.setTimeout(() => {
      holdFired.current = true;
      setReorderMode(true);
      setReorderPick(slot);
    }, 500);
  };
  const cancelHold = () => {
    if (holdTimer.current) window.clearTimeout(holdTimer.current);
    holdTimer.current = null;
  };

  const photoTap = (slot: number) => {
    if (reorderPick === null) setReorderPick(slot);
    else if (reorderPick === slot) setReorderPick(null);
    else swapSlots(reorderPick, slot);
  };

  const makePublic = (slot: number) => patchPhoto(slot, { isPublic: true });

  const toggleExplicit = (ph: Photo) =>
    patchPhoto(
      ph.slot,
      ph.isExplicit
        ? { isExplicit: false }
        : { isExplicit: true, ...(ph.isPublic ? { isPublic: false } : {}) },
    );

  if (!p) return <p className="py-10 text-center text-[13px] text-fg-3">{err || t('loading')}</p>;

  const chips = (
    label: string,
    options: string[],
    key: 'pronouns' | 'gender' | 'orientation' | 'communities',
    max: number,
  ) => (
    <section className="glass flex flex-col gap-2 rounded-card px-4 py-3.5">
      <p className={HEADING}>
        {label} <span className="font-normal normal-case tracking-normal text-fg-4">· {t('upTo', { max })}</span>
      </p>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => {
          const on = p[key].includes(o);
          return (
            <button
              key={o}
              type="button"
              aria-pressed={on}
              disabled={!on && p[key].length >= max}
              onClick={() => setP({ ...p, [key]: toggle(p[key], o) })}
              className={`chip ${on ? 'chip-selected' : ''} disabled:opacity-40`}
            >
              {o}
            </button>
          );
        })}
      </div>
    </section>
  );

  const statChips = (
    label: string,
    options: string[],
    key: 'practices' | 'comfortLevels' | 'kinks' | 'into',
    max: number,
  ) => (
    <div className="flex flex-col gap-2">
      <p className={HEADING}>
        {label} <span className="font-normal normal-case tracking-normal text-fg-4">· {t('upTo', { max })}</span>
      </p>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => {
          const on = p.stats[key].includes(o);
          return (
            <button
              key={o}
              type="button"
              aria-pressed={on}
              disabled={!on && p.stats[key].length >= max}
              onClick={() => setP({ ...p, stats: { ...p.stats, [key]: toggle(p.stats[key], o) } })}
              className={`chip ${on ? 'chip-selected' : ''} disabled:opacity-40`}
            >
              {o}
            </button>
          );
        })}
      </div>
    </div>
  );

  const statSingle = (label: string, options: string[], key: 'cutStatus') => (
    <div className="flex flex-col gap-2">
      <p className={HEADING}>{label}</p>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => {
          const on = p.stats[key] === o;
          return (
            <button
              key={o}
              type="button"
              aria-pressed={on}
              onClick={() => setP({ ...p, stats: { ...p.stats, [key]: on ? null : o } })}
              className={`chip ${on ? 'chip-selected' : ''}`}
            >
              {o}
            </button>
          );
        })}
      </div>
    </div>
  );

  const slots = Array.from({ length: limit }, (_, i) => i);

  // Parity pass: the profile photo is the designated public photo (what the map
  // and the lists show), falling back to the main photo. Round add slots target
  // the next empty album slots.
  const publicPhoto = photos.find((x) => x.isPublic) ?? photos.find((x) => x.slot === 0);
  const emptyAlbumSlots = slots.filter((sl) => sl > 0 && !photos.some((x) => x.slot === sl));

  const profileCircle =
    publicPhoto && !publicPhoto.moderationRemoved ? (
      <div className="relative h-[92px] w-[92px] shrink-0">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          draggable={false}
          src={publicPhoto.url ?? ''}
          alt={t('profilePhoto')}
          onPointerDown={() => startHold(publicPhoto.slot)}
          onPointerUp={cancelHold}
          onPointerLeave={cancelHold}
          onContextMenu={(e) => e.preventDefault()}
          onClick={() => {
            if (holdFired.current) {
              holdFired.current = false;
              return;
            }
            if (reorderMode) photoTap(publicPhoto.slot);
          }}
          className={`h-full w-full select-none rounded-full border-2 object-cover shadow-[0_0_26px_rgba(1,251,157,0.38),0_14px_30px_rgba(0,0,0,0.5)] ${reorderMode && reorderPick === publicPhoto.slot ? 'border-green ring-2 ring-green' : 'border-[rgba(1,251,157,0.65)]'}`}
        />
        {!reorderMode && publicPhoto.slot !== 0 && (
          <button
            type="button"
            onClick={() => swapSlots(publicPhoto.slot, 0)}
            disabled={reorderBusy}
            aria-label={t('swapMainProfile')}
            title={t('swapMainProfile')}
            className="badge-glass tap absolute -left-1.5 top-0 h-8 w-8 disabled:opacity-50"
          >
            <SwapIcon size={14} />
          </button>
        )}
        {!reorderMode && (
          <button
            type="button"
            onClick={() => remove(publicPhoto.slot)}
            disabled={uploading === publicPhoto.slot}
            aria-label={t('photoRemove', { slot: publicPhoto.slot })}
            className="badge-glass tap absolute -right-1.5 bottom-0 h-8 w-8 disabled:opacity-50"
          >
            <TrashIcon size={14} />
          </button>
        )}
      </div>
    ) : (
      <div className="badge-glass h-[92px] w-[92px] shrink-0 text-green/70">
        <PersonIcon size={30} />
      </div>
    );

  const roundAdd = (i: number) => {
    const slot = emptyAlbumSlots[i];
    if (slot === undefined) return null;
    return (
      <button
        key={slot}
        type="button"
        onClick={() => pick(slot)}
        aria-label={t('addPhoto')}
        className="badge-glass tap relative flex h-16 w-16 shrink-0 text-fg-3"
      >
        <ImageIcon size={24} />
        <span className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-green text-ink-950 shadow-[0_0_12px_rgba(1,251,157,0.45)]">
          <PlusIcon size={13} />
        </span>
      </button>
    );
  };

  // The one line summary on the info card: age, height, weight, endowment with
  // cut status, first orientation, position. Piroka has no body type field, so
  // the line carries only fields that exist (parity pass audit).
  const posCanonical = positionMark ? canonicalPositionMark(positionMark) : null;
  const posLabel = posCanonical ? (POSITION_MARKS.find((m) => m.id === posCanonical)?.label ?? null) : null;
  const statsParts: string[] = [];
  if (p.stats.age !== null) statsParts.push(String(p.stats.age));
  if (p.stats.heightIn !== null) statsParts.push(formatHeightIn(p.stats.heightIn));
  if (p.stats.weightLb !== null) statsParts.push(`${p.stats.weightLb}lb`);
  if (p.stats.endowmentIn !== null)
    statsParts.push(`${formatEndowmentIn(p.stats.endowmentIn)}${p.stats.cutStatus ? ` ${p.stats.cutStatus.toLowerCase()}` : ''}`);
  if (p.orientation[0]) statsParts.push(p.orientation[0].toLowerCase());
  if (posLabel) statsParts.push(posLabel.toLowerCase());
  const statsSummary = statsParts.join(', ');

  const slotCard = (slot: number, hero = false) => {
    const ph = photos.find((x) => x.slot === slot);
    const busy = uploading === slot;
    return (
      <div key={slot} className="flex flex-col gap-1.5">
      <div
        className={
          hero
            ? 'relative aspect-[4/5] w-full select-none overflow-hidden rounded-[18px] border-2 border-green bg-[rgba(255,255,255,0.03)] shadow-[0_24px_48px_rgba(0,0,0,0.55),0_0_34px_rgba(1,251,157,0.4)]'
            : `relative aspect-[3/4] select-none overflow-hidden rounded-[16px] border bg-[rgba(255,255,255,0.03)] shadow-[0_12px_26px_rgba(0,0,0,0.45)] ${slot === 0 ? 'border-sel-border' : 'border-[rgba(255,255,255,0.16)]'} ${reorderMode && ph ? (reorderPick === slot ? 'ring-2 ring-green' : 'ring-1 ring-line-3') : ''}`
        }
        onPointerDown={() => ph && startHold(slot)}
        onPointerUp={cancelHold}
        onPointerLeave={cancelHold}
        onContextMenu={(e) => e.preventDefault()}
        draggable={reorderMode && !!ph}
        onDragStart={() => {
          dragSlot.current = slot;
        }}
        onDragOver={(e) => {
          if (reorderMode) e.preventDefault();
        }}
        onDrop={(e) => {
          e.preventDefault();
          if (dragSlot.current !== null) swapSlots(dragSlot.current, slot);
          dragSlot.current = null;
        }}
        onClick={() => {
          if (holdFired.current) {
            holdFired.current = false;
            return;
          }
          if (reorderMode && ph) photoTap(slot);
        }}
      >
        {ph ? (
          <>
            {ph.moderationRemoved ? (
              <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 px-3 text-center">
                <span className="text-[12px] font-semibold text-fg">{t('photoRemovedTitle')}</span>
                <span className="text-[11px] leading-snug text-fg-3">{t('photoRemovedBody')}</span>
                <Link
                  href="/help/appeals"
                  className="tap text-[11px] font-semibold text-green underline-offset-2 hover:underline"
                >
                  {t('photoRemovedAppeal')}
                </Link>
              </div>
            ) : (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  draggable={false}
                  src={ph.url ?? ''}
                  alt={slot === 0 ? t('photoMainAlt') : t('photoAlbumAlt', { slot })}
                  className="h-full w-full object-cover"
                />
                {/* Specular sheen (visual glass pass): a still light band over the top of
                    the photo, the mockups' rim light, so the frame reads as glass over the
                    image instead of a flat border around it. */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-[linear-gradient(165deg,rgba(255,255,255,0.16),rgba(255,255,255,0)_42%)]"
                />
                {hero && (
                  <span className="pointer-events-none absolute left-2 top-2 rounded-chip bg-green px-2.5 py-0.5 text-[11px] font-bold text-ink-950 shadow-[0_0_14px_rgba(1,251,157,0.45)]">
                    {t('photoMain')}
                  </span>
                )}
              </>
            )}
            {!reorderMode && (
              <button
                type="button"
                onClick={() => pick(slot)}
                disabled={busy}
                className="badge-glass tap absolute bottom-2 left-2 h-9 px-3.5 text-[11px] font-semibold"
              >
                {t('photoReplace')}
              </button>
            )}
            {!reorderMode && (
              <button
                type="button"
                onClick={() => remove(slot)}
                disabled={busy}
                aria-label={t('photoRemove', { slot })}
                className="badge-glass tap absolute bottom-2 right-2 h-9 w-9"
              >
                <TrashIcon size={15} />
              </button>
            )}
          </>
        ) : (
          <button
            type="button"
            onClick={() => pick(slot)}
            disabled={busy}
            aria-label={slot === 0 ? t('photoAddMain') : t('photoAddAlbum', { slot })}
            className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-fg-3 hover:text-fg"
          >
            <span className="text-green">{busy ? '…' : <PlusIcon size={hero ? 30 : 22} />}</span>
            <span className={hero ? 'text-[13px] font-semibold' : 'text-[11px] font-medium'}>
              {slot === 0 ? t('photoMain') : t('photoAlbum')}
            </span>
          </button>
        )}
        {slot > 0 && (
          <span className="badge-glass pointer-events-none absolute left-2 top-2 h-6 w-6 text-fg-2">
            <LockIcon size={10} />
          </span>
        )}
      </div>
      {ph && !ph.moderationRemoved && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-0.5">
          {ph.isPublic && (
            <span className="pill-glass font-semibold text-green">
              {t('photoPublic')}
            </span>
          )}
          {ph.isExplicit && (
            <span className="pill-glass font-semibold text-fg-2">
              {t('photoExplicit')}
            </span>
          )}
          {!ph.isPublic && !ph.isExplicit && (
            <button
              type="button"
              onClick={() => makePublic(slot)}
              disabled={busy}
              className="text-[11px] font-semibold text-fg-2 underline-offset-2 transition-colors hover:text-green disabled:opacity-50"
            >
              {t('photoMakePublic')}
            </button>
          )}
          <button
            type="button"
            onClick={() => toggleExplicit(ph)}
            disabled={busy}
            className="text-[11px] font-semibold text-fg-2 underline-offset-2 transition-colors hover:text-green disabled:opacity-50"
          >
            {ph.isExplicit ? t('photoUnmarkExplicit') : t('photoMarkExplicit')}
          </button>
        </div>
      )}
      </div>
    );
  };

  return (
    <div className="flex animate-in flex-col gap-4">
      {/* Editor header pills — only where the loaded profile or the session already carries the data. */}
      {(p.verified || ageVerified || isPaid(p.plan)) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {p.verified && (
            <span className="pill-glass font-semibold text-green">
              <ShieldCheckIcon size={12} />
              {t('verified')}
            </span>
          )}
          {ageVerified && (
            <span className="pill-glass font-semibold text-green">
              <ShieldCheckIcon size={12} />
              {t('ageVerified')}
            </span>
          )}
          {isPaid(p.plan) && (
            <span className="inline-flex items-center rounded-chip bg-green px-2.5 py-1 text-[11px] font-bold text-ink-950 shadow-[0_0_14px_rgba(1,251,157,0.45)]">
              {planLabel(p.plan)}
            </span>
          )}
        </div>
      )}

      {/* Photos: main photo left; profile (public) photo circle with swap and
          trash badges and round add slots right; tap and hold to rearrange. */}
      <section className="glass flex flex-col gap-2 rounded-card px-4 py-3.5">
        <p className={HEADING}>
          {t('photosHeading')}{' '}
          <span className="font-normal normal-case tracking-normal text-fg-4">
            {t('photosSummary', { count: limit - 1 })}{limit < 6 ? ` · ${t('photosPaidUnlocks')}` : ''}
          </span>
        </p>
        {photos.length > 0 && !photos.some((x) => x.isPublic) && (
          <div className="flex flex-col gap-2 rounded-[14px] border border-[rgba(1,251,157,0.4)] bg-[rgba(1,251,157,0.07)] px-3 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_0_18px_rgba(1,251,157,0.1)] backdrop-blur-md">
            <p className="text-[13px] font-semibold text-fg">{t('photoChoosePublic')}</p>
            <p className="text-[12px] leading-snug text-fg-3">
              {t('photoChoosePublicBody')}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {photos
                .filter((x) => !x.isExplicit)
                .map((x) => (
                  <button
                    key={x.slot}
                    type="button"
                    onClick={() => makePublic(x.slot)}
                    disabled={uploading === x.slot}
                    className="chip disabled:opacity-50"
                  >
                    {x.slot === 0 ? t('photoMainAlt') : t('photoAlbumNamed', { slot: x.slot })}
                  </button>
                ))}
              {photos.every((x) => x.isExplicit) && (
                <p className="text-[12px] text-fg-3">
                  {t('photoAllExplicit')}
                </p>
              )}
            </div>
          </div>
        )}
        {accountAnonymous ? (
          <p className="text-[12px] text-fg-4">
            {t('photosLocked')}
          </p>
        ) : (
          <>
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">{slotCard(0, true)}</div>
              <div className="flex w-[92px] shrink-0 flex-col items-center gap-3">
                {profileCircle}
                {roundAdd(0)}
                {roundAdd(1)}
              </div>
            </div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-[12px] italic text-fg-3">
                {reorderMode ? t('reorderHint') : t('rearrangeCaption')}
              </p>
              {reorderMode && (
                <button
                  type="button"
                  onClick={() => {
                    setReorderMode(false);
                    setReorderPick(null);
                  }}
                  className="chip chip-selected shrink-0"
                >
                  {t('reorderDone')}
                </button>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2">{slots.slice(1).map((slot) => slotCard(slot))}</div>
          </>
        )}
        <p className="text-[12px] text-fg-4">
          {t('photosNote')}
        </p>
        {flowSlot !== null && (
          <PhotoUploadFlow
            slot={flowSlot}
            onClose={() => setFlowSlot(null)}
            onDone={() => {
              setFlowSlot(null);
              load();
            }}
          />
        )}
        {photoErr && (
          <p role="alert" className="text-[12px] text-danger">
            {photoErr}
          </p>
        )}
      </section>

      {/* Info card (parity pass): home location row, the stats summary line with
          its Edit link, and the bio under a quote mark, tap to edit. */}
      <section className="glass-hero flex flex-col gap-3 rounded-card px-4 py-4">
        <div>
          <button
            type="button"
            onClick={() => setLocOpen((v) => !v)}
            aria-expanded={locOpen}
            className="tap flex w-full items-center gap-2.5 text-left"
          >
            <span className="badge-glass h-9 w-9 shrink-0 text-green">
              <GlobeIcon size={18} />
            </span>
            <span className="text-[14px] text-fg-2">
              {t('homeLocationIs')}{' '}
              {myLocation ? (
                <span className="font-semibold text-fg">{t('homePublished')}</span>
              ) : (
                <span className="font-medium text-green">({t('notSet')})</span>
              )}
            </span>
          </button>
          {myLocation && (
            <p className="mt-1 pl-[46px] text-[12px] text-fg-3">
              {t('locationPublished', { lat: myLocation.lat.toFixed(3), lng: myLocation.lng.toFixed(3) })}
              {' · ' + t('locationUpdated') + ' '}
              {new Date(myLocation.updatedAt).toLocaleString([], {
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </p>
          )}
          {locOpen && (
            <div className="mt-2 flex gap-2 pl-[46px]">
              <button
                type="button"
                onClick={updateLocation}
                disabled={locBusy}
                className="btn-secondary h-10 flex-1 text-[12px] font-semibold disabled:opacity-50"
              >
                {locBusy ? '…' : t('locationUpdate')}
              </button>
              {myLocation && (
                <button
                  type="button"
                  onClick={removeLocation}
                  disabled={locBusy}
                  className="btn-secondary h-10 flex-1 text-[12px] font-semibold disabled:opacity-50"
                >
                  {t('locationRemove')}
                </button>
              )}
            </div>
          )}
          {locOpen && placeErr && (
            <p role="alert" className="mt-1 pl-[46px] text-[12px] text-danger">
              {placeErr}
            </p>
          )}
        </div>
        <div className="border-t border-line-1 pt-3">
          <p className="text-[17px] font-bold leading-snug tracking-[-0.01em] text-fg">{statsSummary || t('statsEmpty')}</p>
          <button
            type="button"
            onClick={() =>
              document.getElementById('stats-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }
            className="tap mt-0.5 text-[13px] font-semibold text-green drop-shadow-[0_0_10px_rgba(1,251,157,0.45)]"
          >
            {t('editLink')}
          </button>
        </div>
        <div className="flex gap-2.5 border-t border-line-1 pt-3">
          <span aria-hidden="true" className="select-none text-[26px] font-bold leading-[0.8] text-green/60">
            &ldquo;
          </span>
          {bioEditing ? (
            <div className="min-w-0 flex-1">
              <textarea
                autoFocus
                value={p.bio}
                onChange={(e) => setP({ ...p, bio: e.target.value.slice(0, 160) })}
                onBlur={() => setBioEditing(false)}
                placeholder={t('bioPlaceholder')}
                aria-label={t('bioLabel')}
                rows={3}
                className="input"
              />
              <p className="text-right text-[11px] text-fg-4">{p.bio.length}/160</p>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setBioEditing(true)}
              className="tap min-w-0 flex-1 text-left text-[14px] leading-snug text-fg-2"
            >
              {p.bio || <span className="text-fg-4">{t('bioPlaceholder')}</span>}
            </button>
          )}
        </div>
      </section>

      {/* Hosting status (parity pass): the one intent that reads as a status,
          written through the same statuses storage as the intent chips below. */}
      <section className="glass flex items-center justify-between rounded-card px-4 py-3">
        <p className="text-[15px] font-medium text-fg">{t('hostingStatus')}</p>
        <label className="pill-glass relative flex items-center">
          <select
            value={myStatus?.intent === 'hosting' ? 'hosting' : 'not'}
            disabled={intentBusy}
            onChange={(e) => {
              if (e.target.value === 'hosting') void saveIntent('hosting');
              else if (myStatus?.intent === 'hosting') void saveIntent(null);
            }}
            aria-label={t('hostingStatus')}
            className="tap appearance-none rounded-chip bg-transparent py-0.5 pl-2 pr-7 text-[14px] font-semibold text-fg disabled:opacity-50 [&>option]:bg-ink-900"
          >
            <option value="hosting">{t('hostingYes')}</option>
            <option value="not">{t('hostingNo')}</option>
          </select>
          <span className="pointer-events-none absolute right-1 text-fg-3">
            <ChevronDownIcon size={15} />
          </span>
        </label>
      </section>

      {/* Name */}
      <section className="glass flex flex-col gap-3 rounded-card px-4 py-3.5">
        <p className={HEADING}>{t('nameHeading')}</p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setAnonymous(false)}
            className={`chip flex-1 justify-center ${!anonymous ? 'chip-selected' : ''}`}
          >
            {t('nameAtName')}
          </button>
          <button
            type="button"
            onClick={() => setAnonymous(true)}
            className={`chip flex-1 justify-center ${anonymous ? 'chip-selected' : ''}`}
          >
            {t('nameAnonymous')}
          </button>
        </div>
        {!anonymous && (
          <input
            value={p.handle ?? ''}
            onChange={(e) => setP({ ...p, handle: e.target.value })}
            placeholder={t('namePlaceholder')}
            aria-label={t('nameHeading')}
            maxLength={25}
            autoCapitalize="none"
            autoCorrect="off"
            className="input h-12"
          />
        )}
      </section>

      {/* Pronouns: the fixed list plus any custom pronoun written at entry, shown as a
          removable chip of its own (it used to stay stored but invisible here). */}
      <section className="glass flex flex-col gap-2 rounded-card px-4 py-3.5">
        <p className={HEADING}>
          {t('pronouns')} <span className="font-normal normal-case tracking-normal text-fg-4">· {t('upTo', { max: 3 })}</span>
        </p>
        <div className="flex flex-wrap gap-1.5">
          {PRONOUNS.map((o) => {
            const on = p.pronouns.includes(o);
            return (
              <button
                key={o}
                type="button"
                aria-pressed={on}
                disabled={!on && p.pronouns.length >= 3}
                onClick={() => setP({ ...p, pronouns: toggle(p.pronouns, o) })}
                className={`chip ${on ? 'chip-selected' : ''} disabled:opacity-40`}
              >
                {o}
              </button>
            );
          })}
          {p.pronouns
            .filter((x) => !PRONOUNS.includes(x))
            .map((x) => (
              <button
                key={x}
                type="button"
                aria-pressed={true}
                title={t('pronounRemove')}
                onClick={() => setP({ ...p, pronouns: p.pronouns.filter((y) => y !== x) })}
                className="chip chip-selected"
              >
                {x} ✕
              </button>
            ))}
        </div>
        {p.pronouns.length < 3 && (
          <div className="flex gap-2">
            <input
              value={customPronoun}
              onChange={(e) => setCustomPronoun(e.target.value.slice(0, 40))}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return;
                e.preventDefault();
                const v = customPronoun.trim();
                if (v && !p.pronouns.includes(v)) {
                  setP({ ...p, pronouns: [...p.pronouns, v] });
                  setCustomPronoun('');
                }
              }}
              placeholder={t('pronounCustomPlaceholder')}
              aria-label={t('pronounCustomPlaceholder')}
              className="input h-11 min-w-0 flex-1"
            />
            <button
              type="button"
              onClick={() => {
                const v = customPronoun.trim();
                if (v && !p.pronouns.includes(v)) {
                  setP({ ...p, pronouns: [...p.pronouns, v] });
                  setCustomPronoun('');
                }
              }}
              className="btn-secondary h-11 px-4 text-[13px] font-semibold"
            >
              {t('add')}
            </button>
          </div>
        )}
      </section>
      {chips(t('gender'), GENDER, 'gender', 5)}
      {chips(t('orientation'), ORIENT, 'orientation', 5)}
      {chips(t('communities'), COMM, 'communities', 8)}

      {/* Stats & details (058) — all optional; saves with the main Save button */}
      <section id="stats-section" className="glass flex scroll-mt-24 flex-col gap-4 rounded-card px-4 py-3.5">
        <div>
          <p className={HEADING}>{t('statsHeading')}</p>
          <p className="mt-1 text-[12px] text-fg-3">
            {t('statsNote')}
          </p>
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-[12px] text-fg-3">{tp('statsHeight')}</span>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-[12px] text-fg-3">
              {tp('statsFeet')}
              <input
                type="number"
                min={3}
                max={7}
                inputMode="numeric"
                value={splitHeight(p.stats.heightIn).feet ?? ''}
                onChange={(e) => {
                  const feet = e.target.value === '' ? null : Number(e.target.value);
                  setP({
                    ...p,
                    stats: {
                      ...p.stats,
                      heightIn: joinHeight(feet, splitHeight(p.stats.heightIn).inches),
                    },
                  });
                }}
                placeholder={t('example', { value: '5' })}
                aria-label={t('heightFeet')}
                className="input h-11"
              />
            </label>
            <label className="flex flex-col gap-1 text-[12px] text-fg-3">
              {tp('statsInches')}
              <input
                type="number"
                min={0}
                max={11}
                inputMode="numeric"
                value={splitHeight(p.stats.heightIn).inches ?? ''}
                onChange={(e) => {
                  const inches = e.target.value === '' ? null : Number(e.target.value);
                  setP({
                    ...p,
                    stats: {
                      ...p.stats,
                      heightIn: joinHeight(splitHeight(p.stats.heightIn).feet, inches),
                    },
                  });
                }}
                placeholder={t('example', { value: '11' })}
                aria-label={t('heightInches')}
                className="input h-11"
              />
            </label>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1 text-[12px] text-fg-3">
            {tp('statsWeight')}
            <input
              type="number"
              min={WEIGHT_LB_MIN}
              max={WEIGHT_LB_MAX}
              inputMode="numeric"
              value={p.stats.weightLb ?? ''}
              onChange={(e) =>
                setP({
                  ...p,
                  stats: { ...p.stats, weightLb: e.target.value === '' ? null : Number(e.target.value) },
                })
              }
              placeholder={t('example', { value: '181' })}
              aria-label={t('weightLabel')}
              className="input h-11"
            />
          </label>
          <label className="flex flex-col gap-1 text-[12px] text-fg-3">
            {tp('statsEndowment')}
            <input
              type="number"
              min={ENDOWMENT_IN_MIN}
              max={ENDOWMENT_IN_MAX}
              step={0.5}
              inputMode="decimal"
              value={p.stats.endowmentIn ?? ''}
              onChange={(e) =>
                setP({
                  ...p,
                  stats: { ...p.stats, endowmentIn: e.target.value === '' ? null : Number(e.target.value) },
                })
              }
              placeholder={t('example', { value: '6.5' })}
              aria-label={t('endowmentLabel')}
              className="input h-11"
            />
          </label>
        </div>
        <label className="flex flex-col gap-1 text-[12px] text-fg-3">
          {t('birthDate')}{p.stats.age !== null ? ` · ${t('birthDateShowAs', { age: p.stats.age })}` : ''}
          <input
            type="date"
            value={p.stats.birthDate ?? ''}
            onChange={(e) => setP({ ...p, stats: { ...p.stats, birthDate: e.target.value || null } })}
            aria-label={t('birthDate')}
            className="input h-11"
          />
        </label>
        <label className="flex flex-col gap-1 text-[12px] text-fg-3">
          {t('visitingFrom')}
          <input
            value={p.stats.visitingFrom}
            onChange={(e) => setP({ ...p, stats: { ...p.stats, visitingFrom: e.target.value.slice(0, 80) } })}
            placeholder={t('visitingFromPlaceholder')}
            aria-label={t('visitingFrom')}
            className="input h-11"
          />
        </label>
        {statSingle(t('cutStatus'), CUT_STATUS, 'cutStatus')}
        {statChips(t('practices'), PRACTICES, 'practices', 12)}
        {statChips(t('comfortLevels'), COMFORT_LEVELS, 'comfortLevels', 10)}
        {statChips(t('kinks'), KINKS, 'kinks', 12)}
        {statChips(t('into'), INTO, 'into', 8)}
      </section>

      {/* Identity & background — position, ethnicity, origin (saved immediately) */}
      <PositionSelector selected={positionMark} onSelect={savePosition} />
      <section className="glass flex flex-col gap-3 rounded-card px-4 py-3.5">
        <p className={HEADING}>{t('backgroundHeading')}</p>
        <EthnicityFilter initialEthnicity={ethnicity} onUpdate={setEthnicity} />
        <OriginSelector initialOrigin={origin ?? undefined} onUpdate={setOrigin} />
      </section>

      {/* Show me */}
      <section className="glass flex flex-col gap-2 rounded-card px-4 py-3.5">
        <p className={HEADING}>{t('showMeHeading')}</p>
        <div className="flex flex-wrap gap-1.5">
          {SHOW_ME.map(([l, s]) => {
            const on = p.showMe.includes(l);
            return (
              <button
                key={l}
                type="button"
                aria-pressed={on}
                onClick={() =>
                  setP({
                    ...p,
                    showMe:
                      l === 'Everyone'
                        ? ['Everyone']
                        : toggle(
                            p.showMe.filter((x) => x !== 'Everyone'),
                            l,
                          ),
                  })
                }
                className={`chip ${on ? 'chip-selected' : ''}`}
                title={s}
              >
                {l}
              </button>
            );
          })}
        </div>
      </section>

      {/* Intent and location: what entry asks for, editable here ever after. Both save
          immediately through their own routes, like photos and position. */}
      <section className="glass flex flex-col gap-3 rounded-card px-4 py-3.5">
        <div>
          <p className={HEADING}>{t('intentHeading')}</p>
          <p className="mt-1 text-[12px] text-fg-3">
            {t('intentNote')}
          </p>
        </div>
        {myStatus && (
          <p className="text-[13px] text-fg-2">
            {t('intentLiveNow')} <span className="font-semibold text-fg">{INTENTS.find((i) => i.value === myStatus.intent)?.label ?? myStatus.intent}</span>
            {' · '}
            {timeLeft(myStatus.ends_at)}
          </p>
        )}
        <div className="flex flex-wrap gap-1.5">
          {INTENTS.map((i) => {
            const on = myStatus?.intent === i.value;
            return (
              <button
                key={i.value}
                type="button"
                aria-pressed={on}
                disabled={intentBusy}
                onClick={() => saveIntent(on ? null : i.value)}
                className={`chip ${on ? 'chip-selected' : ''} disabled:opacity-40`}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ background: on ? '#070707' : i.color }}
                />
                {i.label}
              </button>
            );
          })}
          {myStatus && (
            <button
              type="button"
              disabled={intentBusy}
              onClick={() => saveIntent(null)}
              className="chip disabled:opacity-40"
            >
              {t('clear')}
            </button>
          )}
        </div>
      </section>

      <section className="glass flex flex-col gap-3 rounded-card px-4 py-3.5">
        <div>
          <p className={HEADING}>{t('locationHeading')}</p>
          <p className="mt-1 text-[12px] text-fg-3">
            {t('locationNote')}
          </p>
        </div>
        {myLocation ? (
          <p className="text-[13px] text-fg-2">
            {t('locationPublished', { lat: myLocation.lat.toFixed(3), lng: myLocation.lng.toFixed(3) })}
            {' · ' + t('locationUpdated') + ' '}
            {new Date(myLocation.updatedAt).toLocaleString([], {
              month: 'short',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })}
          </p>
        ) : (
          <p className="text-[13px] text-fg-2">{t('locationNone')}</p>
        )}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={updateLocation}
            disabled={locBusy}
            className="btn-secondary h-11 flex-1 text-[13px] font-semibold disabled:opacity-50"
          >
            {locBusy ? '…' : t('locationUpdate')}
          </button>
          {myLocation && (
            <button
              type="button"
              onClick={removeLocation}
              disabled={locBusy}
              className="btn-secondary h-11 flex-1 text-[13px] font-semibold disabled:opacity-50"
            >
              {t('locationRemove')}
            </button>
          )}
        </div>
        {placeErr && (
          <p role="alert" className="text-[12px] text-danger">
            {placeErr}
          </p>
        )}
      </section>

      {/* Privacy */}
      <section className="glass flex flex-col gap-3 rounded-card px-4 py-3.5">
        <p className={HEADING}>{t('privacyHeading')}</p>
        <div className="flex gap-1.5">
          {VIS_OPTS.map(([l, s]) => {
            const v = l.toLowerCase() as Profile['visibility'];
            const on = p.visibility === v;
            return (
              <button
                key={l}
                type="button"
                aria-pressed={on}
                onClick={() => setP({ ...p, visibility: v })}
                className={`chip flex-1 flex-col items-start gap-0 py-1.5 ${on ? 'chip-selected' : ''}`}
              >
                <span>{l}</span>
                <span className={`text-[10px] font-normal ${on ? 'text-ink-800' : 'text-fg-4'}`}>{s}</span>
              </button>
            );
          })}
        </div>
        {(
          [
            ['blurPhotos', t('privacyBlur'), t('privacyBlurHint')],
            ['verifiedOnly', t('privacyVerifiedOnly'), t('privacyVerifiedOnlyHint')],
            ['strangerFilter', t('privacyStranger'), t('privacyStrangerHint')],
          ] as const
        ).map(([k, l, s]) => {
          const on = p.safetyPrefs[k];
          return (
            <div key={k} className="flex items-center justify-between border-t border-line-1 pt-3">
              <div>
                <p className="text-[14px] font-medium">{l}</p>
                <p className="text-[12px] text-fg-3">{s}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={on}
                aria-label={l}
                onClick={() => setP({ ...p, safetyPrefs: { ...p.safetyPrefs, [k]: !on } })}
                className={`tap-hit h-7 w-12 shrink-0 rounded-chip border transition-all duration-200 ${on ? 'border-sel-border bg-green shadow-[0_0_16px_rgba(1,251,157,0.45)]' : 'border-[rgba(255,255,255,0.18)] bg-[rgba(255,255,255,0.08)] shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'}`}
              >
                <span
                  className={`block h-5 w-5 rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,0.45)] transition-transform duration-200 ${on ? 'translate-x-[22px]' : 'translate-x-[2px]'}`}
                />
              </button>
            </div>
          );
        })}
        <div className="border-t border-line-1 pt-3">
          <p className="mb-1.5 text-[14px] font-medium">{t('disguiseIcon')}</p>
          <div className="flex gap-1.5">
            {ICONS.map(([name, glyph, bg, fg]) => {
              const id = name === 'πroka' ? 'piroka' : name.toLowerCase();
              const on = p.disguiseIcon === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={on}
                  aria-label={name}
                  onClick={() => setP({ ...p, disguiseIcon: id })}
                  className={`tap flex h-12 w-12 items-center justify-center rounded-[14px] border text-[20px] font-bold ${bg} ${fg} ${on ? 'border-green shadow-[0_0_16px_rgba(1,251,157,0.55)] ring-2 ring-green' : 'border-line-2'}`}
                >
                  {glyph}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {err && (
        <p role="alert" className="text-[12px] text-danger">
          {err}
        </p>
      )}
      {saved && <p className="text-[12px] text-green">{t('saved')}</p>}
      {/* Floating action bar: glass, so form content never bleeds through it while it
          rides above the tab bar, and a wider offset so its glow clears the nav's edge
          (visual pass, Dec 20, 2026). */}
      <div className="glass sticky bottom-[calc(100px+var(--safe-bottom))] z-10 flex gap-2 rounded-[18px] p-2 rail:bottom-4">
        <Link href="/app/me" className="btn-secondary h-12 flex-1">
          {t('back')}
        </Link>
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className="btn-primary-glow btn-primary h-12 flex-[2]"
        >
          {saving ? '…' : t('save')}
        </button>
      </div>
    </div>
  );
}

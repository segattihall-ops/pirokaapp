'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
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
  joinHeight,
  splitHeight,
} from '@/lib/profile/units';
import { PositionSelector } from '@/components/profile/position-selector';
import { EthnicityFilter } from '@/components/profile/ethnicity-filter';
import { OriginSelector } from '@/components/profile/origin-selector';
import { isPaid, planLabel } from '@/lib/billing/plans';
import { INTENTS, timeLeft } from '@/lib/geo/client';
import { CloseIcon, LockIcon, PlusIcon, ShieldCheckIcon } from '@/components/map/icons';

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
type Photo = { slot: number; url: string; isExplicit: boolean; isPublic: boolean };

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

  const load = useCallback(async () => {
    const r = await fetch('/api/me/profile', { cache: 'no-store' }).catch(() => null);
    if (!r?.ok) return setErr('Could not load your profile');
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
      return setErr('Pick a name of 2–24 letters, numbers, dots or dashes');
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
    if (!r.ok) return setErr(j.error ?? 'Could not save');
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
        if (!r.ok) throw new Error('Could not clear your intent');
        setMyStatus(null);
      } else {
        const r = await fetch('/api/me/status', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ intent, hours: 2, travelMi: intent === 'travel' ? 5 : undefined }),
        });
        const j = (await r.json().catch(() => ({}))) as { status?: MyStatus; error?: string };
        if (!r.ok) throw new Error(j.error ?? 'Could not set your intent');
        setMyStatus(j.status ?? null);
      }
    } catch (e) {
      setPlaceErr(e instanceof Error ? e.message : 'Could not update your intent');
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
      if (!r.ok) throw new Error(j.error ?? 'Could not update your location');
      if (j.public)
        setMyLocation({ lat: j.public.lat, lng: j.public.lng, updatedAt: new Date().toISOString() });
    } catch {
      setPlaceErr('Could not get this device location. Check the browser location permission.');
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
        'Photos are locked on anonymous accounts. Register and verify your ID to add photos.',
      );
    }
    setPhotoErr('');
    setFlowSlot(slot);
  };

  const remove = async (slot: number) => {
    if (!confirm(slot === 0 ? 'Remove your main photo?' : 'Remove this album photo?')) return;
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
      return setPhotoErr(j.error ?? 'Could not update that photo');
    }
    load();
  };

  const makePublic = (slot: number) => patchPhoto(slot, { isPublic: true });

  const toggleExplicit = (ph: Photo) =>
    patchPhoto(
      ph.slot,
      ph.isExplicit
        ? { isExplicit: false }
        : { isExplicit: true, ...(ph.isPublic ? { isPublic: false } : {}) },
    );

  if (!p) return <p className="py-10 text-center text-[13px] text-fg-3">{err || 'Loading…'}</p>;

  const chips = (
    label: string,
    options: string[],
    key: 'pronouns' | 'gender' | 'orientation' | 'communities',
    max: number,
  ) => (
    <section className="glass flex flex-col gap-2 rounded-card px-4 py-3.5">
      <p className={HEADING}>
        {label} <span className="font-normal normal-case tracking-normal text-fg-4">· up to {max}</span>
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
        {label} <span className="font-normal normal-case tracking-normal text-fg-4">· up to {max}</span>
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

  const slotCard = (slot: number, hero = false) => {
    const ph = photos.find((x) => x.slot === slot);
    const busy = uploading === slot;
    return (
      <div key={slot} className="flex flex-col gap-1.5">
      <div
        className={
          hero
            ? 'relative aspect-[16/10] w-full overflow-hidden rounded-[14px] border-2 border-green bg-ink-850 shadow-[0_0_22px_rgba(1,251,157,0.35)]'
            : `relative aspect-[3/4] overflow-hidden rounded-[14px] border bg-ink-850 ${slot === 0 ? 'border-sel-border' : 'border-line-2'}`
        }
      >
        {ph ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={ph.url}
              alt={slot === 0 ? 'Main photo' : `Album photo ${slot}`}
              className="h-full w-full object-cover"
            />
            {hero && (
              <span className="pointer-events-none absolute left-2 top-2 rounded-chip bg-green px-2.5 py-0.5 text-[11px] font-bold text-ink-950 shadow-[0_0_14px_rgba(1,251,157,0.45)]">
                Main
              </span>
            )}
            <button
              type="button"
              onClick={() => pick(slot)}
              disabled={busy}
              className="tap absolute bottom-1.5 left-1.5 rounded-chip bg-black/70 px-2.5 text-[11px] font-semibold text-fg"
            >
              Replace
            </button>
            <button
              type="button"
              onClick={() => remove(slot)}
              disabled={busy}
              aria-label={`Remove photo ${slot}`}
              className="tap absolute right-1 top-1 flex items-center justify-center rounded-full bg-black/70 text-fg transition-colors hover:text-green"
            >
              <CloseIcon size={15} />
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => pick(slot)}
            disabled={busy}
            aria-label={slot === 0 ? 'Add main photo' : `Add album photo ${slot}`}
            className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-fg-3 hover:text-fg"
          >
            <span className="text-green">{busy ? '…' : <PlusIcon size={hero ? 30 : 22} />}</span>
            <span className={hero ? 'text-[13px] font-semibold' : 'text-[11px] font-medium'}>
              {slot === 0 ? 'Main' : 'Album'}
            </span>
          </button>
        )}
        {slot > 0 && (
          <span className="pointer-events-none absolute left-1.5 top-1.5 flex items-center rounded-chip bg-black/60 px-1.5 py-0.5 text-fg-2">
            <LockIcon size={10} />
          </span>
        )}
      </div>
      {ph && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-0.5">
          {ph.isPublic && (
            <span className="rounded-chip border border-green/50 px-2 py-0.5 text-[11px] font-semibold text-green">
              Public photo
            </span>
          )}
          {ph.isExplicit && (
            <span className="rounded-chip border border-line-2 px-2 py-0.5 text-[11px] font-semibold text-fg-2">
              Explicit
            </span>
          )}
          {!ph.isPublic && !ph.isExplicit && (
            <button
              type="button"
              onClick={() => makePublic(slot)}
              disabled={busy}
              className="text-[11px] font-semibold text-fg-2 underline-offset-2 transition-colors hover:text-green disabled:opacity-50"
            >
              Make public
            </button>
          )}
          <button
            type="button"
            onClick={() => toggleExplicit(ph)}
            disabled={busy}
            className="text-[11px] font-semibold text-fg-2 underline-offset-2 transition-colors hover:text-green disabled:opacity-50"
          >
            {ph.isExplicit ? 'Unmark explicit' : 'Mark explicit'}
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
            <span className="inline-flex items-center gap-1 rounded-chip border border-sel-border bg-green/15 px-2.5 py-1 text-[11px] font-semibold text-green">
              <ShieldCheckIcon size={12} />
              Verified
            </span>
          )}
          {ageVerified && (
            <span className="inline-flex items-center gap-1 rounded-chip border border-sel-border bg-green/15 px-2.5 py-1 text-[11px] font-semibold text-green">
              <ShieldCheckIcon size={12} />
              Age Verified 18+
            </span>
          )}
          {isPaid(p.plan) && (
            <span className="inline-flex items-center rounded-chip bg-green px-2.5 py-1 text-[11px] font-bold text-ink-950 shadow-[0_0_14px_rgba(1,251,157,0.45)]">
              {planLabel(p.plan)}
            </span>
          )}
        </div>
      )}

      {/* Photos */}
      <section className="glass flex flex-col gap-2 rounded-card px-4 py-3.5">
        <p className={HEADING}>
          Photos{' '}
          <span className="font-normal normal-case tracking-normal text-fg-4">
            · main + {limit - 1} album{limit < 6 ? ' · πroka Paid unlocks 5' : ''}
          </span>
        </p>
        {photos.length > 0 && !photos.some((x) => x.isPublic) && (
          <div className="flex flex-col gap-2 rounded-[14px] border border-green/40 bg-green/5 px-3 py-2.5">
            <p className="text-[13px] font-semibold text-fg">Choose your public photo</p>
            <p className="text-[12px] leading-snug text-fg-3">
              Your public photo is the one the map and lists show to everyone. Pick a
              non-explicit photo. Until you do, your pin shows a blurred photo.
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
                    {x.slot === 0 ? 'Main photo' : `Album ${x.slot}`}
                  </button>
                ))}
              {photos.every((x) => x.isExplicit) && (
                <p className="text-[12px] text-fg-3">
                  All your photos are marked explicit. Add a non-explicit photo to have a
                  public one.
                </p>
              )}
            </div>
          </div>
        )}
        {slotCard(0, true)}
        <div className="grid grid-cols-3 gap-2">{slots.slice(1).map((slot) => slotCard(slot))}</div>
        <p className="text-[12px] text-fg-4">
          Location data is stripped from every photo. Album photos stay blurred until you let
          someone in. Explicit photos stay blurred for everyone except members who registered
          and verified their age.
        </p>
        {accountAnonymous && (
          <p className="text-[12px] text-fg-4">
            Photos are locked on anonymous accounts. Register and verify your ID to add photos.
          </p>
        )}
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

      {/* Name */}
      <section className="glass flex flex-col gap-3 rounded-card px-4 py-3.5">
        <p className={HEADING}>Name</p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setAnonymous(false)}
            className={`chip flex-1 justify-center ${!anonymous ? 'chip-selected' : ''}`}
          >
            @ name
          </button>
          <button
            type="button"
            onClick={() => setAnonymous(true)}
            className={`chip flex-1 justify-center ${anonymous ? 'chip-selected' : ''}`}
          >
            Anonymous
          </button>
        </div>
        {!anonymous && (
          <input
            value={p.handle ?? ''}
            onChange={(e) => setP({ ...p, handle: e.target.value })}
            placeholder="yourname"
            aria-label="Name"
            maxLength={25}
            autoCapitalize="none"
            autoCorrect="off"
            className="input h-12"
          />
        )}
        <textarea
          value={p.bio}
          onChange={(e) => setP({ ...p, bio: e.target.value.slice(0, 160) })}
          placeholder="Bio (160 characters)"
          aria-label="Bio"
          rows={3}
          className="input"
        />
        <p className="text-right text-[11px] text-fg-4">{p.bio.length}/160</p>
      </section>

      {/* Pronouns: the fixed list plus any custom pronoun written at entry, shown as a
          removable chip of its own (it used to stay stored but invisible here). */}
      <section className="glass flex flex-col gap-2 rounded-card px-4 py-3.5">
        <p className={HEADING}>
          Pronouns <span className="font-normal normal-case tracking-normal text-fg-4">· up to 3</span>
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
                title="Remove this pronoun"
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
              placeholder="Write your own"
              aria-label="Write your own pronoun"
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
              Add
            </button>
          </div>
        )}
      </section>
      {chips('Gender', GENDER, 'gender', 5)}
      {chips('Orientation', ORIENT, 'orientation', 5)}
      {chips('Communities', COMM, 'communities', 8)}

      {/* Stats & details (058) — all optional; saves with the main Save button */}
      <section className="glass flex flex-col gap-4 rounded-card px-4 py-3.5">
        <div>
          <p className={HEADING}>Stats &amp; details</p>
          <p className="mt-1 text-[12px] text-fg-3">
            All optional. Only your age is ever shown to anyone, never your birth date.
          </p>
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-[12px] text-fg-3">Height</span>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-[12px] text-fg-3">
              Feet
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
                placeholder="e.g. 5"
                aria-label="Height in feet"
                className="input h-11"
              />
            </label>
            <label className="flex flex-col gap-1 text-[12px] text-fg-3">
              Inches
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
                placeholder="e.g. 11"
                aria-label="Height in inches"
                className="input h-11"
              />
            </label>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1 text-[12px] text-fg-3">
            Weight (lb)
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
              placeholder="e.g. 181"
              aria-label="Weight in pounds"
              className="input h-11"
            />
          </label>
          <label className="flex flex-col gap-1 text-[12px] text-fg-3">
            Endowment (in)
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
              placeholder="e.g. 6.5"
              aria-label="Endowment in inches"
              className="input h-11"
            />
          </label>
        </div>
        <label className="flex flex-col gap-1 text-[12px] text-fg-3">
          Birth date{p.stats.age !== null ? ` · you show as ${p.stats.age}` : ''}
          <input
            type="date"
            value={p.stats.birthDate ?? ''}
            onChange={(e) => setP({ ...p, stats: { ...p.stats, birthDate: e.target.value || null } })}
            aria-label="Birth date"
            className="input h-11"
          />
        </label>
        <label className="flex flex-col gap-1 text-[12px] text-fg-3">
          Visiting from
          <input
            value={p.stats.visitingFrom}
            onChange={(e) => setP({ ...p, stats: { ...p.stats, visitingFrom: e.target.value.slice(0, 80) } })}
            placeholder="City, Country"
            aria-label="Visiting from"
            className="input h-11"
          />
        </label>
        {statSingle('Cut status', CUT_STATUS, 'cutStatus')}
        {statChips('Practices', PRACTICES, 'practices', 12)}
        {statChips('Comfort levels', COMFORT_LEVELS, 'comfortLevels', 10)}
        {statChips('Kinks', KINKS, 'kinks', 12)}
        {statChips('Into', INTO, 'into', 8)}
      </section>

      {/* Identity & background — position, ethnicity, origin (saved immediately) */}
      <PositionSelector selected={positionMark} onSelect={savePosition} />
      <section className="glass flex flex-col gap-3 rounded-card px-4 py-3.5">
        <p className={HEADING}>Background</p>
        <EthnicityFilter initialEthnicity={ethnicity} onUpdate={setEthnicity} />
        <OriginSelector initialOrigin={origin ?? undefined} onUpdate={setOrigin} />
      </section>

      {/* Show me */}
      <section className="glass flex flex-col gap-2 rounded-card px-4 py-3.5">
        <p className={HEADING}>Show me</p>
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
          <p className={HEADING}>Intent</p>
          <p className="mt-1 text-[12px] text-fg-3">
            What you are up to. It shows on the map and clears itself when the time runs out.
          </p>
        </div>
        {myStatus && (
          <p className="text-[13px] text-fg-2">
            Live now: <span className="font-semibold text-fg">{INTENTS.find((i) => i.value === myStatus.intent)?.label ?? myStatus.intent}</span>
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
              Clear
            </button>
          )}
        </div>
      </section>

      <section className="glass flex flex-col gap-3 rounded-card px-4 py-3.5">
        <div>
          <p className={HEADING}>Location</p>
          <p className="mt-1 text-[12px] text-fg-3">
            The map only ever shows a point displaced from where you really are. This is the
            point currently published for you.
          </p>
        </div>
        {myLocation ? (
          <p className="text-[13px] text-fg-2">
            Published near {myLocation.lat.toFixed(3)}, {myLocation.lng.toFixed(3)}
            {' · updated '}
            {new Date(myLocation.updatedAt).toLocaleString([], {
              month: 'short',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })}
          </p>
        ) : (
          <p className="text-[13px] text-fg-2">No location published right now.</p>
        )}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={updateLocation}
            disabled={locBusy}
            className="btn-secondary h-11 flex-1 text-[13px] font-semibold disabled:opacity-50"
          >
            {locBusy ? '…' : 'Update from this device'}
          </button>
          {myLocation && (
            <button
              type="button"
              onClick={removeLocation}
              disabled={locBusy}
              className="btn-secondary h-11 flex-1 text-[13px] font-semibold disabled:opacity-50"
            >
              Remove my location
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
        <p className={HEADING}>Privacy</p>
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
            ['blurPhotos', 'Blur photos until mutual', 'Yours and theirs'],
            ['verifiedOnly', 'Verified only', 'Hide unverified profiles'],
            ['strangerFilter', 'Stranger filter', 'Chats need a shared signal first'],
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
                className={`tap-hit h-7 w-12 shrink-0 rounded-chip border transition-all duration-200 ${on ? 'border-sel-border bg-green' : 'border-line-3 bg-ink-800'}`}
              >
                <span
                  className={`block h-5 w-5 rounded-full bg-white transition-transform duration-200 ${on ? 'translate-x-[22px]' : 'translate-x-[2px]'}`}
                />
              </button>
            </div>
          );
        })}
        <div className="border-t border-line-1 pt-3">
          <p className="mb-1.5 text-[14px] font-medium">Disguise icon</p>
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
      {saved && <p className="text-[12px] text-green">Saved.</p>}
      <div className="sticky bottom-[calc(92px+var(--safe-bottom))] flex gap-2 rail:bottom-4">
        <Link href="/app/me" className="btn-secondary h-12 flex-1">
          Back
        </Link>
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className="btn-primary-glow btn-primary h-12 flex-[2]"
        >
          {saving ? '…' : 'Save'}
        </button>
      </div>
    </div>
  );
}

'use client';

import { memo, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import type { NearbyPerson } from '@/app/api/nearby/route';
import { LogoTile, Wordmark } from '@/components/logo';
import {
  CheckIcon,
  CloseIcon,
  CompassIcon,
  HeartIcon,
  LockIcon,
  PersonIcon,
  PinIcon,
  TargetIcon,
} from '@/components/map/icons';
import { pinPhotoBlur } from '@/components/map/pins';
import { getPosition } from '@/lib/geo/client';
import { INTENTS } from '@/lib/intent';
import { approx } from '@/lib/map/pin-anatomy';
import { useTranslations } from 'next-intl';

const RADIUS_M = 5000; // same radius the map screen requests

type Detail = { photoVerified?: boolean; bio?: string | null } | null;

type SuggestionsPayload = {
  enabled: boolean;
  section: { id: string; score: number; bucket: string }[];
  order: string[];
};

/**
 * Filled neon shield with a dark check: the product's verification mark, identical to the one
 * the map pins draw (components/map/pins.ts). It stays filled on purpose — like the Ready now
 * bolt, it is a brand accent, not a line icon from the stroke family.
 */
function Shield({ size = 13 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5z" fill="#00D68F" />
      <path d="M8.6 12.2l2.4 2.4 4.4-5" fill="none" stroke="#07110D" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Static top composition (owner mockup 2): logo tile and centred chrome wordmark, the
 * Discovery / Profile segmented control with the active side filled glowing green, and the
 * "Intent first." headline. Memoized so deck advances never re-render it.
 */
const DiscoveryHeader = memo(function DiscoveryHeader() {
  const t = useTranslations('discovery');
  return (
    <>
      <header className="relative flex items-center justify-center py-1">
        <span className="absolute left-0">
          <LogoTile size={38} />
        </span>
        <Wordmark size={27} />
        <span aria-hidden="true" className="absolute right-0 w-[38px]" />
      </header>

      <nav aria-label={t('viewsAria')} className="glass-liquid mr-[52px] grid grid-cols-2 rounded-full p-1 rail:mr-0">
        <span
          aria-current="page"
          className="flex items-center justify-center gap-2 rounded-full bg-green py-2.5 text-[14px] font-bold text-ink-950 shadow-[0_0_18px_rgba(0,229,160,0.45)]"
        >
          <CompassIcon size={17} />
          {t('tabDiscovery')}
        </span>
        <Link
          href="/app/me"
          className="flex items-center justify-center gap-2 rounded-full py-2.5 text-[14px] font-semibold text-fg-2 transition-colors duration-200 hover:text-fg"
        >
          <PersonIcon size={17} />
          {t('tabProfile')}
        </Link>
      </nav>

      <div className="relative">
        {/* The glow blob bleeds past the right edge by design; the page root clips
            horizontal overflow so the bleed never widens the page (scrollWidth 406
            at 390px before the corrective pass, Dec 19, 2026). */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-8 -top-10 h-44 w-44 rounded-full bg-green/10 blur-3xl"
        />
        <h1 className="relative text-[36px] font-extrabold leading-none tracking-[-0.03em]">
          {t('headlineIntent')}{' '}
          <span className="text-green" style={{ textShadow: '0 0 18px rgba(0,229,160,0.55)' }}>
            {t('headlineFirst')}
          </span>
        </h1>
        <p className="relative mt-2 max-w-[320px] text-sm leading-relaxed text-fg-3">
          {t('intro')}
        </p>
      </div>
    </>
  );
});

const TrustCard = memo(function TrustCard({
  icon,
  title,
  body,
}: {
  icon: 'lock' | 'pin';
  title: string;
  body: string;
}) {
  return (
    <div className="glass flex items-start gap-3 rounded-card px-3.5 py-3.5 text-left">
      <span className="glass flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full text-green">
        {icon === 'lock' ? <LockIcon size={16} /> : <PinIcon size={16} />}
      </span>
      <span>
        <span className="block text-[13px] font-bold leading-tight text-fg">{title}</span>
        <span className="mt-1 block text-[12px] leading-relaxed text-fg-3">{body}</span>
      </span>
    </div>
  );
});

/**
 * One person's card, the mockup's single large glass composition: photo with the Verified pill
 * and a like button over it, name and real verification badges, approximate distance (the only
 * location fact the API exposes for a peer — never a city or neighbourhood), the private by
 * default line, the intent row, and the pass / π / like action row inside the same card.
 * Memoized; it remounts per person via `key`, which is what runs the entrance animation.
 */
const DiscoveryCard = memo(function DiscoveryCard({
  person,
  detail,
  busy,
  onPass,
  onLike,
  onFavourite,
}: {
  person: NearbyPerson;
  detail: Detail;
  busy: boolean;
  onPass: () => void;
  onLike: () => void;
  onFavourite: () => void;
}) {
  const t = useTranslations('discovery');
  const [photoLoaded, setPhotoLoaded] = useState(false);
  const blur = pinPhotoBlur(person);
  const intentMeta = person.intent ? INTENTS[person.intent] : null;

  return (
    <section className="glass-hero relative overflow-hidden rounded-hero animate-[discCardIn_.45s_cubic-bezier(.22,.9,.3,1)_both]">
      {/* Bright edge light across the card's top edge, the mockup's signature rim. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-10 top-0 z-20 h-px bg-gradient-to-r from-transparent via-[rgba(0,229,160,0.85)] to-transparent"
      />
      <div className="relative aspect-[3/4] w-full bg-ink-800">
        <span className="absolute inset-0 flex items-center justify-center text-[64px] font-bold text-fg-4">π</span>
        {person.photo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={person.photo}
            alt=""
            decoding="async"
            onLoad={() => setPhotoLoaded(true)}
            className="absolute inset-0 h-full w-full object-cover transition-opacity duration-500"
            style={{ filter: `blur(${blur}px)`, opacity: photoLoaded ? 1 : 0 }}
          />
        )}
        {blur > 0 && (
          <span className="absolute inset-x-0 top-1/2 -translate-y-1/2 text-center text-[12px] font-semibold text-fg-2">
            {t('lockedUntilMutual')}
          </span>
        )}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-black/85 to-transparent" />
        {person.verified && (
          <span className="glass absolute left-3 top-3 z-10 flex items-center gap-1.5 rounded-chip px-3 py-1.5 text-[12px] font-bold text-fg">
            <Shield /> {t('verified')}
          </span>
        )}
        <button
          type="button"
          onClick={onLike}
          disabled={busy}
          aria-label={t('interested')}
          className="glass tap absolute right-3 top-3 z-10 flex h-11 w-11 items-center justify-center rounded-full text-fg transition-all duration-200 hover:text-green active:scale-90 disabled:opacity-60"
        >
          <HeartIcon size={19} />
        </button>
        <div className="absolute inset-x-0 bottom-0 flex flex-col gap-2.5 p-5">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
            <h2 className="text-[32px] font-bold leading-none tracking-[-0.03em]">
              {person.handle ? `@${person.handle}` : t('anonymous')}
              {person.age != null && <span className="text-fg-2">, {person.age}</span>}
            </h2>
            {person.verified && (
              <span className="flex items-center gap-1.5 rounded-chip bg-green px-2.5 py-1 text-[11px] font-bold text-ink-950">
                <Shield size={11} /> {t('idVerified')}
              </span>
            )}
            {detail?.photoVerified && (
              <span className="glass flex items-center gap-1.5 rounded-chip px-2.5 py-1 text-[11px] font-bold text-fg">
                <Shield size={11} /> {t('photoVerified')}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="glass flex items-center gap-1.5 rounded-chip px-2.5 py-1 text-[11px] font-semibold text-fg-2">
              <PinIcon size={12} /> {t('away', { distance: approx(person.distanceM) })}
            </span>
            {person.attrs.visitingFrom && (
              <span className="glass rounded-chip px-2.5 py-1 text-[11px] font-semibold text-fg-2">
                {t('visitingFrom', { place: person.attrs.visitingFrom })}
              </span>
            )}
            <span className="ml-auto flex items-center gap-1.5 text-[12px] font-semibold text-fg-2">
              <span className="text-green">
                <LockIcon size={13} />
              </span>
              {t('privateByDefault')}
            </span>
          </div>
          {detail?.bio && <p className="text-sm leading-relaxed text-fg-2">{detail.bio}</p>}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2 px-5 pt-4">
        <span className="flex items-center gap-1.5 text-[13px] font-bold text-fg">
          <span className="text-green">
            <TargetIcon size={15} />
          </span>
          {t('intentLabel')}
        </span>
        {intentMeta ? (
          <>
            <span className="inline-flex items-center gap-1.5 rounded-chip bg-green px-3 py-1.5 text-[12px] font-bold text-ink-950 shadow-[0_0_18px_rgba(0,229,160,0.45)] transition-all duration-200">
              <CheckIcon size={13} />
              {intentMeta.label}
            </span>
            <span className="text-[12px] text-fg-3">{intentMeta.hint}</span>
          </>
        ) : (
          <span className="text-[12px] text-fg-3">{t('intentNotShared')}</span>
        )}
      </div>

      <div className="flex items-center justify-center gap-5 px-5 pb-5 pt-4">
        <button
          type="button"
          onClick={onPass}
          aria-label={t('pass')}
          className="glass tap flex h-14 w-14 items-center justify-center rounded-full text-fg-2 transition-all duration-200 hover:text-fg active:scale-90"
        >
          <CloseIcon size={20} />
        </button>
        {/* Centre π, per the Tati reference (Dec 19, 2026): a glass disc carrying a glowing
            neon π, not a solid green fill, so the row reads X, glass π, heart in one material. */}
        <button
          type="button"
          onClick={onFavourite}
          disabled={busy}
          aria-label={t('saveToFavourites')}
          className="flex h-[68px] w-[68px] items-center justify-center rounded-full border border-[rgba(0,214,143,0.55)] bg-[rgba(0,214,143,0.07)] text-[30px] font-bold text-green shadow-[0_0_30px_rgba(0,229,160,0.45),inset_0_1px_0_rgba(255,255,255,0.2)] backdrop-blur-md transition-all duration-200 hover:bg-[rgba(0,214,143,0.14)] active:scale-95 disabled:opacity-60"
          style={{ textShadow: '0 0 14px rgba(0,229,160,0.8)' }}
        >
          π
        </button>
        <button
          type="button"
          onClick={onLike}
          disabled={busy}
          aria-label={t('interested')}
          className="glass tap flex h-14 w-14 items-center justify-center rounded-full text-green transition-all duration-200 hover:text-fg active:scale-90 disabled:opacity-60"
        >
          <HeartIcon size={20} />
        </button>
      </div>
    </section>
  );
});

export function DiscoveryClient() {
  const t = useTranslations('discovery');
  const [people, setPeople] = useState<NearbyPerson[] | null>(null);
  const [forYou, setForYou] = useState<NearbyPerson[]>([]);
  const [idx, setIdx] = useState(0);
  const [detail, setDetail] = useState<Detail>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  // Detail responses are cached per person, so the prefetch below and any repeat view of a
  // person never refetch; the cache lives for the session only, nothing is persisted.
  const detailCache = useRef(new Map<string, Exclude<Detail, null>>());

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
      const loaded: NearbyPerson[] = j?.configured ? (j.people ?? []) : [];
      // "Pra você" v1: when the suggestions route answers enabled, the deck
      // follows its score order and the section becomes the rail below the
      // header. Anonymous sessions and members who switched suggestions off
      // get enabled:false and keep the default order, near and recent first.
      const s = await fetch(`/api/suggestions?lat=${p.lat}&lon=${p.lon}&radius=${RADIUS_M}`, {
        cache: 'no-store',
      }).catch(() => null);
      const sj = s?.ok ? ((await s.json().catch(() => null)) as SuggestionsPayload | null) : null;
      if (dead) return;
      if (sj?.enabled && sj.order.length) {
        const rank = new Map(sj.order.map((id, i) => [id, i]));
        const byId = new Map(loaded.map((person) => [person.id, person]));
        const ordered = [...loaded].sort(
          (a, b) => (rank.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (rank.get(b.id) ?? Number.MAX_SAFE_INTEGER),
        );
        setPeople(ordered);
        setForYou(
          sj.section
            .map((entry) => byId.get(entry.id))
            .filter((person): person is NearbyPerson => Boolean(person)),
        );
      } else {
        setPeople(loaded);
      }
    })();
    return () => {
      dead = true;
    };
  }, []);

  const current = people?.[idx] ?? null;
  const nextPerson = people?.[idx + 1] ?? null;

  // The current person's extra real flags (photoVerified, bio) from the same profile endpoint
  // the profile sheet uses; served from the cache when the prefetch already fetched them.
  useEffect(() => {
    setDetail(null);
    if (!current) return;
    const cached = detailCache.current.get(current.id);
    if (cached) {
      setDetail(cached);
      return;
    }
    let dead = false;
    fetch(`/api/users/${current.id}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (dead || !j) return;
        detailCache.current.set(current.id, j);
        setDetail(j);
      })
      .catch(() => null);
    return () => {
      dead = true;
    };
  }, [current]);

  // Prefetch the next person's photo and detail while the current card is on screen, so
  // advancing the deck is instant instead of a fetch and a fade-in.
  useEffect(() => {
    if (!nextPerson) return;
    if (nextPerson.photo) {
      const im = new Image();
      im.src = nextPerson.photo;
    }
    if (!detailCache.current.has(nextPerson.id)) {
      fetch(`/api/users/${nextPerson.id}`, { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => {
          if (j) detailCache.current.set(nextPerson.id, j);
        })
        .catch(() => null);
    }
  }, [nextPerson]);

  const next = useCallback(() => {
    setNotice('');
    setIdx((i) => i + 1);
  }, []);

  // A tap on the rail jumps the deck to that person and records the click
  // for measurement. The rail never explains why a profile is suggested.
  const openSuggested = useCallback(
    (person: NearbyPerson) => {
      if (!people) return;
      const at = people.findIndex((p) => p.id === person.id);
      if (at < 0) return;
      void fetch('/api/suggestions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetId: person.id }),
      }).catch(() => null);
      setNotice('');
      setIdx(at);
    },
    [people],
  );

  // Like wires to the existing /api/interest endpoint (same one the profile sheet uses), then advances.
  const like = useCallback(async () => {
    if (!current || busy) return;
    setBusy(true);
    const r = await fetch('/api/interest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: current.id }),
    }).catch(() => null);
    setBusy(false);
    if (r && !r.ok) {
      setNotice(t('couldNotSend'));
      return;
    }
    next();
  }, [current, busy, next]);

  // Centre π action wires to the existing /api/favorites endpoint; it does not advance the stack.
  const favourite = useCallback(async () => {
    if (!current || busy) return;
    setBusy(true);
    const r = await fetch('/api/favorites', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: current.id }),
    }).catch(() => null);
    setBusy(false);
    setNotice(r?.ok ? t('savedToFavourites') : t('couldNotSaveFavourite'));
  }, [current, busy]);

  // Pass has no endpoint in the product: it only advances locally, nothing is persisted.

  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col gap-4 overflow-x-clip px-4 py-[calc(20px+var(--safe-top))] pb-6 animate-[piFade_.5s_ease_both]">
      <DiscoveryHeader />

      {forYou.length > 0 && (
        <section aria-label={t('forYou')} className="flex flex-col gap-2">
          <h2 className="text-[15px] font-bold tracking-[-0.01em]">{t('forYou')}</h2>
          <div className="flex gap-3 overflow-x-auto pb-1">
            {forYou.map((person) => (
              <button
                key={person.id}
                type="button"
                onClick={() => openSuggested(person)}
                className="flex w-[64px] shrink-0 flex-col items-center gap-1.5"
              >
                <span className="glass flex h-14 w-14 items-center justify-center overflow-hidden rounded-full">
                  {person.photo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={person.photo}
                      alt=""
                      className="h-full w-full object-cover"
                      style={{ filter: `blur(${pinPhotoBlur(person)}px)` }}
                    />
                  ) : (
                    <span className="text-[20px] font-bold text-fg-4">π</span>
                  )}
                </span>
                <span className="w-full truncate text-center text-[11px] font-medium text-fg-2">
                  {person.handle ? `@${person.handle}` : t('anonymous')}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {people === null ? (
        <section className="glass flex flex-col items-center gap-3 rounded-hero px-6 py-16 text-center animate-[piIn_.45s_ease_both]">
          <span className="animate-pulse">
            <Wordmark size={30} />
          </span>
          <p className="text-sm text-fg-3">{t('loading')}</p>
        </section>
      ) : !current ? (
        <section className="glass flex flex-col items-center gap-3 rounded-hero px-6 py-14 text-center animate-[piIn_.45s_ease_both]">
          <Wordmark size={30} />
          <h2 className="text-xl font-semibold tracking-[-0.02em]">{t('noOneNearbyTitle')}</h2>
          <p className="max-w-[320px] text-sm leading-relaxed text-fg-3">
            {t('noOneNearbyBody')}
          </p>
          <div className="mt-2 grid w-full grid-cols-2 gap-2">
            <TrustCard icon="lock" title={t('trustPrivateTitle')} body={t('trustPrivateBody')} />
            <TrustCard icon="pin" title={t('trustLocationTitle')} body={t('trustLocationBody')} />
          </div>
        </section>
      ) : (
        <>
          <DiscoveryCard
            key={current.id}
            person={current}
            detail={detail}
            busy={busy}
            onPass={next}
            onLike={like}
            onFavourite={favourite}
          />
          {notice && (
            <p key={notice} className="text-center text-xs text-fg-3 animate-[piFade_.3s_ease_both]">
              {notice}
            </p>
          )}
          {/* No trust-card grid under the person card (declutter, Dec 17, 2026): the card
              itself already states "Private by default" and shows the approximate distance,
              so the pair repeated it and split the screen's focus. The empty state keeps
              its own pair, where the explanation is the content. */}
        </>
      )}
    </div>
  );
}

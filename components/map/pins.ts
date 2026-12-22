import type { NearbyPerson } from '@/app/api/nearby/route';
import { INTENT_BADGE_PATH, ringDegrees, type Intent, type Status } from '@/lib/intent';
import { distanceLabel, intentMeta } from '@/lib/geo/client';

/**
 * The radar sweep sector painted over the self pin on both maps (finishing pass,
 * Dec 19, 2026): a bright leading edge at the wrap point trailing off into a soft
 * sector, strong enough to read as a sweep at a glance. Shared so the app map and
 * the immersive live map carry the identical beam.
 */
export const RADAR_SWEEP_BACKGROUND =
  'conic-gradient(from 0deg, rgba(0,229,160,0.45), rgba(0,229,160,0.16) 12%, transparent 30%)';
import { positionEmoji, positionMarkPath } from '@/lib/design/icon-paths';
import { dur } from '@/lib/map/pin-anatomy';
import { PI_GLOSSY_SRC } from './pi-glossy';

/** Strip the characters that would break out of a CSS url('…') literal. */
export function escapeUrl(url: string): string {
  return url.replace(/[()'"]/g, '');
}

/** Remaining-time ring in degrees for a person pin, from their live status window. */
export function pinRingDegrees(p: NearbyPerson, now: number): number {
  if (!p.intent || p.intent === 'looking') return 360;
  if (!p.intentEndsAt) return 360;
  const end = new Date(p.intentEndsAt).getTime();
  if (!Number.isFinite(end) || end <= now) return 8;
  const parsedStart = p.intentStartsAt ? new Date(p.intentStartsAt).getTime() : Number.NaN;
  const start = Number.isFinite(parsedStart) ? parsedStart : end - 2 * 60 * 60_000;
  return ringDegrees({ intent: p.intent as Intent, startsAt: start, endsAt: end } satisfies Status, now);
}

export function timeLeftLabel(iso: string | null | undefined, now: number): string {
  if (!iso) return '';
  const ms = new Date(iso).getTime() - now;
  if (!Number.isFinite(ms) || ms <= 0) return 'ending';
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  return dur(minutes);
}

export function activityLabel(activity: NearbyPerson['activity']): string {
  if (activity === 'active') return 'active now';
  if (activity === 'recent') return 'recent';
  return 'today';
}

export const isRecent = (p: NearbyPerson) => p.activity === 'active' || p.activity === 'recent';
const isDesperate = (p: NearbyPerson, now: number) =>
  Boolean(p.desperateUntil && new Date(p.desperateUntil).getTime() > now);
const isHeat = (p: NearbyPerson, now: number) =>
  Boolean(p.heatUntil && new Date(p.heatUntil).getTime() > now);

/** The privacy blur the design applies to a pin photo (px): clear once revealed, otherwise fuzzed. */
export function pinPhotoBlur(p: NearbyPerson): number {
  return p.photoRevealed && (p.relationship === 'mutual' || p.relationship === 'meet')
    ? 0
    : p.relationship === 'chatted'
      ? 5
      : 11;
}

/** Verified shield drawn on a pin: neon shield with a dark check, per the owner mockups. */
const SHIELD = `<svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true"><path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5z" fill="#00D68F"/><path d="M8.6 12.2l2.4 2.4 4.4-5" fill="none" stroke="#07110D" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

/** Head-and-shoulders silhouette the prototype draws when a member has no photo (never an initial). */
const SILHOUETTE = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#78847F" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0"/></svg>`;

const svgPath = (d: string, stroke: string, width = 1.8) =>
  `<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;

/**
 * Build a person pin in the owner mockup geometry: a glowing teardrop whose round head carries the conic
 * intent/time ring and the privacy-blurred photo (or a silhouette), pointed tail down. Around the head sit
 * the presence and trust marks: a green online dot top-right (live presence only), a verified shield
 * bottom-left (verified members only), an intent badge bottom-right and a position glyph top-left.
 * Time-left and activity text still live in the hover card and profile, not on the pin.
 */
export function pinElement(
  p: NearbyPerson,
  now: number,
  showLabels: boolean,
  enterDelayMs = 0,
): HTMLButtonElement {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'tap pin-root';
  el.style.cssText =
    'background:none;border:0;padding:0;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:3px;min-width:44px';
  // Entrance: a soft drop with a slight stagger across a batch (the caller passes the delay).
  // Animates opacity and the standalone translate/scale properties only, so it composes with the
  // transform MapLibre sets on this element; fill is backwards-only so once the entrance ends the
  // .pin-root selected-state transition owns the scale property again.
  el.style.animation = `pinDropIn .5s cubic-bezier(.22,.9,.3,1.18) ${Math.max(0, enterDelayMs)}ms backwards`;

  const shell = document.createElement('span');
  shell.dataset.pinShell = 'true';
  shell.style.cssText = 'position:relative;width:56px;height:64px;display:block';

  // Ground glow under the drop tip, the pool of light the mockup pins stand in. Its colour follows
  // the pin state (neon, red while Desperate) in updatePinElement.
  const ground = document.createElement('span');
  ground.dataset.pinGround = 'true';
  ground.setAttribute('aria-hidden', 'true');
  ground.style.cssText =
    'position:absolute;left:50%;top:47px;transform:translateX(-50%);width:30px;height:12px;border-radius:999px;background:radial-gradient(ellipse at center, rgba(0,229,160,.45), rgba(0,229,160,0) 70%);pointer-events:none';
  shell.appendChild(ground);

  const desp = document.createElement('span');
  desp.dataset.pinDesp = 'true';
  desp.setAttribute('aria-hidden', 'true');
  desp.style.cssText =
    'position:absolute;left:50%;top:-3px;transform:translateX(-50%);width:56px;height:56px;border-radius:999px;border:2.5px solid #ef4444;box-shadow:0 0 18px rgba(239,68,68,.8);animation:piBlink .8s ease-in-out infinite;pointer-events:none';
  shell.appendChild(desp);

  // Teardrop body: a square with three fully rounded corners, rotated so the square corner points down.
  // The conic intent/time ring is painted on this element (see updatePinElement).
  const drop = document.createElement('span');
  drop.dataset.pinDrop = 'true';
  drop.style.cssText =
    'position:absolute;left:50%;top:2px;width:46px;height:46px;transform:translateX(-50%) rotate(-45deg);border-radius:50% 50% 50% 8px;box-shadow:0 6px 16px rgba(0,0,0,.55);display:block';
  shell.appendChild(drop);

  // Inner disc counter-rotates so the photo stays upright inside the teardrop; dark radial gradient with a
  // thin ink border; holds either the blurred photo or the silhouette.
  const disc = document.createElement('span');
  disc.dataset.pinDisc = 'true';
  disc.style.cssText =
    'position:absolute;inset:3px;display:flex;border-radius:999px;border:2px solid #07110D;overflow:hidden;background:radial-gradient(120% 90% at 30% 20%,#27302C,#0F1A16);align-items:center;justify-content:center;transform:rotate(45deg)';
  const photo = document.createElement('span');
  photo.dataset.pinPhoto = 'true';
  photo.setAttribute('aria-hidden', 'true');
  photo.style.cssText =
    'position:absolute;inset:-4px;background-size:cover;background-position:center;background-repeat:no-repeat';
  disc.appendChild(photo);
  const fallback = document.createElement('span');
  fallback.dataset.pinFallback = 'true';
  fallback.style.cssText = 'position:relative;display:flex;align-items:center;justify-content:center';
  fallback.innerHTML = SILHOUETTE;
  disc.appendChild(fallback);
  drop.appendChild(disc);

  const online = document.createElement('span');
  online.dataset.pinOnline = 'true';
  online.setAttribute('aria-hidden', 'true');
  online.style.cssText =
    'position:absolute;right:2px;top:0;width:12px;height:12px;border-radius:999px;background:#00D68F;border:2px solid #07110D;box-shadow:0 0 8px rgba(0,229,160,.9)';
  shell.appendChild(online);

  const verified = document.createElement('span');
  verified.dataset.pinVerified = 'true';
  verified.setAttribute('aria-hidden', 'true');
  verified.style.cssText =
    'position:absolute;left:0;top:38px;width:19px;height:19px;display:flex;align-items:center;justify-content:center;filter:drop-shadow(0 0 6px rgba(0,229,160,.8))';
  verified.innerHTML = SHIELD;
  shell.appendChild(verified);

  const intentBadge = document.createElement('span');
  intentBadge.dataset.pinIntent = 'true';
  intentBadge.setAttribute('aria-hidden', 'true');
  intentBadge.style.cssText =
    'position:absolute;right:0;top:38px;width:19px;height:19px;border-radius:999px;background:#F2F7F4;color:#07110D;display:flex;align-items:center;justify-content:center';
  shell.appendChild(intentBadge);

  const pos = document.createElement('span');
  pos.dataset.pinPos = 'true';
  pos.setAttribute('aria-hidden', 'true');
  // A small pill, not a circle: it carries the position glyph AND its emoji side by
  // side (Dec 19, 2026), so it grows to fit both and never clips either.
  pos.style.cssText =
    'position:absolute;left:0;top:0;min-width:19px;height:19px;padding:0 4px;border-radius:999px;background:#07110D;border:1.5px solid #F2F7F4;color:#F2F7F4;display:flex;align-items:center;justify-content:center;gap:2px';
  shell.appendChild(pos);

  el.appendChild(shell);

  // Distance pill under the pin (finishing pass, Dec 19, 2026, per the generated
  // Live Map reference): the real computed distance from /api/nearby in a small dark
  // glass pill. It renders only when the person carries a finite distance; nothing
  // is ever estimated or invented here. Text comes from the product's distanceLabel,
  // the same wording every other surface uses.
  const distance = document.createElement('span');
  distance.dataset.pinDistance = 'true';
  distance.setAttribute('aria-hidden', 'true');
  distance.style.cssText =
    'border-radius:999px;background:rgba(7,17,13,.85);border:1px solid rgba(0,214,143,.28);box-shadow:inset 0 1px 0 rgba(255,255,255,.14),0 0 10px rgba(0,229,160,.10);padding:2px 7px;font:700 9px/1.15 Geist,ui-sans-serif,sans-serif;color:#F2F7F4;white-space:nowrap';
  el.appendChild(distance);

  const label = document.createElement('span');
  label.dataset.pinLabel = 'true';
  label.style.cssText =
    'max-width:118px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;border-radius:999px;background:rgba(7,17,13,.82);padding:3px 7px;font:700 9px/1.15 Geist,ui-sans-serif,sans-serif;text-shadow:0 1px 2px #000';
  el.appendChild(label);

  updatePinElement(el, p, now, showLabels);
  return el;
}

type PinParts = {
  drop: HTMLElement;
  photo: HTMLElement;
  fallback: HTMLElement;
  intentBadge: HTMLElement;
  positionBadge: HTMLElement;
  onlineDot: HTMLElement | null;
  verifiedBadge: HTMLElement | null;
  desp: HTMLElement;
  ground: HTMLElement | null;
  label: HTMLElement;
  distance: HTMLElement | null;
  photoKey: string;
  labelKey: string;
  groundKey: string;
  badgeKey: string;
  distanceKey: string;
};

/**
 * Sub-element references for a pin, resolved once and cached on the element. updatePinElement runs
 * on every render pass and every 30s ring tick for every pin on the map; re-running ten
 * querySelector lookups per pin per pass was the map's main render waste.
 */
const pinPartsCache = new WeakMap<HTMLButtonElement, PinParts>();

function pinParts(el: HTMLButtonElement): PinParts | null {
  const cached = pinPartsCache.get(el);
  if (cached) return cached;
  const drop = el.querySelector<HTMLElement>('[data-pin-drop]');
  const photo = el.querySelector<HTMLElement>('[data-pin-photo]');
  const fallback = el.querySelector<HTMLElement>('[data-pin-fallback]');
  const intentBadge = el.querySelector<HTMLElement>('[data-pin-intent]');
  const positionBadge = el.querySelector<HTMLElement>('[data-pin-pos]');
  const desp = el.querySelector<HTMLElement>('[data-pin-desp]');
  const label = el.querySelector<HTMLElement>('[data-pin-label]');
  if (!drop || !photo || !fallback || !intentBadge || !positionBadge || !desp || !label) return null;
  const parts: PinParts = {
    drop,
    photo,
    fallback,
    intentBadge,
    positionBadge,
    onlineDot: el.querySelector<HTMLElement>('[data-pin-online]'),
    verifiedBadge: el.querySelector<HTMLElement>('[data-pin-verified]'),
    desp,
    ground: el.querySelector<HTMLElement>('[data-pin-ground]'),
    label,
    distance: el.querySelector<HTMLElement>('[data-pin-distance]'),
    photoKey: '',
    labelKey: '',
    groundKey: '',
    badgeKey: '',
    distanceKey: '',
  };
  pinPartsCache.set(el, parts);
  return parts;
}

export function updatePinElement(el: HTMLButtonElement, p: NearbyPerson, now: number, showLabels: boolean) {
  const meta = intentMeta(p.intent);
  const color = meta?.color ?? 'rgba(255,255,255,0.38)';
  const degrees = pinRingDegrees(p, now);
  const desperate = isDesperate(p, now);
  // A live heat alert paints the pin the same red as Desperate, with the same
  // pulsing ring: red is the one alert colour on the map, whatever fired it.
  const alerting = desperate || isHeat(p, now);

  el.setAttribute('aria-label', p.handle ? `@${p.handle}` : 'Member');
  el.dataset.userId = p.id;
  el.dataset.intent = p.intent ?? 'none';
  el.dataset.activity = p.activity;
  el.dataset.distanceM = String(p.distanceM);
  el.style.opacity = p.intent === 'looking' ? '0.55' : '1';

  const parts = pinParts(el);
  if (!parts) return;
  const { drop, photo, fallback, intentBadge, positionBadge, onlineDot, verifiedBadge, desp, ground, label, distance } =
    parts;

  const ringColor = alerting ? '#ef4444' : color;
  drop.style.background = `conic-gradient(${ringColor} ${degrees}deg,rgba(255,255,255,.12) 0deg)`;
  drop.style.boxShadow = alerting
    ? '0 0 18px rgba(239,68,68,.8), 0 6px 16px rgba(0,0,0,.55)'
    : ringColor === '#00D68F'
      ? '0 0 18px rgba(0,229,160,.45), 0 6px 16px rgba(0,0,0,.55)'
      : '0 6px 16px rgba(0,0,0,.55)';

  if (onlineDot) onlineDot.hidden = p.activity !== 'active';
  if (verifiedBadge) verifiedBadge.hidden = !p.verified;

  // Photo and label writes are guarded: on a ring tick or an unrelated state change they are
  // almost always identical, and rewriting a background-image restarts the image paint.
  const photoKey = p.photo ? `${p.photo}|${pinPhotoBlur(p)}` : '';
  if (photoKey !== parts.photoKey) {
    parts.photoKey = photoKey;
    if (p.photo) {
      photo.style.backgroundImage = `url('${escapeUrl(p.photo)}')`;
      photo.style.filter = `blur(${pinPhotoBlur(p)}px)`;
      photo.hidden = false;
      fallback.hidden = true;
    } else {
      photo.style.backgroundImage = 'none';
      photo.hidden = true;
      fallback.hidden = false;
    }
  }

  const badgePath = p.intent ? INTENT_BADGE_PATH[p.intent] : undefined;
  intentBadge.hidden = !badgePath;
  const posGlyph = (p.attrs?.position ?? []).map(positionMarkPath).find(Boolean);
  const posEmoji = (p.attrs?.position ?? []).map(positionEmoji).find(Boolean);
  positionBadge.hidden = !posGlyph;
  const badgeKey = `${badgePath ?? ''}|${posGlyph ?? ''}|${posEmoji ?? ''}`;
  if (badgeKey !== parts.badgeKey) {
    parts.badgeKey = badgeKey;
    if (badgePath) intentBadge.innerHTML = svgPath(badgePath, 'currentColor', 2.6);
    if (posGlyph) {
      // Glyph and emoji together in the pill; the emoji reinforces, never replaces.
      positionBadge.innerHTML =
        svgPath(posGlyph, 'currentColor', 3) +
        (posEmoji ? `<span style="font-size:10px;line-height:1">${posEmoji}</span>` : '');
    }
  }

  desp.hidden = !alerting;

  if (ground) {
    const groundKey = alerting ? 'red' : 'green';
    if (groundKey !== parts.groundKey) {
      parts.groundKey = groundKey;
      ground.style.background = alerting
        ? 'radial-gradient(ellipse at center, rgba(239,68,68,.5), rgba(239,68,68,0) 70%)'
        : 'radial-gradient(ellipse at center, rgba(0,229,160,.45), rgba(0,229,160,0) 70%)';
    }
  }

  if (distance) {
    const distKey = Number.isFinite(p.distanceM) ? distanceLabel(p.distanceM) : '';
    if (distKey !== parts.distanceKey) {
      parts.distanceKey = distKey;
      distance.hidden = !distKey;
      distance.textContent = distKey;
    }
  }

  const travel = p.travelMi ? ` · up to ${p.travelMi} mi` : '';
  const labelKey = `${showLabels}|${meta?.label ?? ''}${travel}|${activityLabel(p.activity)}`;
  if (labelKey !== parts.labelKey) {
    parts.labelKey = labelKey;
    label.hidden = !showLabels;
    label.textContent = [meta ? meta.label + travel : null, activityLabel(p.activity)]
      .filter(Boolean)
      .join(' · ');
    label.style.color = meta?.color ?? '#aaa';
  }
}

/**
 * A density cluster badge: one glass disc carrying a neon count, standing in for
 * several people who share a screen cell at low zoom. Clusters never carry a
 * photo (the photo rules are untouched; a cluster is a count, not a person).
 * The ring colour follows the strongest intent in the cell, neon green by default.
 */
export function clusterElement(count: number, color: string): HTMLButtonElement {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'tap';
  el.setAttribute('aria-label', `${count} people nearby`);
  el.style.cssText =
    'background:none;border:0;padding:0;cursor:pointer;min-width:44px;min-height:44px;display:flex;align-items:center;justify-content:center';
  const disc = document.createElement('span');
  disc.style.cssText = `display:flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:999px;background:rgba(7,17,13,.78);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border:1.5px solid ${color};color:#fff;font:700 14px/1 Geist,ui-sans-serif,sans-serif;box-shadow:0 0 16px rgba(0,229,160,.28),0 6px 16px rgba(0,0,0,.55)`;
  disc.textContent = count > 99 ? '99+' : String(count);
  el.appendChild(disc);
  return el;
}

/**
 * The self pin, the map's hero moment in the owner mockups: a large teardrop (your photo, or the glossy π mark)
 * carrying your status ring, centred inside concentric neon glow rings and the dashed privacy fog circle,
 * with the RadarSweep beam from the marketing Home rotating over the fog (the same conic sweep the
 * immersive live map's self pin carries), a label pill below, and a red ring while Desperate.
 */
export function youElement(): HTMLElement {
  const el = document.createElement('div');
  el.setAttribute('aria-label', 'You (approximate)');
  // Fixed 88×88 box so MapLibre keeps the pin centred on your location; the rings overflow it and the
  // label hangs below absolutely.
  el.style.cssText = 'position:relative;width:88px;height:88px';
  el.innerHTML = `
    <span aria-hidden="true" style="position:absolute;left:50%;top:50%;width:140px;height:140px;transform:translate(-50%,-50%);border:1px solid rgba(0,214,143,.12);border-radius:999px;background:radial-gradient(circle,rgba(0,229,160,.07),transparent 70%);pointer-events:none;animation:piRingPulse 3.8s ease-in-out 2.5s infinite"></span>
    <span aria-hidden="true" style="position:absolute;left:50%;top:50%;width:114px;height:114px;transform:translate(-50%,-50%);border:1px solid rgba(0,214,143,.22);border-radius:999px;pointer-events:none;animation:piRingPulse 3.8s ease-in-out 1.25s infinite"></span>
    <span aria-hidden="true" style="position:absolute;left:50%;top:50%;width:90px;height:90px;transform:translate(-50%,-50%);border:1.5px solid rgba(0,214,143,.4);border-radius:999px;box-shadow:0 0 24px rgba(0,229,160,.18);pointer-events:none;animation:piRingPulse 3.8s ease-in-out infinite"></span>
    <span data-you-fog aria-hidden="true" style="position:absolute;left:50%;top:50%;width:120px;height:120px;transform:translate(-50%,-50%);border:1px dashed rgba(0,214,143,0.5);border-radius:999px;background:radial-gradient(circle,rgba(0,229,160,0.06),transparent 72%);box-shadow:0 0 30px rgba(0,229,160,0.15);pointer-events:none;animation:piFogSpin 70s linear infinite"></span>
    <span data-you-sweep aria-hidden="true" style="position:absolute;left:50%;top:50%;width:150px;height:150px;margin:-75px 0 0 -75px;border-radius:999px;background:${RADAR_SWEEP_BACKGROUND};pointer-events:none;animation:piRadarSweep 5.5s linear infinite"></span>
    <span data-you-desp hidden style="position:absolute;left:50%;top:50%;width:74px;height:74px;transform:translate(-50%,-50%);border-radius:999px;border:2.5px solid #ef4444;box-shadow:0 0 18px rgba(239,68,68,.8);animation:piBlink .8s ease-in-out infinite;pointer-events:none"></span>
    <span data-you-ring style="position:absolute;left:50%;top:50%;width:64px;height:64px;transform:translate(-50%,-50%) rotate(-45deg);border-radius:50% 50% 50% 10px;background:conic-gradient(#00D68F 360deg,rgba(255,255,255,.12) 0deg);animation:piPulse 2.4s infinite;box-shadow:0 0 30px rgba(0,229,160,0.35),0 6px 16px rgba(0,0,0,.55)">
      <span data-you-photo style="position:absolute;inset:3px;display:flex;align-items:center;justify-content:center;border-radius:999px;border:2px solid #07110D;background:#151515 center/cover no-repeat;color:#fff;font:700 20px/1 Geist,ui-sans-serif,sans-serif;transform:rotate(45deg);overflow:hidden"><img data-you-pi alt="" draggable="false" src="${PI_GLOSSY_SRC}" style="display:block;width:40px;height:40px;object-fit:contain;pointer-events:none" /></span>
    </span>
    <span data-you-label style="position:absolute;left:50%;bottom:-24px;transform:translateX(-50%);max-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;border-radius:999px;background:#00D68F;color:#07110D;padding:2px 8px;font:700 10px/1.3 Geist,ui-sans-serif,sans-serif;box-shadow:0 0 0 2px #07110D">You</span>`;
  return el;
}

export function updateYouElement(
  el: HTMLElement,
  opts: {
    color: string;
    degrees: number;
    photo: string | null;
    desperate: boolean;
    label?: string;
    /** Wording for the red alert label, when the red state is a heat alert rather than Desperate. */
    alertLabel?: string;
  },
) {
  const ring = el.querySelector<HTMLElement>('[data-you-ring]');
  const photo = el.querySelector<HTMLElement>('[data-you-photo]');
  const desp = el.querySelector<HTMLElement>('[data-you-desp]');
  const label = el.querySelector<HTMLElement>('[data-you-label]');
  if (!ring || !photo || !desp) return;
  const color = opts.desperate ? '#ef4444' : opts.color;
  // Status rings always sit on the tokens' white .12 track, whatever the ring colour.
  const track = 'rgba(255,255,255,.12)';
  ring.style.background = `conic-gradient(${color} ${opts.degrees}deg,${track} 0deg)`;
  photo.style.backgroundImage = opts.photo ? `url('${escapeUrl(opts.photo)}')` : 'none';
  const pi = el.querySelector<HTMLElement>('[data-you-pi]');
  if (pi) pi.style.display = opts.photo ? 'none' : 'block';
  desp.hidden = !opts.desperate;
  if (label) {
    label.textContent = opts.desperate ? (opts.alertLabel ?? 'Desperate') : (opts.label ?? 'You');
    label.style.background = opts.desperate ? '#ef4444' : '#00D68F';
    label.style.color = opts.desperate ? '#fff' : '#07110D';
  }
}

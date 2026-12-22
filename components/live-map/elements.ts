import { INTENTS, type Intent } from '@/lib/intent';
import { pinPhotoBlur, RADAR_SWEEP_BACKGROUND } from '@/components/map/pins';
import { PI_GLOSSY_SRC } from '@/components/map/pi-glossy';
import { distanceLabel } from '@/lib/geo/client';
import type { NearbyPerson } from '@/app/api/nearby/route';

/**
 * DOM marker elements for the immersive live map, ported from the Framer
 * build (piroka-finish/immersive/src/framer/PirokaMap.tsx) to the app's own
 * modules: the photo blur rule is the app's pinPhotoBlur (11px for strangers,
 * the only level the Framer surface could ever show), the self pin carries
 * the owner's glossy π mark from components/map/pi-glossy, and intent colours
 * come from lib/intent. People render at their public (fuzzed) points only;
 * raw coordinates never reach these elements.
 */

const GREEN = '#00D68F';

const SILHOUETTE =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#78847F" stroke-width="2" stroke-linecap="round"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0"/></svg>';

const SHIELD =
  '<svg viewBox="0 0 24 24" width="17" height="17"><path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5z" fill="#00D68F"/><path d="M8.6 12.2l2.4 2.4 4.4-5" fill="none" stroke="#07110D" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export function personPinElement(person: NearbyPerson, index: number): HTMLElement {
  const blur = pinPhotoBlur(person);
  const root = document.createElement('div');
  root.style.cssText =
    'width:46px;height:56px;position:relative;cursor:pointer;animation:pinDropIn 0.45s ease-out both;animation-delay:' +
    Math.min(index * 45, 540) +
    'ms';
  const drop = document.createElement('div');
  drop.style.cssText =
    'position:absolute;inset:0;border-radius:50% 50% 50% 4px;transform:rotate(-45deg);background:#07110D;border:1px solid rgba(0,214,143,0.5);box-shadow:0 0 18px rgba(0,229,160,0.35),0 6px 16px rgba(0,0,0,0.55);overflow:hidden';
  const inner = document.createElement('div');
  inner.style.cssText =
    'position:absolute;inset:3px;border-radius:50%;overflow:hidden;transform:rotate(45deg);display:flex;align-items:center;justify-content:center;background:#111';
  if (person.photo) {
    const img = document.createElement('img');
    img.src = person.photo;
    img.alt = '';
    img.draggable = false;
    img.style.cssText =
      'width:100%;height:100%;object-fit:cover;filter:blur(' +
      blur +
      'px);transform:scale(1.25)';
    inner.appendChild(img);
  } else {
    inner.innerHTML = SILHOUETTE;
  }
  drop.appendChild(inner);
  root.appendChild(drop);
  const intent: Intent | null = person.intent;
  const dot = document.createElement('div');
  dot.style.cssText =
    'position:absolute;right:1px;top:1px;width:11px;height:11px;border-radius:50%;background:' +
    (intent ? (INTENTS[intent]?.color ?? GREEN) : GREEN) +
    ';border:2px solid #07110D;z-index:2';
  root.appendChild(dot);
  if (person.verified) {
    const shield = document.createElement('div');
    shield.style.cssText = 'position:absolute;left:-4px;top:-4px;z-index:2';
    shield.innerHTML = SHIELD;
    root.appendChild(shield);
  }
  // Distance pill under the pin (finishing pass, Dec 19, 2026, per the generated
  // reference): the real computed distance from /api/nearby, the same value the
  // selected person card already shows, in a small dark glass pill. Rendered only
  // when a finite distance exists; positioned below the pin box so the marker
  // anchor and the pin geometry do not move.
  if (Number.isFinite(person.distanceM)) {
    const pill = document.createElement('div');
    pill.textContent = distanceLabel(person.distanceM);
    pill.style.cssText =
      'position:absolute;left:50%;top:calc(100% + 3px);transform:translateX(-50%);border-radius:999px;background:rgba(7,17,13,.85);border:1px solid rgba(0,214,143,.28);box-shadow:inset 0 1px 0 rgba(255,255,255,.14),0 0 10px rgba(0,229,160,.10);padding:2px 7px;font:700 9px/1.15 Geist,system-ui,sans-serif;color:#F2F7F4;white-space:nowrap;z-index:2';
    root.appendChild(pill);
  }
  return root;
}

/**
 * The self marker: expanding pulse rings, a rotating radar sweep (unless the
 * quality profile disables it), and the glossy π in a dark glass core, with
 * the "You" label beneath. It is placed only at the member's own public
 * (fuzzed) point returned by the location route, never at the raw fix.
 */
export function selfPinElement(radar: boolean): HTMLElement {
  const root = document.createElement('div');
  root.style.cssText = 'width:64px;height:64px;position:relative;pointer-events:none';
  const ringCss =
    'position:absolute;inset:0;border-radius:50%;border:2px solid rgba(0,214,143,0.55);animation:piRingExpand 3.8s ease-out infinite';
  const ring1 = document.createElement('div');
  ring1.style.cssText = ringCss;
  const ring2 = document.createElement('div');
  ring2.style.cssText = ringCss + ';animation-delay:1.9s';
  root.appendChild(ring1);
  root.appendChild(ring2);
  if (radar) {
    const sweep = document.createElement('div');
    sweep.style.cssText =
      'position:absolute;inset:-38px;border-radius:50%;background:' +
      RADAR_SWEEP_BACKGROUND +
      ';animation:piRadarSweep 5.5s linear infinite;pointer-events:none';
    root.appendChild(sweep);
  }
  const core = document.createElement('div');
  core.style.cssText =
    'position:absolute;left:50%;top:50%;width:38px;height:38px;margin:-19px 0 0 -19px;border-radius:50%;background:#07110D;border:1px solid rgba(0,214,143,0.5);box-shadow:0 0 22px rgba(0,229,160,0.55),0 6px 16px rgba(0,0,0,0.55);display:flex;align-items:center;justify-content:center;overflow:hidden';
  const img = document.createElement('img');
  img.src = PI_GLOSSY_SRC;
  img.alt = '';
  img.draggable = false;
  img.style.cssText = 'display:block;width:27px;height:27px;object-fit:contain;pointer-events:none';
  core.appendChild(img);
  root.appendChild(core);
  const label = document.createElement('div');
  label.textContent = 'You';
  label.style.cssText =
    'position:absolute;left:50%;top:calc(50% + 24px);transform:translateX(-50%);font:600 11px Geist,system-ui,sans-serif;color:#F2F7F4;text-shadow:0 1px 6px rgba(0,0,0,0.9)';
  root.appendChild(label);
  return root;
}

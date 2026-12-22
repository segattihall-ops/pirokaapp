'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';

/**
 * A visible human check for the anonymous entry gate: drag the shape that matches the
 * outline (or tap the shape, then tap the outline). It is a light friction step only.
 * The real bot gate stays Cloudflare Turnstile inside the auth calls; this puzzle proves
 * nothing on its own and never replaces it.
 */

type ShapeId = 'circle' | 'square' | 'triangle' | 'star';

const IDS: ShapeId[] = ['circle', 'square', 'triangle', 'star'];

function shuffled(ids: ShapeId[]): ShapeId[] {
  const a = [...ids];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function randomTarget(except?: ShapeId): ShapeId {
  const pool = IDS.filter((id) => id !== except);
  return pool[Math.floor(Math.random() * pool.length)];
}

function ShapeGlyph({ id, variant }: { id: ShapeId; variant: 'tray' | 'outline' | 'placed' }) {
  const paint = {
    fill:
      variant === 'placed'
        ? '#00D68F'
        : variant === 'tray'
          ? 'rgba(255,255,255,0.07)'
          : 'rgba(0,214,143,0.05)',
    stroke: variant === 'outline' ? 'rgba(0,214,143,0.75)' : '#00D68F',
    strokeWidth: 2,
    strokeLinejoin: 'round' as const,
    strokeLinecap: 'round' as const,
    strokeDasharray: variant === 'outline' ? '5 5' : undefined,
  };
  return (
    <svg viewBox="0 0 48 48" className="h-full w-full" aria-hidden {...paint}>
      {id === 'circle' && <circle cx="24" cy="24" r="15" />}
      {id === 'square' && <rect x="10" y="10" width="28" height="28" rx="5" />}
      {id === 'triangle' && <path d="M24 9 L41 39 L7 39 Z" />}
      {id === 'star' && (
        <path d="M24 6 L29.6 18.2 L42.8 19.4 L32.9 28.3 L35.8 41.2 L24 34.4 L12.2 41.2 L15.1 28.3 L5.2 19.4 L18.4 18.2 Z" />
      )}
    </svg>
  );
}

export function HumanCheck({ onPassed }: { onPassed: () => void }) {
  const t = useTranslations('entry');
  const shapeLabel = (id: ShapeId) =>
    t(
      id === 'circle'
        ? 'shapeCircle'
        : id === 'square'
          ? 'shapeSquare'
          : id === 'triangle'
            ? 'shapeTriangle'
            : 'shapeStar',
    );
  const rootRef = useRef<HTMLDivElement>(null);

  // The check mounts at the bottom of the consent card, which is taller than the chat
  // list's visible area on phones: without this, the outline renders below the fold,
  // clipped behind the message input bar, and the visitor has to discover the scroll by
  // hand. On mount, scroll the chat list (the nearest scrollable ancestor, and only it)
  // so the check starts at its top; the tray and the Continue button follow below.
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    let scroller: HTMLElement | null = el.parentElement;
    while (scroller) {
      const oy = getComputedStyle(scroller).overflowY;
      if ((oy === 'auto' || oy === 'scroll') && scroller.scrollHeight > scroller.clientHeight) break;
      scroller = scroller.parentElement;
    }
    if (!scroller) return;
    const elRect = el.getBoundingClientRect();
    const sRect = scroller.getBoundingClientRect();
    scroller.scrollTop += elRect.top - sRect.top - 8;
  }, []);

  const [target, setTarget] = useState<ShapeId>(() => randomTarget());
  const [order, setOrder] = useState<ShapeId[]>(() => shuffled(IDS));
  const [selected, setSelected] = useState<ShapeId | null>(null);
  const [passed, setPassed] = useState(false);
  const [miss, setMiss] = useState(false);
  const [drag, setDrag] = useState<{ id: ShapeId; dx: number; dy: number; live: boolean } | null>(
    null,
  );
  const outlineRef = useRef<HTMLButtonElement>(null);
  const tapHandledAt = useRef(0);
  const dragStart = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const passedRef = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const later = useCallback((fn: () => void, ms: number) => {
    timers.current.push(setTimeout(fn, ms));
  }, []);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const pass = useCallback(() => {
    if (passedRef.current) return;
    passedRef.current = true;
    setPassed(true);
    setSelected(null);
    setDrag(null);
    onPassed();
  }, [onPassed]);

  /** A wrong drop costs nothing: the shape goes back and a fresh target is drawn. */
  const missDrop = useCallback(() => {
    setMiss(true);
    setSelected(null);
    later(() => setMiss(false), 450);
    setTarget((t) => randomTarget(t));
    setOrder(shuffled(IDS));
  }, [later]);

  const attempt = useCallback(
    (id: ShapeId) => {
      if (passedRef.current) return;
      if (id === target) pass();
      else missDrop();
    },
    [target, pass, missDrop],
  );

  const tapShape = useCallback((id: ShapeId) => {
    setSelected((s) => (s === id ? null : id));
  }, []);

  const onPointerDown = (e: React.PointerEvent, id: ShapeId) => {
    if (passed) return;
    // Pointer capture can throw on some browsers (inactive pointer, mouse emulation).
    // Losing capture must never kill the tap fallback, so it is best effort only.
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    dragStart.current = { x: e.clientX, y: e.clientY, moved: false };
    setDrag({ id, dx: 0, dy: 0, live: true });
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag || !dragStart.current) return;
    const dx = e.clientX - dragStart.current.x;
    const dy = e.clientY - dragStart.current.y;
    if (Math.abs(dx) + Math.abs(dy) > 8) dragStart.current.moved = true;
    setDrag({ id: drag.id, dx, dy, live: true });
  };

  const onPointerUp = (e: React.PointerEvent) => {
    if (!drag) return;
    const id = drag.id;
    const moved = Boolean(dragStart.current?.moved);
    dragStart.current = null;
    if (!moved) {
      // A tap, not a drag: select the shape; tapping the outline completes the check.
      // Mark it handled so the click that follows does not toggle the selection back off.
      tapHandledAt.current = Date.now();
      setDrag(null);
      tapShape(id);
      return;
    }
    const rect = outlineRef.current?.getBoundingClientRect();
    const over = Boolean(
      rect &&
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom,
    );
    // Let the shape glide back to the tray, then judge the drop.
    setDrag({ id, dx: 0, dy: 0, live: false });
    later(() => setDrag(null), 240);
    if (over) attempt(id);
  };

  const onPointerCancel = () => {
    dragStart.current = null;
    setDrag(null);
  };

  return (
    <div ref={rootRef} className="flex animate-[piIn_.45s_ease-out_both] flex-col gap-3">
      <p className="text-[13px] leading-[1.45] text-fg">
        {passed ? (
          <span className="font-semibold text-green">{t('humanComplete')}</span>
        ) : (
          t('humanInstruction')
        )}
      </p>
      <span aria-live="polite" className="sr-only">
        {passed ? t('humanPassedSr') : ''}
      </span>

      <div className="flex justify-center">
        <button
          ref={outlineRef}
          type="button"
          aria-label={t('humanOutlineAria')}
          onClick={() => {
            if (selected) attempt(selected);
          }}
          className={`relative flex h-[104px] w-[104px] items-center justify-center rounded-[18px] border bg-white/[0.04] transition-colors ${
            passed
              ? 'border-sel-border shadow-[0_0_26px_rgba(0,229,160,0.28)]'
              : miss
                ? 'border-danger'
                : 'border-line-2'
          }`}
        >
          <span className="h-[68px] w-[68px]">
            <ShapeGlyph id={target} variant={passed ? 'placed' : 'outline'} />
          </span>
          {passed && (
            <span className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-green shadow-[0_0_14px_rgba(0,229,160,0.45)]">
              <svg
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#07110D"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
              >
                <path d="m5 12 5 5L20 7" />
              </svg>
            </span>
          )}
        </button>
      </div>

      <div className="flex justify-center gap-2.5">
        {order.map((id) => {
          const isDrag = drag?.id === id;
          const isSel = selected === id;
          return (
            <button
              key={id}
              type="button"
              aria-label={t('shapeAria', { label: shapeLabel(id) })}
              aria-pressed={isSel}
              disabled={passed}
              onPointerDown={(e) => onPointerDown(e, id)}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerCancel}
              onClick={() => {
                // Pointer taps are handled on pointer up and marked handled; a click that
                // arrives without one (keyboard, assistive tech, a browser where the pointer
                // path failed) is a plain tap and selects the shape the same way.
                if (passed) return;
                if (Date.now() - tapHandledAt.current < 700) return;
                tapShape(id);
              }}
              className={`flex h-14 w-14 items-center justify-center rounded-[16px] border p-2.5 ${
                isDrag ? 'z-10 shadow-[0_14px_30px_rgba(0,0,0,0.5)]' : ''
              } ${
                isSel
                  ? 'border-sel-border bg-sel-fill'
                  : 'border-line-2 bg-white/[0.05] hover:border-[rgba(0,214,143,0.45)]'
              }`}
              style={{
                touchAction: 'none',
                transform: isDrag ? `translate(${drag.dx}px, ${drag.dy}px) scale(1.08)` : undefined,
                transition: isDrag && !drag.live ? 'transform .22s ease' : undefined,
              }}
            >
              <ShapeGlyph id={id} variant="tray" />
            </button>
          );
        })}
      </div>
    </div>
  );
}

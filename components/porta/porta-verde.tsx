'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

/**
 * The official Piroka lockup artwork (icon + chrome "roka" on black), byte-identical
 * to the artwork in the owner's Porta Verde design file, hosted first-party in the
 * teaser-assets bucket like the other email and brand assets. Rendered with
 * mix-blend-mode: lighten, exactly as the design does, so the black field of the
 * artwork melts into the obsidian stage and only the lockup shows.
 */
const LOCKUP_SRC =
  'https://vgnqwdpsoosgatvrqvuo.supabase.co/storage/v1/object/public/teaser-assets/piroka-lockup-dark.jpg';

type DoorState = 'closed' | 'ajar' | 'open';

/**
 * A Porta Verde — the interactive door entry screen. States: closed at rest; ajar
 * (door cracked, light rising) while a fine pointer hovers or the door holds focus;
 * open on activation, which swaps the headline to the reveal line. Activating the
 * door while it is open, or the ABRIR pill at any time, enters the app at /, where
 * the existing 18+ consent and human check flow runs unchanged.
 */
export function PortaVerde() {
  const router = useRouter();
  const frameRef = useRef<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [ajar, setAjar] = useState(false);
  const [open, setOpen] = useState(false);
  const state: DoorState = open ? 'open' : ajar ? 'ajar' : 'closed';

  // Ambient light motes drifting up through the frame, as in the design file.
  // Pure decoration: skipped entirely for reduced-motion visitors.
  useEffect(() => {
    const canvas = canvasRef.current;
    const frame = frameRef.current;
    if (!canvas || !frame) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let raf = 0;
    let w = 0;
    let h = 0;
    const resize = () => {
      const rect = frame.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = Math.max(1, Math.floor(rect.width));
      h = Math.max(1, Math.floor(rect.height));
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const motes = Array.from({ length: 28 }, (_, i) => ({
      x: Math.random(),
      y: Math.random(),
      r: 0.7 + Math.random() * 1.4,
      vx: (Math.random() - 0.5) * 0.00028,
      vy: -0.00018 - Math.random() * 0.00038,
      alpha: 0.15 + Math.random() * 0.45,
      phase: i * 0.7,
    }));
    const tick = (now: number) => {
      ctx.clearRect(0, 0, w, h);
      for (const m of motes) {
        m.x += m.vx;
        m.y += m.vy;
        if (m.y < -0.02) {
          m.y = 1.02;
          m.x = Math.random();
        }
        if (m.x < -0.02) m.x = 1.02;
        if (m.x > 1.02) m.x = -0.02;
        const tw = 0.72 + 0.28 * Math.sin(now / 900 + m.phase);
        ctx.beginPath();
        ctx.arc(m.x * w, m.y * h, m.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(140, 255, 214, ${(m.alpha * tw).toFixed(3)})`;
        ctx.fill();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const ro = new ResizeObserver(resize);
    ro.observe(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  const onAuraMove = (e: React.PointerEvent) => {
    const frame = frameRef.current;
    if (!frame) return;
    const rect = frame.getBoundingClientRect();
    frame.style.setProperty('--pv-cx', `${(((e.clientX - rect.left) / rect.width) * 100).toFixed(2)}%`);
    frame.style.setProperty('--pv-cy', `${(((e.clientY - rect.top) / rect.height) * 100).toFixed(2)}%`);
  };

  const onDoorClick = () => {
    if (open) {
      router.push('/');
    } else {
      setOpen(true);
    }
  };

  return (
    <main className="pv-stage">
      <article
        ref={frameRef}
        className="pv-frame"
        data-state={state}
        onPointerMove={onAuraMove}
        aria-label="πroka — A Porta Verde"
      >
        <div className="pv-aura" aria-hidden />
        <canvas ref={canvasRef} className="pv-particles" aria-hidden />

        <div className="pv-logo-col">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="pv-logo" src={LOCKUP_SRC} alt="πroka" width={1024} height={341} />
          <span className="pv-micro-tag">A Porta Verde</span>
        </div>

        <div className="pv-door-scene">
          <button
            type="button"
            className="pv-door-trigger"
            aria-label={open ? 'Enter πroka' : 'Open the green door'}
            aria-expanded={open}
            onClick={onDoorClick}
            onPointerEnter={(e) => {
              if (e.pointerType !== 'touch') setAjar(true);
            }}
            onPointerLeave={(e) => {
              if (e.pointerType !== 'touch') setAjar(false);
            }}
            onFocus={() => setAjar(true)}
            onBlur={() => setAjar(false)}
          >
            <span className="pv-door-ray" aria-hidden />
            <span className="pv-door-casing">
              <span className="pv-door-chamber">
                <span className="pv-chamber-depth" aria-hidden />
                <span className="pv-door-leaf" aria-hidden>
                  <span className="pv-hinge pv-hinge-top" />
                  <span className="pv-hinge pv-hinge-bottom" />
                  <span className="pv-door-knob" />
                </span>
                <span className="pv-seam-glow" aria-hidden />
              </span>
            </span>
            <span className="pv-floor-spill" aria-hidden />
          </button>
        </div>

        <div className="pv-copy">
          <div className="pv-headline-slot">
            <h1 className="pv-headline pv-headline-initial">What’s on the other side?</h1>
            <p className="pv-headline pv-headline-reveal" aria-hidden={!open}>
              Same city. Different frequency.
            </p>
          </div>
          <div className="pv-cta-row">
            <Link href="/" className="pv-cta">
              <span className="pv-cta-dot" aria-hidden />
              <span>Abrir</span>
            </Link>
          </div>
          <Link href="/" className="pv-url">
            pirokaapp.com
          </Link>
        </div>

        <div className="pv-floor-line" aria-hidden />
      </article>
    </main>
  );
}

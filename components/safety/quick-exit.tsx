'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

/** Leaves πroka for a neutral page without a history entry. */
export function quickExit() {
  window.location.replace('https://www.google.com/search?q=weather');
}

const ESC_WINDOW_MS = 1500;

/**
 * Quick exit everywhere: Esc pressed twice within 1.5 s on any screen, plus a shield button on
 * phones (the desktop rail has its own). Mounted once in the app shell.
 *
 * On the map the shield steps down below the composed brand header: at the default top-right spot it
 * lands exactly on the header's tune button (the round glass "Tune the map: filters" sliders button),
 * covering it and reading as the header's own icon. The exit stays one tap away, just beneath it.
 */
export function QuickExit() {
  const path = usePathname();
  const onMap = (path ?? '') === '/app/map';
  useEffect(() => {
    let last = 0;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const now = Date.now();
      if (now - last < ESC_WINDOW_MS) quickExit();
      last = now;
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <button
      type="button"
      aria-label="Quick exit"
      onClick={quickExit}
      className={`glass tap fixed right-3 z-40 flex h-9 w-9 items-center justify-center rounded-chip border border-line-2 text-fg-3 rail:hidden ${
        onMap ? 'top-[calc(112px+env(safe-area-inset-top))]' : 'top-[calc(10px+env(safe-area-inset-top))]'
      }`}
    >
      <svg
        viewBox="0 0 24 24"
        width="18"
        height="18"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d="M12 3l7 3v5c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6z" />
      </svg>
    </button>
  );
}

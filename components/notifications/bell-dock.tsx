'use client';

import { usePathname } from 'next/navigation';
import { NotificationBell } from './bell';

/**
 * Fixed top-right bell for the app tabs. The map draws the bell inside its own composed brand header,
 * and an open conversation has a full header of its own, so the dock steps aside in both places.
 */
export function BellDock() {
  const path = usePathname();
  if (/^\/app\/chats\/[^/]+/.test(path ?? '')) return null;
  if ((path ?? '') === '/app/map') return null;
  return (
    <div className="pointer-events-none fixed right-3.5 top-[calc(14px+var(--safe-top))] z-30 rail:right-5 rail:top-5">
      <NotificationBell className="pointer-events-auto" />
    </div>
  );
}

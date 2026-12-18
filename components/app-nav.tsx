'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { quickExit } from '@/components/safety/quick-exit';
import { usePathname } from 'next/navigation';
import { LogoTile } from '@/components/logo';
import { ShieldIcon } from '@/components/map/icons';
import { NAV_ICON_PATHS } from '@/lib/design/icon-paths';

type NavKey = 'map' | 'pulse' | 'chats' | 'places' | 'me';
type Item = { href: string; key: NavKey; icon: React.ReactNode };

/* One stroke weight with the app-wide icon family (components/map/icons.tsx): 1.8, round caps. */
const stroke = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

const ITEMS: Item[] = [
  { href: '/app/map', key: 'map', icon: <NavIcon path={NAV_ICON_PATHS.map} /> },
  { href: '/app/pulse', key: 'pulse', icon: <NavIcon path={NAV_ICON_PATHS.pulse} /> },
  { href: '/app/chats', key: 'chats', icon: <NavIcon path={NAV_ICON_PATHS.chats} /> },
  { href: '/app/places', key: 'places', icon: <NavIcon path={NAV_ICON_PATHS.places} /> },
  { href: '/app/me', key: 'me', icon: <NavIcon path={NAV_ICON_PATHS.me} /> },
];

function NavIcon({ path }: { path: string }) {
  return (
    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" {...stroke}>
      <path d={path} />
    </svg>
  );
}

export function useActive(href: string) {
  const path = usePathname();
  return path === href || path.startsWith(href + '/');
}

function NavLink({ item, variant, badge }: { item: Item; variant: 'rail' | 'tab'; badge?: number }) {
  const active = useActive(item.href);
  const t = useTranslations('nav');
  const base =
    variant === 'rail'
      ? 'relative flex h-[58px] w-[60px] flex-col items-center justify-center gap-1.5 rounded-[14px]'
      : 'relative flex h-full flex-1 flex-col items-center justify-center gap-1';
  return (
    <Link
      href={item.href}
      aria-current={active ? 'page' : undefined}
      className={`${base} tap transition-all duration-200 ${active ? 'text-green' : 'text-fg-3 hover:text-fg'} ${
        active && variant === 'rail'
          ? 'bg-green/[0.14] shadow-[inset_0_0_0_1px_rgba(1,251,157,0.45)]'
          : ''
      }`}
    >
      {active && variant === 'tab' && (
        <span
          aria-hidden
          className="absolute bottom-[6px] left-1/2 h-[3px] w-6 -translate-x-1/2 rounded-full bg-green shadow-[0_0_10px_rgba(1,251,157,0.8)]"
        />
      )}
      {active && variant === 'rail' && (
        <span aria-hidden className="absolute -left-[10px] top-3 h-[34px] w-[3px] rounded-full bg-green" />
      )}
      <span
        className={`relative transition-transform duration-200 ${active ? 'scale-110 [filter:drop-shadow(0_0_6px_rgba(1,251,157,0.65))]' : ''}`}
      >
        {item.icon}
        {badge ? (
          <span className="animate-pin absolute -right-2.5 -top-2 min-w-[18px] rounded-chip bg-green px-1 text-center text-[10px] font-bold leading-[18px] text-ink-950">
            {badge}
          </span>
        ) : null}
      </span>
      <span className={variant === 'tab' ? 'text-[11px] font-semibold leading-none' : 'text-nav'}>
        {t(item.key)}
      </span>
    </Link>
  );
}

/** 80px left rail — desktop (≥820px). */
export function Rail({ unread = 0 }: { unread?: number }) {
  return (
    <nav
      aria-label="Primary"
      className="fixed inset-y-0 left-0 z-40 hidden w-rail animate-[piFade_.5s_ease-out_both] flex-col items-center border-r border-line-1 bg-rail pb-4 pt-4 rail:flex"
    >
      <Link href="/app/map" className="mb-3 rounded-logo" aria-label="πroka home">
        <LogoTile size={50} />
      </Link>
      <span aria-hidden className="mb-3 h-px w-[30px] bg-line-3" />
      <div className="flex flex-col gap-1">
        {ITEMS.map((it) => (
          <NavLink key={it.href} item={it} variant="rail" badge={it.href === '/app/chats' ? unread : 0} />
        ))}
      </div>
      <div className="mt-auto flex flex-col items-center gap-2">
        {/* Quick exit: replace this tab with a neutral site so the back button cannot return here. */}
        <button
          type="button"
          aria-label="Quick exit"
          onClick={quickExit}
          className="tap flex h-11 w-11 items-center justify-center rounded-btn border border-line-2 bg-ink-850 text-fg-3 transition-colors hover:text-fg"
        >
          <ShieldIcon size={20} />
        </button>
      </div>
    </nav>
  );
}

/** Floating glass pill tab bar — mobile (<820px). Lifted ~10px plus the home-indicator safe area off the bottom. */
export function TabBar({ unread = 0 }: { unread?: number }) {
  return (
    <nav aria-label="Primary" className="fixed inset-x-3 bottom-[calc(10px+var(--safe-bottom))] z-40 rail:hidden">
      <div className="glass-liquid flex h-[68px] animate-[piIn_.5s_ease-out_both] items-stretch rounded-full px-1.5 shadow-float">
        {ITEMS.map((it) => (
          <NavLink key={it.href} item={it} variant="tab" badge={it.href === '/app/chats' ? unread : 0} />
        ))}
      </div>
    </nav>
  );
}

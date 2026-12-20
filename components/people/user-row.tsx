'use client';

import { intentMeta, timeLeft } from '@/lib/geo/client';
import { useTranslations } from 'next-intl';

export type CardUser = {
  id: string;
  handle: string | null;
  photo: string | null;
  verified: boolean;
  intent?: string | null;
  intentEndsAt?: string | null;
};

export function Avatar({ user, size = 44 }: { user: Pick<CardUser, 'handle' | 'photo'>; size?: number }) {
  return (
    /* Circular photo with the neon ring (references 05 and 09, Dec 19, 2026): every list
       surface in the app reads the same way, a round photo in a thin glowing green ring
       instead of the old rounded square. Paint only; the photo source is untouched. */
    <span
      className="relative shrink-0 overflow-hidden rounded-full border border-[rgba(1,251,157,0.45)] bg-ink-800 shadow-[0_0_10px_rgba(1,251,157,0.22)]"
      style={{ width: size, height: size }}
    >
      {user.photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={user.photo} alt="" className="h-full w-full object-cover" />
      ) : (
        <span className="flex h-full w-full items-center justify-center text-[16px] font-bold text-fg-3">
          {(user.handle ?? '?').slice(0, 1).toUpperCase()}
        </span>
      )}
    </span>
  );
}

/** The product's verification mark: a filled neon shield with a dark check, the same mark
 *  the map pins and the Discovery card draw, replacing the plain text check the row used. */
function VerifiedBadge() {
  const t = useTranslations('discovery.userRow');
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" aria-label={t('verified')} role="img" className="shrink-0">
      <path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5z" fill="#01FB9D" />
      <path d="M8.6 12.2l2.4 2.4 4.4-5" fill="none" stroke="#070707" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** One person in a list: blurred avatar, handle, live intent, plus whatever actions the caller passes. */
export function UserRow({
  user,
  sub,
  onOpen,
  children,
}: {
  user: CardUser;
  sub?: string;
  onOpen?: () => void;
  children?: React.ReactNode;
}) {
  const t = useTranslations('discovery.userRow');
  const meta = intentMeta(user.intent);
  const name = user.handle ? `@${user.handle}` : t('anonymous');
  const body = (
    <>
      <Avatar user={user} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 text-[14px] font-medium">
          <span className="truncate">{name}</span>
          {user.verified && <VerifiedBadge />}
        </span>
        <span className="mt-1 block truncate text-[12px] text-fg-3">
          {meta ? (
            /* The live intent rides in a small glass pill (reference 05), with its colour
               dot, its label and the time left, instead of loose text under the name. */
            <span className="inline-flex max-w-full items-center gap-1.5 rounded-chip border border-line-2 bg-ink-850 px-2 py-0.5 align-middle text-[11px] font-medium text-fg-2">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: meta.color }} />
              <span className="truncate">
                {meta.label} · {timeLeft(user.intentEndsAt)}
              </span>
            </span>
          ) : (
            (sub ?? t('notLive'))
          )}
        </span>
      </span>
    </>
  );
  return (
    <div className="flex items-center gap-3 border-t border-line-1 py-2.5 first:border-t-0">
      {onOpen ? (
        <button type="button" onClick={onOpen} className="tap-hit flex min-w-0 flex-1 items-center gap-3 rounded-[12px] text-left hover:bg-ink-850">
          {body}
        </button>
      ) : (
        <div className="flex min-w-0 flex-1 items-center gap-3">{body}</div>
      )}
      {children}
    </div>
  );
}

/** Only the build-configured PIROKA HTTPS origin may render top-level content in the app. */
export const PRODUCTION_ORIGIN = 'https://app.pirokaapp.com';
export const QUICK_EXIT_URL = 'https://www.google.com/search?q=weather';

export const DESTINATIONS = [
  { id: 'map', title: 'Map', path: '/app/map', detail: 'See who’s nearby' },
  { id: 'pulse', title: 'Pulse', path: '/app/pulse', detail: 'Live activity' },
  { id: 'chats', title: 'Chats', path: '/app/chats', detail: 'Your conversations' },
  { id: 'places', title: 'Places', path: '/app/places', detail: 'Explore locally' },
  { id: 'me', title: 'Profile', path: '/app/me', detail: 'Your account' },
  { id: 'discovery', title: 'Discovery', path: '/app/discovery', detail: 'Find connections' },
  { id: 'referrals', title: 'Referrals', path: '/app/referrals', detail: 'Invite friends' },
] as const;
export type Destination = (typeof DESTINATIONS)[number];

export function validatedOrigin(value?: string): string {
  if (!value) return PRODUCTION_ORIGIN;
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password ||
      url.pathname !== '/' || url.search || url.hash || url.port) {
    throw new Error('PIROKA mobile origin must be an HTTPS origin without credentials, path or query.');
  }
  return url.origin;
}

export function destinationUrl(origin: string, destination: Destination): string {
  return validatedOrigin(origin) + destination.path;
}

export type NavigationDecision = 'internal' | 'exit' | 'external' | 'blocked';

export function classifyNavigation(input: string, origin: string): NavigationDecision {
  try {
    const url = new URL(input);
    if (url.protocol !== 'https:' || url.username || url.password) return 'blocked';
    if (url.origin === origin) return 'internal';
    if (url.origin === 'https://www.google.com' && url.pathname === '/search' && url.searchParams.get('q') === 'weather') return 'exit';
    return 'external';
  } catch {
    return 'blocked';
  }
}

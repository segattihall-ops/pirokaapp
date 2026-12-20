import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { DEMO_COOKIE, verifySession } from '@/lib/auth/demo-token';
import { sessionFromUser } from '@/lib/auth/session-from-user';
import { GATE_PATH } from '@/lib/auth/types';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/**
 * Access tiers (see docs/trust-safety/ACCESS_TIERS.md):
 *  - Pregate — signed in only: the gate itself (auth, consent, the age check), telemetry and
 *    public intake. Nothing about other people is served at this tier.
 *  - Consented — signed in AND the 18+ consent card is on record (consentAt set; the
 *    age-verified state implies it): the SFW "look around" surface. The member may open the
 *    app shell, browse the live map, places, events and profiles with photos kept blurred,
 *    and publish or clear their own fuzzed location. Consent is the floor for the map: a
 *    session that never passed the consent card gets nothing, however it was created —
 *    direct /app/map navigation and OAuth or magic-link returns included.
 *  - Registered — consented AND holding a real account (non-anonymous provider): the
 *    groups API (access matrix items 31, 42a, 42b), chat and interest (items 27, 28
 *    and 19). Anonymous sessions are answered with the register message there, never
 *    the age message. Chat takes Registered alone: the access matrix puts ID
 *    verification on explicit photos, the health card and the verified-humans filter,
 *    never on messaging (matrix, Dec 17, 2026; gate corrected Dec 19, 2026).
 *  - Verified — signed in AND age-verified: participation beyond the registered
 *    tier. Posting, albums, Meet Mode and converting to a real (Google/email)
 *    account all require the 18+ check.
 *    Explicit photos are never served to strangers regardless (privacy blur in the profile
 *    API), so posting — not browsing — is what the age check protects.
 */
/** Pages that need a signed-in AND age-verified user. */
const GATED_VERIFIED = [/^\/onboarding(\/|$)/, /^\/admin(\/|$)/, /^\/partners(\/|$)/];
/** Pages that need a signed-in user who has passed the consent card (the SFW app shell). */
const GATED_SIGNED_IN = [/^\/app(\/|$)/];

/**
 * API routes a signed-in but not-yet-verified member may call: the gate itself, auth, telemetry,
 * public intake, account hygiene, webhooks and jobs. Every other /api/* route answers 403 until the
 * age check passes, so the 18+ rule holds for direct API calls, not just for pages.
 */
const API_PREGATE = [
  '/api/auth',
  '/api/consent',
  '/api/age',
  '/api/analytics',
  '/api/errors',
  '/api/help',
  '/api/status',
  '/api/piroka',
  '/api/announcements',
  '/api/flags',
  '/api/feedback',
  '/api/unsubscribe',
  '/api/webhooks',
  '/api/cron',
  '/api/safe',
  '/api/push',
  '/api/me/account',
  '/api/me/export',
  '/api/me/security',
  '/api/me/language',
  '/api/me/marketing',
];
/**
 * SFW browse reads (GET only) that power the consented "look around" surface. They sit behind
 * the consent card, not behind mere sign-in and not behind the provider age check. Writes and
 * participation actions under these same prefixes (e.g. POST /api/places/[id]/vote, POST
 * /api/area/messages) are NOT listed, so they fall through to the age gate. Profiles come back
 * with photos already blurred for strangers, so reading one reveals nothing explicit.
 */
const API_SFW_READ = [
  // Encryption key reads: every consented session, anonymous included, must be able to
  // check its own key status and fetch a conversation peer's bundle, or an anonymous
  // peer can never be encrypted to and the sender hard-fails.
  '/api/keys',
  // Own ambassador status: a founding member must be able to SEE their founding state
  // (pending ID verification) before the age check, or the Me card falls back to the
  // application form the owner's email-match rule says they never see. The route only
  // ever returns the caller's own row. Writes stay behind the age gate.
  '/api/ambassadors',
  '/api/nearby',
  '/api/places',
  '/api/events',
  '/api/pulse',
  '/api/leaderboard',
  '/api/users',
  '/api/search',
  '/api/geocode',
  '/api/testing-sites',
  '/api/taste',
  '/api/area/messages',
  '/api/open-chat',
  '/api/heat-alerts',
];
/**
 * Own-location writes. Publishing a fuzzed position is part of the consented map experience
 * (it is how a consented anonymous visitor appears on the map), so these sit behind consent
 * rather than the provider age check — but never behind mere sign-in.
 *
 * The safety primitives sit at the same tier (access matrix items 54 and 56, approved
 * Dec 17, 2026): reporting and blocking protect the person in front of the screen right
 * now, so a consented anonymous session may file a report and block — they are never
 * held back behind the age check.
 */
const API_CONSENTED_WRITE = [
  // Key publishing is part of entering the app, not a registered tier perk: the chat
  // bootstrap publishes for every consented session so any peer can be encrypted to.
  { prefix: '/api/keys/publish', methods: ['POST'] },
  { prefix: '/api/me/location', methods: ['POST', 'PATCH', 'DELETE'] },
  { prefix: '/api/safety/block', methods: ['POST', 'DELETE'] },
  { prefix: '/api/safety/report', methods: ['POST'] },
  // Reporting a heat alert is a safety primitive like the report route above:
  // anyone past the consent card may file one, anonymous visitors included.
  { prefix: '/api/heat-alerts/report', methods: ['POST'] },
];
const matchPrefix = (list: string[], p: string) => list.some((x) => p === x || p.startsWith(`${x}/`));
const apiPreGate = (p: string) => matchPrefix(API_PREGATE, p);
const apiSfwRead = (p: string, method: string) => method === 'GET' && matchPrefix(API_SFW_READ, p);
const apiConsentedWrite = (p: string, method: string) =>
  API_CONSENTED_WRITE.some((r) => r.methods.includes(method) && matchPrefix([r.prefix], p));
/**
 * Groups sit behind the REGISTERED tier of the access matrix (items 31, 42a, 42b,
 * approved Dec 17, 2026): a consented session with a real account (any
 * non-anonymous provider) may use the groups API, while an anonymous session
 * may not — the routes answer it with the register message. This replaces the
 * old state where /api/groups sat in no tier at all, so every unverified
 * session, registered ones included, was refused with the age message.
 */
const apiGroupsRegistered = (p: string, consented: boolean, registered: boolean) =>
  consented && registered && matchPrefix(['/api/groups'], p);
/**
 * Chat, chat keys and interest sit at the REGISTERED tier of the access matrix
 * (items 27, 28 and 19, approved Dec 17, 2026): a consented session with a real
 * account may use them whether or not the age check is on record, and an anonymous
 * session is answered with the register message, never the age message. Until
 * Dec 19, 2026 these prefixes fell through to the age gate, so a registered member
 * who had not finished the face check, and every anonymous guest, was refused with
 * "Age verification required", a step an anonymous guest can never complete
 * (provider verification is registration-only) and one the matrix never asked of
 * messaging. The register message per prefix, for the anonymous special case below.
 */
const API_REGISTERED_TIER = ['/api/chat', '/api/keys', '/api/interest'];
const REGISTER_MESSAGE: Record<string, string> = {
  '/api/chat': 'Create a free account to chat',
  '/api/keys': 'Create a free account to chat',
  '/api/interest': 'Create a free account to show interest',
};
const apiRegisteredTier = (p: string, consented: boolean, registered: boolean) =>
  consented && registered && matchPrefix(API_REGISTERED_TIER, p);
/**
 * The open city chat (owner ruling, Dec 19, 2026) splits by method, so it
 * cannot join either family wholesale: reads sit with the consented SFW reads
 * above (anonymous visitors read along), while writes sit at the registered
 * tier with the same register message as chat. An anonymous write is answered
 * below with that message, never the age message.
 */
const OPEN_CHAT_REGISTER_ERROR = 'Create a free account to chat';
const apiOpenChatWrite = (p: string, method: string) =>
  method !== 'GET' && matchPrefix(['/api/open-chat'], p);
/**
 * Heat alerts (owner order, Dec 19, 2026) split by method the same way: reads
 * sit with the consented SFW reads above, firing and stopping sit at the
 * registered tier with their own register message, and the report subpath is
 * carved out of the write matcher because reporting is a consented safety
 * primitive (see API_CONSENTED_WRITE), open to anonymous visitors too.
 */
const HEAT_REGISTER_ERROR = 'Create a free account to send a heat alert';
const apiHeatWrite = (p: string, method: string) =>
  method !== 'GET' && matchPrefix(['/api/heat-alerts'], p) && !matchPrefix(['/api/heat-alerts/report'], p);
/**
 * True when a signed-in but un-verified member is allowed to call this API route. Pregate
 * routes are open to any signed-in member; the SFW reads and the own-location writes also
 * require consent on record; groups, chat, keys, interest and open chat writes additionally
 * require a registered account.
 */
const apiAllowedUnverified = (p: string, method: string, consented: boolean, registered: boolean) =>
  apiPreGate(p) ||
  (consented && (apiSfwRead(p, method) || apiConsentedWrite(p, method))) ||
  apiGroupsRegistered(p, consented, registered) ||
  apiRegisteredTier(p, consented, registered) ||
  (consented && registered && apiOpenChatWrite(p, method)) ||
  (consented && registered && apiHeatWrite(p, method));

export async function middleware(req: NextRequest) {
  const { pathname, searchParams } = req.nextUrl;

  // Supabase ignores a `redirectTo` that isn't on its Redirect URL allow-list and sends the
  // browser to the Site URL (the homepage) instead, so the OAuth/PKCE `code` lands on `/`
  // where nothing exchanges it and the visitor just sees the welcome screen again.
  // Hand that code to the callback route, which exchanges it and resumes the gate.
  const code = searchParams.get('code');
  if (pathname === '/' && code) {
    const url = req.nextUrl.clone();
    url.pathname = '/auth/callback';
    url.search = `?code=${encodeURIComponent(code)}&next=%2F`;
    return NextResponse.redirect(url);
  }

  const needVerified = GATED_VERIFIED.some((r) => r.test(pathname));
  const needSignedIn = GATED_SIGNED_IN.some((r) => r.test(pathname));
  let res = NextResponse.next({ request: req });

  let ageVerified = false;
  let signedIn = false;
  let consented = false;
  let registered = false;

  if (SUPABASE_URL && SUPABASE_KEY) {
    // Refresh the Supabase session cookie on every request (required by @supabase/ssr).
    const sb = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
      cookies: {
        getAll: () => req.cookies.getAll(),
        setAll: (all: { name: string; value: string; options: CookieOptions }[]) => {
          all.forEach(({ name, value }) => req.cookies.set(name, value));
          res = NextResponse.next({ request: req });
          all.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
        },
      },
    });
    const { data } = await sb.auth.getUser();
    if (data.user) {
      signedIn = true;
      const s = sessionFromUser(data.user);
      ageVerified = s.ageVerified;
      consented = Boolean(s.consentAt) || ageVerified;
      registered = s.provider !== 'anonymous';
    }
  } else {
    const s = await verifySession(req.cookies.get(DEMO_COOKIE)?.value);
    signedIn = Boolean(s);
    ageVerified = Boolean(s?.ageVerified);
    consented = Boolean(s?.consentAt) || ageVerified;
    registered = Boolean(s) && s?.provider !== 'anonymous';
  }

  // Groups: an anonymous session gets the register message, not the age message
  // (the group routes carry the same check themselves, for any call that
  // reaches them without this layer).
  if (pathname.startsWith('/api/') && signedIn && !registered && matchPrefix(['/api/groups'], pathname)) {
    return NextResponse.json({ error: 'Create a free account to post in groups' }, { status: 403 });
  }

  // Chat, keys and interest: the same register message for an anonymous session
  // (access matrix items 27, 28 and 19). A registered session passes this family
  // at the registered tier inside apiAllowedUnverified below.
  if (pathname.startsWith('/api/') && signedIn && !registered) {
    const prefix = API_REGISTERED_TIER.find((x) => pathname === x || pathname.startsWith(`${x}/`));
    if (prefix) {
      return NextResponse.json({ error: REGISTER_MESSAGE[prefix] }, { status: 403 });
    }
  }

  // Open city chat writes: an anonymous session may read the room but not post
  // in it, and the refusal is the register message, exactly as for chat. Reads
  // fall through to the consented family instead of stopping here.
  if (pathname.startsWith('/api/') && signedIn && !registered && apiOpenChatWrite(pathname, req.method)) {
    return NextResponse.json({ error: OPEN_CHAT_REGISTER_ERROR }, { status: 403 });
  }

  // Heat alert writes: an anonymous session may read the area's alerts and
  // report one, but firing takes a registered account, and the refusal is
  // the register message, exactly as for chat.
  if (pathname.startsWith('/api/') && signedIn && !registered && apiHeatWrite(pathname, req.method)) {
    return NextResponse.json({ error: HEAT_REGISTER_ERROR }, { status: 403 });
  }

  if (
    pathname.startsWith('/api/') &&
    signedIn &&
    !ageVerified &&
    !apiAllowedUnverified(pathname, req.method, consented, registered)
  ) {
    return NextResponse.json({ error: 'Age verification required', gate: GATE_PATH }, { status: 403 });
  }

  // Verified pages need the age check. The SFW app shell needs a signed-in user who has passed
  // the consent card — sign-in alone is not enough, however the session was created. A visitor
  // who fails either check is sent to the gate.
  const blocked = needVerified ? !(signedIn && ageVerified) : needSignedIn && !(signedIn && consented);
  if (blocked) {
    const url = req.nextUrl.clone();
    const [path, query] = GATE_PATH.split('?');
    url.pathname = path;
    url.search = query ? `?${query}&next=${encodeURIComponent(pathname)}` : '';
    return NextResponse.redirect(url);
  }
  return res;
}

export const config = {
  matcher: [
    // Match all request paths except for the ones starting with:
    // - _next/static (static files)
    // - _next/image (image optimization files)
    // - icon.svg, favicon.ico, sw.js (static files)
    // - images and other media
    '/((?!_next/static|_next/image|icon.svg|favicon.ico|sw.js|.*\\.(?:png|jpg|svg|webp|ico)$).*)',
  ],
};

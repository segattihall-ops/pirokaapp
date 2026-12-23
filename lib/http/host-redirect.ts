/**
 * Canonical host guard (SEO audit, Dec 23, 2026): the raw Vercel hostnames
 * (pirokaapp-xrankflow1.vercel.app, pirokaapp-three.vercel.app and every other
 * *.vercel.app deployment host) served the full app with HTTP 200 and no
 * robots restriction, and Google indexed them as a duplicate surface
 * competing with the brand domain. Any request that reaches the app on a
 * *.vercel.app host is permanently redirected to the same path on the
 * canonical app host, so only app.pirokaapp.com accumulates search signals.
 *
 * The canonical origin is a constant on purpose: the environment driven
 * appUrl() falls back to VERCEL_URL / VERCEL_PROJECT_PRODUCTION_URL, which
 * are themselves *.vercel.app hosts for this project, so an env derived
 * target could redirect a vercel.app host back onto a vercel.app host.
 */
export const CANONICAL_APP_ORIGIN = 'https://app.pirokaapp.com';

/** True when the Host header names any *.vercel.app hostname (port and case ignored). */
export function isVercelAppHost(host: string | null | undefined): boolean {
  if (!host) return false;
  const hostname = host.split(':')[0].trim().toLowerCase();
  return hostname === 'vercel.app' || hostname.endsWith('.vercel.app');
}

/**
 * The permanent redirect target for a request, or null when the request is
 * already on an acceptable host. Path and query string are preserved exactly.
 */
export function vercelHostRedirectTarget(
  host: string | null | undefined,
  pathname: string,
  search = '',
): string | null {
  if (!isVercelAppHost(host)) return null;
  return `${CANONICAL_APP_ORIGIN}${pathname}${search}`;
}

/**
 * The launch cities and the one open chat room each of them carries.
 *
 * A viewer's room is the launch city nearest to where they are, resolved from
 * the same position the rest of the app already works with (lib/geo/client on
 * the device, the coordinates a caller passes to the API). When no position is
 * known, the room is the launch market, Dallas, the fallback every geo helper
 * in this codebase already uses. The list is the founding waitlist set: a city
 * opens at 300 verified profiles, and its open room exists from day one so the
 * founding list has somewhere to talk.
 */

export type LaunchCity = { slug: string; name: string; lat: number; lon: number };

export const LAUNCH_CITIES: LaunchCity[] = [
  { slug: 'dallas', name: 'Dallas', lat: 32.7767, lon: -96.797 },
  { slug: 'houston', name: 'Houston', lat: 29.7604, lon: -95.3698 },
  { slug: 'san-francisco', name: 'San Francisco', lat: 37.7749, lon: -122.4194 },
  { slug: 'chicago', name: 'Chicago', lat: 41.8781, lon: -87.6298 },
  { slug: 'miami', name: 'Miami', lat: 25.7617, lon: -80.1918 },
  { slug: 'orlando', name: 'Orlando', lat: 28.5383, lon: -81.3792 },
  { slug: 'new-york', name: 'New York', lat: 40.7128, lon: -74.006 },
  { slug: 'oakland', name: 'Oakland', lat: 37.8044, lon: -122.2712 },
];

export const FALLBACK_CITY: LaunchCity = LAUNCH_CITIES[0];

/** Verified profiles a city needs before it opens (the founding rule, all eight cities). */
export const CITY_OPEN_GOAL = 300;

function haversineM(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(a)));
}

const valid = (lat: number, lon: number) =>
  Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;

/** The launch city nearest to a position, or the launch market when the position is unusable. */
export function nearestLaunchCity(lat: number, lon: number): LaunchCity {
  if (!valid(lat, lon)) return FALLBACK_CITY;
  let best = FALLBACK_CITY;
  let bestDist = Infinity;
  for (const city of LAUNCH_CITIES) {
    const d = haversineM(lat, lon, city.lat, city.lon);
    if (d < bestDist) {
      bestDist = d;
      best = city;
    }
  }
  return best;
}

export function launchCityBySlug(slug: string | null | undefined): LaunchCity | null {
  if (!slug) return null;
  return LAUNCH_CITIES.find((c) => c.slug === slug) ?? null;
}

/**
 * A launch city from a stored city name, the way the founding waitlist records it
 * ("Dallas, TX", "Miami", "new york"). Only the part before the first comma is the
 * city name; the match is exact on the name, never a substring, so "York" finds
 * nothing and "Dallas, TX" finds Dallas.
 */
export function launchCityByName(name: string | null | undefined): LaunchCity | null {
  if (!name) return null;
  const wanted = name.split(',')[0].trim().toLowerCase();
  if (!wanted) return null;
  return LAUNCH_CITIES.find((c) => c.name.toLowerCase() === wanted) ?? null;
}

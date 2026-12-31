/**
 * Landing city configuration for the next generation founding page.
 *
 * Dallas is the only city with an active founding launch. Every other launch
 * city is presented neutrally, with no launch order and no dates. Los Angeles
 * is not a launch city: it receives the universal experience with manual city
 * selection and no launch promise of any kind.
 */

export type LandingCity = {
  slug: string;
  name: string;
  state: string;
  /** Full stored form, the way public.waitlist records it, e.g. "Dallas, TX". */
  stored: string;
  /** Plain name used by the waitlist_city_progress RPC for featured cities. */
  progressKey: string;
  headline: string;
  art: string;
  launch: boolean;
};

export const LANDING_CITIES: LandingCity[] = [
  {
    slug: 'dallas',
    name: 'Dallas',
    state: 'TX',
    stored: 'Dallas, TX',
    progressKey: 'Dallas',
    headline: "DALLAS, YOU'RE FIRST.",
    art: 'https://vgnqwdpsoosgatvrqvuo.supabase.co/storage/v1/object/public/teaser-assets/landing-next/hero-dallas.webp',
    launch: true,
  },
  {
    slug: 'houston',
    name: 'Houston',
    state: 'TX',
    stored: 'Houston, TX',
    progressKey: 'Houston',
    headline: 'HOUSTON, SOMETHING NEW IS COMING.',
    art: 'https://vgnqwdpsoosgatvrqvuo.supabase.co/storage/v1/object/public/teaser-assets/landing-next/city-houston.webp',
    launch: false,
  },
  {
    slug: 'san-francisco',
    name: 'San Francisco',
    state: 'CA',
    stored: 'San Francisco, CA',
    progressKey: 'San Francisco',
    headline: 'SAN FRANCISCO, SOMETHING NEW IS COMING.',
    art: 'https://vgnqwdpsoosgatvrqvuo.supabase.co/storage/v1/object/public/teaser-assets/landing-next/city-sanfrancisco.webp',
    launch: false,
  },
  {
    slug: 'chicago',
    name: 'Chicago',
    state: 'IL',
    stored: 'Chicago, IL',
    progressKey: 'Chicago',
    headline: 'CHICAGO, SOMETHING NEW IS COMING.',
    art: 'https://vgnqwdpsoosgatvrqvuo.supabase.co/storage/v1/object/public/teaser-assets/landing-next/city-chicago.webp',
    launch: false,
  },
  {
    slug: 'miami',
    name: 'Miami',
    state: 'FL',
    stored: 'Miami, FL',
    progressKey: 'Miami',
    headline: 'MIAMI, YOUR CITY HAS A NEW SECRET.',
    art: 'https://vgnqwdpsoosgatvrqvuo.supabase.co/storage/v1/object/public/teaser-assets/landing-next/city-miami.webp',
    launch: false,
  },
  {
    slug: 'orlando',
    name: 'Orlando',
    state: 'FL',
    stored: 'Orlando, FL',
    progressKey: 'Orlando',
    headline: 'ORLANDO, SOMETHING NEW IS COMING.',
    art: 'https://vgnqwdpsoosgatvrqvuo.supabase.co/storage/v1/object/public/teaser-assets/landing-next/city-orlando.webp',
    launch: false,
  },
  {
    slug: 'new-york',
    name: 'New York',
    state: 'NY',
    stored: 'New York, NY',
    progressKey: 'New York',
    headline: 'NEW YORK, MEET PIROKA.',
    art: 'https://vgnqwdpsoosgatvrqvuo.supabase.co/storage/v1/object/public/teaser-assets/landing-next/city-newyork.webp',
    launch: false,
  },
  {
    slug: 'oakland',
    name: 'Oakland',
    state: 'CA',
    stored: 'Oakland, CA',
    progressKey: 'Oakland',
    headline: 'OAKLAND, SOMETHING NEW IS COMING.',
    art: 'https://vgnqwdpsoosgatvrqvuo.supabase.co/storage/v1/object/public/teaser-assets/landing-next/city-oakland.webp',
    launch: false,
  },
  {
    slug: 'los-angeles',
    name: 'Los Angeles',
    state: 'CA',
    stored: 'Los Angeles, CA',
    progressKey: 'Los Angeles, CA',
    headline: 'LOS ANGELES, MEET PIROKA.',
    art: 'https://vgnqwdpsoosgatvrqvuo.supabase.co/storage/v1/object/public/teaser-assets/landing-next/city-losangeles.webp',
    launch: false,
  },
];

export const UNIVERSAL = {
  headline: 'YOUR CITY. YOUR FIRST MOVE.',
  art: 'https://vgnqwdpsoosgatvrqvuo.supabase.co/storage/v1/object/public/teaser-assets/landing-next/hero-dallas.webp',
};

export function landingCityBySlug(slug: string | null | undefined): LandingCity | null {
  if (!slug) return null;
  return LANDING_CITIES.find((c) => c.slug === slug) ?? null;
}

/** Map a Vercel IP city header value (URL encoded) to a landing city, or null. */
export function landingCityByIpCity(raw: string | null | undefined): LandingCity | null {
  if (!raw) return null;
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {}
  const wanted = decoded.trim().toLowerCase();
  if (!wanted) return null;
  return LANDING_CITIES.find((c) => c.name.toLowerCase() === wanted) ?? null;
}

export const US_STATE_CODES = [
  'AL','AK','AZ','AR','CA','CO','CT','DE','DC','FL','GA','HI','ID','IL','IN','IA','KS','KY','LA','ME',
  'MD','MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ','NM','NY','NC','ND','OH','OK','OR','PA','RI',
  'SC','SD','TN','TX','UT','VT','VA','WA','WV','WI','WY',
];

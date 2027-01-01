import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { LandingClient } from '@/components/landing/landing-client';
import { landingCityByIpCity, landingCityBySlug } from '@/lib/landing/cities';

export const dynamic = 'force-dynamic';

/**
 * Next generation founding landing page (production landing, Jan 1, 2027:
 * served at the root of pirokaapp.com and www.pirokaapp.com through the
 * apex host rewrite in middleware.ts).
 *
 * City personalization is privacy preserving: it reads the approximate IP
 * city that Vercel edge headers carry, never a precise GPS position, and the
 * visitor can override the city manually at any time. A ?city= query param
 * wins over detection so every variant can be reviewed and shared. When
 * nothing is detected, the universal experience renders with an open city
 * picker and no counter.
 */
function resolveCity(searchParams: { city?: string }) {
  const fromQuery = landingCityBySlug(searchParams.city);
  if (fromQuery) return { city: fromQuery, detected: false };
  const h = headers();
  const ipCity = h.get('x-vercel-ip-city');
  const fromIp = landingCityByIpCity(ipCity);
  if (fromIp) return { city: fromIp, detected: true };
  return { city: null, detected: false };
}

export function generateMetadata({
  searchParams,
}: {
  searchParams: { city?: string };
}): Metadata {
  const { city } = resolveCity(searchParams);
  const name = city ? city.name : 'Your City';
  return {
    title: `πroka, ${name}. Know who is ready.`,
    description:
      'Meet πroka, the upcoming 18+ gay cruising map designed around real world connections, privacy and intent. Founding members get 2 months free at launch.',
    openGraph: {
      title: `πroka, ${name}. Know who is ready.`,
      description:
        'The upcoming 18+ gay cruising map. Approximate location only, ID verification, and a founding community in eight cities.',
      images: [{ url: 'https://vgnqwdpsoosgatvrqvuo.supabase.co/storage/v1/object/public/teaser-assets/landing-next/hero-dallas.webp', width: 1920, height: 1088 }],
      type: 'website',
    },
    twitter: {
      card: 'summary_large_image',
      title: `πroka, ${name}. Know who is ready.`,
      images: ['https://vgnqwdpsoosgatvrqvuo.supabase.co/storage/v1/object/public/teaser-assets/landing-next/hero-dallas.webp'],
    },
  };
}

export default function LandingNextPage({
  searchParams,
}: {
  searchParams: { city?: string };
}) {
  const { city, detected } = resolveCity(searchParams);
  return (
    <LandingClient
      initialCitySlug={city ? city.slug : null}
      detectedLabel={detected ? 'Set from your connection, approximately.' : null}
    />
  );
}

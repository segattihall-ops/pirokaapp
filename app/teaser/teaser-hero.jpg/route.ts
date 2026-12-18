import { TEASER_HERO_SRC } from '@/lib/assets/teaser-hero';

/**
 * Serves the teaser email hero JPEG from the app's own domain at
 * /teaser/teaser-hero.jpg. The bytes live in lib/assets/teaser-hero.ts as a
 * data URI (the GitHub connector cannot push binary files); this route
 * decodes them once and serves them as image/jpeg. The image moved off the
 * Supabase storage hostname after SpamAssassin's URI_NOVOWEL rule deducted
 * 0.5 for that hostname in the mail-tester run of Dec 17, 2026.
 */
const BYTES = Buffer.from(
  TEASER_HERO_SRC.slice(TEASER_HERO_SRC.indexOf(',') + 1),
  'base64',
);

export function GET() {
  return new Response(new Uint8Array(BYTES), {
    headers: {
      'Content-Type': 'image/jpeg',
      'Content-Length': String(BYTES.length),
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
}

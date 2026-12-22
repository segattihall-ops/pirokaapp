import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./i18n/request.ts');

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // three.js and maplibre ship ESM that Next should compile rather than externalize.
  transpilePackages: ['three'],
  images: {
    remotePatterns: [{ protocol: 'https', hostname: '**.supabase.co' }],
  },
  // Short legal paths people type and share; the documents live under /help.
  async redirects() {
    return [
      { source: '/terms', destination: '/help/terms', permanent: true },
      { source: '/privacy', destination: '/help/privacy', permanent: true },
      { source: '/ambassador-terms', destination: '/help/ambassador-terms', permanent: true },
      { source: '/guidelines', destination: '/help/guidelines', permanent: true },
      { source: '/2257', destination: '/help/2257', permanent: true },
    ];
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'geolocation=(self), camera=(self), microphone=(self)' },
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);

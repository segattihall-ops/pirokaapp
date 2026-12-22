import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getMessages } from 'next-intl/server';
import './globals.css';
import { Providers } from '@/components/providers';
import { AgeNotice } from '@/components/legal/age-notice';
import { appUrl } from '@/lib/app-url';

export const metadata: Metadata = {
  title: { default: 'πroka — Know who’s ready.', template: '%s · πroka' },
  description: 'An intent-first live map for queer adults. Know who’s ready.',
  applicationName: 'πroka',
  metadataBase: new URL(appUrl()),
  openGraph: {
    type: 'website',
    siteName: 'πroka',
    title: 'πroka — Know who’s ready.',
    description: 'An intent-first live map for queer adults. Know who’s ready.',
    images: [
      {
        url: 'https://vgnqwdpsoosgatvrqvuo.supabase.co/storage/v1/object/public/teaser-assets/piroka-official-logo.jpg',
        width: 1536,
        height: 512,
        alt: 'πroka — Know who’s ready.',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'πroka — Know who’s ready.',
    description: 'An intent-first live map for queer adults. Know who’s ready.',
    images: [
      'https://vgnqwdpsoosgatvrqvuo.supabase.co/storage/v1/object/public/teaser-assets/piroka-official-logo.jpg',
    ],
  },
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/icon', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/apple-icon', sizes: '180x180', type: 'image/png' }],
  },
  appleWebApp: { capable: true, statusBarStyle: 'black-translucent', title: 'πroka' },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: '#07110D',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  const messages = await getMessages();
  const ageAcknowledged = cookies().get('piroka_age_ack')?.value === '1';
  return (
    <html lang={locale} className="dark">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* Geist is not in next/font/google on Next 14, so it loads from Google Fonts here.
            This is the root layout, so the per-page font lint rule does not apply. */}
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <NextIntlClientProvider locale={locale} messages={messages}>
          <Providers>{children}</Providers>
          <AgeNotice initiallyAcknowledged={ageAcknowledged} />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}

'use client';

import dynamic from 'next/dynamic';

const LiveMapScreen = dynamic(() => import('./live-map-screen').then((m) => m.LiveMapScreen), {
  ssr: false,
  loading: () => (
    <div className="flex h-dvh items-center justify-center bg-ink-950 text-[13px] text-fg-3">
      Loading map…
    </div>
  ),
});

export function LiveMapLoader({ userId }: { userId: string }) {
  return <LiveMapScreen userId={userId} />;
}

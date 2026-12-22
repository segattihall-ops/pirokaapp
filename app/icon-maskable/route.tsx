import { ImageResponse } from 'next/og';
import { PIROKA_ICON_SRC } from '@/components/brand/piroka-icon';

// Generated 512px maskable PNG used by the PWA manifest: the official logo
// tile rendered at 78 percent of the canvas on the brand background so the
// whole tile stays inside the maskable safe zone. A route because binary
// icon files cannot be pushed through the GitHub connector.
export function GET() {
  return new ImageResponse(
    (
      <div
        style={{
          display: 'flex',
          width: '100%',
          height: '100%',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#07110D',
        }}
      >
        <img src={PIROKA_ICON_SRC} width={400} height={400} alt="" />
      </div>
    ),
    { width: 512, height: 512 },
  );
}

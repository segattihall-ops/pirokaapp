import { ImageResponse } from 'next/og';
import { PIROKA_ICON_SRC } from '@/components/brand/piroka-icon';

// Generated 192px PNG used by the PWA manifest: the official logo tile,
// same source as app/icon.tsx. A route because binary icon files cannot be
// pushed through the GitHub connector.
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
        }}
      >
        <img src={PIROKA_ICON_SRC} width={192} height={192} alt="" />
      </div>
    ),
    { width: 192, height: 192 },
  );
}

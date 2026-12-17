import { ImageResponse } from 'next/og';
import { PI_GLOSSY_SRC } from '@/components/map/pi-glossy';

// Generated 192px PNG used by the PWA manifest: the owner's glossy pi mark,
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
        <img src={PI_GLOSSY_SRC} width={192} height={160} alt="" />
      </div>
    ),
    { width: 192, height: 192 },
  );
}

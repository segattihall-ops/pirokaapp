import { ImageResponse } from 'next/og';
import { PI_GLOSSY_SRC } from '@/components/map/pi-glossy';

// Generated 512px maskable PNG used by the PWA manifest: the owner's glossy
// pi mark rendered at 78 percent of the canvas so the whole mark stays
// inside the maskable safe zone. A route because binary icon files cannot
// be pushed through the GitHub connector.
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
        <img src={PI_GLOSSY_SRC} width={400} height={332} alt="" />
      </div>
    ),
    { width: 512, height: 512 },
  );
}

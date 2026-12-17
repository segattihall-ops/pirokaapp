import { ImageResponse } from 'next/og';
import { PI_GLOSSY_SRC } from '@/components/map/pi-glossy';

// Generated Apple touch icon: the owner's glossy pi mark, same source as
// app/icon.tsx. Code-generated because binary icon files cannot be pushed
// through the GitHub connector.
export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

export default function AppleIcon() {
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
        <img src={PI_GLOSSY_SRC} width={180} height={150} alt="" />
      </div>
    ),
    { ...size },
  );
}

import { ImageResponse } from 'next/og';
import { PI_GLOSSY_SRC } from '@/components/map/pi-glossy';

// Generated PNG favicon: the owner's glossy pi mark (padded master in
// components/map/pi-glossy). A code-generated icon because the GitHub
// connector cannot push binary icon files.
export const size = { width: 512, height: 512 };
export const contentType = 'image/png';

export default function Icon() {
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
        <img src={PI_GLOSSY_SRC} width={512} height={426} alt="" />
      </div>
    ),
    { ...size },
  );
}

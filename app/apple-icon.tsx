import { ImageResponse } from 'next/og';
import { PIROKA_ICON_SRC } from '@/components/brand/piroka-icon';

// Generated Apple touch icon: the official logo tile, same source as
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
        <img src={PIROKA_ICON_SRC} width={180} height={180} alt="" />
      </div>
    ),
    { ...size },
  );
}

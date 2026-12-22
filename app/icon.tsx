import { ImageResponse } from 'next/og';
import { PIROKA_ICON_SRC } from '@/components/brand/piroka-icon';

// Generated PNG favicon: the official logo tile (components/brand/piroka-icon,
// cropped from the owner's official logo master). A code-generated icon
// because the GitHub connector cannot push binary icon files.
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
        <img src={PIROKA_ICON_SRC} width={512} height={512} alt="" />
      </div>
    ),
    { ...size },
  );
}

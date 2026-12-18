'use client';

import {
  PHOTO_CERTIFICATION_HEADING,
  PHOTO_CERTIFICATION_INTRO,
  PHOTO_CERTIFICATION_POINTS,
} from '@/lib/upload/certification';

/**
 * The certification gate shared by every profile photo upload: one checkbox
 * covering the three certification points. The parent keeps the upload action
 * disabled until `checked` is true.
 *
 * When the parent passes `explicit` / `onExplicitChange`, the step also carries
 * the visibility rule's explicit (18+) toggle (062): explicit photos are only
 * ever shown in full to registered, age-verified members, and are never the
 * public photo the map displays.
 */
export function PhotoCertify({
  checked,
  onChange,
  explicit,
  onExplicitChange,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  explicit?: boolean;
  onExplicitChange?: (next: boolean) => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-[18px] font-semibold tracking-[-0.01em]">{PHOTO_CERTIFICATION_HEADING}</h3>
      <div className="glass rounded-card px-4 py-3.5">
        <label className="flex cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            checked={checked}
            onChange={(e) => onChange(e.target.checked)}
            className="mt-0.5 h-5 w-5 shrink-0 accent-[#01fb9d]"
            aria-label={PHOTO_CERTIFICATION_INTRO}
          />
          <span className="flex flex-col gap-2">
            <span className="text-[14px] font-medium text-fg">{PHOTO_CERTIFICATION_INTRO}</span>
            <span className="flex flex-col gap-1.5">
              {PHOTO_CERTIFICATION_POINTS.map((point) => (
                <span key={point} className="flex gap-2 text-[13px] leading-snug text-fg-2">
                  <span aria-hidden className="text-green">
                    •
                  </span>
                  <span>{point}</span>
                </span>
              ))}
            </span>
          </span>
        </label>
      </div>
      {onExplicitChange && (
        <div className="glass rounded-card px-4 py-3.5">
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={Boolean(explicit)}
              onChange={(e) => onExplicitChange(e.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0 accent-[#01fb9d]"
              aria-label="This photo is explicit (18+)"
            />
            <span className="flex flex-col gap-1">
              <span className="text-[14px] font-medium text-fg">This photo is explicit (18+)</span>
              <span className="text-[13px] leading-snug text-fg-2">
                Explicit photos are shown in full only to members who registered and verified
                their age. Everyone else sees them blurred, and the map always shows your public
                photo instead.
              </span>
            </span>
          </label>
        </div>
      )}
    </div>
  );
}

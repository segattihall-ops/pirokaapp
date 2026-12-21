/**
 * The map screen's icon family (round 3 icon pass): one 24px grid, one stroke weight (1.8),
 * round caps and joins, currentColor everywhere. Every glyph on the map — header, segmented
 * control, city pill, zoom stack, sheets — comes from this set, so the chrome reads as one
 * designed system instead of a mix of text glyphs and one-off inline SVGs. Filled brand marks
 * (the Ready now bolt on its green disc, the π) stay filled on purpose: they are accents, not
 * line icons.
 */
import { MAP_ICON_PATHS, NAV_ICON_PATHS } from '@/lib/design/icon-paths';

function Icon({
  d,
  size = 20,
  strokeWidth = 1.8,
}: {
  d: string | string[];
  size?: number;
  strokeWidth?: number;
}) {
  const paths = Array.isArray(d) ? d : [d];
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths.map((p) => (
        <path key={p} d={p} />
      ))}
    </svg>
  );
}

/** Tune / filters: two horizontal tracks with offset knobs. */
export const SlidersIcon = ({ size }: { size?: number }) => (
  <Icon
    size={size}
    d={[
      'M3 8h9',
      'M18 8h3',
      'M3 16h3',
      'M12 16h9',
      'M15 5.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4z',
      'M9 13.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4z',
    ]}
  />
);

export const PinIcon = ({ size }: { size?: number }) => <Icon size={size} d={NAV_ICON_PATHS.map} />;

export const PeopleIcon = ({ size }: { size?: number }) => <Icon size={size} d={MAP_ICON_PATHS.group} />;

export const BoltIcon = ({ size }: { size?: number }) => (
  <Icon size={size} d="M13 2.5 4.8 13.2h5.7L9.6 21.5l8.6-11.2h-5.9l.7-7.8z" />
);

export const ChevronDownIcon = ({ size }: { size?: number }) => <Icon size={size} d="M6 9l6 6 6-6" />;

export const ChevronUpIcon = ({ size }: { size?: number }) => <Icon size={size} d="M6 15l6-6 6 6" />;

export const PlusIcon = ({ size }: { size?: number }) => <Icon size={size} d={['M12 5v14', 'M5 12h14']} />;

/** Trash can, the photo delete affordance on the Edit Profile photo block. */
export const TrashIcon = ({ size }: { size?: number }) => (
  <Icon
    size={size}
    d={['M4 7h16', 'M9 7V5a1 1 0 0 1 1-1h4a1 1 1 0 0 1 1 1v2', 'M6 7l1 12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-12', 'M10 11v6', 'M14 11v6']}
  />
);

/** Two chasing arrows, the swap affordance between main and profile photos. */
export const SwapIcon = ({ size }: { size?: number }) => (
  <Icon size={size} d={['M17 2l3 3-3 3', 'M3 11v-1a4 4 0 0 1 4-4h13', 'M7 22l-3-3 3-3', 'M21 13v1a4 4 0 0 1-4 4H4']} />
);

/** Globe, the home location row on the Edit Profile info card. */
export const GlobeIcon = ({ size }: { size?: number }) => (
  <Icon
    size={size}
    d={['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z', 'M2 12h20', 'M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z']}
  />
);

export const MinusIcon = ({ size }: { size?: number }) => <Icon size={size} d="M5 12h14" />;

/** Locate: crosshair ring with ticks, the map's recenter control. */
export const TargetIcon = ({ size }: { size?: number }) => (
  <Icon
    size={size}
    d={[
      'M12 19a7 7 0 1 0 0-14 7 7 0 0 0 0 14z',
      'M12 2v3',
      'M12 19v3',
      'M2 12h3',
      'M19 12h3',
      'M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
    ]}
  />
);

export const CloseIcon = ({ size }: { size?: number }) => (
  <Icon size={size} d={['M6 6l12 12', 'M18 6L6 18']} />
);

export const FlameIcon = ({ size }: { size?: number }) => <Icon size={size} d={MAP_ICON_PATHS.flame} />;

export const LockIcon = ({ size }: { size?: number }) => (
  <Icon size={size} d={['M8 11V7a4 4 0 0 1 8 0v4', 'M6 11h12v10H6z', 'M12 15.5v1.5']} />
);

export const ShieldIcon = ({ size }: { size?: number }) => (
  <Icon size={size} d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5z" />
);

export const ChatIcon = ({ size }: { size?: number }) => <Icon size={size} d={NAV_ICON_PATHS.chats} />;

export const PersonIcon = ({ size }: { size?: number }) => <Icon size={size} d={NAV_ICON_PATHS.me} />;

/** Compass: the Discovery segmented control's mark (added for the Discovery recreation). */
export const CompassIcon = ({ size }: { size?: number }) => (
  <Icon
    size={size}
    d={['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M15.5 8.5l-2.2 4.8-4.8 2.2 2.2-4.8z']}
  />
);

/** Heart: the Discovery like action (added for the Discovery recreation). */
export const HeartIcon = ({ size }: { size?: number }) => (
  <Icon
    size={size}
    d="M12 20.3C6.9 16.4 3.6 13.2 3.6 9.7 3.6 7 5.5 5.1 8 5.1c1.6 0 3.1.8 4 2.2.9-1.4 2.4-2.2 4-2.2 2.5 0 4.4 1.9 4.4 4.6 0 3.5-3.3 6.7-8.4 10.6z"
  />
);

/** Check: the selected intent chip's mark (added for the Discovery recreation). */
export const CheckIcon = ({ size }: { size?: number }) => <Icon size={size} d="M5 12.5l4.5 4.5L19 7.5" />;

/** Shield with a check: the verified / age-verified mark used across ME, the editor and lists
    (added for the all-screens recreation, replacing the one-off 2.4-stroke copies). */
export const ShieldCheckIcon = ({ size }: { size?: number }) => (
  <Icon
    size={size}
    d={['M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5z', 'M8.8 11.8l2.3 2.3 4.2-4.6']}
  />
);

export const ChevronRightIcon = ({ size }: { size?: number }) => <Icon size={size} d="M9 6l6 6-6 6" />;

export const ChevronLeftIcon = ({ size }: { size?: number }) => <Icon size={size} d="M15 6l-6 6 6 6" />;

/** Crown: the paid plan / founding-offer mark (was hand-drawn at stroke 2 in the plan and Referrals screens). */
export const CrownIcon = ({ size }: { size?: number }) => (
  <Icon size={size} d={['M2.5 18h19', 'M3 18l-1-9 5.5 4L12 5l4.5 8L22 9l-1 9H3z']} />
);

/** Copy: two overlapping sheets, for the referral code card. */
export const CopyIcon = ({ size }: { size?: number }) => (
  <Icon
    size={size}
    d={['M10 9h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2z', 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1']}
  />
);

/** Share: the iOS-style share arrow out of a tray, for the referral share CTA. */
export const ShareIcon = ({ size }: { size?: number }) => (
  <Icon size={size} d={['M12 15V3', 'M7 8l5-5 5 5', 'M5 13v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7']} />
);

/** Image: the chat composer's photo button (was a one-off stroke-2 inline SVG). */
export const ImageIcon = ({ size }: { size?: number }) => (
  <Icon
    size={size}
    d={['M3 5h18v14H3z', 'M8.5 11.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z', 'M3 17l5.5-5.5 3 3L17 9l4 4']}
  />
);

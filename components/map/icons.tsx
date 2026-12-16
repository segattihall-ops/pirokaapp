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

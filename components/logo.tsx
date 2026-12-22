import Link from 'next/link';

/**
 * Logo tile: gradient square, hairline border, white π, 7px green dot top-right with glow.
 * Spec: design_handoff/README.md → Design tokens → Logo.
 */
export function LogoTile({ size = 40, className = '' }: { size?: number; className?: string }) {
  return (
    <span
      aria-hidden
      className={`relative inline-flex shrink-0 items-center justify-center rounded-logo border border-[rgba(255,255,255,0.16)] bg-logo font-semibold text-white ${className}`}
      style={{ width: size, height: size, fontSize: size * 0.5 }}
    >
      π
      <span
        className="absolute rounded-full bg-green"
        style={{ width: 7, height: 7, top: 6, right: 6, boxShadow: '0 0 8px #00E5A0' }}
      />
    </span>
  );
}

/**
 * Chrome wordmark: the π in neon emerald with a soft glow, "roka" in a white chrome gradient.
 * This is the brand lockup the owner mockups use in the map header, login and empty states.
 */
export function Wordmark({ className = '', size = 17 }: { className?: string; size?: number }) {
  return (
    <span
      className={`font-semibold tracking-[-0.02em] ${className}`}
      style={{ fontSize: size, lineHeight: 1 }}
      aria-label="πroka"
    >
      <span aria-hidden style={{ color: '#00D68F', textShadow: '0 0 14px rgba(0,229,160,0.75)' }}>
        π
      </span>
      <span
        aria-hidden
        style={{
          background: 'linear-gradient(180deg,#ffffff 0%,#ececec 42%,#8f8f8f 76%,#d9d9d9 100%)',
          WebkitBackgroundClip: 'text',
          backgroundClip: 'text',
          color: 'transparent',
        }}
      >
        roka
      </span>
    </span>
  );
}

export function LogoLockup({ href = '/', tagline = false }: { href?: string; tagline?: boolean }) {
  return (
    <Link href={href} className="inline-flex items-center gap-3 rounded-logo">
      <LogoTile />
      <span className="flex flex-col leading-none">
        <Wordmark />
        {tagline && <span className="mt-1 text-[12px] text-fg-3">Know who’s ready.</span>}
      </span>
    </Link>
  );
}

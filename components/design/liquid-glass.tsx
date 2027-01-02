import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from 'react';

/**
 * Shared neon-liquid-glass surface primitives for the existing Next.js application.
 * The native Expo client will share visual tokens, not DOM components.
 * No business logic, auth state, geolocation, or privacy rule belongs here.
 */
type SurfaceTone = 'quiet' | 'chrome' | 'hero' | 'opaque';
type SurfaceProps = HTMLAttributes<HTMLDivElement> & {
  tone?: SurfaceTone;
  children: ReactNode;
};
const surfaceClasses: Record<SurfaceTone, string> = {
  quiet: 'glass',
  chrome: 'glass-liquid',
  hero: 'glass-hero',
  opaque: 'glass-solid',
};
export function LiquidGlassSurface({
  tone = 'quiet',
  className = '',
  children,
  ...props
}: SurfaceProps) {
  return (
    <div className={`${surfaceClasses[tone]} rounded-card ${className}`.trim()} {...props}>
      {children}
    </div>
  );
}

type GlassButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  emphasis?: 'primary' | 'secondary' | 'ghost';
};
const buttonClasses = {
  primary: 'btn-primary btn-primary-glow text-ink-950 font-semibold',
  secondary: 'btn-secondary',
  ghost: 'btn-ghost',
};
export function LiquidGlassButton({
  emphasis = 'secondary',
  className = '',
  type = 'button',
  children,
  ...props
}: GlassButtonProps) {
  return (
    <button
      type={type}
      className={`tap inline-flex items-center justify-center rounded-btn px-4.5 py-3 transition-transform active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 ${buttonClasses[emphasis]} ${className}`.trim()}
      {...props}
    >
      {children}
    </button>
  );
}

export function LiquidGlassPill({
  className = '',
  children,
  ...props
}: HTMLAttributes<HTMLSpanElement>) {
  return (
    <span className={`pill-glass ${className}`.trim()} {...props}>
      {children}
    </span>
  );
}

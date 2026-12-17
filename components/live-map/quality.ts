/**
 * The four adaptive quality profiles from the immersive architecture, ported
 * from the Framer build (piroka-finish/immersive/src/framer/piroka-tokens.ts).
 * They cap pixel ratio, pitch and animation cost per device class; LITE drops
 * the 3D buildings and the radar, and reduced motion forces LITE behaviour.
 */
export type QualityProfile = 'ULTRA' | 'HIGH' | 'STANDARD' | 'LITE';

export interface QualitySettings {
  pitch: number;
  buildings3d: boolean;
  maxPixelRatio: number;
  animations: boolean;
  radar: boolean;
}

export const QUALITY: Record<QualityProfile, QualitySettings> = {
  ULTRA: { pitch: 60, buildings3d: true, maxPixelRatio: 2, animations: true, radar: true },
  HIGH: { pitch: 55, buildings3d: true, maxPixelRatio: 1.5, animations: true, radar: true },
  STANDARD: { pitch: 45, buildings3d: true, maxPixelRatio: 1.25, animations: false, radar: true },
  LITE: { pitch: 0, buildings3d: false, maxPixelRatio: 1, animations: false, radar: false },
};

export function detectQuality(): QualitySettings {
  if (typeof window === 'undefined') return QUALITY.STANDARD;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) return QUALITY.LITE;
  const nav = window.navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean; effectiveType?: string };
  };
  const cores = nav.hardwareConcurrency ?? 4;
  const memory = nav.deviceMemory ?? 4;
  const saveData = nav.connection?.saveData === true;
  const slowNet = (nav.connection?.effectiveType ?? '4g').includes('2g');
  if (saveData || slowNet || cores <= 2 || memory <= 2) return QUALITY.LITE;
  if (cores >= 8 && memory >= 4) return QUALITY.ULTRA;
  if (cores >= 4) return QUALITY.HIGH;
  return QUALITY.STANDARD;
}

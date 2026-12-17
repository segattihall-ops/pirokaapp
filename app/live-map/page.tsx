import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth/server';
import { GATE_PATH } from '@/lib/auth/types';
import { LiveMapLoader } from '@/components/live-map/live-map-loader';

export const metadata: Metadata = { title: 'Live map' };
export const dynamic = 'force-dynamic';

/**
 * The immersive live map. Entry respects the app's own gate: a signed-in
 * visitor whose consent is on record (or who has completed the 18+ check)
 * sees the map; anyone else is sent into the normal entry flow at the gate
 * path, exactly like the protected app routes. No second consent system.
 */
export default async function LiveMapPage() {
  const session = await getSession();
  if (!session) redirect(GATE_PATH);
  if (!session.ageVerified && !session.consentAt) redirect(GATE_PATH);
  return <LiveMapLoader userId={session.userId} />;
}

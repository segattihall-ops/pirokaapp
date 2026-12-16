import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth/server';
import { DiscoveryClient } from '@/components/discovery/discovery-client';

export const metadata: Metadata = { title: 'Discovery' };
export const dynamic = 'force-dynamic';

/** Discovery — photo-first surface (owner mockup 2). No nav item yet; the route just exists. */
export default async function DiscoveryPage() {
  const session = await getSession();
  if (!session) redirect('/');
  return <DiscoveryClient />;
}

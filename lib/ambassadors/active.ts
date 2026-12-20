import 'server-only';
import { supabaseAdmin } from '@/lib/db/client';
import { activeAmbassadorIds } from './flags';

/**
 * Server derivation of the ambassador tag flag: reads the ambassadors table for the
 * given members and returns the set whose row is 'active'. Every public surface
 * (profile sheet, Nearby cards, the open city chat) takes the flag from here through
 * its payload, so the tag can never be a client guess. A lookup failure yields an
 * empty set: the tag quietly stays off rather than erroring a whole surface.
 */
export async function activeAmbassadorSet(ids: string[]): Promise<Set<string>> {
  const unique = [...new Set(ids)].filter(Boolean);
  if (!supabaseAdmin || unique.length === 0) return new Set();
  const { data, error } = await supabaseAdmin
    .from('ambassadors')
    .select('user_id, status')
    .in('user_id', unique);
  if (error) {
    console.error('activeAmbassadorSet lookup failed', error.code, error.message);
    return new Set();
  }
  return activeAmbassadorIds(data ?? []);
}

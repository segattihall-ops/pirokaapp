import 'server-only';
import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/server';
import { supabaseAdmin } from '@/lib/db/client';
import { ensureUserRow } from '@/lib/db/users';
import type { Session } from '@/lib/auth/types';

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID_RE.test(v);

/**
 * Session + database, or the matching error response. Keeps every route's preamble identical.
 *
 * Also ensures the caller's public.users row exists. A bare account (signed in, but
 * no row: created before the row existed, or its provider's ensure failed) otherwise
 * gets a 500 from the first FK-bearing write it touches — group create/join, album
 * grants, favourites, saved filters, referral codes and dozens more all read their
 * session from here, so the guarantee belongs in this layer, not in each route.
 * ensureUserRow is idempotent (upsert, ignoreDuplicates) and a no-op in demo mode.
 */
export async function requireUser(): Promise<{ session: Session; error?: undefined } | { session?: undefined; error: NextResponse }> {
  const session = await getSession();
  if (!session?.userId) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  if (!supabaseAdmin) return { error: NextResponse.json({ error: 'Database not configured' }, { status: 503 }) };
  await ensureUserRow(session);
  return { session };
}

/**
 * The groups register refusal (access matrix items 31, 42a, approved Dec 17, 2026):
 * only registered or paid members may post in, create or join a group. Anonymous
 * sessions get this exact message; the middleware answers with it too, so the
 * refusal reads the same whichever layer stops the call.
 */
export const GROUPS_REGISTER_ERROR = 'Create a free account to post in groups';

export function anonymousGroupRefusal(session: Session): NextResponse | null {
  return session.provider === 'anonymous'
    ? NextResponse.json({ error: GROUPS_REGISTER_ERROR }, { status: 403 })
    : null;
}

/**
 * The chat photos refusal (owner order, Dec 20, 2026): one to one chat text
 * messaging is open to consented anonymous sessions, but chat photos are not,
 * because the anonymous tier has no photos anywhere. The chat photo route
 * refuses anonymous uploads and signed reads with this message, the send
 * route refuses the photo kind with it, and the middleware answers with the
 * same words, so the refusal reads the same whichever layer stops the call.
 */
export const CHAT_PHOTOS_REGISTER_ERROR = 'Create a free account to use photos in chat';

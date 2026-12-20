import 'server-only';
import { supabaseAdmin } from '@/lib/db/client';
import { photoUrl } from '@/lib/upload/storage';
import {
  mainPhotoOf,
  pinPhotoKey,
  viewerCanSeeExplicit,
  viewerSeesPhotos,
  type PhotoFacts,
} from '@/lib/profile/photo-access';
import type { Session } from '@/lib/auth/types';

export type ConversationRow = { id: string; a_id: string; b_id: string; mutual: boolean };

export async function getConversationForUser(
  conversationId: string,
  userId: string,
): Promise<ConversationRow | null> {
  if (!supabaseAdmin) return null;
  const { data } = await supabaseAdmin
    .from('conversations')
    .select('id, a_id, b_id, mutual')
    .eq('id', conversationId)
    .maybeSingle();
  if (!data) return null;
  return data.a_id === userId || data.b_id === userId ? (data as ConversationRow) : null;
}

export const peerOf = (c: ConversationRow, userId: string) => (c.a_id === userId ? c.b_id : c.a_id);

/**
 * Peer card for a chat header: handle plus photo under the visibility rule (062).
 * A non-explicit main photo still reveals on mutual; an explicit main photo reveals
 * only to a registered age-verified viewer; everything else follows the pin rule
 * (public photo's original, or the main photo's blur derivative).
 */
export async function getPeerCard(
  userId: string,
  mutual: boolean,
  viewer?: Session | null,
): Promise<{ handle: string | null; photo: string | null }> {
  if (!supabaseAdmin) return { handle: null, photo: null };
  const [{ data: u }, { data: photos }] = await Promise.all([
    supabaseAdmin.from('users').select('handle').eq('id', userId).maybeSingle(),
    supabaseAdmin
      .from('photos')
      .select('slot, storage_key, blur_key, is_explicit, is_public, mod_status')
      .eq('user_id', userId),
  ]);
  const list = (photos ?? []) as PhotoFacts[];
  const main = mainPhotoOf(list);
  let key: string | null;
  // Anonymous viewers receive no photos at all (three-tier ruling, Dec 17, 2026);
  // an unknown viewer fails closed the same way.
  if (!viewerSeesPhotos(viewer ?? null)) {
    key = null;
  } else if (main?.is_explicit) {
    key = viewer && viewerCanSeeExplicit(viewer, userId) ? main.storage_key : pinPhotoKey(list, viewer ?? null);
  } else if (main && mutual) {
    key = main.storage_key;
  } else {
    key = pinPhotoKey(list, viewer ?? null);
  }
  return { handle: u?.handle ?? null, photo: key ? await photoUrl(key) : null };
}

export async function getHandle(userId: string): Promise<string | null> {
  if (!supabaseAdmin) return null;
  const { data } = await supabaseAdmin.from('users').select('handle').eq('id', userId).maybeSingle();
  return data?.handle ?? null;
}

/** True when either user has blocked the other. */
export async function isBlocked(a: string, b: string): Promise<boolean> {
  if (!supabaseAdmin) return false;
  const { data } = await supabaseAdmin
    .from('blocks')
    .select('blocker_id')
    .or(`and(blocker_id.eq.${a},blocked_id.eq.${b}),and(blocker_id.eq.${b},blocked_id.eq.${a})`)
    .limit(1);
  return Boolean(data?.length);
}

/** Ids this user has blocked or been blocked by. */
export async function blockedIdsFor(userId: string): Promise<Set<string>> {
  const out = new Set<string>();
  if (!supabaseAdmin) return out;
  const { data } = await supabaseAdmin
    .from('blocks')
    .select('blocker_id, blocked_id')
    .or(`blocker_id.eq.${userId},blocked_id.eq.${userId}`);
  for (const b of data ?? []) out.add(b.blocker_id === userId ? b.blocked_id : b.blocker_id);
  return out;
}

/** True if there is a 1:1 conversation between the two users. */
export async function haveConversation(a: string, b: string): Promise<boolean> {
  if (!supabaseAdmin) return false;
  const { data } = await supabaseAdmin
    .from('conversations')
    .select('id')
    .or(`and(a_id.eq.${a},b_id.eq.${b}),and(a_id.eq.${b},b_id.eq.${a})`)
    .limit(1);
  return Boolean(data?.length);
}

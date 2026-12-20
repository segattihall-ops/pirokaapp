import 'server-only';
import { supabaseAdmin } from '@/lib/db/client';
import { photoUrls } from '@/lib/upload/storage';
import { pinPhotoKey, viewerSeesPhotos, type PhotoFacts } from '@/lib/profile/photo-access';
import { activeAmbassadorIds } from '@/lib/ambassadors/flags';
import { getSession } from '@/lib/auth/server';
import type { Session } from '@/lib/auth/types';

export type UserCard = {
  id: string;
  handle: string | null;
  photo: string | null;
  verified: boolean;
  /** Active ambassador honour (Dec 20, 2026): true only when the member's ambassadors
   *  row is 'active'. Derived here from the table, never guessed by a client. */
  isAmbassador: boolean;
  intent: string | null;
  intentEndsAt: string | null;
};

/** Small public cards for lists: favourites, requests, notifications. Photo follows the
 *  visibility rule (062): the designated public photo, or the main photo's blur derivative.
 *  An anonymous viewer receives no photo at all (three-tier ruling, Dec 17, 2026): pass the
 *  viewer when the caller has it; when omitted, the current session is resolved here so no
 *  call site can leak a photo to an anonymous session by forgetting the argument. */
export async function userCards(ids: string[], viewer?: Session | null): Promise<Map<string, UserCard>> {
  const out = new Map<string, UserCard>();
  const unique = [...new Set(ids)].filter(Boolean);
  if (!supabaseAdmin || unique.length === 0) return out;
  const effectiveViewer = viewer === undefined ? await getSession() : viewer;
  const seesPhotos = viewerSeesPhotos(effectiveViewer);

  const now = new Date().toISOString();
  const [{ data: users }, { data: photos }, { data: statuses }, { data: ambassadorRows }] = await Promise.all([
    supabaseAdmin.from('users').select('id, handle, age_verified, deleted_at').in('id', unique),
    supabaseAdmin
      .from('photos')
      .select('user_id, slot, storage_key, blur_key, is_explicit, is_public, mod_status')
      .in('user_id', unique),
    supabaseAdmin
      .from('statuses')
      .select('user_id, intent, ends_at')
      .in('user_id', unique)
      .gt('ends_at', now),
    supabaseAdmin.from('ambassadors').select('user_id, status').in('user_id', unique),
  ]);
  const ambassadorActive = activeAmbassadorIds(ambassadorRows ?? []);
  const photosOf = new Map<string, PhotoFacts[]>();
  for (const p of photos ?? []) {
    const list = photosOf.get(p.user_id) ?? [];
    list.push(p as PhotoFacts);
    photosOf.set(p.user_id, list);
  }
  const pinKeyOf = new Map<string, string>();
  if (seesPhotos) {
    for (const id of unique) {
      const key = pinPhotoKey(photosOf.get(id) ?? [], effectiveViewer);
      if (key) pinKeyOf.set(id, key);
    }
  }
  const statusOf = new Map((statuses ?? []).map((s) => [s.user_id, s]));
  const urlOf = await photoUrls([...pinKeyOf.values()]);
  for (const u of users ?? []) {
    if (u.deleted_at) continue;
    const pinKey = pinKeyOf.get(u.id);
    const s = statusOf.get(u.id);
    out.set(u.id, {
      id: u.id,
      handle: u.handle ?? null,
      photo: pinKey ? (urlOf.get(pinKey) ?? null) : null,
      verified: Boolean(u.age_verified),
      isAmbassador: ambassadorActive.has(u.id),
      intent: s?.intent ?? null,
      intentEndsAt: s?.ends_at ?? null,
    });
  }
  return out;
}

export const displayName = (handle: string | null | undefined) => (handle ? `@${handle}` : 'Someone');

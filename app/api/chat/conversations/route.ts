import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/server';
import { supabaseAdmin } from '@/lib/db/client';
import { blockedIdsFor } from '@/lib/chat/server';
import { photoUrls } from '@/lib/upload/storage';
import {
  mainPhotoOf,
  pinPhotoKey,
  viewerCanSeeExplicit,
  viewerSeesPhotos,
  type PhotoFacts,
} from '@/lib/profile/photo-access';

export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await getSession();
  if (!session?.userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!supabaseAdmin) return NextResponse.json({ configured: false, conversations: [] });

  const me = session.userId;
  const [{ data: convs, error }, blocked] = await Promise.all([
    supabaseAdmin
      .from('conversations')
      .select(
        'id, a_id, b_id, mutual, a:users!conversations_a_id_fkey(id, handle), b:users!conversations_b_id_fkey(id, handle)',
      )
      .or(`a_id.eq.${me},b_id.eq.${me}`),
    blockedIdsFor(me),
  ]);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const visible = (convs ?? []).filter((c) => !blocked.has(c.a_id === me ? c.b_id : c.a_id));
  const ids = visible.map((c) => c.id);
  const peerIds = visible.map((c) => (c.a_id === me ? c.b_id : c.a_id));
  // Peer photo per the visibility rule (062): a non-explicit main photo reveals on
  // mutual; an explicit main photo reveals only to a registered age-verified viewer;
  // otherwise the pin rule (public photo's original, or the main photo's blur). Only the
  // chosen key is ever signed, so an unauthorized viewer never receives an explicit
  // original's signed URL.
  const photosOf = new Map<string, PhotoFacts[]>();
  if (peerIds.length) {
    const { data: photos } = await supabaseAdmin
      .from('photos')
      .select('user_id, slot, storage_key, blur_key, is_explicit, is_public, mod_status')
      .in('user_id', peerIds);
    for (const p of photos ?? []) {
      const list = photosOf.get(p.user_id) ?? [];
      list.push(p as PhotoFacts);
      photosOf.set(p.user_id, list);
    }
  }
  const keyFor = (peerId: string, mutual: boolean): string | null => {
    // Anonymous viewers receive no photos at all (three-tier ruling, Dec 17, 2026).
    if (!viewerSeesPhotos(session)) return null;
    const list = photosOf.get(peerId) ?? [];
    const main = mainPhotoOf(list);
    if (main?.is_explicit) {
      return viewerCanSeeExplicit(session, peerId) ? main.storage_key : pinPhotoKey(list, session);
    }
    if (main && mutual) return main.storage_key;
    return pinPhotoKey(list, session);
  };
  const lastAt = new Map<string, string>();
  if (ids.length) {
    const { data: msgs } = await supabaseAdmin
      .from('dm_messages')
      .select('conversation_id, created_at')
      .in('conversation_id', ids)
      .order('created_at', { ascending: false })
      .limit(500);
    for (const m of msgs ?? [])
      if (!lastAt.has(m.conversation_id)) lastAt.set(m.conversation_id, m.created_at);
  }

  const chosenKeyOf = new Map<string, string | null>();
  for (const c of visible) {
    const peerId = c.a_id === me ? c.b_id : c.a_id;
    chosenKeyOf.set(c.id, keyFor(peerId, c.mutual));
  }
  const urlOf = await photoUrls([...chosenKeyOf.values()]);
  const conversations = visible
    .map((c) => {
      const raw = (c.a_id === me ? c.b : c.a) as unknown;
      const peer = (Array.isArray(raw) ? raw[0] : raw) as { id: string; handle: string | null } | null;
      const peerId = peer?.id ?? (c.a_id === me ? c.b_id : c.a_id);
      const key = chosenKeyOf.get(c.id);
      return {
        id: c.id,
        mutual: c.mutual,
        peer: {
          id: peerId,
          handle: peer?.handle ?? null,
          photo: key ? (urlOf.get(key) ?? null) : null,
        },
        lastAt: lastAt.get(c.id) ?? null,
      };
    })
    .sort((x, y) => (y.lastAt ?? '').localeCompare(x.lastAt ?? ''));

  return NextResponse.json({ configured: true, conversations });
}

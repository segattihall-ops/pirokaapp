import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/db/client';
import { requireAdmin } from '@/lib/admin/guard';
import { photoUrl } from '@/lib/upload/storage';
import { opsAlert } from '@/lib/alerts/server';
import { isPhotoRemoved, photoRestoreBlock, sortPhotoQueue } from '@/lib/photos/moderation';

export const dynamic = 'force-dynamic';

const FILTERS = ['all', 'reported', 'removed'] as const;
type Filter = (typeof FILTERS)[number];

const PHOTO_COLS =
  'id, user_id, slot, storage_key, blur_key, is_explicit, is_public, created_at, mod_status, mod_removed_at, mod_removed_by, mod_reason';

type PhotoRow = {
  id: string;
  user_id: string;
  slot: number;
  storage_key: string;
  blur_key: string;
  is_explicit: boolean;
  is_public: boolean;
  created_at: string;
  mod_status: string;
  mod_removed_at: string | null;
  mod_removed_by: string | null;
  mod_reason: string | null;
};

/**
 * Photo moderation queue (070). Photos are live from upload by design; this is
 * the reactive review surface. Photos of reported or held members pin to the
 * top. Removal deletes the stored objects, so a removed photo cannot be
 * served again on any surface and cannot be restored; the restore action
 * answers that honestly instead of pretending.
 */
export async function GET(request: Request) {
  const g = await requireAdmin();
  if ('response' in g) return g.response;
  if (!supabaseAdmin) return NextResponse.json({ error: 'Database not configured' }, { status: 503 });
  const db = supabaseAdmin;

  const raw = new URL(request.url).searchParams.get('filter');
  const filter: Filter = (FILTERS as readonly string[]).includes(raw ?? '') ? (raw as Filter) : 'all';

  const { data: rows, error } = await db
    .from('photos')
    .select(PHOTO_COLS)
    .order('created_at', { ascending: false })
    .limit(300);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const photos = (rows ?? []) as PhotoRow[];

  const ownerIds = [...new Set(photos.map((p) => p.user_id))];
  const [{ data: owners }, { data: openReports }] = await Promise.all([
    ownerIds.length
      ? db.from('users').select('id, handle, safety_hold_at').in('id', ownerIds)
      : Promise.resolve({ data: [] as { id: string; handle: string | null; safety_hold_at: string | null }[] }),
    db.from('reports').select('target_id, reason').in('status', ['open', 'under_review']).limit(1000),
  ]);
  const ownerOf = new Map((owners ?? []).map((u) => [u.id, u]));
  const reportsOf = new Map<string, { count: number; reasons: string[] }>();
  for (const r of openReports ?? []) {
    if (!r.target_id) continue;
    const cur = reportsOf.get(r.target_id) ?? { count: 0, reasons: [] };
    cur.count += 1;
    if (r.reason && !cur.reasons.includes(r.reason)) cur.reasons.push(r.reason);
    reportsOf.set(r.target_id, cur);
  }

  const queue = sortPhotoQueue(
    photos.map((p) => ({
      ...p,
      userId: p.user_id,
      createdAt: p.created_at,
      removed: isPhotoRemoved(p),
      ownerHeld: Boolean(ownerOf.get(p.user_id)?.safety_hold_at),
      reportCount: reportsOf.get(p.user_id)?.count ?? 0,
    })),
  );
  const visible = queue.filter((p) =>
    filter === 'all'
      ? true
      : filter === 'removed'
        ? p.removed
        : p.reportCount > 0 || p.ownerHeld,
  );

  return NextResponse.json({
    photos: await Promise.all(
      visible.map(async (p) => ({
        id: p.id,
        userId: p.user_id,
        ownerHandle: ownerOf.get(p.user_id)?.handle ?? null,
        ownerHeld: p.ownerHeld,
        reportCount: p.reportCount,
        reportReasons: reportsOf.get(p.user_id)?.reasons ?? [],
        slot: p.slot,
        // Moderators review the photo itself; a removed photo has no file left to show.
        url: p.removed ? null : await photoUrl(p.storage_key),
        isExplicit: Boolean(p.is_explicit),
        isPublic: Boolean(p.is_public),
        createdAt: p.created_at,
        status: p.removed ? 'removed' : 'live',
        removedAt: p.mod_removed_at,
        removedBy: p.mod_removed_by,
        reason: p.mod_reason,
        restoreBlock: photoRestoreBlock(p),
      })),
    ),
  });
}

export async function POST(request: Request) {
  const g = await requireAdmin();
  if ('response' in g) return g.response;
  if (!supabaseAdmin) return NextResponse.json({ error: 'Database not configured' }, { status: 503 });
  const db = supabaseAdmin;

  const body = (await request.json().catch(() => ({}))) as {
    photoId?: string;
    action?: string;
    reason?: string;
  };
  const { photoId, action } = body;
  if (!photoId || (action !== 'remove' && action !== 'restore')) {
    return NextResponse.json({ error: 'photoId and a valid action are required' }, { status: 400 });
  }
  const reason =
    typeof body.reason === 'string' && body.reason.trim() ? body.reason.trim().slice(0, 500) : null;

  const { data: photo } = await db.from('photos').select(PHOTO_COLS).eq('id', photoId).maybeSingle();
  if (!photo) return NextResponse.json({ error: 'Photo not found' }, { status: 404 });
  const row = photo as PhotoRow;

  if (action === 'restore') {
    // Removal deletes the stored objects, so a removed photo can never come
    // back from here. Say so plainly; the member uploads a new photo instead.
    if (!isPhotoRemoved(row)) {
      return NextResponse.json({ error: 'That photo has not been removed.' }, { status: 409 });
    }
    return NextResponse.json(
      {
        error:
          'This photo cannot be restored. Its file was deleted when the photo was removed. The member can upload a new photo in its place.',
        code: 'photo_file_deleted',
      },
      { status: 409 },
    );
  }

  if (isPhotoRemoved(row)) {
    return NextResponse.json({ error: 'That photo has already been removed.' }, { status: 409 });
  }

  // Delete both stored variants first. If storage fails, the row still flips
  // to removed (every read path refuses a removed row), and the audit entry
  // records that the object deletion did not complete.
  const keys = [...new Set([row.storage_key, row.blur_key].filter(Boolean))];
  let objectDeleted = false;
  if (keys.length > 0) {
    const res = await db.storage
      .from('photos')
      .remove(keys)
      .catch(() => null);
    objectDeleted = Boolean(res && !res.error);
    if (!objectDeleted) console.error('photo moderation: storage delete failed for', row.id, res?.error?.message);
  }

  const { error: updErr } = await db
    .from('photos')
    .update({
      mod_status: 'removed',
      mod_removed_at: new Date().toISOString(),
      mod_removed_by: g.session.userId,
      mod_reason: reason,
      is_public: false,
    })
    .eq('id', row.id);
  if (updErr) return NextResponse.json({ error: updErr.message }, { status: 500 });

  await db.from('audit_log').insert({
    actor_id: g.session.userId,
    action: 'photo.removed',
    target: row.id,
    details: { user_id: row.user_id, slot: row.slot, reason, object_deleted: objectDeleted },
  });

  const { data: owner } = await db.from('users').select('handle').eq('id', row.user_id).maybeSingle();
  await opsAlert(
    'ops',
    `Photo removed by moderation · member ${owner?.handle ? `@${owner.handle}` : row.user_id} · slot ${row.slot}${reason ? ` · ${reason}` : ''} · /admin/photos`,
  );

  return NextResponse.json({ ok: true, objectDeleted });
}

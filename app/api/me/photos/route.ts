import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/db/client';
import { requireUser } from '@/lib/api/guard';
import { generateStorageKey } from '@/lib/upload/storage';
import { isPhotoRemoved } from '@/lib/photos/moderation';
import { planReorder } from '@/lib/photos/reorder';

export const dynamic = 'force-dynamic';

/**
 * Set the visibility flags on one of my photos (062): mark or unmark it explicit,
 * or designate it my public photo. A photo can never be both explicit and public;
 * designating a new public photo clears the designation on the previous one.
 */
export async function PATCH(request: Request) {
  const g = await requireUser();
  if (g.error) return g.error;
  const me = g.session.userId;
  const db = supabaseAdmin!;

  const body = (await request.json().catch(() => ({}))) as {
    slot?: unknown;
    isExplicit?: unknown;
    isPublic?: unknown;
  };
  const slot = body.slot;
  if (typeof slot !== 'number' || !Number.isInteger(slot) || slot < 0 || slot > 5) {
    return NextResponse.json({ error: 'slot 0-5 required' }, { status: 400 });
  }
  const wantExplicit = typeof body.isExplicit === 'boolean' ? body.isExplicit : undefined;
  const wantPublic = typeof body.isPublic === 'boolean' ? body.isPublic : undefined;
  if (wantExplicit === undefined && wantPublic === undefined) {
    return NextResponse.json({ error: 'nothing to update' }, { status: 400 });
  }
  // Posting an explicit photo is an ID-verification overlay feature (Dec 30, 2026):
  // it used to be covered implicitly because signup forced the Didit check, and now
  // that signup no longer does, the check lives here at the feature itself.
  if (wantExplicit === true && !g.session.idVerified) {
    return NextResponse.json(
      { error: 'ID verification is required to mark a photo explicit' },
      { status: 403 },
    );
  }

  const { data: photo } = await db
    .from('photos')
    .select('slot, is_explicit, is_public, mod_status')
    .eq('user_id', me)
    .eq('slot', slot)
    .maybeSingle();
  if (!photo) return NextResponse.json({ error: 'Photo not found' }, { status: 404 });
  // A photo removed by moderation (070) has no file left to flag; the member
  // replaces it with a new upload or clears the slot instead.
  if (isPhotoRemoved(photo)) {
    return NextResponse.json(
      { error: 'This photo was removed by moderation. Upload a new photo in its place.' },
      { status: 409 },
    );
  }

  const nextExplicit = wantExplicit ?? photo.is_explicit;
  const nextPublic = wantPublic ?? photo.is_public;
  if (nextExplicit && nextPublic) {
    return NextResponse.json(
      { error: 'A photo cannot be both explicit and public. Choose one.' },
      { status: 400 },
    );
  }
  if (nextPublic && !photo.is_public) {
    const { error: clearErr } = await db
      .from('photos')
      .update({ is_public: false })
      .eq('user_id', me)
      .eq('is_public', true);
    if (clearErr) return NextResponse.json({ error: clearErr.message }, { status: 500 });
  }
  const { data, error } = await db
    .from('photos')
    .update({ is_explicit: nextExplicit, is_public: nextPublic })
    .eq('user_id', me)
    .eq('slot', slot)
    .select('slot, is_explicit, is_public')
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, photo: data });
}

/** Remove one photo slot: both storage variants and the row. Slots above it shift down so the album stays contiguous. */
export async function DELETE(request: Request) {
  const g = await requireUser();
  if (g.error) return g.error;
  const me = g.session.userId;
  const db = supabaseAdmin!;

  const { slot } = (await request.json().catch(() => ({}))) as { slot?: unknown };
  if (typeof slot !== 'number' || !Number.isInteger(slot) || slot < 0 || slot > 5) {
    return NextResponse.json({ error: 'slot 0-5 required' }, { status: 400 });
  }

  const { data: rows } = await db.from('photos').select('slot, storage_key, blur_key').eq('user_id', me).order('slot');
  const target = (rows ?? []).find((p) => p.slot === slot);
  if (!target) return NextResponse.json({ ok: true });

  await db.storage.from('photos').remove([target.storage_key, target.blur_key]).catch(() => {});
  const { error } = await db.from('photos').delete().eq('user_id', me).eq('slot', slot);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Shift later slots down (storage objects are renamed by copy + remove so URLs stay slot-based).
  const later = (rows ?? []).filter((p) => p.slot > slot).sort((a, b) => a.slot - b.slot);
  for (const p of later) {
    const to = p.slot - 1;
    const newKey = generateStorageKey({ userId: me, slot: to, variant: 'original' });
    const newBlur = generateStorageKey({ userId: me, slot: to, variant: 'blur' });
    await Promise.all([db.storage.from('photos').move(p.storage_key, newKey), db.storage.from('photos').move(p.blur_key, newBlur)]).catch(() => {});
    await db.from('photos').update({ slot: to, storage_key: newKey, blur_key: newBlur }).eq('user_id', me).eq('slot', p.slot);
  }
  return NextResponse.json({ ok: true });
}

/**
 * Reorder my photos (Edit Profile parity pass, Dec 21, 2026): the editor sends the
 * full new order (order[i] is the current slot that belongs at position i) after a
 * tap-and-hold rearrange or a main/profile swap. Slots carry a unique (user, slot)
 * constraint and a 0-5 check, so there is no spare slot to park in: every moved row
 * is first parked on temporary storage keys and deleted, then reinserted at its new
 * slot with its flags, certification and moderation state intact, following the
 * same storage move pattern DELETE uses. A moderation removed photo has no file;
 * its row still moves, only the storage moves are skipped.
 */
export async function POST(request: Request) {
  const g = await requireUser();
  if (g.error) return g.error;
  const me = g.session.userId;
  const db = supabaseAdmin!;

  const { order } = (await request.json().catch(() => ({}))) as { order?: unknown };
  const { data: rows } = await db
    .from('photos')
    .select(
      'id, slot, storage_key, blur_key, is_explicit, is_public, certified_at, certification_version, mod_status, mod_removed_at, mod_removed_by, mod_reason, created_at',
    )
    .eq('user_id', me)
    .order('slot');
  const current = (rows ?? []).map((r) => r.slot as number);
  const plan = planReorder(current, order);
  if (!plan.ok) return NextResponse.json({ error: plan.error }, { status: 400 });
  if (plan.moved.length === 0) return NextResponse.json({ ok: true, moved: 0 });

  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const tempKey = (id: string, variant: 'original' | 'blur') =>
    `users/${me}/photos/reorder-${stamp}-${id}.${variant}.jpg`;

  const movedRows = (rows ?? []).filter((r) => plan.moved.includes(r.slot as number));
  // Park: files to temp keys (live photos only), then delete the rows so every
  // target slot is free before anything is reinserted.
  for (const r of movedRows) {
    if (!isPhotoRemoved(r)) {
      await Promise.all([
        db.storage.from('photos').move(r.storage_key, tempKey(r.id, 'original')),
        db.storage.from('photos').move(r.blur_key, tempKey(r.id, 'blur')),
      ]).catch(() => {});
    }
  }
  const { error: delErr } = await db
    .from('photos')
    .delete()
    .eq('user_id', me)
    .in('slot', plan.moved);
  if (delErr) return NextResponse.json({ error: delErr.message }, { status: 500 });

  // Reinsert at the new slots, files landing on the slot based keys again.
  for (const r of movedRows) {
    const to = plan.targets.get(r.slot as number)!;
    const newKey = generateStorageKey({ userId: me, slot: to, variant: 'original' });
    const newBlur = generateStorageKey({ userId: me, slot: to, variant: 'blur' });
    if (!isPhotoRemoved(r)) {
      await Promise.all([
        db.storage.from('photos').move(tempKey(r.id, 'original'), newKey),
        db.storage.from('photos').move(tempKey(r.id, 'blur'), newBlur),
      ]).catch(() => {});
    }
    const { error } = await db.from('photos').insert({
      id: r.id,
      user_id: me,
      slot: to,
      storage_key: newKey,
      blur_key: newBlur,
      is_explicit: r.is_explicit,
      is_public: r.is_public,
      certified_at: r.certified_at,
      certification_version: r.certification_version,
      mod_status: r.mod_status,
      mod_removed_at: r.mod_removed_at,
      mod_removed_by: r.mod_removed_by,
      mod_reason: r.mod_reason,
      created_at: r.created_at,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, moved: plan.moved.length });
}

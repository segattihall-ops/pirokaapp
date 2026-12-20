import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/db/client';
import { requireUser } from '@/lib/api/guard';
import { generateStorageKey } from '@/lib/upload/storage';
import { isPhotoRemoved } from '@/lib/photos/moderation';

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

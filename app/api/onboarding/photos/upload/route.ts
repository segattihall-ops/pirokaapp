import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/server';
import { stripExif, createBlurVariant, validateImageFile } from '@/lib/upload/exif';
import { generateStorageKey } from '@/lib/upload/storage';
import { supabaseAdmin } from '@/lib/db/client';
import { ensureUserRow } from '@/lib/db/users';
import { photoLimit } from '@/lib/profile/options';
import { PHOTO_CERTIFICATION_VERSION } from '@/lib/upload/certification';

/**
 * POST /api/onboarding/photos/upload
 * Upload a profile photo, strip EXIF, create blur variant, save to storage.
 * Registered accounts only, and every upload must carry the uploader's photo
 * certification (see lib/upload/certification); it is stored on the photos row.
 */
export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session?.userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Photos are locked for anonymous accounts; uploading belongs to the registered path.
    if (session.provider === 'anonymous') {
      return NextResponse.json(
        { error: 'Photos are locked on anonymous accounts. Register to add photos.' },
        { status: 403 },
      );
    }

    const formData = await req.formData();
    const file = formData.get('file') as File;
    const slot = parseInt(formData.get('slot') as string, 10);

    if (!file || isNaN(slot) || slot < 0 || slot > 5) {
      return NextResponse.json({ error: 'Missing file or invalid slot (0-5)' }, { status: 400 });
    }

    if (
      formData.get('certified') !== 'true' ||
      formData.get('certificationVersion') !== PHOTO_CERTIFICATION_VERSION
    ) {
      return NextResponse.json(
        { error: 'Certify your photo before uploading.' },
        { status: 400 },
      );
    }

    // Plan limit: free = main + 2 album, paid = main + 5. Replacing an existing slot is always allowed.
    let replacingPublic = false;
    let hasPublic = false;
    if (supabaseAdmin) {
      // photos.user_id references public.users, and the plan read below needs the row:
      // a registered account that reaches upload before any ensure path (onboarding
      // starts here, ahead of save) would read a null plan and then 500 on the upsert.
      await ensureUserRow(session);
      const [{ data: u }, { data: existing }] = await Promise.all([
        supabaseAdmin.from('users').select('plan, auth_provider').eq('id', session.userId).maybeSingle(),
        supabaseAdmin.from('photos').select('slot, is_public').eq('user_id', session.userId),
      ]);
      const limit = photoLimit(u?.plan, u?.auth_provider);
      const slots = new Set((existing ?? []).map((p) => p.slot));
      if (slot >= limit || (!slots.has(slot) && slots.size >= limit)) {
        return NextResponse.json(
          { error: `Your plan allows ${limit} photos. Upgrade for more.` },
          { status: 409 },
        );
      }
      // Replacing the designated public photo with a non-explicit photo keeps the
      // designation on the new photo; an explicit upload always clears it (062).
      replacingPublic = Boolean((existing ?? []).find((p) => p.slot === slot)?.is_public);
      hasPublic = (existing ?? []).some((p) => p.is_public);
    }

    // Visibility rule (062): the uploader may mark the photo explicit (18+). Explicit
    // photos are never the public photo and only ever resolve clear for the owner or a
    // registered, age-verified viewer.
    const isExplicit = formData.get('explicit') === 'true';

    // Validate file
    const buffer = Buffer.from(await file.arrayBuffer());
    const validation = await validateImageFile(buffer, file.type);
    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    // Strip EXIF from original
    const cleanBuffer = await stripExif(buffer, file.type);

    // Create blur variant
    const blurBuffer = await createBlurVariant(cleanBuffer, file.type);

    // Generate storage keys
    const storageKey = generateStorageKey({ userId: session.userId, slot, variant: 'original' });
    const blurKey = generateStorageKey({ userId: session.userId, slot, variant: 'blur' });

    // Upload to Supabase Storage (if configured)
    if (process.env.NEXT_PUBLIC_SUPABASE_URL && supabaseAdmin) {
      const [origResult, blurResult] = await Promise.all([
        supabaseAdmin.storage
          .from('photos')
          .upload(storageKey, cleanBuffer, { contentType: 'image/jpeg', upsert: true }),
        supabaseAdmin.storage
          .from('photos')
          .upload(blurKey, blurBuffer, { contentType: 'image/jpeg', upsert: true }),
      ]);

      if (origResult.error || blurResult.error) {
        console.error('Storage upload failed:', origResult.error || blurResult.error);
        return NextResponse.json({ error: 'Upload failed' }, { status: 500 });
      }
    } else {
      console.warn('Supabase Storage not configured - skipping upload');
    }

    // Save to photos table
    if (!supabaseAdmin) {
      return NextResponse.json({ error: 'Supabase not configured' }, { status: 503 });
    }

    const { data, error } = await supabaseAdmin
      .from('photos')
      .upsert(
        {
          user_id: session.userId,
          slot,
          storage_key: storageKey,
          blur_key: blurKey,
          created_at: new Date().toISOString(),
          certified_at: new Date().toISOString(),
          certification_version: PHOTO_CERTIFICATION_VERSION,
          is_explicit: isExplicit,
          // Default path: a member with no public photo yet gets this non-explicit
          // upload designated as it, so their pin never has to fall back to a blur.
          is_public: isExplicit ? false : replacingPublic || !hasPublic,
          // A fresh upload into a slot is a new photo (070): if moderation had
          // removed the slot's previous photo, the removal does not carry over.
          mod_status: 'live',
          mod_removed_at: null,
          mod_removed_by: null,
          mod_reason: null,
        },
        { onConflict: 'user_id,slot' },
      )
      .select();

    if (error) {
      console.error('Database error:', error);
      return NextResponse.json({ error: 'Failed to save photo metadata' }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      photo: data?.[0],
      urls: {
        storage: storageKey,
        blur: blurKey,
      },
    });
  } catch (error) {
    console.error('Error uploading photo:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

import { NextResponse } from 'next/server';
import { z } from 'zod';
import { supabaseAdmin } from '@/lib/db/client';
import { requireUser } from '@/lib/api/guard';
import { verifyTestResult } from '@/lib/ai/health-verify';
import { saveHealthCardUpload } from '@/lib/health/card-write';

export const dynamic = 'force-dynamic';

const GetSchema = z.object({});

export async function GET(request: Request) {
  const g = await requireUser();
  if (g.error) return g.error;
  const userId = g.session.userId;

  try {
    if (!supabaseAdmin) return NextResponse.json({ error: 'Not configured' }, { status: 503 });

    const { data: card, error } = await supabaseAdmin
      .from('health_cards')
      .select('*')
      .eq('user_id', userId)
      .single();

    if (error && error.code !== 'PGRST116') {
      return NextResponse.json({ error: 'Failed to fetch health card' }, { status: 500 });
    }

    return NextResponse.json({ card: card || null });
  } catch (err) {
    console.error('health get error:', err);
    return NextResponse.json({ error: 'Failed to get health card' }, { status: 500 });
  }
}

const UploadSchema = z.object({
  imageBase64: z.string().min(100),
  testType: z.enum(['hiv', 'sti']),
  testDate: z.string(),
  // The member's explicit consent to storing the card, collected by the card
  // editor before the first save. Required until consent_at is on record.
  consent: z.boolean().optional(),
});

export async function POST(request: Request) {
  const g = await requireUser();
  if (g.error) return g.error;
  const userId = g.session.userId;
  // The health card is an ID-verification overlay feature (Dec 30, 2026): it used to
  // be covered implicitly because signup forced the Didit check, and now that signup
  // no longer does, the check lives here at the feature itself.
  if (!g.session.idVerified) {
    return NextResponse.json(
      { error: 'ID verification is required to use the health card' },
      { status: 403 },
    );
  }

  try {
    const body = await request.json();
    const parsed = UploadSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues }, { status: 400 });

    const { imageBase64, testType, testDate, consent } = parsed.data;
    if (!supabaseAdmin) return NextResponse.json({ error: 'Not configured' }, { status: 503 });

    // Verify test result with Claude vision. The image is analyzed here and
    // never stored; only the check's outcome reaches the card.
    const verification = await verifyTestResult(imageBase64, testType, testDate);

    // Store the card on the encrypted schema (enc_payload + plaintext
    // markers) through lib/health/card-write.ts.
    const saved = await saveHealthCardUpload(supabaseAdmin, userId, {
      testType,
      testDate,
      verification,
      consent: consent === true,
    });

    if (!saved.ok) {
      if (saved.error === 'consent_required') {
        return NextResponse.json({ error: 'Consent is required to save your health card' }, { status: 403 });
      }
      if (saved.error === 'invalid_date') {
        return NextResponse.json({ error: 'Invalid test date' }, { status: 400 });
      }
      return NextResponse.json({ error: saved.message || 'Failed to save health card' }, { status: 500 });
    }

    return NextResponse.json({ card: saved.card, verified: saved.verified });
  } catch (err) {
    console.error('health upload error:', err);
    return NextResponse.json({ error: 'Failed to upload health card' }, { status: 500 });
  }
}

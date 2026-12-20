import 'server-only';
import { supabaseAdmin } from '@/lib/db/client';
import {
  decodeCardPayload,
  encodeCardPayload,
  monthIndexOf,
  verifiedMonthOf,
  type HealthCardFacts,
} from './card-payload';

type Db = NonNullable<typeof supabaseAdmin>;

/**
 * Health card writes on the encrypted schema (health write fix, Dec 20, 2026).
 *
 * POST /api/health used to upsert the pre-rebuild columns (status, hiv_month,
 * sti_month, prevention, ciphertext), none of which exist in production
 * anymore, so a verified member saving their card failed against the live
 * table. This helper writes the row the rebuilt schema actually holds:
 *
 * - enc_payload: the card facts {status, hivMonth, stiMonth, prevention[]}
 *   encoded by lib/health/card-payload.ts — the same payload the owner's
 *   GET /api/health returns untouched and lib/health/card-read.ts hands to a
 *   granted grantee, so a write round-trips through both reads exactly.
 * - verified_month / verified_tests: the plaintext verification markers.
 *   They advance only on a submission the document check verifies; a
 *   submission that goes to human review leaves them exactly as they were,
 *   so the share-create check (healthCardVerified) can never be satisfied by
 *   an unverified upload.
 * - visibility: the member's stored choice, preserved across saves; a first
 *   card starts at 'me', the schema's own default.
 * - consent_at: the schema requires it (NOT NULL, no default), and it is
 *   written only on the member's explicit consent action — the consent the
 *   card editor collects before the first save. Once on record it is never
 *   overwritten: later saves keep the original moment.
 *
 * The document image is never stored: the route verifies it and passes only
 * the check's outcome here. Low-confidence results also land in the
 * verifications queue (kind 'health', status 'open', the production shape
 * the admin queue reads) for a human decision.
 */

export type HealthUploadVerification = {
  confidence: number;
  prevention: string[];
  reason: string;
};

export type SaveHealthCardResult =
  | { ok: true; card: Record<string, unknown>; verified: boolean }
  | { ok: false; error: 'consent_required' | 'invalid_date' | 'read_failed' | 'write_failed'; message?: string };

/** The document check's standing line, unchanged from the pre-rebuild flow. */
export const HEALTH_VERIFIED_THRESHOLD = 0.8;

export async function saveHealthCardUpload(
  db: Db,
  userId: string,
  input: {
    testType: 'hiv' | 'sti';
    testDate: string;
    verification: HealthUploadVerification;
    consent: boolean;
    now?: Date;
  },
): Promise<SaveHealthCardResult> {
  const now = input.now ?? new Date();
  const month = monthIndexOf(input.testDate);
  const verifiedMonth = verifiedMonthOf(input.testDate);
  if (month === null || verifiedMonth === null) return { ok: false, error: 'invalid_date' };

  const { data: existing, error: readError } = await db
    .from('health_cards')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();
  if (readError) return { ok: false, error: 'read_failed', message: readError.message };

  const prior = (existing ?? null) as Record<string, unknown> | null;
  const priorFacts = prior ? decodeCardPayload(prior.enc_payload) : null;

  // consent_at is written only on the member's explicit consent action.
  // A card already on record carries its consent with it; a first save
  // without consent writes nothing at all.
  const consentAt =
    typeof prior?.consent_at === 'string' && prior.consent_at
      ? prior.consent_at
      : input.consent
        ? now.toISOString()
        : null;
  if (!consentAt) return { ok: false, error: 'consent_required' };

  const verified = input.verification.confidence >= HEALTH_VERIFIED_THRESHOLD;

  const facts: HealthCardFacts = {
    status: verified ? 'verified' : 'pending',
    hivMonth: input.testType === 'hiv' ? month : (priorFacts?.hivMonth ?? null),
    stiMonth: input.testType === 'sti' ? month : (priorFacts?.stiMonth ?? null),
    prevention: input.verification.prevention.length
      ? input.verification.prevention
      : (priorFacts?.prevention ?? []),
  };

  const priorTests = Array.isArray(prior?.verified_tests)
    ? (prior.verified_tests as unknown[]).filter((t): t is string => typeof t === 'string')
    : [];

  const row: Record<string, unknown> = {
    user_id: userId,
    enc_payload: encodeCardPayload(facts),
    visibility: typeof prior?.visibility === 'string' && prior.visibility ? prior.visibility : 'me',
    verified_month: verified ? verifiedMonth : (prior?.verified_month ?? null),
    verified_tests: verified ? [...new Set([...priorTests, input.testType])] : priorTests,
    consent_at: consentAt,
    updated_at: now.toISOString(),
  };

  const { data, error } = await db
    .from('health_cards')
    .upsert([row], { onConflict: 'user_id' })
    .select()
    .single();
  if (error) return { ok: false, error: 'write_failed', message: error.message };

  // Low-confidence results → the human review queue, in the production
  // verifications shape (id, kind, ai_result, status 'open').
  if (!verified) {
    const { error: queueError } = await db.from('verifications').insert([
      {
        id: `VR-${now.getTime().toString(36)}-${userId.slice(0, 8)}`,
        user_id: userId,
        kind: 'health',
        ai_result: {
          testType: input.testType,
          testDate: input.testDate,
          confidence: input.verification.confidence,
          reason: input.verification.reason,
        },
        status: 'open',
      },
    ]);
    if (queueError) console.error('health verification queue insert failed:', queueError.message);
  }

  return { ok: true, card: data as Record<string, unknown>, verified };
}

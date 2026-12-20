import 'server-only';
import { supabaseAdmin } from '@/lib/db/client';

type Db = NonNullable<typeof supabaseAdmin>;

/**
 * Health card reads on the encrypted schema (security audit F2, Dec 20, 2026).
 *
 * public.health_cards was rebuilt encrypted: the card facts live in
 * enc_payload (opaque bytes, encrypted with a per-user key the server never
 * reads), and the plaintext columns are user_id, visibility, verified_month,
 * verified_tests, consent_at and updated_at. The pre-rebuild columns the
 * share route used to query (status, hiv_month, sti_month, prevention) no
 * longer exist, so every shared-card read errored and answered null.
 *
 * The owner's own read (GET /api/health) returns the stored row as it is,
 * enc_payload included, and the client works with that shape. A granted
 * share therefore returns the same row through the same read: same table,
 * same select, same shape — the card exactly as the owner sees it, with the
 * payload still opaque to everyone, the grantee included.
 */

/**
 * The card a grantee may see for `ownerId`: the owner's health_cards row when
 * a health_shares row grants it to `granteeId`, and null in every other case.
 * No share row, a revoked share (the row is deleted by the unshare route), no
 * card, or any failed read all answer null. The read fails closed in every
 * doubt, so a schema or storage error can never widen into a disclosure.
 */
export async function readSharedHealthCard(
  db: Db,
  ownerId: string,
  granteeId: string,
): Promise<Record<string, unknown> | null> {
  const { data: share, error: shareError } = await db
    .from('health_shares')
    .select('owner_id')
    .eq('owner_id', ownerId)
    .eq('grantee_id', granteeId)
    .maybeSingle();
  if (shareError || !share) return null;

  const { data: card, error: cardError } = await db
    .from('health_cards')
    .select('*')
    .eq('user_id', ownerId)
    .maybeSingle();
  if (cardError || !card) return null;
  return card as Record<string, unknown>;
}

/**
 * Whether the member's card carries the encrypted schema's verification
 * facts. The pre-rebuild `status = 'verified'` flag now lives inside
 * enc_payload, which the server cannot read; the plaintext marker the schema
 * keeps for it is verified_month, the month the verification covers. No row,
 * no month, or a failed read all answer false, so sharing can only be
 * created for a card the schema itself shows as verified.
 */
export async function healthCardVerified(db: Db, userId: string): Promise<boolean> {
  const { data, error } = await db
    .from('health_cards')
    .select('verified_month, verified_tests')
    .eq('user_id', userId)
    .maybeSingle();
  if (error || !data) return false;
  return data.verified_month != null;
}

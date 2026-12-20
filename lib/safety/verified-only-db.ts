import 'server-only';
import { supabaseAdmin } from '@/lib/db/client';
import { verifiedOnlyRefuses } from './verified-only';

type Db = NonNullable<typeof supabaseAdmin>;

type GateRow = { id: string; age_verified: boolean | null; safety_prefs: unknown };

/**
 * The F1 enforcement read (security audit, Dec 20, 2026): does the
 * recipient's verifiedOnly preference refuse this sender a message?
 *
 * One by-id read of public.users for both members: the recipient's
 * safety_prefs and the sender's age_verified, the same mirrored boolean the
 * Didit overlay and the nearby verified badge read. A missing recipient row
 * carries no preference, so nothing is refused (the caller's own existence
 * checks answer for that member). A missing sender row counts as not
 * verified. A failed read is logged and refuses nothing, the same posture as
 * the block and hold lookups beside it in the chat routes; the preference is
 * re-read live on every start and every send, so a recipient turning it on
 * mid-thread closes the thread to an unverified sender on the next message.
 */
export async function verifiedOnlyBlocksMessage(
  db: Db,
  senderId: string,
  recipientId: string,
): Promise<boolean> {
  const { data, error } = await db
    .from('users')
    .select('id, age_verified, safety_prefs')
    .in('id', [senderId, recipientId]);
  if (error) {
    console.error('verifiedOnly lookup failed', error.code, error.message);
    return false;
  }
  const rows = (data ?? []) as GateRow[];
  const recipient = rows.find((r) => r.id === recipientId);
  if (!recipient) return false;
  const sender = rows.find((r) => r.id === senderId);
  return verifiedOnlyRefuses(
    recipient.safety_prefs as { verifiedOnly?: unknown } | null,
    sender?.age_verified === true,
  );
}

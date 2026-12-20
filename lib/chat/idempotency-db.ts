import 'server-only';
import { supabaseAdmin } from '@/lib/db/client';

type Db = NonNullable<typeof supabaseAdmin>;

export type StoredMessage = { id: number; created_at: string };

/**
 * The idempotency read for the chat send route (QA matrix scenario 12,
 * Dec 20, 2026): the message this sender already stored in this conversation
 * under this client generated id, or null when there is none.
 *
 * A failed read is logged and answers null, so the send falls through to the
 * insert; the unique index from migration 071 is the backstop, and the route
 * resolves an insert conflict by reading the row back through this same
 * function. Before migration 071 lands, the missing column makes the read
 * fail the same way, so sends keep working with no dedupe instead of
 * breaking.
 */
export async function findMessageByClientId(
  db: Db,
  conversationId: string,
  senderId: string,
  clientId: string,
): Promise<StoredMessage | null> {
  const { data, error } = await db
    .from('dm_messages')
    .select('id, created_at')
    .eq('conversation_id', conversationId)
    .eq('sender_id', senderId)
    .eq('client_id', clientId)
    .maybeSingle();
  if (error) {
    console.error('chat send: client id lookup failed', error.code, error.message);
    return null;
  }
  return (data as StoredMessage | null) ?? null;
}

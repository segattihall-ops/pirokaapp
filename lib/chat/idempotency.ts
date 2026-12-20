/**
 * Chat send idempotency (QA matrix scenario 12, Dec 20, 2026).
 *
 * The send route used to take no client generated id, and dm_messages had no
 * unique key beyond its primary key, so a send retried after a dropped
 * response inserted a second copy of the message for the receiver. The client
 * now generates one id per composed message (crypto.randomUUID) and reuses
 * that same id when the send is retried, including the restore and resend
 * path; the route stores it in dm_messages.client_id (migration 071, unique
 * on conversation, sender and client id for rows that carry one) and answers
 * a retry with the original message instead of inserting a second row.
 *
 * A request that carries no id behaves exactly as sends always have. The
 * parsing rule lives here, pure, so the route and the tests apply the same
 * rule: an absent field is "no id"; a present field that is not a string of
 * 1 to 128 characters is invalid and the route refuses it, because silently
 * dropping a malformed id would silently drop the dedupe the client asked
 * for.
 */
export const CLIENT_MESSAGE_ID_MAX_LENGTH = 128;

export type ParsedClientMessageId =
  | { state: 'absent' }
  | { state: 'ok'; id: string }
  | { state: 'invalid' };

export function parseClientMessageId(value: unknown): ParsedClientMessageId {
  if (value === undefined || value === null) return { state: 'absent' };
  if (typeof value !== 'string' || value.length === 0 || value.length > CLIENT_MESSAGE_ID_MAX_LENGTH)
    return { state: 'invalid' };
  return { state: 'ok', id: value };
}

/** Postgres unique violation, the backstop race answer for two retries landing together. */
export function isUniqueViolation(error: { code?: string | null } | null | undefined): boolean {
  return !!error && error.code === '23505';
}

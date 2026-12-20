/**
 * Health card facts: the payload contract for the encrypted schema
 * (health write fix, Dec 20, 2026).
 *
 * public.health_cards was rebuilt so the card facts live in enc_payload and
 * the plaintext columns are only markers (verified_month, verified_tests,
 * visibility, consent_at). The schema comment names the payload shape:
 * {status, hivMonth, stiMonth, prevention[]}.
 *
 * The wire format follows the codebase's bytea convention (lib/chat/envelope.ts,
 * lib/db/client.ts): the bytes are the UTF-8 JSON, and PostgREST moves bytea
 * as a `\x…` hex string in both directions.
 *
 * What the payload is, plainly: the rebuild designed the facts to be
 * encrypted with a per-user key, but that key layer was never built — there
 * is no key generation, storage or decryption code for health cards anywhere
 * in the product, and the client never encrypted anything either (it sends
 * the test document image to the server route, which verifies it and builds
 * the facts server-side). So today the payload is ENCODED, NOT ENCRYPTED:
 * anyone who can read the row can decode the facts. The people who can read
 * the row are the member (their own GET /api/health), a member they granted
 * a share to (through lib/health/card-read.ts, which returns the same row),
 * and the service itself. Access control is what protects the card: the
 * health surface stays behind ID verification in the middleware, the API
 * only ever returns a card to its owner or a granted grantee, and the row
 * level security policies on the table match that. If per-user encryption
 * is built later, it belongs in this module: encode would encrypt before
 * encoding and decode would decrypt after decoding, with no change to the
 * stored markers or the callers.
 */

export type HealthCardFacts = {
  /** The latest submission's standing: verified by the document check, or waiting on review. */
  status: 'verified' | 'pending';
  /** Month of the member's latest HIV test, 0-11 (January = 0), or null when none was added. */
  hivMonth: number | null;
  /** Month of the member's latest STI panel, 0-11, or null when none was added. */
  stiMonth: number | null;
  /** Prevention methods the latest verified document mentioned (PrEP, condoms, …). */
  prevention: string[];
};

const monthOrNull = (v: unknown): number | null =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 11 ? v : null;

/** Facts → the `\x…` hex bytea string the write stores in enc_payload. */
export function encodeCardPayload(facts: HealthCardFacts): string {
  const bytes = new TextEncoder().encode(JSON.stringify(facts));
  let hex = '';
  for (const b of bytes) hex += b.toString(16).padStart(2, '0');
  return `\\x${hex}`;
}

/**
 * A stored enc_payload → its facts, or null when the value cannot be read as
 * a card payload. Accepts the representations a bytea value can arrive in:
 * the `\x…` hex string PostgREST returns, a bare hex string, base64, raw
 * bytes, or an already-parsed object. Every field is validated, so a payload
 * from any other era or a corrupt row answers null instead of leaking
 * half-shaped facts into the UI.
 */
export function decodeCardPayload(value: unknown): HealthCardFacts | null {
  try {
    let parsed: unknown = value;
    if (typeof value === 'string') {
      let bytes: Uint8Array | null = null;
      const hex = value.startsWith('\\x') ? value.slice(2) : value;
      if (/^[0-9a-fA-F]+$/.test(hex) && hex.length % 2 === 0) {
        bytes = new Uint8Array(hex.length / 2);
        for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.substr(i * 2, 2), 16);
      } else {
        const bin = atob(value);
        bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      }
      parsed = JSON.parse(new TextDecoder().decode(bytes));
    } else if (value instanceof Uint8Array) {
      parsed = JSON.parse(new TextDecoder().decode(value));
    }
    if (!parsed || typeof parsed !== 'object') return null;
    const p = parsed as Record<string, unknown>;
    if (p.status !== 'verified' && p.status !== 'pending') return null;
    return {
      status: p.status,
      hivMonth: monthOrNull(p.hivMonth),
      stiMonth: monthOrNull(p.stiMonth),
      prevention: Array.isArray(p.prevention) ? p.prevention.filter((x): x is string => typeof x === 'string') : [],
    };
  } catch {
    return null;
  }
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})/;

/** The month (0-11) of a 'YYYY-MM-DD' test date, parsed from the string so no timezone can shift it. */
export function monthIndexOf(testDate: string): number | null {
  const m = DATE_RE.exec(testDate);
  if (!m) return null;
  const month = Number(m[2]);
  return month >= 1 && month <= 12 ? month - 1 : null;
}

/** The 'YYYY-MM' verified_month marker (char(7)) for a 'YYYY-MM-DD' test date. */
export function verifiedMonthOf(testDate: string): string | null {
  const m = DATE_RE.exec(testDate);
  if (!m) return null;
  const month = Number(m[2]);
  return month >= 1 && month <= 12 ? `${m[1]}-${m[2]}` : null;
}

import { createHash } from 'node:crypto';

/** JSON with object keys sorted at every depth, so equal data serialises identically. */
function canonicalJSON(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(canonicalJSON).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJSON(v)}`).join(',')}}`;
}

/**
 * Content validator for the public testing-sites directory.
 *
 * The directory changes rarely (bulk imports, admin edits), so the route can
 * answer revalidations with a 304 instead of re-sending the full payload.
 * The validator is computed over a canonical form of the rows — sorted by id,
 * keys sorted at every depth — so the same data yields the same ETag even if
 * Postgres returns tied rows in a different order. Any field change on any
 * row, nested or not, changes it.
 */
export function computeRowsETag(rows: readonly Record<string, unknown>[]): string {
  const canonical = [...rows]
    .sort((a, b) => {
      const ka = String(a.id ?? '');
      const kb = String(b.id ?? '');
      return ka < kb ? -1 : ka > kb ? 1 : 0;
    })
    .map((row) => canonicalJSON(row))
    .join('\n');
  const digest = createHash('sha256').update(canonical).digest('hex');
  return `"${digest}"`;
}

/** True when an If-None-Match header value matches the current ETag (RFC 9110 weak comparison). */
export function etagMatches(ifNoneMatch: string | null, etag: string): boolean {
  if (!ifNoneMatch) return false;
  const strip = (v: string) => v.trim().replace(/^W\//, '');
  const target = strip(etag);
  return ifNoneMatch
    .split(',')
    .map((v) => strip(v))
    .some((candidate) => candidate === '*' || candidate === target);
}

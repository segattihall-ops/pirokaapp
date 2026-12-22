/**
 * Validate a post-gate destination (`?next=`) so a deep link survives the entry
 * flow without becoming an open redirect. Only same-origin absolute paths pass:
 * no protocol-relative `//host`, no backslashes (browsers fold `/\host` into a
 * host), no control characters, and never the gate itself or the auth callback
 * (either would loop). Returns the normalized `pathname + search`, or null.
 */
export function safeNextPath(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  if (!raw.startsWith('/') || raw.startsWith('//') || /[\\\u0000-\u001f\u007f]/.test(raw)) return null;
  let url: URL;
  try {
    url = new URL(raw, 'https://piroka.invalid');
  } catch {
    return null;
  }
  if (url.origin !== 'https://piroka.invalid') return null;
  if (url.pathname === '/' || url.pathname.startsWith('/auth/')) return null;
  return `${url.pathname}${url.search}`;
}

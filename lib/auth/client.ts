'use client';

import { createClient } from '@/lib/supabase/client';
import { getCaptchaToken } from './captcha';
import type { Session } from './types';

/**
 * Browser-side auth actions. One API for both modes:
 * - supabase: real Supabase Auth (OAuth PKCE, magic link, anonymous, password).
 * - demo: POST /api/auth/demo, which issues the signed demo cookie.
 * Session facts always come from the server (/api/auth/me) so the gate is never trusted client-side.
 */
export const isDemoClient = () =>
  !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

async function demo(body: Record<string, unknown>) {
  const r = await fetch('/api/auth/demo', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? 'Demo auth failed');
  return r.json() as Promise<{ session: Session | null }>;
}

/**
 * fetch with a hard timeout. A stalled connection must surface as an error the caller
 * can show and retry, never as a loading state that never ends.
 */
async function fetchWithTimeout(url: string, init: RequestInit, ms = 15000): Promise<Response> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctl.signal });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError')
      throw new Error('That took too long. Check your connection and try again.');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchSession(): Promise<Session | null> {
  try {
    const r = await fetchWithTimeout('/api/auth/me', { cache: 'no-store' });
    if (!r.ok) return null;
    return ((await r.json()) as { session: Session | null }).session;
  } catch {
    return null;
  }
}

const origin = () => (typeof window === 'undefined' ? '' : window.location.origin);
const callback = (next: string) => `${origin()}/auth/callback?next=${encodeURIComponent(next)}`;

export async function signInWithOAuth(provider: 'google' | 'facebook', next = '/'): Promise<void> {
  if (isDemoClient()) {
    await demo({ action: 'signin', provider });
    return;
  }
  const sb = createClient()!;
  const { error } = await sb.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: callback(next),
      // Google's account chooser is a Google-only parameter; Facebook gets the standard
      // scopes explicitly. A Facebook account may still return no email (declined
      // permission or unconfirmed address) — the session flow tolerates that.
      ...(provider === 'google' ? { queryParams: { prompt: 'select_account' } } : {}),
      ...(provider === 'facebook' ? { scopes: 'email,public_profile' } : {}),
    },
  });
  if (error) {
    // Provider not enabled in Supabase yet: surface a plain message the caller can show,
    // never the raw API wording and never a silent stall.
    if (/provider is not enabled|unsupported provider/i.test(error.message)) {
      const name = provider === 'facebook' ? 'Facebook' : 'Google';
      throw new Error(`${name} sign-in is not available yet. Please use another option below.`);
    }
    throw error;
  }
}

export async function signInWithMagicLink(email: string, next = '/'): Promise<void> {
  if (isDemoClient()) {
    await demo({ action: 'magic', email });
    return;
  }
  const sb = createClient()!;
  const captchaToken = await getCaptchaToken('magiclink');
  const { error } = await sb.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: callback(next), shouldCreateUser: true, captchaToken },
  });
  if (error) throw error;
}

export async function signInAnonymously(): Promise<void> {
  if (isDemoClient()) {
    await demo({ action: 'signin', provider: 'anonymous' });
    return;
  }
  const sb = createClient()!;
  const captchaToken = await getCaptchaToken('anonymous');
  const { error } = await sb.auth.signInAnonymously({ options: { captchaToken } });
  if (error) {
    // Supabase → Authentication → Sign In / Providers → "Allow anonymous sign-ins" is off.
    if (/anonymous sign-ins are disabled/i.test(error.message)) {
      throw new Error('Anonymous sign-in isn’t available yet — use Google or your email instead.');
    }
    throw error;
  }
}

export async function signInWithPassword(email: string, password: string): Promise<void> {
  if (isDemoClient()) {
    await demo({ action: 'password', email, password });
    return;
  }
  const sb = createClient()!;
  const captchaToken = await getCaptchaToken('password');
  const { error } = await sb.auth.signInWithPassword({ email, password, options: { captchaToken } });
  if (error) throw error;
}

export async function requestPasswordReset(email: string): Promise<void> {
  if (isDemoClient()) return;
  const sb = createClient()!;
  const captchaToken = await getCaptchaToken('reset');
  const { error } = await sb.auth.resetPasswordForEmail(email, {
    redirectTo: callback('/account/reset'),
    captchaToken,
  });
  if (error) throw error;
}

export async function updatePassword(password: string): Promise<void> {
  if (isDemoClient()) return;
  const sb = createClient()!;
  const { error } = await sb.auth.updateUser({ password });
  if (error) throw error;
}

export async function signOut(): Promise<void> {
  if (isDemoClient()) {
    await demo({ action: 'signout' });
    return;
  }
  await createClient()!.auth.signOut();
  await fetch('/api/auth/signout', { method: 'POST' }).catch(() => {});
}

/** Gate steps — always server-validated. */
export async function recordConsent(): Promise<Session> {
  const r = await fetchWithTimeout('/api/consent', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ age18: true, terms: true }),
  });
  if (!r.ok)
    throw new Error((await r.json().catch(() => ({}))).error ?? 'Could not record consent. Tap Continue to try again.');
  return ((await r.json()) as { session: Session }).session;
}

export async function submitAgeCheck(method: 'face' | 'id', token: string): Promise<Session> {
  const r = await fetch('/api/age/verify', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ method, token }),
  });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? 'Age check failed');
  return ((await r.json()) as { session: Session }).session;
}

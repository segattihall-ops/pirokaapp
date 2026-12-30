import 'server-only';
import { createHmac, timingSafeEqual } from 'crypto';
import { createAdminClient } from '@/lib/supabase/admin';
import { supabaseAdmin } from '@/lib/db/client';
import { appUrl } from '@/lib/app-url';
import { captureError } from '@/lib/errors/server';
import type { AgeMethod, AgeResult } from './index';

/**
 * Didit age verification (API v3).
 *
 * Two workflows, both built in the Didit console:
 *  - DIDIT_WORKFLOW_ID: selfie age estimation; clear adults pass, anyone near the threshold or
 *    inconclusive is routed to ID document + face match inside the same session.
 *  - DIDIT_ID_WORKFLOW_ID: ID document + face match only. Used when an admin forces a re-check
 *    (e.g. an account reported as underage).
 *
 * Only the pass/fail and the method ever reach our storage. The user id travels as `vendor_data`
 * so a session can never be credited to a different account.
 */

const API = 'https://verification.didit.me/v3/session';

export type DiditMode = 'standard' | 'id';

export function diditConfigured(): boolean {
  return Boolean(process.env.DIDIT_API_KEY && process.env.DIDIT_WORKFLOW_ID);
}

function workflowFor(mode: DiditMode): string | undefined {
  return mode === 'id'
    ? process.env.DIDIT_ID_WORKFLOW_ID || process.env.DIDIT_WORKFLOW_ID
    : process.env.DIDIT_WORKFLOW_ID;
}

function allowedWorkflows(): Set<string> {
  return new Set(
    [process.env.DIDIT_WORKFLOW_ID, process.env.DIDIT_ID_WORKFLOW_ID].filter(Boolean) as string[],
  );
}

export async function createDiditSession(
  userId: string,
  mode: DiditMode,
): Promise<{ ok: true; url: string; sessionId: string } | { ok: false; reason: string }> {
  const apiKey = process.env.DIDIT_API_KEY;
  const workflowId = workflowFor(mode);
  if (!apiKey || !workflowId) return { ok: false, reason: 'Didit is not configured' };

  const fail = { ok: false as const, reason: 'Could not start the age check' };
  let res: Response;
  try {
    res = await fetch(`${API}/`, {
      method: 'POST',
      headers: { 'x-api-key': apiKey, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        workflow_id: workflowId,
        vendor_data: userId,
        callback: appUrl('/age/return'),
        // Only the device that started the check is sent back to us. With 'both', a phone that finished
        // a check started on a computer lands on /age/return signed out and is told it failed.
        callback_method: 'initiator',
        metadata: { mode },
      }),
      cache: 'no-store',
    });
  } catch (e) {
    await captureError(e, { route: '/api/age/start' });
    return fail;
  }
  if (!res.ok) {
    // Didit's reason (bad workflow, no credits, key scope, …) goes to /admin/errors, never to the user.
    const body = (await res.text().catch(() => '')).slice(0, 500);
    await captureError(new Error(`Didit create session ${res.status} (${mode}): ${body}`), {
      route: '/api/age/start',
    });
    return fail;
  }
  const j = (await res.json()) as { session_id?: string; url?: string };
  return j.session_id && j.url ? { ok: true, sessionId: j.session_id, url: j.url } : fail;
}

// ---------- photo (selfie face-match) ----------
// A separate, optional Didit workflow: a live selfie + a 1:1 face match against the member's own
// profile photo (passed as the reference `portrait_image`). Approved ⇒ the photos are really them.
// This is display-only (the "Photo" trust badge), never the age gate. Dormant until the operator
// builds the workflow in the Didit console and sets DIDIT_PHOTO_WORKFLOW_ID — like phone verification.

export function diditPhotoConfigured(): boolean {
  return Boolean(process.env.DIDIT_API_KEY && process.env.DIDIT_PHOTO_WORKFLOW_ID);
}

export function photoWorkflowId(): string | undefined {
  return process.env.DIDIT_PHOTO_WORKFLOW_ID || undefined;
}

/**
 * Start a selfie face-match session. The member's profile photo travels as `portrait_image` (a
 * short-lived signed URL Didit fetches once, at create time) and is matched against the live selfie.
 */
export async function createDiditPhotoSession(
  userId: string,
  portraitUrl: string,
): Promise<{ ok: true; url: string; sessionId: string } | { ok: false; reason: string }> {
  const apiKey = process.env.DIDIT_API_KEY;
  const workflowId = photoWorkflowId();
  if (!apiKey || !workflowId) return { ok: false, reason: 'Photo verification is not available yet' };

  const fail = { ok: false as const, reason: 'Could not start the photo check' };
  let res: Response;
  try {
    res = await fetch(`${API}/`, {
      method: 'POST',
      headers: { 'x-api-key': apiKey, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        workflow_id: workflowId,
        vendor_data: userId,
        portrait_image: portraitUrl,
        callback: appUrl('/photo/return'),
        callback_method: 'initiator',
        metadata: { kind: 'photo' },
      }),
      cache: 'no-store',
    });
  } catch (e) {
    await captureError(e, { route: '/api/me/photo' });
    return fail;
  }
  if (!res.ok) {
    const body = (await res.text().catch(() => '')).slice(0, 500);
    await captureError(new Error(`Didit create photo session ${res.status}: ${body}`), {
      route: '/api/me/photo',
    });
    return fail;
  }
  const j = (await res.json()) as { session_id?: string; url?: string };
  return j.session_id && j.url ? { ok: true, sessionId: j.session_id, url: j.url } : fail;
}

/** Approved, ours, for this user, and from the photo workflow (never an age session). */
export function evaluatePhotoDecision(d: Decision | null, userId: string): boolean {
  const workflowId = photoWorkflowId();
  return Boolean(
    d && workflowId && d.workflow_id === workflowId && d.vendor_data === userId && d.status === 'Approved',
  );
}

/** Grant the photo badge (webhook path; the member is not the current requester). */
export async function markPhotoVerified(userId: string): Promise<boolean> {
  const admin = createAdminClient();
  if (!admin) return false;
  const { error } = await admin.from('users').update({ photo_verified: true }).eq('id', userId);
  if (error) console.error('markPhotoVerified', error.message);
  return !error;
}

type Decision = {
  status?: string;
  vendor_data?: string;
  workflow_id?: string;
  id_verifications?: { status?: string }[] | null;
};

export async function fetchDiditDecision(sessionId: string): Promise<Decision | null> {
  const apiKey = process.env.DIDIT_API_KEY;
  if (!apiKey || !/^[0-9a-f-]{36}$/i.test(sessionId)) return null;
  const res = await fetch(`${API}/${sessionId}/decision/`, {
    headers: { 'x-api-key': apiKey, Accept: 'application/json' },
    cache: 'no-store',
  });
  return res.ok ? ((await res.json()) as Decision) : null;
}

/** Approved, ours, and for this user. The method is 'id' when a document step was approved. */
export function evaluateDecision(d: Decision | null, userId: string): AgeResult {
  if (!d) return { ok: false, reason: 'Could not confirm the age check' };
  if (!d.workflow_id || !allowedWorkflows().has(d.workflow_id))
    return { ok: false, reason: 'Age check does not match this app' };
  if (d.vendor_data !== userId) return { ok: false, reason: 'Age check belongs to another account' };
  if (d.status === 'In Review') return { ok: false, reason: 'Your age check is being reviewed' };
  if (d.status !== 'Approved') return { ok: false, reason: 'Age check not approved' };
  const method: AgeMethod = (d.id_verifications ?? []).some((v) => v?.status === 'Approved') ? 'id' : 'face';
  return { ok: true, method };
}

export async function verifyDidit(sessionId: string, userId: string): Promise<AgeResult> {
  return evaluateDecision(await fetchDiditDecision(sessionId), userId);
}

/**
 * Mirror the age gate onto the users table. The gate of record is the user's auth app_metadata,
 * but search and the "verified" badge read columns on `public.users` (nearby_users, user cards,
 * the smart filter, admin stats). Writing only app_metadata left those columns stale, so a
 * verified member dropped out of nearby search and the verified filter. Grant and clear paths call
 * this so the one boolean (`age_verified`) stays true to the gate; `verified_at` tracks it for audit.
 */
export async function syncUserAgeVerified(userId: string, verified: boolean): Promise<void> {
  const admin = createAdminClient();
  if (!admin) return;
  const { error } = await admin
    .from('users')
    .update(
      verified
        ? { age_verified: true, verified_at: new Date().toISOString() }
        : { age_verified: false, verified_at: null },
    )
    .eq('id', userId);
  if (error) console.error('syncUserAgeVerified', error.message);
}

/**
 * Mirror the ID-verified fact (077) onto the users table. A Didit approval is the only
 * grant; the member's own 18+ confirmation at signup never writes here. The overlay
 * gates that read about other members (ambassador activation, the verified-humans
 * filter, the map's verified flag) read this column, so a grant or a clear must land
 * here as well as in app_metadata or those gates would keep the old answer.
 */
export async function syncUserIdVerified(userId: string, verified: boolean): Promise<void> {
  const admin = createAdminClient();
  if (!admin) return;
  const { error } = await admin.from('users').update({ id_verified: verified }).eq('id', userId);
  if (error) console.error('syncUserIdVerified', error.message);
}

/** Writes the gate facts for a user who is not the current requester (webhook path). */
export async function markAgeVerified(userId: string, method: AgeMethod): Promise<boolean> {
  const admin = createAdminClient();
  if (!admin) return false;
  const { error } = await admin.auth.admin.updateUserById(userId, {
    app_metadata: {
      age_verified: true,
      age_method: method,
      id_verified: true,
      age_recheck: false,
      age_recheck_session: null,
    },
  });
  if (error) {
    console.error('markAgeVerified', error.message);
    return false;
  }
  // The ambassador activation gate reads public.users.id_verified as the canonical fact,
  // so the completion must land there too, or a member who finished the check could never
  // be activated. verified_at records when the 18+ fact was granted.
  if (!supabaseAdmin) return false;
  const { error: rowError } = await supabaseAdmin
    .from('users')
    .update({ age_verified: true, id_verified: true, verified_at: new Date().toISOString() })
    .eq('id', userId);
  if (rowError) {
    console.error('markAgeVerified users row', rowError.message);
    return false;
  }
  return true;
}

/** Whether an admin has demanded an ID-only re-check for this user. */
export async function needsIdRecheck(userId: string): Promise<boolean> {
  return (await recheckState(userId)).recheck;
}

/**
 * The re-check state for a user: whether an ID-only re-check is demanded, and the one Didit session
 * that `/api/age/start` created for it. While a re-check is open, only that freshly-created ID
 * session may clear the gate — never a session the member already had — so a previously-approved
 * selfie (or an old ID session from before the re-check) cannot be replayed to lift the hold.
 */
export async function recheckState(userId: string): Promise<{ recheck: boolean; session: string | null }> {
  const admin = createAdminClient();
  if (!admin) return { recheck: false, session: null };
  const { data } = await admin.auth.admin.getUserById(userId);
  const meta = data.user?.app_metadata ?? {};
  return {
    recheck: meta.age_recheck === true,
    session: typeof meta.age_recheck_session === 'string' ? meta.age_recheck_session : null,
  };
}

/** Bind the freshly-created ID re-check session so only it can clear the gate (see recheckState). */
export async function bindRecheckSession(userId: string, sessionId: string): Promise<void> {
  const admin = createAdminClient();
  if (!admin) return;
  const { error } = await admin.auth.admin.updateUserById(userId, {
    app_metadata: { age_recheck_session: sessionId },
  });
  if (error) console.error('bindRecheckSession', error.message);
}

// ---------- webhook signature ----------
// Order: X-Signature-V2 (canonical JSON) → X-Signature (raw bytes) → X-Signature-Simple (envelope
// only; safe here because every decision is re-fetched from Didit's API before we act on it).
// Freshness is checked on the SIGNED body `timestamp`, never on the unsigned X-Timestamp header.

function sortKeys(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v && typeof v === 'object') {
    return Object.keys(v as object)
      .sort()
      .reduce<Record<string, unknown>>((acc, k) => {
        acc[k] = sortKeys((v as Record<string, unknown>)[k]);
        return acc;
      }, {});
  }
  return v;
}

function hexEqual(expected: string, given: string): boolean {
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(given.trim().toLowerCase(), 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

const hmac = (secret: string, data: string) =>
  createHmac('sha256', secret).update(data, 'utf8').digest('hex');

export type DiditEvent = {
  event_id?: string;
  webhook_type?: string;
  timestamp?: number;
  session_id?: string;
  status?: string;
  vendor_data?: string;
  workflow_id?: string;
  [k: string]: unknown;
};

export type WebhookCheck =
  | { ok: true; event: DiditEvent; via: 'v2' | 'raw' | 'simple' }
  | { ok: false; reason: 'not_configured' | 'bad_json' | 'bad_signature' | 'stale' };

export function verifyDiditWebhook(rawBody: string, headers: Headers): WebhookCheck {
  const secret = process.env.DIDIT_WEBHOOK_SECRET;
  if (!secret) return { ok: false, reason: 'not_configured' };

  let event: DiditEvent;
  try {
    event = JSON.parse(rawBody) as DiditEvent;
  } catch {
    return { ok: false, reason: 'bad_json' };
  }
  if (!event || typeof event !== 'object') return { ok: false, reason: 'bad_json' };

  let via: 'v2' | 'raw' | 'simple' | null = null;
  const v2 = headers.get('x-signature-v2');
  const raw = headers.get('x-signature');
  const simple = headers.get('x-signature-simple');
  if (v2 && hexEqual(hmac(secret, JSON.stringify(sortKeys(event))), v2)) via = 'v2';
  else if (raw && hexEqual(hmac(secret, rawBody), raw)) via = 'raw';
  else if (simple) {
    const canonical = [
      event.timestamp ?? '',
      event.session_id ?? '',
      event.status ?? '',
      event.webhook_type ?? '',
    ].join(':');
    if (hexEqual(hmac(secret, canonical), simple)) via = 'simple';
  }
  if (!via) return { ok: false, reason: 'bad_signature' };

  const ts = Number(event.timestamp);
  if (!Number.isFinite(ts) || Math.abs(Date.now() / 1000 - ts) > 300) return { ok: false, reason: 'stale' };
  return { ok: true, event, via };
}

const STATUS_LABEL: Record<string, string> = {
  'Not Started': 'not_started',
  'In Progress': 'in_progress',
  'In Review': 'pending_review',
  Approved: 'approved',
  Declined: 'declined',
  Resubmitted: 'resubmitted',
  Abandoned: 'abandoned',
  Expired: 'expired',
  'Kyc Expired': 'expired',
  'KYC Expired': 'expired',
};

export function ageCheckLabel(status: string | undefined): string | null {
  return (status && STATUS_LABEL[status]) || null;
}

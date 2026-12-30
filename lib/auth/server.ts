import 'server-only';
import { cookies } from 'next/headers';
import { createClient as createSupabase } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { authMode } from './mode';
import { DEMO_COOKIE, demoCookieOptions, signSession, verifySession } from './demo-token';
import type { AuthProvider, Session } from './types';
import { sessionFromUser } from './session-from-user';
import { syncUserAgeVerified, syncUserIdVerified } from '@/lib/age/didit';

/** Current session, or null. Safe to call from Server Components and route handlers. */
export async function getSession(): Promise<Session | null> {
  if (authMode() === 'demo') return verifySession(cookies().get(DEMO_COOKIE)?.value);
  const sb = createSupabase();
  if (!sb) return null;
  const { data } = await sb.auth.getUser();
  return data.user ? sessionFromUser(data.user) : null;
}

/**
 * Persist gate facts. Supabase: app_metadata via the service role (users cannot edit it).
 * Demo: re-sign the cookie.
 */
export async function updateGate(
  session: Session,
  patch: Partial<Pick<Session, 'consentAt' | 'ageVerified' | 'ageMethod'>>,
) {
  // The ID-verified fact (077) moves only with the provider check: a grant that carries a
  // method is a Didit pass, and any clear of the 18+ gate clears it too. The consent grant
  // (ageVerified with no method) is the member's own 18+ confirmation and never touches it.
  const idVerified =
    patch.ageVerified === true && patch.ageMethod !== undefined
      ? true
      : patch.ageVerified === false
        ? false
        : undefined;
  const next: Session = { ...session, ...patch, ...(idVerified !== undefined ? { idVerified } : {}) };
  if (authMode() === 'demo') {
    cookies().set(DEMO_COOKIE, await signSession(next), demoCookieOptions);
    return next;
  }
  const admin = createAdminClient();
  if (!admin) throw new Error('SUPABASE_SERVICE_ROLE_KEY is required to update gate state.');
  const { error } = await admin.auth.admin.updateUserById(session.userId, {
    app_metadata: {
      ...(patch.consentAt !== undefined ? { consent_at: patch.consentAt } : {}),
      ...(patch.ageVerified !== undefined ? { age_verified: patch.ageVerified } : {}),
      // Granting 18+ also closes any open re-check and releases its bound session.
      ...(patch.ageVerified === true ? { age_recheck: false, age_recheck_session: null } : {}),
      ...(patch.ageMethod !== undefined ? { age_method: patch.ageMethod } : {}),
      ...(idVerified !== undefined ? { id_verified: idVerified } : {}),
    },
  });
  if (error) throw error;
  // Keep the users-table verified columns in step with the gate so search and the badge stay correct.
  if (patch.ageVerified !== undefined) await syncUserAgeVerified(session.userId, patch.ageVerified);
  if (idVerified !== undefined) await syncUserIdVerified(session.userId, idVerified);
  return next;
}

/** Demo-only: create a session for a provider without any real identity check. */
export async function demoSignIn(provider: AuthProvider, email?: string): Promise<Session> {
  if (authMode() !== 'demo') throw new Error('demoSignIn is only available in demo mode');
  const s: Session = {
    userId: `demo_${crypto.randomUUID()}`,
    provider,
    email: email ?? null,
    anonymous: provider === 'anonymous',
    consentAt: null,
    ageVerified: false,
    ageMethod: null,
    idVerified: false,
  };
  cookies().set(DEMO_COOKIE, await signSession(s), demoCookieOptions);
  return s;
}

export async function signOutServer() {
  if (authMode() === 'demo') {
    cookies().set(DEMO_COOKIE, '', { ...demoCookieOptions, maxAge: 0 });
    return;
  }
  await createSupabase()?.auth.signOut();
}

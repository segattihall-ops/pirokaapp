import { HomeClient } from '@/components/home/home-client';
import { authMode } from '@/lib/auth/mode';
import { safeNextPath } from '@/lib/auth/next-path';

export const dynamic = 'force-dynamic';

/**
 * Homepage — live map background, chat sign-up, 18+ consent and face age check.
 * Spec: design_handoff/design/Piroka Homepage.dc.html. `?gate=1` means the visitor was
 * redirected here from a protected route and needs to finish the check-in.
 */
export default function HomePage({
  searchParams,
}: {
  searchParams: {
    gate?: string;
    signup?: string;
    next?: string;
    auth_error?: string;
    error_description?: string;
    error?: string;
  };
}) {
  // `auth_error` comes from /auth/callback; `error_description`/`error` when Supabase sends a
  // failed sign-in straight back to the Site URL.
  const authError = searchParams.auth_error || searchParams.error_description || searchParams.error || null;
  // `signup=1` is the create-account intent the in-app register banners carry: an anonymous
  // visitor who taps "Create a free account" must land on account creation, not be resumed
  // as a returning guest (whose only visible account action was the Log in form).
  // `next` is the deep link the gate interrupted (middleware carries it here).
  // Validated to a same-origin path so the entry flow can land the member on
  // the page they actually asked for, never on an attacker-chosen host.
  const nextPath = safeNextPath(searchParams.next);
  return (
    <HomeClient
      gated={searchParams.gate === '1'}
      nextPath={nextPath}
      signup={searchParams.signup === '1'}
      demo={authMode() === 'demo'}
      authError={authError}
    />
  );
}

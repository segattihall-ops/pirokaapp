import 'server-only';
import { supabaseAdmin } from './client';
import type { Session } from '@/lib/auth/types';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type AdminClient = typeof supabaseAdmin;

/** The public.users row an ensure creates for a session. Pure, so tests can pin it. */
export function userRowForSession(session: Session): {
  id: string;
  auth_provider: Session['provider'];
  email: string | null;
} {
  return {
    id: session.userId,
    auth_provider: session.provider,
    // Never write an empty-string email. users.email is UNIQUE: one '' row blocks
    // every later no-email account (anonymous, some OAuth) with a unique violation
    // on the email index, which ON CONFLICT (id) does not absorb. NULLs never collide.
    email: session.email?.trim() ? session.email : null,
  };
}

/** The auth trigger normally creates the row; this covers users created before it existed. */
export async function ensureUserRow(session: Session, db: AdminClient = supabaseAdmin): Promise<void> {
  if (!db) return;
  // Demo sessions carry a synthetic `demo_…` id that is not a uuid: no row can ever
  // exist for one, and the upsert would fail on the id type every time. Skip quietly.
  if (!UUID_RE.test(session.userId)) return;
  const { error } = await db
    .from('users')
    .upsert(userRowForSession(session), { onConflict: 'id', ignoreDuplicates: true });
  // A failed ensure must not stay silent: without this row, every FK-bearing write for
  // the user (locations, photos, …) fails downstream with a misleading FK error.
  if (error) {
    console.error('ensureUserRow failed for', session.userId, error.message);
    return;
  }
  await ensureFoundingAmbassador(session);
}

/**
 * Founding ambassador association (owner rule, Dec 19, 2026): a founding waitlist signup's email
 * IS their ambassador association. When a registered account's email matches a row in
 * public.waitlist, the member is a founding ambassador by that match. No application form, no
 * acceptance step. The association is created here, on the ensure-user-row path, in 'open' state
 * with source 'waitlist' and the waitlist row's city. Activation to 'active' still waits on
 * completed ID verification (Didit), enforced by the admin activation gate.
 *
 * Idempotent: the live-row check plus the partial unique index on ambassadors (one live row per
 * member) mean the insert lands at most once. Runs on the ensure path only for registered
 * accounts carrying an email.
 */
export async function ensureFoundingAmbassador(session: Session): Promise<void> {
  if (!supabaseAdmin) return;
  const email = session.email?.trim().toLowerCase();
  if (!email || session.anonymous) return;

  const { data: live } = await supabaseAdmin
    .from('ambassadors')
    .select('id')
    .eq('user_id', session.userId)
    .in('status', ['open', 'active'])
    .limit(1);
  if (live && live.length > 0) return;

  // Case-insensitive exact match on the waitlist email (LIKE specials in the address escaped).
  const { data: wl } = await supabaseAdmin
    .from('waitlist')
    .select('city')
    .ilike('email', email.replace(/[%_\\]/g, '\\$&'))
    .not('city', 'is', null)
    .limit(1)
    .maybeSingle();
  if (!wl?.city) return;

  const { data: u } = await supabaseAdmin
    .from('users')
    .select('handle')
    .eq('id', session.userId)
    .maybeSingle();

  const { error } = await supabaseAdmin.from('ambassadors').insert({
    user_id: session.userId,
    handle: u?.handle ?? null,
    city: wl.city,
    status: 'open',
    source: 'waitlist',
  });
  // 23505 = a live row appeared concurrently (the partial unique index). That is the goal state.
  if (error && error.code !== '23505') {
    console.error('ensureFoundingAmbassador failed for', session.userId, error.message);
  }
}

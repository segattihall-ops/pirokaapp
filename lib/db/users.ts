import 'server-only';
import { supabaseAdmin } from './client';
import type { Session } from '@/lib/auth/types';

/** The auth trigger normally creates the row; this covers users created before it existed. */
export async function ensureUserRow(session: Session): Promise<void> {
  if (!supabaseAdmin) return;
  const { error } = await supabaseAdmin
    .from('users')
    .upsert(
      {
        id: session.userId,
        auth_provider: session.provider,
        // Never write an empty-string email. users.email is UNIQUE: one '' row blocks
        // every later no-email account (anonymous, some OAuth) with a unique violation
        // on the email index, which ON CONFLICT (id) does not absorb. NULLs never collide.
        email: session.email?.trim() ? session.email : null,
      },
      { onConflict: 'id', ignoreDuplicates: true },
    );
  // A failed ensure must not stay silent: without this row, every FK-bearing write for
  // the user (locations, photos, …) fails downstream with a misleading FK error.
  if (error) console.error('ensureUserRow failed for', session.userId, error.message);
}

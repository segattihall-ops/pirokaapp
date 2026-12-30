export type AuthProvider = 'google' | 'facebook' | 'email' | 'anonymous';

/** The only session facts the app needs. Never carries raw location, never the age itself. */
export type Session = {
  userId: string;
  provider: AuthProvider;
  email: string | null;
  anonymous: boolean;
  /** Both consent checkboxes accepted (ISO timestamp) — required before the age check. */
  consentAt: string | null;
  /**
   * The 18+ gate fact. Since Dec 30, 2026 (owner order, "faca como o Sniffies") the gate
   * is the member's own confirmation — the DOB gate at entry plus the "I'm 18 or older"
   * consent checkbox — so consent sets this true for registered accounts. A provider ID
   * check no longer sits in the signup path.
   */
  ageVerified: boolean;
  /** How the age check was passed; informational only. */
  ageMethod: 'face' | 'id' | null;
  /**
   * The separate ID-verified fact (077): true only when a provider ID check (Didit)
   * approved this member. It gates the overlay features — explicit photos, the health
   * card, the verified-humans filter, ambassador activation — never signup or messaging.
   * Mirrored on public.users.id_verified for reads about other members.
   */
  idVerified: boolean;
};

export type AuthMode = 'supabase' | 'demo';

/** Where the gate sends people who are signed in but not yet allowed in. */
export const GATE_PATH = '/?gate=1';
export const AFTER_GATE_PATH = '/onboarding';
export const APP_PATH = '/app/map';

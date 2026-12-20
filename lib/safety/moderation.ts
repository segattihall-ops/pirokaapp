/**
 * Moderation ladder state and reversal, as pure decisions (the hold.ts pattern:
 * routes and DB helpers consume these, tests pin them without a database).
 *
 * The ladder is warn → limit → suspend → remove (app/api/admin/mod-action).
 * The member facing promise for the limit rung lives on the Account standing
 * page (messages catalog, help.standing.limitedBody): "Messaging new people
 * paused for 7 days." Everything in this file enforces exactly that, no more:
 * a limited member keeps their profile, their place on the map and their
 * existing conversations. Hiding and sign in bans belong to the suspend and
 * remove rungs, whose copy says so.
 */

export type ModStepDb = 'warning' | 'limited' | 'suspended' | 'removed';

export const MOD_STEPS_DB: readonly ModStepDb[] = ['warning', 'limited', 'suspended', 'removed'];

/** The refusal a limited member gets when they try to open a conversation with someone new. */
export const LIMIT_NEW_CHAT_ERROR = 'New conversations are paused while your account is limited';

/**
 * Is this member limited right now? Read time derivation, no job involved: the
 * member's current step must be 'limited' and the limit action that set it
 * must still be inside its window. Once expires_at passes, the pause lifts
 * itself the next time anything reads the state. A later step (warn, suspend,
 * remove, or a reversal clearing mod_step) supersedes the limit, because
 * mod_step only ever holds the latest step.
 */
export function isLimitedNow(
  input: { modStep: string | null; limitExpiresAt: string | null },
  now: Date,
): boolean {
  if (input.modStep !== 'limited') return false;
  if (!input.limitExpiresAt) return false;
  const until = new Date(input.limitExpiresAt).getTime();
  return Number.isFinite(until) && until > now.getTime();
}

export type ModActionRow = {
  id: string;
  user_id: string;
  step: ModStepDb;
  reason: string;
  rule_ref: string;
  created_at: string;
  expires_at: string | null;
  reversed_at: string | null;
};

/**
 * The action an appeal or a restore acts on: the member's most recent action
 * that has not been reversed. Rows arrive newest first.
 */
export function governingAction(actions: ModActionRow[]): ModActionRow | null {
  return actions.find((a) => !a.reversed_at) ?? null;
}

/**
 * Which action a new appeal attaches to: the most recent action that has no
 * appeal yet. The appeals table keys one row per action (its primary key), so
 * an action can be appealed exactly once, as the standing copy promises.
 */
export function appealTarget(
  actions: ModActionRow[],
  appealedActionIds: ReadonlySet<string>,
): ModActionRow | null {
  return actions.find((a) => !appealedActionIds.has(a.id)) ?? null;
}

export type ReversalUsersPatch = {
  mod_step?: null;
  deleted_at?: null;
  visibility?: 'neighborhood' | 'hidden';
};

export type ReversalPlan = {
  /** Patch for public.users. Empty when the action is not the governing one. */
  users: ReversalUsersPatch;
  /** Auth ban to set, or null to leave the ban untouched. */
  banDuration: 'none' | null;
  /** True when the reversed action governed the member's current state. */
  restoresState: boolean;
};

/**
 * What reversing one action puts back. Only the governing action (the latest
 * unreversed one) holds live state, so only its reversal restores anything;
 * reversing an older action is a record correction and changes nothing the
 * member can feel. Visibility returns to the default neighbourhood view,
 * unless a protective hold is active, because the hold owns the hidden state
 * until it is released on its own path.
 */
export function reversalPlan(input: {
  action: ModActionRow;
  isGoverning: boolean;
  holdActive: boolean;
}): ReversalPlan {
  if (!input.isGoverning) return { users: {}, banDuration: null, restoresState: false };
  const users: ReversalUsersPatch = { mod_step: null };
  let banDuration: 'none' | null = null;
  if (input.action.step === 'removed') {
    users.deleted_at = null;
    users.visibility = input.holdActive ? 'hidden' : 'neighborhood';
    banDuration = 'none';
  } else if (input.action.step === 'suspended') {
    users.visibility = input.holdActive ? 'hidden' : 'neighborhood';
    banDuration = 'none';
  }
  return { users, banDuration, restoresState: true };
}

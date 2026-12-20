import 'server-only';
import { supabaseAdmin } from '@/lib/db/client';
import { isMissingSchema } from '@/lib/db/schema-errors';
import {
  appealTarget,
  governingAction,
  isLimitedNow,
  reversalPlan,
  type ModActionRow,
} from './moderation';

type Db = NonNullable<typeof supabaseAdmin>;

const ACTION_COLS = 'id, user_id, step, reason, rule_ref, created_at, expires_at, reversed_at';
const ACTION_COLS_LEGACY = 'id, user_id, step, reason, rule_ref, created_at, expires_at';

/** A member's moderation actions, newest first. Falls back to the pre-069 column set. */
export async function listModActions(db: Db, userId: string, limit = 50): Promise<ModActionRow[]> {
  const full = await db
    .from('mod_actions')
    .select(ACTION_COLS)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (!full.error) return (full.data ?? []) as unknown as ModActionRow[];
  if (!isMissingSchema(full.error)) {
    console.error('mod actions lookup failed', full.error.code, full.error.message);
    return [];
  }
  const legacy = await db
    .from('mod_actions')
    .select(ACTION_COLS_LEGACY)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (legacy.error) {
    console.error('mod actions lookup failed', legacy.error.code, legacy.error.message);
    return [];
  }
  return ((legacy.data ?? []) as unknown as Omit<ModActionRow, 'reversed_at'>[]).map((a) => ({
    ...a,
    reversed_at: null,
  }));
}

export type LimitState = { limited: boolean; until: string | null; actionId: string | null };

/**
 * The limit rung, read live: users.mod_step says which step governs, the
 * action row says until when. An expired limit restricts nothing, with no
 * cleanup job involved.
 */
export async function getLimitState(db: Db, userId: string, now = new Date()): Promise<LimitState> {
  const { data: user } = await db.from('users').select('mod_step').eq('id', userId).maybeSingle();
  if (user?.mod_step !== 'limited') return { limited: false, until: null, actionId: null };
  const actions = await listModActions(db, userId, 10);
  const limit = actions.find((a) => a.step === 'limited' && !a.reversed_at);
  const until = limit?.expires_at ?? null;
  return {
    limited: isLimitedNow({ modStep: user.mod_step, limitExpiresAt: until }, now),
    until,
    actionId: limit?.id ?? null,
  };
}

export type Standing = {
  step: string | null;
  holdActive: boolean;
  deleted: boolean;
  limitedUntil: string | null;
  action: ModActionRow | null;
  appeals: { actionId: string; status: string; createdAt: string }[];
};

/** Everything the Account standing page renders: the real step, the governing action, the appeals. */
export async function getStanding(db: Db, userId: string): Promise<Standing> {
  const [{ data: user }, actions] = await Promise.all([
    db.from('users').select('mod_step, safety_hold_at, deleted_at').eq('id', userId).maybeSingle(),
    listModActions(db, userId),
  ]);
  const governing = governingAction(actions);
  const limit = await getLimitState(db, userId);
  let appeals: Standing['appeals'] = [];
  if (actions.length) {
    const { data } = await db
      .from('appeals')
      .select('action_id, status, created_at')
      .in(
        'action_id',
        actions.map((a) => a.id),
      )
      .order('created_at', { ascending: false });
    appeals = (data ?? []).map((a) => ({
      actionId: a.action_id as string,
      status: a.status as string,
      createdAt: a.created_at as string,
    }));
  }
  return {
    step: (user?.mod_step as string | null) ?? null,
    holdActive: Boolean(user?.safety_hold_at),
    deleted: Boolean(user?.deleted_at),
    limitedUntil: limit.limited ? limit.until : null,
    action: governing,
    appeals,
  };
}

export type FileAppealOutcome =
  | { filed: true; actionId: string }
  | { filed: false; reason: 'no_action' | 'already_appealed' | 'error' };

/**
 * Files one appeal for a member against their most recent unappealed action.
 * Shared by the signed in form and the public form, so both paths behave the
 * same. One appeal per action is structural (the appeals primary key).
 */
export async function fileAppeal(
  db: Db,
  args: { userId: string; body: string; actorId: string | null },
): Promise<FileAppealOutcome> {
  const actions = await listModActions(db, args.userId);
  if (!actions.length) return { filed: false, reason: 'no_action' };
  const { data: existing } = await db
    .from('appeals')
    .select('action_id')
    .in(
      'action_id',
      actions.map((a) => a.id),
    );
  const appealed = new Set((existing ?? []).map((a) => a.action_id as string));
  const target = appealTarget(actions, appealed);
  if (!target) return { filed: false, reason: 'already_appealed' };
  const { error } = await db
    .from('appeals')
    .insert({ action_id: target.id, body: args.body, status: 'pending' });
  if (error) {
    console.error('appeal insert failed', error.code, error.message);
    return { filed: false, reason: 'error' };
  }
  await db.from('audit_log').insert({
    actor_id: args.actorId,
    action: 'appeal.filed',
    target: target.id,
    target_user_id: args.userId,
    details: { step: target.step },
  });
  return { filed: true, actionId: target.id };
}

export type ReverseOutcome =
  | { outcome: 'reversed'; restoredState: boolean; step: string; userId: string }
  | { outcome: 'not_found' | 'already_reversed' };

/**
 * Reverses one moderation action: marks it reversed and, when it is the
 * governing action, puts back what it took (the deletion, the hidden profile,
 * the sign in ban, the step itself). Used by the admin restore step and by a
 * granted appeal, so both paths restore in exactly the same way.
 */
export async function reverseModAction(
  db: Db,
  args: { actionId: string; actorId: string; source: 'appeal' | 'admin' },
): Promise<ReverseOutcome> {
  const actions0 = await db
    .from('mod_actions')
    .select(ACTION_COLS)
    .eq('id', args.actionId)
    .maybeSingle();
  let action = actions0.data as unknown as ModActionRow | null;
  if (actions0.error && isMissingSchema(actions0.error)) {
    const legacy = await db
      .from('mod_actions')
      .select(ACTION_COLS_LEGACY)
      .eq('id', args.actionId)
      .maybeSingle();
    action = legacy.data
      ? { ...(legacy.data as unknown as Omit<ModActionRow, 'reversed_at'>), reversed_at: null }
      : null;
  }
  if (!action) return { outcome: 'not_found' };
  if (action.reversed_at) return { outcome: 'already_reversed' };

  const siblings = await listModActions(db, action.user_id);
  const isGoverning = governingAction(siblings)?.id === action.id;
  const { data: user } = await db
    .from('users')
    .select('safety_hold_at')
    .eq('id', action.user_id)
    .maybeSingle();
  const plan = reversalPlan({ action, isGoverning, holdActive: Boolean(user?.safety_hold_at) });

  if (plan.restoresState && Object.keys(plan.users).length) {
    const { error } = await db.from('users').update(plan.users).eq('id', action.user_id);
    if (error) console.error('mod reversal user update failed', error.message);
  }
  if (plan.banDuration) {
    const { error } = await db.auth.admin.updateUserById(action.user_id, {
      ban_duration: plan.banDuration,
    });
    if (error) console.error('mod reversal auth unban failed', error.message);
  }

  const { error: markError } = await db
    .from('mod_actions')
    .update({ reversed_at: new Date().toISOString(), reversed_by: args.actorId })
    .eq('id', action.id);
  if (markError && !isMissingSchema(markError))
    console.error('mod reversal mark failed', markError.message);

  await db.from('audit_log').insert({
    actor_id: args.actorId,
    action: 'mod.reversed',
    target: action.id,
    target_user_id: action.user_id,
    details: { step: action.step, source: args.source, restoredState: plan.restoresState },
  });

  return { outcome: 'reversed', restoredState: plan.restoresState, step: action.step, userId: action.user_id };
}

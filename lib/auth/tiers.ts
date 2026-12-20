import 'server-only';
import { supabaseAdmin } from '@/lib/db/client';
import type { Session } from './types';
import { effectivePlanNow } from '@/lib/billing/launch';
import { hasFeature, type Feature } from '@/lib/billing/feature-gates';
import { isPaid } from '@/lib/billing/plans';

/**
 * The owner's three access levels (ACCESS-TIERS-MATRIX.md, all rows approved by
 * the owner Dec 17, 2026):
 *
 *  - anonymous  — no account; entered through the 18+ consent card. No photos
 *    anywhere, no group posting, no participation.
 *  - registered — a free account (any non-anonymous provider).
 *  - paid       — a registered account whose STORED plan is a paid value ('plus' or
 *                 'premium'; one single paid plan since Dec 20, 2026, both values mean paid).
 *
 * The tier reads the stored plan only: billing is off, and this module never
 * writes billing state. Today every registered account resolves to
 * 'registered', because no stored plan is paid while billing is off.
 *
 * Paid FEATURE checks are a separate question from the tier label: the matrix's
 * launch mechanics (DECIDED) keep launch all-access in force while it lasts,
 * so a Paid row is enforced through effectivePlanNow — everyone passes during
 * the launch window, and the stored plan decides the day it closes. The tier
 * floor still applies on top: an anonymous session never passes a Paid check.
 */
export type AccessTier = 'anonymous' | 'registered' | 'paid';

export function accessTier(session: Session | null, storedPlan?: string | null): AccessTier {
  if (!session || session.provider === 'anonymous') return 'anonymous';
  return isPaid(storedPlan) ? 'paid' : 'registered';
}

/** True for any signed-in session with a real account (the Registered floor). */
export function isRegistered(session: Session | null): session is Session {
  return Boolean(session) && session!.provider !== 'anonymous';
}

/** The member's stored plan ('free' | 'plus' | 'premium'), or null when unreadable. */
export async function storedPlanOf(userId: string): Promise<string | null> {
  if (!supabaseAdmin) return null;
  const { data } = await supabaseAdmin.from('users').select('plan').eq('id', userId).maybeSingle();
  return (data?.plan as string | null) ?? null;
}

/**
 * Paid-row check for one member: registered AND the effective plan (launch
 * all-access aware) carries the feature — or, without a feature key, any paid
 * effective plan. Fails closed for anonymous and unknown viewers.
 */
export async function paidAccess(session: Session | null, feature?: Feature): Promise<boolean> {
  if (!isRegistered(session)) return false;
  const eff = effectivePlanNow(await storedPlanOf(session.userId));
  return feature ? hasFeature(eff, feature) : eff !== 'free';
}

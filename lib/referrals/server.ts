import 'server-only';
import { createHash } from 'crypto';
import { supabaseAdmin } from '@/lib/db/client';
import {
  CITY_OPEN_GOAL,
  FALLBACK_CITY,
  LAUNCH_CITIES,
  launchCityByName,
  nearestLaunchCity,
  type LaunchCity,
} from '@/lib/geo/cities';
import { parseStoredPoint } from '@/lib/geo/point';
import { countConfirmedWaitlistReferrals, type WaitlistReferralRow } from './message';

/**
 * Referrals (FEATURES §9 "Invite friends"). Each member has one stable invite code. A friend who
 * lands with `?ref=CODE` and finishes onboarding is attributed to the referrer once (migration 050
 * makes that one-per-member). The reward, a month of the paid plan for both, is recorded as owed on the
 * signup row; granting it is deferred while launch all-access gives everyone the paid plan anyway.
 */

const CODE_RE = /^[A-Z0-9]{6,12}$/;

/** A stable 8-char code derived from the member id (DB uniqueness still has the final say). */
function deriveCode(userId: string): string {
  const hex = createHash('sha256').update(userId).digest('hex').slice(0, 16);
  return BigInt(`0x${hex}`).toString(36).toUpperCase().padStart(8, '0').slice(0, 8);
}

/** The member's invite code, creating it on first ask. Null only when the DB is unreachable. */
export async function getOrCreateMyCode(userId: string): Promise<string | null> {
  if (!supabaseAdmin) return null;
  const existing = await supabaseAdmin
    .from('referral_codes')
    .select('code')
    .eq('user_id', userId)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();
  if (existing.data?.code) return existing.data.code;

  // Try the derived code, then a couple of salted fallbacks if another member already holds it.
  for (let attempt = 0; attempt < 3; attempt++) {
    const code =
      attempt === 0 ? deriveCode(userId) : deriveCode(`${userId}:${attempt}`).slice(0, 7) + attempt;
    const { error } = await supabaseAdmin
      .from('referral_codes')
      .insert({ user_id: userId, code, reward_credits: 0 });
    if (!error) return code;
    if (error.code !== '23505') return null; // real error
    // 23505 on user_id (row already made concurrently) → read it back
    const again = await supabaseAdmin
      .from('referral_codes')
      .select('code')
      .eq('user_id', userId)
      .limit(1)
      .maybeSingle();
    if (again.data?.code) return again.data.code;
    // otherwise the code collided with another member's — loop and salt
  }
  return null;
}

/** How many friends this member has brought in. */
export async function myReferralCount(userId: string): Promise<number> {
  if (!supabaseAdmin) return 0;
  const { count } = await supabaseAdmin
    .from('referral_signups')
    .select('id', { count: 'exact', head: true })
    .eq('referrer_id', userId);
  return count ?? 0;
}

/**
 * Confirmed founding list referrals for this member: waitlist signups that arrived
 * through the member's referral code, deduplicated by email, the member's own signup
 * excluded. This is the count that runs toward the gift card milestone in the
 * Ambassador Terms.
 */
export async function myWaitlistReferralCount(userId: string, code: string): Promise<number> {
  if (!supabaseAdmin || !code) return 0;
  const [{ data: rows }, { data: me }] = await Promise.all([
    supabaseAdmin.from('waitlist').select('email, referred_by').ilike('referred_by', code),
    supabaseAdmin.from('users').select('email').eq('id', userId).maybeSingle(),
  ]);
  return countConfirmedWaitlistReferrals(
    (rows ?? []) as WaitlistReferralRow[],
    code,
    (me?.email as string | null) ?? null,
  );
}

export type CityProgress = {
  slug: string;
  name: string;
  verified: number;
  goal: number;
  remaining: number;
};

/**
 * ID verified profiles per launch city, read from the data model exactly as it
 * stands today. Verified is the canonical boolean on public.users, `age_verified`,
 * the mirror every Didit grant and clear writes (migration 068 made it the one
 * source of truth; `verified_at` is its timestamp). A profile has no city column:
 * its city is the launch city nearest its published position in public.locations,
 * the same resolution the open chat room uses for a member (nearestLaunchCity).
 * Locations rows live on the 24 hour retention clock (migration 072), so the count
 * is verified profiles with a live published position in the city right now.
 * Deleted accounts never count. No new tables, no stored counters.
 */
async function verifiedCountsByCity(): Promise<Map<string, number>> {
  const counts = new Map<string, number>(LAUNCH_CITIES.map((c) => [c.slug, 0]));
  if (!supabaseAdmin) return counts;
  const { data: verified } = await supabaseAdmin
    .from('users')
    .select('id')
    .eq('age_verified', true)
    .is('deleted_at', null);
  const ids = (verified ?? []).map((u) => u.id as string);
  if (!ids.length) return counts;
  const { data: locs } = await supabaseAdmin
    .from('locations')
    .select('user_id, public_geo')
    .in('user_id', ids);
  for (const row of locs ?? []) {
    const p = parseStoredPoint(row.public_geo);
    if (!p) continue;
    const city = nearestLaunchCity(p.lat, p.lon);
    counts.set(city.slug, (counts.get(city.slug) ?? 0) + 1);
  }
  return counts;
}

/**
 * The launch city a member's progress bar speaks for: their own published
 * position when they have one, else the city they declared on the founding
 * waitlist (the same row the founding ambassador association reads), else the
 * launch market, Dallas.
 */
async function myLaunchCity(userId: string): Promise<LaunchCity> {
  if (!supabaseAdmin) return FALLBACK_CITY;
  const { data: loc } = await supabaseAdmin
    .from('locations')
    .select('public_geo')
    .eq('user_id', userId)
    .maybeSingle();
  const p = parseStoredPoint(loc?.public_geo);
  if (p) return nearestLaunchCity(p.lat, p.lon);

  const { data: me } = await supabaseAdmin.from('users').select('email').eq('id', userId).maybeSingle();
  const email = ((me?.email as string | null) ?? '').trim().toLowerCase();
  if (email) {
    const { data: wl } = await supabaseAdmin
      .from('waitlist')
      .select('city')
      .ilike('email', email.replace(/[%_\\]/g, '\\$&'))
      .not('city', 'is', null)
      .limit(1)
      .maybeSingle();
    const city = launchCityByName((wl?.city as string | null) ?? null);
    if (city) return city;
  }
  return FALLBACK_CITY;
}

/** The signed-in member's city opening progress: real verified count against the 300 goal. */
export async function myCityProgress(userId: string): Promise<CityProgress | null> {
  if (!supabaseAdmin) return null;
  const [city, counts] = await Promise.all([myLaunchCity(userId), verifiedCountsByCity()]);
  const verified = counts.get(city.slug) ?? 0;
  return {
    slug: city.slug,
    name: city.name,
    verified,
    goal: CITY_OPEN_GOAL,
    remaining: Math.max(0, CITY_OPEN_GOAL - verified),
  };
}

/**
 * Attribute a freshly-onboarded member to the referrer behind `code`. Safe to call more than once
 * (migration 050 guards the second insert) and never throws — attribution must not block onboarding.
 */
export async function recordReferral(newUserId: string, code: string): Promise<void> {
  try {
    const c = (code ?? '').trim().toUpperCase();
    if (!supabaseAdmin || !CODE_RE.test(c)) return;

    const { data: rc } = await supabaseAdmin
      .from('referral_codes')
      .select('id, user_id, active, expires_at, max_uses, used_count')
      .eq('code', c)
      .maybeSingle();
    if (!rc || rc.active === false) return;
    if (rc.user_id === newUserId) return; // no self-referral
    if (rc.expires_at && Date.parse(rc.expires_at) < Date.now()) return;
    if (rc.max_uses != null && (rc.used_count ?? 0) >= rc.max_uses) return;

    const { error } = await supabaseAdmin.from('referral_signups').insert({
      referrer_id: rc.user_id,
      new_user_id: newUserId,
      referral_code_id: rc.id,
    });
    // Unique violation = already attributed; nothing more to do.
    if (error) return;

    await supabaseAdmin
      .from('referral_codes')
      .update({ used_count: (rc.used_count ?? 0) + 1 })
      .eq('id', rc.id);
  } catch (e) {
    console.error('recordReferral', e);
  }
}

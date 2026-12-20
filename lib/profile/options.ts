/** Shared pick-lists for onboarding and profile editing. Free text is never accepted for these fields. */
import { launchAllAccess } from '@/lib/billing/launch';

export const PRONOUNS = ['he/him', 'she/her', 'they/them', 'he/they', 'she/they', 'any pronouns', 'ask me'];
export const GENDER = [
  'Man',
  'Woman',
  'Trans man',
  'Trans woman',
  'Non-binary',
  'Genderqueer',
  'Genderfluid',
  'Agender',
  'Bigender',
  'Demiboy',
  'Demigirl',
  'Two-Spirit',
  'Intersex',
  'Transmasculine',
  'Transfeminine',
  'Questioning',
  'Butch',
  'Femme',
  'Masc',
  'Androgynous',
];
export const ORIENT = [
  'Gay',
  'Lesbian',
  'Bisexual',
  'Pansexual',
  'Queer',
  'Asexual',
  'Demisexual',
  'Greysexual',
  'Omnisexual',
  'Polysexual',
  'Heteroflexible',
  'Homoflexible',
  'Sapphic',
  'Achillean',
  'Questioning',
  'Straight but curious',
];
export const COMM = [
  'Bear',
  'Cub',
  'Otter',
  'Wolf',
  'Twink',
  'Jock',
  'Daddy',
  'Leather',
  'Drag',
  'Stud',
  'Soft butch',
  'Lipstick',
  'Chubby',
  'Chaser',
  'Geek',
  'Rugged',
  'Poz',
  'Sober',
  'Discreet',
  'Clean-cut',
  'Punk',
  'Latinx',
  'Black & queer',
  'Asian & queer',
  'Deaf',
  'Disabled',
  'Neurodivergent',
  'Polyamorous',
  'Kink-friendly',
  'Newcomer',
];
/** Profile stats pick lists (058). Optional, self-described, never free text. Endowment is a
 * numeric inch value since Dec 20, 2026 (lib/profile/units.ts), no longer a pick list. */
export const CUT_STATUS = ['Cut', 'Uncut', 'Partial'];
export const PRACTICES = [
  'Oral',
  'Anal',
  'Rimming',
  'Toys',
  'Role play',
  'Group',
  'Outdoor',
  'Voyeur',
  'Exhibitionist',
  'Massage',
  'Cuddling',
  'Kissing',
];
export const COMFORT_LEVELS = [
  'Talk first',
  'Meet in public first',
  'Host',
  'Travel',
  'Hotel only',
  'My place',
  'Your place',
  'Car',
  'No pic collectors',
  'Verified only',
];
export const KINKS = [
  'Leather',
  'Rubber',
  'Uniform',
  'Feet',
  'Underwear',
  'Jockstraps',
  'Daddy/son',
  'Bondage',
  'Impact play',
  'Watersports',
  'Pup play',
  'Exhibitionism',
];
export const INTO = ['Right now', 'Dates', 'Hookups', 'Friends', 'Chat', 'Relationship', 'Networking', 'Weekends'];

/**
 * Age in whole years from a stored birth date (YYYY-MM-DD), or null. The birth date itself is
 * server-side only and is never returned by any API; this derived age is all that ever leaves.
 */
export function ageFromBirthDate(birthDate: string | null | undefined, now = new Date()): number | null {
  if (!birthDate || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return null;
  const [y, m, d] = birthDate.split('-').map(Number);
  let age = now.getFullYear() - y;
  const monthDiff = now.getMonth() + 1 - m;
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < d)) age -= 1;
  return age >= 0 && age <= 120 ? age : null;
}

export const SHOW_ME: [string, string][] = [
  ['Men', 'Cis & trans'],
  ['Women', 'Cis & trans'],
  ['Trans women', 'Only'],
  ['Trans men', 'Only'],
  ['Non-binary people', 'All NB identities'],
  ['Everyone', 'Show me all'],
];
export const VIS_OPTS: [string, string][] = [
  ['Neighborhood', '~0.3 mi fuzz'],
  ['Area', '~1 mi fuzz'],
  ['Hidden', 'Not on map'],
];
export const ICONS: [string, string, string, string][] = [
  ['πroka', 'π', 'bg-ink-900', 'text-fg'],
  ['Calculator', '±', 'bg-amber-600', 'text-ink-950'],
  ['Weather', '☀', 'bg-blue-500', 'text-white'],
  ['Notes', '≡', 'bg-yellow-300', 'text-ink-800'],
];

export const HANDLE_RE = /^[\w.-]{2,24}$/;

/**
 * Names nobody may take, because they read as the platform or its team:
 * the brand, staff and function words, plus the close variants the handle
 * rules make possible. The comparison ignores case and the separators the
 * format allows (dots, dashes, underscores), so "p.iroka" and "Admin_" are
 * the same name as "piroka" and "admin" here. A longer handle that merely
 * contains one of these words ("teamplayer") is not reserved.
 */
export const RESERVED_HANDLES: ReadonlySet<string> = new Set([
  'piroka',
  'pirokaapp',
  'pirokateam',
  'pirokasupport',
  'admin',
  'adminteam',
  'support',
  'supportteam',
  'staff',
  'official',
  'team',
  'help',
  'safety',
  'moderator',
  'mod',
  'trustandsafety',
]);

export function isReservedHandle(handle: string): boolean {
  const base = handle.replace(/^@/, '').toLowerCase();
  if (RESERVED_HANDLES.has(base)) return true;
  return RESERVED_HANDLES.has(base.replace(/[._-]+/g, ''));
}

/** Photo slots per plan: main + album. */
export const PHOTO_LIMIT: Record<string, number> = { anonymous: 6, free: 3, plus: 6, premium: 6 };

/**
 * Plan used for feature limits. While πroka is in testing, anonymous members get every tier's
 * limits so the whole product can be exercised without a subscription; during the launch all-access
 * window every member does.
 */
export const effectivePlan = (plan: string | null | undefined, authProvider?: string | null) =>
  authProvider === 'anonymous' || launchAllAccess() ? 'premium' : (plan ?? 'free');
export const photoLimit = (plan: string | null | undefined, authProvider?: string | null) =>
  PHOTO_LIMIT[effectivePlan(plan, authProvider)] ?? 3;

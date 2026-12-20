import type { Plan } from './paypal';

export type Feature =
  | 'safemeet'
  | 'pulse'
  | 'advanced_filters'
  | 'priority_support'
  | 'unlimited_favorites'
  | 'custom_status'
  | 'travel_mode';

/**
 * One single paid plan (pricing decision, Dec 20, 2026): there is no Plus/Premium split.
 * The stored values 'plus' and 'premium' both mean "paid", and every paid feature is open
 * to both. A feature is either free for every registered member or part of the paid plan.
 */
const PAID: Plan[] = ['plus', 'premium'];

export const FEATURE_TIERS: Record<Feature, Set<Plan>> = {
  // SafeMeet is a safety feature: the access matrix (item 33, approved Dec 17,
  // 2026) keeps it free for every registered member, never paywalled.
  safemeet: new Set(['free', 'plus', 'premium']),
  pulse: new Set(PAID),
  advanced_filters: new Set(PAID),
  priority_support: new Set(PAID),
  unlimited_favorites: new Set(PAID),
  custom_status: new Set(PAID),
  // Travel is a Paid package in the access matrix (items 39–41, approved
  // Dec 17, 2026). Launch all-access still opens it to everyone while it lasts.
  travel_mode: new Set(PAID),
};

export function hasFeature(plan: Plan, feature: Feature): boolean {
  return FEATURE_TIERS[feature]?.has(plan) ?? false;
}

const ALL_FEATURES: Feature[] = [
  'safemeet',
  'pulse',
  'advanced_filters',
  'priority_support',
  'unlimited_favorites',
  'custom_status',
  'travel_mode',
];

export const PLAN_FEATURES: Record<Plan, Feature[]> = {
  free: ['safemeet'],
  plus: ALL_FEATURES,
  premium: ALL_FEATURES,
};

export const PLAN_NAMES: Record<Plan, string> = {
  free: 'Free',
  plus: 'πroka Paid',
  premium: 'πroka Paid',
};

export const PLAN_DESCRIPTIONS: Record<Plan, string> = {
  free: 'Core features for safe discovery',
  plus: 'Everything πroka offers, one single price',
  premium: 'Everything πroka offers, one single price',
};

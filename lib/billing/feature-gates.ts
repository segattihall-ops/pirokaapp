import type { Plan } from './paypal';

export type Feature =
  | 'safemeet'
  | 'pulse'
  | 'advanced_filters'
  | 'priority_support'
  | 'unlimited_favorites'
  | 'custom_status'
  | 'travel_mode';

export const FEATURE_TIERS: Record<Feature, Set<Plan>> = {
  // SafeMeet is a safety feature: the access matrix (item 33, approved Dec 17,
  // 2026) keeps it free for every registered member, never paywalled.
  safemeet: new Set(['free', 'plus', 'premium']),
  pulse: new Set(['premium']),
  advanced_filters: new Set(['plus', 'premium']),
  priority_support: new Set(['premium']),
  unlimited_favorites: new Set(['plus', 'premium']),
  custom_status: new Set(['plus', 'premium']),
  // Travel is a Paid package in the access matrix (items 39–41, approved
  // Dec 17, 2026). Launch all-access still opens it to everyone while it lasts.
  travel_mode: new Set(['plus', 'premium']),
};

export function hasFeature(plan: Plan, feature: Feature): boolean {
  return FEATURE_TIERS[feature]?.has(plan) ?? false;
}

export const PLAN_FEATURES: Record<Plan, Feature[]> = {
  free: ['safemeet'],
  plus: ['safemeet', 'advanced_filters', 'unlimited_favorites', 'custom_status', 'travel_mode'],
  premium: [
    'safemeet',
    'pulse',
    'advanced_filters',
    'priority_support',
    'unlimited_favorites',
    'custom_status',
    'travel_mode',
  ],
};

export const PLAN_NAMES: Record<Plan, string> = {
  free: 'Free',
  plus: 'πroka Plus',
  premium: 'πroka Premium',
};

export const PLAN_PRICES: Record<Exclude<Plan, 'free'>, { monthly: number; yearly: number }> = {
  plus: { monthly: 5, yearly: 50 },
  premium: { monthly: 10, yearly: 100 },
};

export const PLAN_DESCRIPTIONS: Record<Plan, string> = {
  free: 'Core features for safe discovery',
  plus: 'SafeMeet + advanced filters + unlimited favourites',
  premium: 'Everything + Pulse analytics + priority support',
};

/**
 * Plan catalogue — the one place the plan names, prices and feature lists live (FEATURES.md §10).
 * Client-safe: no server imports.
 *
 * Pricing decision, Dec 20, 2026: ONE single paid plan for everyone, one single price.
 * There is no Plus/Premium split anymore. The stored plan values 'plus' and 'premium' still
 * exist in the database and both simply mean "paid": any paid member unlocks everything.
 * Founding waitlist members keep the free period promised at signup (2 months free) and then
 * pay the same single price as everyone. There is no founder price and no locked rate.
 */
export type PaidPlan = 'plus' | 'premium';
export type PlanKey = 'free' | PaidPlan;

/** The single paid plan, as presented to members. Stored values 'plus'/'premium' both map here. */
export const PAID_PLAN_NAME = 'πroka Paid';
export const PAID_PLAN_LABEL = 'Paid';

/** Monthly list price of the single paid plan (USD). Both stored paid values price the same. */
export const PLAN_PRICE_USD: Record<PaidPlan, number> = { plus: 12.99, premium: 12.99 };

/** New subscribers get 1 week free before the first charge. */
export const PLAN_TRIAL = { days: 7, label: '1 week free' } as const;

export type PlanPeriodKey = 'week' | 'month' | 'quarter' | 'half';

/**
 * The single price ladder, by period. One plan, four periods, the same for everyone.
 * perMonth is the effective monthly cost of the period, for display next to longer periods.
 */
export const PLAN_PERIODS: {
  key: PlanPeriodKey;
  label: string;
  price: number;
  priceLabel: string;
  perMonth: number | null;
  saving: string | null;
}[] = [
  { key: 'week', label: '1 week', price: 7.99, priceLabel: '$7.99', perMonth: null, saving: null },
  { key: 'month', label: '1 month', price: 12.99, priceLabel: '$12.99', perMonth: 12.99, saving: null },
  {
    key: 'quarter',
    label: '3 months',
    price: 29.99,
    priceLabel: '$29.99',
    perMonth: 10.0,
    saving: 'about 23% less than paying monthly',
  },
  {
    key: 'half',
    label: '6 months',
    price: 49.99,
    priceLabel: '$49.99',
    perMonth: 8.33,
    saving: 'about 36% less than paying monthly',
  },
];

export const PLAN_CATALOG: {
  key: PlanKey;
  name: string;
  mark: '' | '✚' | '★';
  price: string;
  tagline: string;
  features: string[];
}[] = [
  {
    key: 'free',
    name: 'Free',
    mark: '',
    price: '$0',
    tagline: 'Core features are free forever.',
    features: ['Live map and chat', 'Filters', 'Communities and events', 'SafeMeet', '2 album photos'],
  },
  {
    key: 'plus',
    name: PAID_PLAN_LABEL,
    mark: '★',
    price: '$12.99/mo',
    tagline: 'Everything πroka offers, for one single price.',
    features: [
      '60+ identity filters and saved filter sets',
      'Travel mode and saved trips',
      'Unlimited history and favorites',
      '5 album photos',
      'Your type and match scores',
      'Desperate alerts',
      'Favorite online alerts',
      'Who viewed or liked you',
      'πroka Pulse intelligence',
      'Priority support',
    ],
  },
];

export type PlanPeriod = (typeof PLAN_PERIODS)[number];

export const isPlanPeriodKey = (v: unknown): v is PlanPeriodKey =>
  v === 'week' || v === 'month' || v === 'quarter' || v === 'half';

export const periodByKey = (key: PlanPeriodKey): PlanPeriod =>
  PLAN_PERIODS.find((p) => p.key === key) ?? PLAN_PERIODS[1];

export const periodLabel = (key: string | null | undefined): string =>
  isPlanPeriodKey(key) ? periodByKey(key).label : '';

export const planLabel = (p: string | null | undefined) =>
  p === 'plus' || p === 'premium' ? PAID_PLAN_LABEL : p === 'anonymous' ? 'Anonymous' : 'Free';

export const isPaid = (p: string | null | undefined): p is PaidPlan => p === 'plus' || p === 'premium';

export const fmtDay = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric' }) : '';

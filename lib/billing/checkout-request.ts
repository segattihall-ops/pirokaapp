import { isPlanPeriodKey, periodByKey, type PlanPeriodKey } from './plans';

/**
 * Checkout request parsing, shared by the checkout route and its tests. The member's chosen
 * period is the identity of a checkout: it decides the price shown, the amount the sale is
 * recorded with, and the period stamped on the receipt. Before Dec 22, 2026 the checkout only
 * carried a plan name and every period collapsed to the monthly price; now the period flows
 * from plan selection through this parse, the checkout response, the subscribe confirmation
 * and the sale webhook, end to end.
 */
export type CheckoutResolution = {
  period: PlanPeriodKey;
  price: number;
  priceLabel: string;
  periodLabel: string;
};

export function resolveCheckoutPeriod(body: unknown): CheckoutResolution | null {
  const b = (body ?? {}) as { period?: unknown; plan?: unknown };
  // New clients send `period`. Legacy bodies carried only a plan name; both stored paid
  // values name the same single plan, whose default period is the month.
  const period: PlanPeriodKey | null = isPlanPeriodKey(b.period)
    ? b.period
    : b.plan === 'plus' || b.plan === 'premium'
      ? 'month'
      : null;
  if (!period) return null;
  const p = periodByKey(period);
  return { period, price: p.price, priceLabel: p.priceLabel, periodLabel: p.label };
}

/** The period a subscribe confirmation carries; absent means the checkout predates periods. */
export function parseSubscribePeriod(body: unknown): PlanPeriodKey | null {
  const b = (body ?? {}) as { period?: unknown };
  return isPlanPeriodKey(b.period) ? b.period : null;
}

/**
 * Refund and chargeback state handling (structure built Dec 22, 2026, ahead of the approved
 * processor). Pure transitions only: when the processor's webhooks are connected, the webhook
 * translates its events into these kinds and statuses and calls recordPaymentDispute
 * (lib/billing/disputes-server.ts), which persists the row and applies the payment status
 * decided here. No processor is wired to this yet.
 */

export type DisputeKind = 'refund' | 'chargeback';
export type DisputeStatus = 'opened' | 'under_review' | 'won' | 'lost' | 'refunded' | 'closed';

export const DISPUTE_KINDS: DisputeKind[] = ['refund', 'chargeback'];
export const DISPUTE_STATUSES: DisputeStatus[] = [
  'opened',
  'under_review',
  'won',
  'lost',
  'refunded',
  'closed',
];

export const isDisputeKind = (v: unknown): v is DisputeKind => v === 'refund' || v === 'chargeback';
export const isDisputeStatus = (v: unknown): v is DisputeStatus =>
  typeof v === 'string' && (DISPUTE_STATUSES as string[]).includes(v);

/**
 * What a dispute does to the payment row it belongs to. Money states only move on outcomes:
 * a chargeback reverses the sale while it stands (opened, under review, or lost by us);
 * winning a chargeback restores the completed sale; a completed refund marks the payment
 * refunded. An opened refund changes nothing until the money actually moves.
 */
export function paymentStatusForDispute(kind: DisputeKind, status: DisputeStatus): string | null {
  if (kind === 'refund') return status === 'refunded' ? 'REFUNDED' : null;
  // chargeback
  if (status === 'won') return 'COMPLETED';
  if (status === 'opened' || status === 'under_review' || status === 'lost') return 'CHARGEBACK';
  return null;
}

/** A dispute is resolved once it reaches one of these states. */
export function disputeResolved(status: DisputeStatus): boolean {
  return status === 'won' || status === 'lost' || status === 'refunded' || status === 'closed';
}

export const disputeKindLabel = (kind: string) => (kind === 'refund' ? 'Refund' : 'Chargeback');

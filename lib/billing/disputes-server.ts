import 'server-only';
import { supabaseAdmin } from '@/lib/db/client';
import { isMissingSchema } from '@/lib/db/schema-errors';
import {
  disputeResolved,
  isDisputeKind,
  isDisputeStatus,
  paymentStatusForDispute,
  type DisputeKind,
  type DisputeStatus,
} from './disputes';

/**
 * Persistence for refunds and chargebacks (structure, Dec 22, 2026). The approved processor's
 * webhook will call recordPaymentDispute when it reports a refund or a dispute; until then
 * nothing writes rows and the admin surface reads an empty table. Idempotent on the
 * processor's event id, because processors retry deliveries.
 */
export type PaymentDispute = {
  id: string;
  paymentId: string | null;
  userId: string | null;
  provider: string;
  kind: DisputeKind;
  status: DisputeStatus;
  amount: number | null;
  currency: string;
  reason: string | null;
  providerEventId: string | null;
  createdAt: string;
  resolvedAt: string | null;
};

export type RecordDisputeInput = {
  paymentId?: string | null;
  userId?: string | null;
  provider?: string;
  kind: DisputeKind;
  status: DisputeStatus;
  amount?: number | null;
  currency?: string;
  reason?: string | null;
  providerEventId?: string | null;
  raw?: unknown;
};

export async function recordPaymentDispute(input: RecordDisputeInput): Promise<PaymentDispute | null> {
  if (!supabaseAdmin) return null;
  if (!isDisputeKind(input.kind) || !isDisputeStatus(input.status)) return null;
  const db = supabaseAdmin;
  const now = new Date().toISOString();
  const row = {
    payment_id: input.paymentId ?? null,
    user_id: input.userId ?? null,
    provider: input.provider ?? 'paypal',
    kind: input.kind,
    status: input.status,
    amount: input.amount ?? null,
    currency: input.currency ?? 'USD',
    reason: input.reason ?? null,
    provider_event_id: input.providerEventId ?? null,
    raw: input.raw ?? null,
    updated_at: now,
    resolved_at: disputeResolved(input.status) ? now : null,
  };
  const q = input.providerEventId
    ? db.from('payment_disputes').upsert(row, { onConflict: 'provider_event_id' })
    : db.from('payment_disputes').insert(row);
  const { data, error } = await q.select('id').maybeSingle();
  if (error) {
    if (isMissingSchema(error)) return null;
    throw error;
  }

  // Internal state handling: the payment row follows the dispute outcome.
  const nextPaymentStatus = paymentStatusForDispute(input.kind, input.status);
  if (nextPaymentStatus && input.paymentId) {
    await db.from('payments').update({ status: nextPaymentStatus }).eq('payment_id', input.paymentId);
  }
  await db.from('audit_log').insert({
    actor_id: null,
    action: `billing.dispute.${input.kind}`,
    target: input.paymentId ?? input.providerEventId ?? null,
    details: { status: input.status, provider: row.provider, amount: row.amount, currency: row.currency },
  });
  if (!data) return null;
  const { data: full } = await db.from('payment_disputes').select('*').eq('id', data.id).maybeSingle();
  return full ? mapDispute(full) : null;
}

function mapDispute(r: Record<string, any>): PaymentDispute {
  return {
    id: String(r.id),
    paymentId: r.payment_id ?? null,
    userId: r.user_id ?? null,
    provider: r.provider ?? 'paypal',
    kind: r.kind,
    status: r.status,
    amount: r.amount == null ? null : Number(r.amount),
    currency: r.currency ?? 'USD',
    reason: r.reason ?? null,
    providerEventId: r.provider_event_id ?? null,
    createdAt: r.created_at,
    resolvedAt: r.resolved_at ?? null,
  };
}

export async function listPaymentDisputes(limit = 20): Promise<PaymentDispute[]> {
  if (!supabaseAdmin) return [];
  const { data, error } = await supabaseAdmin
    .from('payment_disputes')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) {
    if (isMissingSchema(error)) return [];
    throw error;
  }
  return (data ?? []).map((r) => mapDispute(r as Record<string, any>));
}

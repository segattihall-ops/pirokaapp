import { z } from 'zod';

/**
 * Structured intake for a non consensual intimate image removal request under the
 * TAKE IT DOWN Act (47 U.S.C. § 223a). The public report form already offers this category
 * ("Shared without consent"); this module defines the written elements the law asks for,
 * the evidence block stored on the report row, and the 48 hour deadline that runs from
 * the moment the request arrives. The deadline lives in the report evidence JSON, the
 * same place the public form already stores its link and contact email, so the intake
 * needs no schema migration.
 */

export const NCII_PUBLIC_LABEL = 'Shared without consent' as const;

export const TidaRequestSchema = z.object({
  signature: z.string().trim().min(2).max(200),
  capacity: z.enum(['self', 'authorized']),
  goodFaith: z.literal(true),
});

export type TidaRequest = z.infer<typeof TidaRequestSchema>;

export function isNciiPublicReport(type: string): boolean {
  return type === NCII_PUBLIC_LABEL;
}

export function tidaDeadline(receivedAt: Date = new Date()): Date {
  return new Date(receivedAt.getTime() + 48 * 60 * 60 * 1000);
}

export const TIDA_REQUEST_VERSION = '47usc223a-v1' as const;

export type TidaEvidence = {
  signature: string;
  capacity: TidaRequest['capacity'];
  good_faith: true;
  received_at: string;
  deadline_at: string;
  request_version: typeof TIDA_REQUEST_VERSION;
};

/** The structured request stored under `evidence.tida` on the report row. */
export function buildTidaEvidence(tida: TidaRequest, receivedAt: Date): TidaEvidence {
  return {
    signature: tida.signature,
    capacity: tida.capacity,
    good_faith: true,
    received_at: receivedAt.toISOString(),
    deadline_at: tidaDeadline(receivedAt).toISOString(),
    request_version: TIDA_REQUEST_VERSION,
  };
}

/**
 * The first missing or invalid written element of an NCII removal request, or null when
 * the request is complete. The public route answers with this message, and the form runs
 * the same checks before it sends, so both sides name the same gap.
 */
export function nciiIntakeError(input: {
  link?: string | null;
  email?: string | null;
  tida?: unknown;
}): string | null {
  if (!input.link?.trim()) {
    return 'Give us a profile, URL, message, or other information that lets us locate the image.';
  }
  if (!input.email?.trim()) {
    return 'A contact email is required for an intimate image removal request.';
  }
  if (!TidaRequestSchema.safeParse(input.tida).success) {
    return 'Signature, request capacity, and the good faith statement are required.';
  }
  return null;
}

import { z } from 'zod';
import { CONTACT_EMAIL } from '@/lib/contact';
import { officialLayout, officialTextFooter } from '@/lib/email/templates';

/**
 * The consolidated ambassador form (Dec 22, 2026): one form, one submit. The tee
 * request (name, size, mailing address, optional phone) is stored in
 * `ambassador_kit_requests` (migration 073) and notified to the ambassadors
 * mailbox so tracking lives there too. The optional photo in the same form never
 * reaches this module: it is composited in the browser into the branded
 * Ambassador picture and only enters storage through the normal profile photo
 * upload path if the ambassador chooses "use as my profile photo".
 */

export const TEE_SIZES = ['S', 'M', 'L', 'XL', 'XXL'] as const;
export type TeeSize = (typeof TEE_SIZES)[number];

export const KitRequestBody = z.object({
  fullName: z.string().trim().min(1).max(120),
  size: z.enum(TEE_SIZES),
  street: z.string().trim().min(1).max(200),
  city: z.string().trim().min(1).max(120),
  state: z.string().trim().min(1).max(120),
  postalCode: z.string().trim().min(1).max(24),
  country: z.string().trim().min(1).max(120),
  phone: z.string().trim().max(40).optional(),
});

export type KitRequestInput = z.infer<typeof KitRequestBody>;

export type KitRequestRow = {
  id: string;
  full_name: string;
  size: string;
  street: string;
  city: string;
  state: string;
  postal_code: string;
  country: string;
  phone: string | null;
  status: 'requested' | 'shipped' | 'cancelled' | string;
  created_at: string;
  updated_at: string;
};

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The notification that lands in the ambassadors inbox with the full request, ready for shipping. */
export function kitNotificationEmail(input: KitRequestInput, handle: string | null, updated: boolean) {
  const who = handle ? `@${handle}` : input.fullName;
  const action = updated ? 'updated' : 'new';
  const subject = `Ambassador tee request (${action}): ${who}, size ${input.size}`;
  const lines: [string, string][] = [
    ['Ambassador', who],
    ['Full name', input.fullName],
    ['T-shirt size', input.size],
    ['Street address', input.street],
    ['City', input.city],
    ['State or province', input.state],
    ['ZIP or postal code', input.postalCode],
    ['Country', input.country],
    ['Phone', input.phone || 'Not provided'],
  ];
  const reason = 'Internal notification for the πroka ambassador program.';
  const text = [
    `An ambassador ${updated ? 'updated a' : 'sent a'} tee request from the in-app ambassador form.`,
    '',
    ...lines.map(([k, v]) => `${k}: ${v}`),
    '',
    `Tracking for everything ambassador related lives in ${CONTACT_EMAIL.ambassadors}.`,
  ].join('\n') + officialTextFooter(reason);
  const html = officialLayout({
    headline: 'Ambassador tee request',
    bodyHtml: [
      `<p style="margin:0 0 12px">An ambassador ${updated ? 'updated a' : 'sent a'} tee request from the in-app ambassador form.</p>`,
      '<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse">',
      ...lines.map(
        ([k, v]) =>
          `<tr><td style="border:1px solid #2F3734;padding:7px 10px;color:#A7B3AE;font-size:14px"><strong>${esc(k)}</strong></td><td style="border:1px solid #2F3734;padding:7px 10px;font-size:14px">${esc(v)}</td></tr>`,
      ),
      '</table>',
      `<p style="margin:12px 0 0">Tracking for everything ambassador related lives in ${esc(CONTACT_EMAIL.ambassadors)}.</p>`,
    ].join('\n'),
    reason,
  });
  return { subject, text, html };
}

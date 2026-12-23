import { appUrl } from '@/lib/app-url';
import { PAID_PLAN_LABEL, PAID_PLAN_NAME, isPaid, periodLabel } from '@/lib/billing/plans';

/** Display name for a stored plan value in email copy: any paid value is the one paid plan. */
const planDisplay = (plan: string) => (isPaid(plan) ? PAID_PLAN_NAME : plan);

/**
 * Every email the app sends. Each template returns subject + html + text so the sender never
 * has to assemble markup. Marketing templates take an `unsubscribeUrl`; transactional ones do not.
 * Every template renders on the one official shell (`officialLayout`, Email Kit v2) — the same
 * shell the receipt uses. There is no second layout.
 */

export type EmailContent = { subject: string; html: string; text: string };

const GREEN = '#00D68F';

export function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Minimal Markdown-lite for campaign bodies: paragraphs, **bold**, [text](url), line breaks. */
export function markdownLite(src: string): string {
  const inline = (s: string) =>
    escapeHtml(s)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, `<a href="$2" style="color:${GREEN}">$1</a>`)
      .replace(/\n/g, '<br>');
  return src
    .trim()
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 14px;line-height:1.6">${inline(p)}</p>`)
    .join('');
}

/**
 * The plain-text twin of the official footer: the same lines the HTML shell closes with
 * (18+ line, the reason the mail was sent, the operator and the Dallas address, copyright),
 * plus the unsubscribe line for marketing mail. Every template's `text` ends with this.
 */
export function officialTextFooter(reason: string, unsubscribeUrl?: string): string {
  const lines = [
    'PIROKA — for adults 18 and older. Questions? Contact support: support@pirokaapp.com',
    reason,
    `${OPERATOR_NAME}, ${OPERATOR_ADDRESS}`,
    `© ${new Date().getFullYear()} ${OPERATOR_NAME}. All rights reserved.`,
  ];
  if (unsubscribeUrl) lines.push(`Unsubscribe: ${unsubscribeUrl}`);
  return `\n\n${lines.join('\n')}`;
}

const p = (s: string) => `<p style="margin:0 0 12px">${s}</p>`;

/**
 * The official email shell (Email Kit v2, live since Dec 22, 2026): hosted official logo on a
 * white band, the 3px Signature Green rule, the Surface card on Signature Black, black text on
 * the green CTA, and the official footer with the operator and the Dallas address. Mirrors
 * PIROKA_Transactional_Master.html; the logo is the hosted official asset, never embedded, so
 * messages stay far under the Gmail clipping limit. Every app template renders on this shell
 * (unified Dec 23, 2026, on the owner's word after he compared the Dec 23 test sends in his
 * inbox and found only the receipt on the official format).
 */
export const OFFICIAL_LOGO_URL =
  'https://vgnqwdpsoosgatvrqvuo.supabase.co/storage/v1/object/public/teaser-assets/piroka-official-logo.jpg';
export const OPERATOR_NAME = 'X RankFlow Media Group LLC';
export const OPERATOR_ADDRESS = '3839 McKinney Ave, Ste 155, Dallas, TX 75204, USA';

export function officialLayout(opts: {
  headline: string;
  bodyHtml: string;
  cta?: { label: string; url: string };
  reason: string;
  unsubscribeUrl?: string;
}): string {
  const unsub = opts.unsubscribeUrl
    ? `<p style="margin:0 0 10px;font-size:12px;line-height:19px;color:#A7B3AE">Don’t want emails like this? <a href="${opts.unsubscribeUrl}" style="color:#A7B3AE;text-decoration:underline">Unsubscribe</a>.</p>`
    : '';
  const cta = opts.cta
    ? `<tr><td style="padding:12px 36px 28px"><a href="${opts.cta.url}" style="display:block;background:#00D68F;color:#07110D;text-decoration:none;text-align:center;padding:17px;font-weight:700;font-size:15px;border-radius:6px">${escapeHtml(opts.cta.label)} &nbsp; →</a><p style="margin:12px 0 0;color:#A7B3AE;font-size:12px;line-height:20px">If the button doesn't open, use this link:<br><a href="${opts.cta.url}" style="color:#00D68F;text-decoration:underline;word-break:break-all">${opts.cta.url}</a></p></td></tr>`
    : '';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light dark"></head>
<body style="margin:0;padding:0;background-color:#07110D;color:#F2F7F4;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#07110D" style="width:100%;background-color:#07110D">
<tr><td align="center" style="padding:32px 12px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#18221E" style="width:100%;max-width:600px;background-color:#18221E;border:1px solid #2F3734;border-radius:16px;overflow:hidden">
<tr><td align="center" bgcolor="#ffffff" style="padding:18px 25px;background-color:#ffffff"><a href="https://pirokaapp.com" style="display:inline-block;text-decoration:none"><img src="${OFFICIAL_LOGO_URL}" width="264" height="88" alt="PIROKA" style="display:block;width:264px;height:88px;max-width:100%"></a></td></tr>
<tr><td bgcolor="#00D68F" style="height:3px;line-height:3px;font-size:1px;background-color:#00D68F">&nbsp;</td></tr>
<tr><td style="padding:34px 36px 14px">
<h1 style="margin:0 0 19px;font-size:32px;line-height:38px;letter-spacing:-1px;color:#F2F7F4">${escapeHtml(opts.headline)}</h1>
<div style="font-size:16px;line-height:26px;color:#F2F7F4">${opts.bodyHtml}</div>
</td></tr>
${cta}
<tr><td style="padding:0 36px 32px;font-size:16px;line-height:25px;color:#F2F7F4">The PIROKA Team</td></tr>
<tr><td style="padding:23px 36px 28px;border-top:1px solid #2F3734;background-color:#07110D">
<p style="margin:0 0 12px;font-size:14px;line-height:22px;color:#F2F7F4;font-weight:bold">PIROKA</p>
<p style="margin:0 0 13px;font-size:13px;line-height:20px;color:#A7B3AE">For adults 18 and older.<br>Questions? <a href="mailto:support@pirokaapp.com" style="color:#00D68F;text-decoration:underline">Contact support</a>.</p>
<p style="margin:0 0 13px;font-size:13px;line-height:24px;color:#A7B3AE"><a href="https://pirokaapp.com" style="color:#A7B3AE;text-decoration:underline">Website</a> &nbsp;·&nbsp; <a href="${appUrl('/help/privacy')}" style="color:#A7B3AE;text-decoration:underline">Privacy</a> &nbsp;·&nbsp; <a href="${appUrl('/help/terms')}" style="color:#A7B3AE;text-decoration:underline">Terms</a></p>
<p style="margin:0 0 8px;font-size:12px;line-height:19px;color:#A7B3AE">${escapeHtml(opts.reason)}</p>
<p style="margin:0 0 10px;font-size:12px;line-height:19px;color:#A7B3AE">${OPERATOR_NAME}, ${OPERATOR_ADDRESS}</p>
${unsub}<p style="margin:14px 0 0;font-size:12px;line-height:19px;color:#A7B3AE">© ${new Date().getFullYear()} ${OPERATOR_NAME}. All rights reserved.</p>
</td></tr></table>
</td></tr></table></body></html>`;
}

export const templates = {
  welcome(handle: string | null): EmailContent {
    const name = handle ? `@${handle}` : 'there';
    const reason = 'You’re getting this because you just created a πroka account.';
    return {
      subject: 'Welcome to πroka 🌍',
      html: officialLayout({
        headline: `Welcome, ${name}`,
        bodyHtml:
          p('Your profile is live. Set an intent, see who’s ready near you, and chat end-to-end encrypted.') +
          p('Three things worth doing first: add a photo, turn on push, and read how SafeMeet works.'),
        cta: { label: 'Open the map', url: appUrl('/app/map') },
        reason,
      }),
      text: `Welcome, ${name}!\n\nYour profile is live. Open the map: ${appUrl('/app/map')}${officialTextFooter(reason)}`,
    };
  },

  subscribed(plan: string): EmailContent {
    const reason = 'Billing is handled by PayPal. This is a transactional receipt.';
    return {
      subject: `You’re on ${planDisplay(plan)} ✓`,
      html: officialLayout({
        headline: `Thanks for going ${planDisplay(plan)}`,
        bodyHtml:
          p('Your subscription is active. New features unlock right away on every device.') +
          p(
            'You can cancel at any time from your profile; access stays until the end of the billing period.',
          ),
        cta: { label: 'See your plan', url: appUrl('/app/me') },
        reason,
      }),
      text: `Thanks for going ${planDisplay(plan)}. Your subscription is active. Manage it at ${appUrl('/app/me')}${officialTextFooter(reason)}`,
    };
  },

  receipt(
    amount: number,
    currency: string,
    plan: string,
    paymentId: string,
    opts?: { receiptNo?: string; period?: string | null; date?: string },
  ): EmailContent {
    const money = `${currency} ${amount.toFixed(2)}`;
    const name = isPaid(plan) ? PAID_PLAN_NAME : plan;
    const per = periodLabel(opts?.period);
    const row = (k: string, v: string) =>
      `<tr><td style="padding:7px 0;color:#A7B3AE;font-size:14px">${k}</td><td style="padding:7px 0;text-align:right;font-size:14px;color:#F2F7F4">${v}</td></tr>`;
    const rows =
      row('Plan', escapeHtml(name)) +
      (per ? row('Period', escapeHtml(per)) : '') +
      row('Amount', escapeHtml(money)) +
      (opts?.receiptNo ? row('Receipt', escapeHtml(opts.receiptNo)) : '') +
      (opts?.date ? row('Date', escapeHtml(opts.date)) : '') +
      row('Reference', escapeHtml(paymentId));
    return {
      subject: `Your πroka receipt: ${money}${per ? ` · ${per}` : ''}`,
      html: officialLayout({
        headline: 'Payment received',
        bodyHtml:
          p(
            `We received <strong>${escapeHtml(money)}</strong> for your ${escapeHtml(name)} subscription${per ? ` (${escapeHtml(per)})` : ''}.`,
          ) +
          `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-top:1px solid #2F3734;margin-top:6px">${rows}</table>`,
        cta: { label: 'Billing & plan', url: appUrl('/app/me/plan') },
        reason: 'Keep this email for your records. It is the receipt for your πroka payment.',
      }),
      text: `Payment received: ${money} for ${name}${per ? ` (${per})` : ''}.${opts?.receiptNo ? ` Receipt ${opts.receiptNo}.` : ''} Reference ${paymentId}. ${OPERATOR_NAME}, ${OPERATOR_ADDRESS}.`,
    };
  },

  paymentFailed(day: 0 | 3 | 7): EmailContent {
    const urgency =
      day === 0
        ? 'We couldn’t charge your payment method for πroka.'
        : day === 3
          ? 'Your πroka payment is still failing after 3 days.'
          : 'Last reminder: your πroka plan will downgrade to Free unless payment succeeds.';
    const reason = 'Transactional notice about your subscription.';
    return {
      subject:
        day === 7 ? 'Final notice: update your payment method' : 'Action needed: your πroka payment failed',
      html: officialLayout({
        headline: 'Payment failed',
        bodyHtml:
          p(urgency) +
          p(
            'Update your card or PayPal balance and we’ll retry automatically. Your features stay on while we retry.',
          ),
        cta: { label: 'Fix payment', url: appUrl('/app/me') },
        reason,
      }),
      text: `${urgency}\nFix it here: ${appUrl('/app/me')}${officialTextFooter(reason)}`,
    };
  },

  cancelled(): EmailContent {
    const reason = 'You are receiving this because your πroka subscription was cancelled.';
    return {
      subject: 'Your πroka subscription is cancelled',
      html: officialLayout({
        headline: 'Cancelled — no further charges',
        bodyHtml:
          p(
            'Your subscription is cancelled. You keep paid features until the end of the current period, then move to Free.',
          ) + p('Changed your mind? Resubscribe from your profile any time.'),
        cta: { label: 'Your profile', url: appUrl('/app/me') },
        reason,
      }),
      text: `Your πroka subscription is cancelled. Resubscribe any time at ${appUrl('/app/me')}${officialTextFooter(reason)}`,
    };
  },

  accountDeleted(): EmailContent {
    const reason = 'Final message about this account.';
    return {
      subject: 'Your πroka account was deleted',
      html: officialLayout({
        headline: 'Account deleted',
        bodyHtml:
          p(
            'Everything tied to your account — photos, statuses, chats, favourites — is gone. This can’t be undone.',
          ) + p('If this wasn’t you, reply to this email immediately.'),
        reason,
      }),
      text: `Your πroka account was deleted. If this wasn’t you, reply to this email immediately.${officialTextFooter(reason)}`,
    };
  },

  passwordChanged(): EmailContent {
    const reason = 'You are receiving this security notice because your πroka password was changed.';
    return {
      subject: 'Your πroka password was changed',
      html: officialLayout({
        headline: 'Password changed',
        bodyHtml:
          p('Your password was just updated and other sessions were signed out.') +
          p('If you didn’t do this, reset your password now and contact support.'),
        cta: { label: 'Reset password', url: appUrl('/account/forgot') },
        reason,
      }),
      text: `Your πroka password was changed. Not you? Reset it: ${appUrl('/account/forgot')}${officialTextFooter(reason)}`,
    };
  },

  reengage(days: 7 | 30, handle: string | null, unsubscribeUrl: string): EmailContent {
    const name = handle ? `@${handle}` : 'there';
    const reason = 'You are receiving this because you have a πroka account.';
    return {
      subject: days === 7 ? 'People near you are ready' : 'We miss you on πroka',
      html: officialLayout({
        headline: days === 7 ? `Hey ${name}, the map moved` : `Still here for you, ${name}`,
        bodyHtml: p(
          days === 7
            ? 'It’s been a week. New people set intents near you every day — a 30-second status puts you back on the map.'
            : 'It’s been a month. Your profile is still safe and private. Come see who’s around tonight.',
        ),
        cta: { label: 'Set a status', url: appUrl('/app/map') },
        reason,
        unsubscribeUrl,
      }),
      text: `Hey ${name}, come back to the map: ${appUrl('/app/map')}${officialTextFooter(reason, unsubscribeUrl)}`,
    };
  },

  winback(unsubscribeUrl: string): EmailContent {
    const reason = 'You are receiving this because you recently cancelled your πroka subscription.';
    return {
      subject: 'Missing SafeMeet? Come back to πroka',
      html: officialLayout({
        headline: 'We’d love to have you back',
        bodyHtml:
          p(
            'You cancelled a few days ago. If something didn’t work, reply and tell us — we read every message.',
          ) + p('Resubscribing takes one tap and your settings are exactly as you left them.'),
        cta: { label: 'Resubscribe', url: appUrl('/app/me') },
        reason,
        unsubscribeUrl,
      }),
      text: `Come back to πroka Paid: ${appUrl('/app/me')}${officialTextFooter(reason, unsubscribeUrl)}`,
    };
  },

  campaign(subject: string, bodyMarkdown: string, unsubscribeUrl: string): EmailContent {
    const reason = 'You are receiving this because you have a πroka account.';
    return {
      subject,
      html: officialLayout({
        headline: subject,
        bodyHtml: markdownLite(bodyMarkdown),
        reason,
        unsubscribeUrl,
      }),
      text: `${subject}\n\n${bodyMarkdown}${officialTextFooter(reason, unsubscribeUrl)}`,
    };
  },

  adminDigest(lines: string[]): EmailContent {
    const reason = 'Internal admin digest for the πroka team.';
    return {
      subject: `πroka weekly digest — ${new Date().toISOString().slice(0, 10)}`,
      html: officialLayout({
        headline: 'Weekly digest',
        bodyHtml: `<ul style="margin:0;padding-left:18px">${lines.map((l) => `<li style="margin:0 0 6px">${escapeHtml(l)}</li>`).join('')}</ul>`,
        cta: { label: 'Open admin', url: appUrl('/admin') },
        reason,
      }),
      text: `${lines.join('\n')}${officialTextFooter(reason)}`,
    };
  },
};

export type TemplateName = keyof typeof templates;

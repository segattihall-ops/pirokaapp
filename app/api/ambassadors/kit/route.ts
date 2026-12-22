import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/api/guard';
import { supabaseAdmin } from '@/lib/db/client';
import { CONTACT_EMAIL } from '@/lib/contact';
import { sendEmail } from '@/lib/email';
import { KitRequestBody, kitNotificationEmail } from '@/lib/ambassadors/kit';

export const dynamic = 'force-dynamic';

const FIELDS =
  'id, full_name, size, street, city, state, postal_code, country, phone, status, created_at, updated_at';

/** The member's own live ambassador row, or null. The kit form belongs to ambassadors. */
async function liveAmbassador(userId: string) {
  if (!supabaseAdmin) return null;
  const { data } = await supabaseAdmin
    .from('ambassadors')
    .select('id, city, status, source')
    .eq('user_id', userId)
    .in('status', ['open', 'active'])
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  return data ?? null;
}

/** GET: my ambassador state plus my kit (tee) request, latest first. */
export async function GET() {
  const g = await requireUser();
  if (g.error) return g.error;
  if (!supabaseAdmin) return NextResponse.json({ ambassador: null, request: null });

  const ambassador = await liveAmbassador(g.session.userId);
  const [{ data }, { data: u }] = await Promise.all([
    supabaseAdmin
      .from('ambassador_kit_requests')
      .select(FIELDS)
      .eq('user_id', g.session.userId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabaseAdmin.from('users').select('handle').eq('id', g.session.userId).maybeSingle(),
  ]);
  return NextResponse.json({ ambassador, request: data ?? null, handle: u?.handle ?? null });
}

/**
 * POST: save my tee request from the consolidated ambassador form. One active
 * request per ambassador: an existing 'requested' row is updated in place, so the
 * request stays editable until the team marks it shipped. Every save is notified
 * to the ambassadors mailbox with the full request, ready for shipping. Nothing
 * is ordered or shipped by this route.
 */
export async function POST(request: Request) {
  const g = await requireUser();
  if (g.error) return g.error;
  if (!supabaseAdmin) return NextResponse.json({ error: 'Not configured' }, { status: 503 });

  const ambassador = await liveAmbassador(g.session.userId);
  if (!ambassador)
    return NextResponse.json({ error: 'The ambassador kit is for ambassadors.' }, { status: 403 });

  const parsed = KitRequestBody.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json({ error: 'Fill in your name, size and full mailing address.' }, { status: 400 });
  const d = parsed.data;

  const { data: existing } = await supabaseAdmin
    .from('ambassador_kit_requests')
    .select('id, status')
    .eq('user_id', g.session.userId)
    .eq('status', 'requested')
    .maybeSingle();

  const values = {
    full_name: d.fullName,
    size: d.size,
    street: d.street,
    city: d.city,
    state: d.state,
    postal_code: d.postalCode,
    country: d.country,
    phone: d.phone || null,
    updated_at: new Date().toISOString(),
  };

  const saved = existing
    ? await supabaseAdmin
        .from('ambassador_kit_requests')
        .update(values)
        .eq('id', existing.id)
        .select(FIELDS)
        .maybeSingle()
    : await supabaseAdmin
        .from('ambassador_kit_requests')
        .insert({ user_id: g.session.userId, ...values })
        .select(FIELDS)
        .maybeSingle();
  if (saved.error) return NextResponse.json({ error: saved.error.message }, { status: 500 });

  const { data: u } = await supabaseAdmin
    .from('users')
    .select('handle')
    .eq('id', g.session.userId)
    .maybeSingle();
  const mail = kitNotificationEmail(d, u?.handle ?? null, Boolean(existing));
  // Notification only: a failed send never fails the saved request (sendEmail never throws).
  await sendEmail({
    to: CONTACT_EMAIL.ambassadors,
    template: 'ambassador-kit-request',
    userId: g.session.userId,
    subject: mail.subject,
    html: mail.html,
    text: mail.text,
  });

  return NextResponse.json({ ok: true, request: saved.data ?? null });
}

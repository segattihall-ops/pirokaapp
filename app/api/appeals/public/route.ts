import { NextResponse } from 'next/server';
import { z } from 'zod';
import { supabaseAdmin } from '@/lib/db/client';
import { fileAppeal } from '@/lib/safety/moderation-db';
import { clientIp, rateLimit, tooMany } from '@/lib/api/rate-limit';
import { opsAlert } from '@/lib/alerts/server';
import { appUrl } from '@/lib/app-url';

export const dynamic = 'force-dynamic';

const Body = z.object({
  email: z.string().trim().email().max(200),
  text: z.string().trim().min(4).max(2000),
});

/**
 * Public appeal intake for members who cannot sign in (suspended or removed
 * accounts are banned at the auth layer, so no in account path can reach
 * them). Identity is the account email, exactly as the public report form
 * works. The answer is the same whether or not the email matches an account
 * with a decision to appeal, so the form cannot be used to probe who has an
 * account or a sanction.
 */
export async function POST(request: Request) {
  const ip = clientIp(request);
  if (!(await rateLimit(`help-appeal:${ip}`, 5, 3600))) return tooMany();

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Enter the email on your account and tell us why the decision is wrong.' },
      { status: 400 },
    );
  }
  if (!supabaseAdmin) {
    return NextResponse.json(
      { error: 'Appeals are temporarily unavailable. Please use Talk to a person.' },
      { status: 503 },
    );
  }

  const { data: user } = await supabaseAdmin
    .from('users')
    .select('id')
    .ilike('email', parsed.data.email)
    .limit(1)
    .maybeSingle();

  if (user?.id) {
    const filed = await fileAppeal(supabaseAdmin, {
      userId: user.id as string,
      body: parsed.data.text,
      actorId: null,
    });
    if (filed.filed) {
      await opsAlert('ops', `[πroka appeal] new appeal filed id=${filed.actionId} ${appUrl()}/admin/appeals`);
    }
  }

  return NextResponse.json({ ok: true });
}

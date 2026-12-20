import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireUser } from '@/lib/api/guard';
import { supabaseAdmin } from '@/lib/db/client';
import { fileAppeal } from '@/lib/safety/moderation-db';
import { opsAlert } from '@/lib/alerts/server';
import { appUrl } from '@/lib/app-url';

export const dynamic = 'force-dynamic';

const Body = z.object({
  body: z.string().trim().min(4).max(2000),
});

/**
 * Appeal from inside the account (warned and limited members can sign in).
 * The appeal attaches to the member's most recent action that has no appeal
 * yet; one appeal per action is structural in the appeals table.
 */
export async function POST(request: Request) {
  const g = await requireUser();
  if (g.error) return g.error;

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Tell us why this decision is wrong.' }, { status: 400 });
  }

  const filed = await fileAppeal(supabaseAdmin!, {
    userId: g.session.userId,
    body: parsed.data.body,
    actorId: g.session.userId,
  });
  if (!filed.filed) {
    if (filed.reason === 'already_appealed') {
      return NextResponse.json(
        { error: 'You already appealed this decision. A moderator is reviewing it.' },
        { status: 409 },
      );
    }
    if (filed.reason === 'no_action') {
      return NextResponse.json({ error: 'There is no decision on your account to appeal.' }, { status: 400 });
    }
    return NextResponse.json({ error: 'Could not file your appeal. Please try again.' }, { status: 500 });
  }

  await opsAlert('ops', `[πroka appeal] new appeal filed id=${filed.actionId} ${appUrl()}/admin/appeals`);
  return NextResponse.json({ ok: true, actionId: filed.actionId });
}

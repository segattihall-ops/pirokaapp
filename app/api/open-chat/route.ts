import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireUser } from '@/lib/api/guard';
import { rateLimit, tooMany } from '@/lib/api/rate-limit';
import { supabaseAdmin } from '@/lib/db/client';
import { ensureUserRow } from '@/lib/db/users';
import { nearestLaunchCity } from '@/lib/geo/cities';
import { DRUG_TERMS_MESSAGE, hasDrugTerms } from '@/lib/moderation/drug-words';
import { eitherHeld } from '@/lib/safety/hold-db';
import { displayName, userCards } from '@/lib/users/cards';
import type { Session } from '@/lib/auth/types';

export const dynamic = 'force-dynamic';

/**
 * The open city chat (owner ruling, Dec 19, 2026): one room per launch city,
 * readable by everyone who passed the consent card, anonymous visitors
 * included, and writable by registered members only. It is deliberately not
 * the closed groups feature and not a direct message thread: plain text,
 * moderated, no photos, no attachments.
 *
 * The tier split is enforced twice, the same way groups enforce theirs: the
 * middleware puts GET in the consented family and POST in the registered
 * family, and this route repeats the anonymous refusal so a call that reaches
 * it without that layer still gets the register message, never the age
 * message.
 */
const OPEN_CHAT_REGISTER_ERROR = 'Create a free account to chat';

export type OpenChatMessage = {
  id: string;
  userId: string;
  name: string;
  handle: string | null;
  /** Active ambassador honour (Dec 20, 2026), from the author's user card. */
  isAmbassador: boolean;
  photo: string | null;
  mine: boolean;
  body: string;
  createdAt: string;
};

const PAGE = 60;

function roomFor(searchParams: URLSearchParams) {
  const lat = Number(searchParams.get('lat'));
  const lon = Number(searchParams.get('lon'));
  return nearestLaunchCity(lat, lon);
}

async function shapeMessages(
  rows: { id: string; user_id: string; body: string; created_at: string }[],
  session: Session,
): Promise<OpenChatMessage[]> {
  const cards = await userCards(
    rows.map((r) => r.user_id),
    session,
  );
  return rows.map((r) => {
    const card = cards.get(r.user_id);
    return {
      id: r.id,
      userId: r.user_id,
      name: displayName(card?.handle),
      handle: card?.handle ?? null,
      isAmbassador: card?.isAmbassador ?? false,
      // userCards already applied the photo rule for this viewer: an
      // anonymous session receives no photo for anyone, so the room renders
      // initials for it without a second check here.
      photo: card?.photo ?? null,
      mine: r.user_id === session.userId,
      body: r.body,
      createdAt: r.created_at,
    };
  });
}

/** Read the room: the latest messages for the viewer's city, oldest first. */
export async function GET(request: Request) {
  const g = await requireUser();
  if (g.error) return g.error;
  if (!supabaseAdmin) return NextResponse.json({ error: 'Not configured' }, { status: 503 });
  const city = roomFor(new URL(request.url).searchParams);

  const { data, error } = await supabaseAdmin
    .from('open_chat_messages')
    .select('id, user_id, body, created_at')
    .eq('city', city.slug)
    .order('created_at', { ascending: false })
    .limit(PAGE);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const rows = (data ?? []).slice().reverse();
  const messages = await shapeMessages(rows, g.session);
  return NextResponse.json(
    {
      city: { slug: city.slug, name: city.name },
      viewer: { registered: g.session.provider !== 'anonymous' },
      messages,
    },
    { headers: { 'Cache-Control': 'private, no-store' } },
  );
}

const PostBody = z.object({
  lat: z.number().min(-90).max(90).optional(),
  lon: z.number().min(-180).max(180).optional(),
  body: z.string().trim().min(1).max(500),
});

/** Post to the room: registered members only, moderated like every public post. */
export async function POST(request: Request) {
  const g = await requireUser();
  if (g.error) return g.error;
  if (!supabaseAdmin) return NextResponse.json({ error: 'Not configured' }, { status: 503 });
  if (g.session.provider === 'anonymous') {
    return NextResponse.json({ error: OPEN_CHAT_REGISTER_ERROR }, { status: 403 });
  }

  const parsed = PostBody.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json({ error: 'Say something (up to 500 characters).' }, { status: 400 });
  if (hasDrugTerms(parsed.data.body))
    return NextResponse.json({ error: DRUG_TERMS_MESSAGE }, { status: 422 });
  if (await eitherHeld(g.session.userId))
    return NextResponse.json({ error: 'Not available' }, { status: 403 });
  if (!(await rateLimit(`open-chat:${g.session.userId}`, 10, 60))) return tooMany();

  const city = nearestLaunchCity(parsed.data.lat ?? NaN, parsed.data.lon ?? NaN);
  await ensureUserRow(g.session);
  const { data, error } = await supabaseAdmin
    .from('open_chat_messages')
    .insert({ city: city.slug, user_id: g.session.userId, body: parsed.data.body })
    .select('id, user_id, body, created_at')
    .single();
  if (error || !data) return NextResponse.json({ error: 'Failed to post' }, { status: 500 });

  const [message] = await shapeMessages([data], g.session);
  return NextResponse.json(
    { city: { slug: city.slug, name: city.name }, message },
    { status: 201 },
  );
}

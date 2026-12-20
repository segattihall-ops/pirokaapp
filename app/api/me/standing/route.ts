import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/api/guard';
import { supabaseAdmin } from '@/lib/db/client';
import { getStanding } from '@/lib/safety/moderation-db';

export const dynamic = 'force-dynamic';

/**
 * The member's real standing for the Account standing page: the governing
 * moderation action with its reason and rule, any protective hold, the limit
 * window when one is live, and the member's appeals with their states.
 */
export async function GET() {
  const g = await requireUser();
  if (g.error) return g.error;
  const standing = await getStanding(supabaseAdmin!, g.session.userId);
  return NextResponse.json({
    step: standing.step,
    holdActive: standing.holdActive,
    deleted: standing.deleted,
    limitedUntil: standing.limitedUntil,
    action: standing.action
      ? {
          id: standing.action.id,
          step: standing.action.step,
          reason: standing.action.reason,
          ruleRef: standing.action.rule_ref,
          createdAt: standing.action.created_at,
          expiresAt: standing.action.expires_at,
        }
      : null,
    appeals: standing.appeals,
  });
}

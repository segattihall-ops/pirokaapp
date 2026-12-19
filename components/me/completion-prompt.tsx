'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

/**
 * The gentle in-app profile completion prompt (entry simplification, Dec 19, 2026).
 * Entry no longer interrogates anyone: whatever a first visit would once have asked
 * is completed here, in the profile screens, at the member's own pace. The prompt
 * lists only what is genuinely missing, points at Edit Profile, and stays dismissed
 * for the session once closed. Photos count only for accounts that may hold them;
 * an anonymous guest is never nagged about a name or a photo.
 */
export function CompletionPrompt({ anonymous = false }: { anonymous?: boolean }) {
  const [missing, setMissing] = useState<string[]>([]);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    try {
      if (sessionStorage.getItem('piroka_completion_dismissed')) return;
    } catch {}
    setDismissed(false);
    (async () => {
      const [profileR, statusR, locationR] = await Promise.all([
        fetch('/api/me/profile', { cache: 'no-store' }).catch(() => null),
        fetch('/api/me/status', { cache: 'no-store' }).catch(() => null),
        fetch('/api/me/location', { cache: 'no-store' }).catch(() => null),
      ]);
      if (!profileR?.ok) return;
      const j = (await profileR.json()) as {
        profile: { handle: string | null; bio: string; pronouns: string[] };
        photos: unknown[];
      };
      const out: string[] = [];
      if (!anonymous && !j.profile.handle) out.push('a name');
      if (!j.profile.bio?.trim()) out.push('a short bio');
      if (!j.profile.pronouns?.length) out.push('your pronouns');
      if (!anonymous && !(j.photos?.length > 0)) out.push('a photo');
      if (statusR?.ok) {
        const s = (await statusR.json()) as { status: unknown };
        if (!s.status) out.push('your intent');
      }
      if (locationR?.ok) {
        const l = (await locationR.json()) as { location: unknown };
        if (!l.location) out.push('your location on the map');
      }
      setMissing(out);
    })();
  }, [anonymous]);

  if (dismissed || missing.length === 0) return null;

  const dismiss = () => {
    try {
      sessionStorage.setItem('piroka_completion_dismissed', '1');
    } catch {}
    setDismissed(true);
  };

  return (
    <div className="glass flex items-start gap-3 rounded-card px-4 py-3.5">
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-semibold">Your profile is almost there</p>
        <p className="mt-0.5 text-[12px] leading-snug text-fg-3">
          Still missing: {missing.join(', ')}. Add what you like, whenever you like, in{' '}
          <Link href="/app/me/edit" className="font-semibold text-green">
            Edit profile
          </Link>
          .
        </p>
      </div>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss the profile completion prompt"
        className="tap flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-fg-3 hover:text-fg"
      >
        ✕
      </button>
    </div>
  );
}

'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';

/**
 * The gentle in-app profile completion prompt (entry simplification, Dec 19, 2026).
 * Entry no longer interrogates anyone: whatever a first visit would once have asked
 * is completed here, in the profile screens, at the member's own pace. The prompt
 * lists only what is genuinely missing, points at Edit Profile, and stays dismissed
 * for the session once closed. Photos count only for accounts that may hold them;
 * an anonymous guest is never nagged about a name or a photo.
 */
export function CompletionPrompt({ anonymous = false }: { anonymous?: boolean }) {
  const t = useTranslations('me');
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
      if (!anonymous && !j.profile.handle) out.push('missingName');
      if (!j.profile.bio?.trim()) out.push('missingBio');
      if (!j.profile.pronouns?.length) out.push('missingPronouns');
      if (!anonymous && !(j.photos?.length > 0)) out.push('missingPhoto');
      if (statusR?.ok) {
        const s = (await statusR.json()) as { status: unknown };
        if (!s.status) out.push('missingIntent');
      }
      if (locationR?.ok) {
        const l = (await locationR.json()) as { location: unknown };
        if (!l.location) out.push('missingLocation');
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
        <p className="text-[14px] font-semibold">{t('completionHeading')}</p>
        <p className="mt-0.5 text-[12px] leading-snug text-fg-3">
          {t('completionStillMissing', { items: missing.map((m) => t(`completion.${m}`)).join(', ') })}{' '}
          <Link href="/app/me/edit" className="font-semibold text-green">
            {t('completionEditProfile')}
          </Link>
          .
        </p>
      </div>
      <button
        type="button"
        onClick={dismiss}
        aria-label={t('completionDismiss')}
        className="tap flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-fg-3 hover:text-fg"
      >
        ✕
      </button>
    </div>
  );
}

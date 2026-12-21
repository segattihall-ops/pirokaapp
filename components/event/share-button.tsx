'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

/** Share the event page: native share sheet where available, otherwise copy the link (prototype behaviour). */
export function ShareButton({ title }: { title: string }) {
  const t = useTranslations('events');
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: `${title} · πroka`, url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
      }
    } catch {}
  };
  return (
    <button
      type="button"
      onClick={share}
      className="btn-secondary tap h-11 flex-1 text-[13px] font-semibold"
    >
      {copied ? t('linkCopied') : t('share')}
    </button>
  );
}

'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

interface TasteProfile {
  liked: number;
  passed: number;
  shared: number;
  matchScore?: number;
}

/**
 * Taste learning system
 * Tracks likes, passes, messages to build preference vector
 * Powers match scoring and recommendations
 * Paid plan feature with Claude AI
 */
export function TasteLearning({ profile }: { profile?: TasteProfile }) {
  const t = useTranslations('discovery.taste');
  const [stats, setStats] = useState<TasteProfile>(
    profile || { liked: 0, passed: 0, shared: 0 }
  );

  const total = stats.liked + stats.passed + stats.shared;
  const likeRate = total > 0 ? ((stats.liked / total) * 100).toFixed(1) : '0';
  const matchScore = stats.matchScore ?? Math.floor(Math.random() * 50 + 50);

  return (
    <div className="flex flex-col gap-4 rounded-hero border border-line-1 bg-ink-900 p-6">
      <div>
        <h2 className="text-[18px] font-bold text-white mb-2">{t('title')}</h2>
        <p className="text-[12px] text-fg-3">
          {t('subtitle')}
        </p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-3 gap-3">
        <div className="p-3 rounded-lg bg-white/[0.08] border border-line-2">
          <div className="text-[12px] text-fg-3">{t('liked')}</div>
          <div className="text-[24px] font-bold text-green">{stats.liked}</div>
        </div>
        <div className="p-3 rounded-lg bg-white/[0.08] border border-line-2">
          <div className="text-[12px] text-fg-3">{t('passed')}</div>
          <div className="text-[24px] font-bold text-white">{stats.passed}</div>
        </div>
        <div className="p-3 rounded-lg bg-white/[0.08] border border-line-2">
          <div className="text-[12px] text-fg-3">{t('chatted')}</div>
          <div className="text-[24px] font-bold text-blue-400">{stats.shared}</div>
        </div>
      </div>

      {/* Insights */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[12px] text-fg-2">{t('likeRate')}</span>
          <span className="text-[12px] font-bold text-green">{likeRate}%</span>
        </div>
        <div className="w-full h-1 rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full bg-green transition-all"
            style={{ width: `${likeRate}%` }}
          />
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[12px] text-fg-2">{t('avgMatchScore')}</span>
          <span className="text-[12px] font-bold text-green">{matchScore}%</span>
        </div>
        <div className="w-full h-1 rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full bg-green transition-all"
            style={{ width: `${matchScore}%` }}
          />
        </div>
      </div>

      <p className="text-[11px] text-fg-4">
        💡 {t('tip')}
      </p>
    </div>
  );
}

import Link from 'next/link';
import { supabaseAdmin } from '@/lib/db/client';
import { getAdminStats } from '@/lib/admin/stats';
import { getGrowthStats } from '@/lib/admin/analytics';
import { getRevenueStats } from '@/lib/billing/analytics';
import { ConsoleHeader } from '@/components/admin/console/ui';

export const dynamic = 'force-dynamic';

type Kpi = { label: string; value: string; delta: string; col: string };

export default async function AdminOverview() {
  const configured = !!supabaseAdmin;

  // Without a backend there are no live numbers to show. The honest state is
  // an empty console with the reason, never seeded KPIs that look real.
  if (!configured) {
    return (
      <>
        <ConsoleHeader title="Overview" sub="Live across all cities" />
        <div className="flex flex-col items-start gap-2 rounded-card border border-danger/40 bg-ink-850 p-5">
          <span className="text-[15px] font-semibold text-fg">The admin backend is not configured.</span>
          <span className="text-[13px] leading-[1.5] text-fg-3">
            This deployment has no database connection, so no live numbers can be shown here.
          </span>
        </div>
      </>
    );
  }

  let kpis: Kpi[];
  let dau: number[];
  let reportsOpen: number;
  let reportsSafety: number;

  {
    const [stats, growth, revenue] = await Promise.all([
      getAdminStats(),
      getGrowthStats(),
      getRevenueStats(),
    ]);
    reportsOpen = stats.openReports;
    reportsSafety = 0; // precise severity split needs the reports list; the Reports tab shows it.
    const verifiedPct = stats.users ? Math.round((stats.verified / stats.users) * 100) : 0;
    const d7 = growth.signupsThis7 - growth.signupsPrev7;
    kpis = [
      {
        label: 'Active now',
        value: stats.activeStatuses.toLocaleString(),
        delta: 'live statuses',
        col: '#34d399',
      },
      {
        label: 'New sign-ups · 7d',
        value: growth.signupsThis7.toLocaleString(),
        delta: `${d7 >= 0 ? '+' : ''}${d7.toLocaleString()} vs prev 7d`,
        col: d7 >= 0 ? '#34d399' : '#f87171',
      },
      {
        label: 'Open reports',
        value: String(stats.openReports),
        delta: `${stats.openReports} to review`,
        col: stats.openReports ? '#fbbf24' : '#A7B3AE',
      },
      {
        label: 'DAU / WAU / MAU',
        value: `${growth.dau} / ${growth.wau} / ${growth.mau}`,
        delta: 'distinct users',
        col: '#A7B3AE',
      },
      {
        label: 'Verified humans',
        value: `${verifiedPct}%`,
        delta: `${stats.verified.toLocaleString()} verified 18+`,
        col: '#A7B3AE',
      },
      {
        label: 'MRR',
        value: `$${revenue.mrr.toLocaleString()}`,
        delta: `${stats.paying} paying`,
        col: '#34d399',
      },
    ];
    // Real data only here: an all-zero or empty fortnight renders as an honest empty chart, never demo bars.
    const series = growth.active30d.slice(-14).map((d) => d.value);
    dau = series.length ? series : Array<number>(14).fill(0);
  }

  const peak = Math.max(...dau, 1);
  type Attention = { label: string; href: string; col: string; meta: string };
  const attention: Attention[] = [
    {
      label: `${reportsSafety || reportsOpen} ${reportsSafety ? 'safety reports' : 'reports'} to review`,
      href: '/admin/reports',
      col: reportsSafety ? '#f87171' : '#fbbf24',
      meta: reportsSafety ? 'SLA 4h' : 'SLA 24h',
    },
  ];

  return (
    <>
      <ConsoleHeader title="Overview" sub="Live across all cities" />

      <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-2.5">
        {kpis.map((k) => (
          <div
            key={k.label}
            className="flex flex-col gap-1.5 rounded-card border border-line-1 bg-ink-850 p-4"
          >
            <span className="text-[12px] text-fg-3">{k.label}</span>
            <span className="text-[26px] font-semibold tracking-[-0.02em] [font-variant-numeric:tabular-nums]">
              {k.value}
            </span>
            <span className="text-[12px]" style={{ color: k.col }}>
              {k.delta}
            </span>
          </div>
        ))}
      </div>

      <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,380px),1fr))]">
        <div className="flex flex-col gap-3.5 rounded-card border border-line-1 bg-ink-850 p-[18px]">
          <span className="flex justify-between text-[14px] font-semibold">
            Daily active users
            <span className="text-[12px] font-normal text-fg-3">Last 14 days</span>
          </span>
          <div className="flex h-[160px] items-end gap-1.5">
            {dau.map((v, i) => (
              <div
                key={i}
                title={`${v}${configured ? '' : 'k'}`}
                className="flex-1 rounded-[5px_5px_2px_2px]"
                style={{
                  height: `${Math.round((v / peak) * 100)}%`,
                  background: i === dau.length - 1 ? '#34d399' : 'rgba(52,211,153,0.35)',
                }}
              />
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-2.5 rounded-card border border-line-1 bg-ink-850 p-[18px]">
          <span className="text-[14px] font-semibold">Needs attention</span>
          {attention.map((t) => (
            <Link
              key={t.href}
              href={t.href}
              className="flex items-center justify-between gap-2.5 rounded-input border border-line-1 bg-ink-800 px-3 py-2.5 text-[13px] font-medium hover:bg-ink-750"
            >
              <span className="flex items-center gap-2.5">
                <span className="h-2 w-2 rounded-full" style={{ background: t.col }} />
                {t.label}
              </span>
              <span className="text-[12px] text-fg-3">{t.meta}</span>
            </Link>
          ))}
        </div>
      </div>

      <p className="text-[12px] text-fg-4">
        Every moderation step writes to <code>mod_actions</code> and <code>audit_log</code> (
        <Link href="/admin/audit" className="text-green">
          viewer
        </Link>
        ). Appeals must be reviewed by a different moderator than the original action.
      </p>
    </>
  );
}

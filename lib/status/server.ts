import 'server-only';
import { supabaseAdmin } from '@/lib/db/client';
import { billingStatusDetail } from '@/lib/billing/enabled';
import { pushConfigured } from '@/lib/push/server';
import { emailConfigured, emailProvider } from '@/lib/email';
import { analyticsForwardingConfigured } from '@/lib/analytics/server';
import { errorForwardingConfigured } from '@/lib/errors/server';
import { opsAlertsConfigured, opsAlertsDetail } from '@/lib/alerts/server';

export type ComponentState = 'ok' | 'degraded' | 'off';
export type ComponentStatus = {
  key: string;
  label: string;
  state: ComponentState;
  detail: string;
  latencyMs?: number;
};
export type StatusSummary = 'ok' | 'degraded' | 'partial';
export type SystemStatus = {
  ok: boolean;
  summary: StatusSummary;
  checkedAt: string;
  components: ComponentStatus[];
};

/**
 * Public-safe view of what is wired up. Never includes a key, host, secret or
 * environment variable name: the rows on /status are public text, so every detail
 * reads in plain words a member can understand (sweep defect D3, Dec 20, 2026).
 */
export async function getSystemStatus(): Promise<SystemStatus> {
  const components: ComponentStatus[] = [];

  if (supabaseAdmin) {
    const t = Date.now();
    const { error } = await supabaseAdmin.from('users').select('id', { count: 'exact', head: true }).limit(1);
    components.push({
      key: 'database',
      label: 'Database',
      state: error ? 'degraded' : 'ok',
      detail: error ? 'Query failed' : 'Supabase reachable',
      latencyMs: Date.now() - t,
    });
  } else {
    components.push({
      key: 'database',
      label: 'Database',
      state: 'off',
      detail: 'Not configured',
    });
  }

  components.push({
    key: 'email',
    label: 'Email',
    state: emailConfigured() ? 'ok' : 'off',
    detail: !emailConfigured()
      ? 'Not configured'
      : emailProvider() === 'resend'
        ? 'Sent through Resend'
        : 'Sent through SMTP',
  });
  const billing = billingStatusDetail();
  components.push({
    key: 'billing',
    label: 'Billing',
    state: billing.state,
    detail: billing.detail,
  });
  components.push({
    key: 'push',
    label: 'Web push',
    state: pushConfigured() ? 'ok' : 'off',
    detail: pushConfigured() ? 'Configured' : 'Not configured',
  });
  components.push({
    key: 'analytics',
    label: 'Analytics',
    state: supabaseAdmin ? 'ok' : 'degraded',
    detail: `${supabaseAdmin ? 'Recorded on our servers' : 'Not stored in demo mode'}${analyticsForwardingConfigured() ? ' · mirrored to PostHog' : ''}`,
  });
  components.push({
    key: 'errors',
    label: 'Error tracking',
    state: supabaseAdmin ? 'ok' : 'degraded',
    detail: `${supabaseAdmin ? 'Recorded on our servers' : 'Not stored in demo mode'}${errorForwardingConfigured() ? ' · mirrored to Sentry' : ''}`,
  });
  // opsAlertsDetail names the channels in safe words when alerts are configured and
  // names environment variables when they are not; only the safe forms reach the page.
  const alertsDetail = opsAlertsDetail();
  components.push({
    key: 'alerts',
    label: 'Ops alerts',
    state: opsAlertsConfigured() ? 'ok' : 'off',
    detail:
      alertsDetail === 'email + webhook'
        ? 'Email and webhook'
        : alertsDetail === 'email'
          ? 'Email'
          : alertsDetail === 'webhook'
            ? 'Webhook'
            : 'Not configured',
  });
  components.push({
    key: 'cron',
    label: 'Scheduled jobs',
    state: process.env.CRON_SECRET ? 'ok' : 'off',
    detail: process.env.CRON_SECRET ? 'Configured' : 'Not configured',
  });
  const ageProvider = process.env.AGE_PROVIDER;
  components.push({
    key: 'age',
    label: 'Age verification',
    state: ageProvider && ageProvider !== 'local' ? 'ok' : 'degraded',
    detail:
      ageProvider === 'didit'
        ? 'Provider: Didit'
        : ageProvider === 'persona'
          ? 'Provider: Persona'
          : ageProvider && ageProvider !== 'local'
            ? 'Provider configured'
            : 'Demo provider only',
  });

  // The headline summary is derived from the rows themselves: any degraded row makes
  // the whole board degraded, any switched off row makes it partial, and only a full
  // board of operational rows may claim all systems operational.
  const summary: StatusSummary = components.some((c) => c.state === 'degraded')
    ? 'degraded'
    : components.some((c) => c.state === 'off')
      ? 'partial'
      : 'ok';

  return {
    ok: !components.some((c) => c.state === 'degraded' && c.key === 'database'),
    summary,
    checkedAt: new Date().toISOString(),
    components,
  };
}

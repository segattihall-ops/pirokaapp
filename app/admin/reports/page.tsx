'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Action,
  ActionRow,
  ConsoleHeader,
  DetailBlock,
  DetailHead,
  Facts,
  FilterChips,
  LoadError,
  NoSelection,
  NoteBox,
  QueueLayout,
  Warn,
  type QueueRow,
} from '@/components/admin/console/ui';
import { useRole, useToast } from '@/components/admin/console/shell';
import { RULES, agoLabel } from '@/lib/admin/ts-seed';
import { compareReportQueue, severityLabel, severityRank } from '@/lib/safety/reasons';

type TidaSummary = {
  signature: string | null;
  capacity: 'self' | 'authorized' | null;
  receivedAt: string | null;
  deadlineAt: string | null;
} | null;

type PublicFormSummary = {
  link: string | null;
  contactEmail: string | null;
  label: string | null;
  tida?: TidaSummary;
} | null;

type Report = {
  id: string;
  reason: string;
  target: string;
  targetId: string | null;
  reporter: string;
  ageMin: number;
  createdAt: string;
  sev: 1 | 2 | 3;
  details: string;
  evidence: boolean;
  reporterIp?: string | null;
  publicForm?: PublicFormSummary;
  ambassadorPriority?: boolean;
  priors: string[];
  status: string;
};

const sevCol = (v: number) => (v === 3 ? '#f87171' : v === 2 ? '#fbbf24' : '#A7B3AE');

export default function ReportsPage() {
  const { role } = useRole();
  const toast = useToast();
  const admin = role === 'Admin';
  const [configured, setConfigured] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reports, setReports] = useState<Report[]>([]);
  const [filt, setFilt] = useState<'open' | 'all'>('open');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [rule, setRule] = useState<string>(RULES[0]);

  const load = useCallback(async () => {
    const r = await fetch(`/api/admin/reports?status=${filt === 'all' ? '' : 'open'}`, {
      cache: 'no-store',
    }).catch(() => null);
    if (r?.ok) {
      const j = (await r.json()) as {
        reports: {
          id: string;
          reason: string;
          targetId: string | null;
          targetHandle: string | null;
          reporterHandle: string | null;
          details: string | null;
          status: string;
          createdAt: string;
          reporterIp?: string | null;
          publicForm?: PublicFormSummary;
          ambassadorPriority?: boolean;
        }[];
      };
      setConfigured(true);
      setLoadError(false);
      setReports(
        j.reports.map((x) => ({
          id: x.id,
          reason: x.reason,
          target: x.targetHandle ?? x.targetId?.slice(0, 8) ?? 'unknown',
          targetId: x.targetId,
          reporter: x.reporterHandle ?? 'someone',
          ageMin: Math.max(1, Math.round((Date.now() - new Date(x.createdAt).getTime()) / 60000)),
          createdAt: x.createdAt,
          sev: severityRank(x.reason),
          details: x.details ?? '—',
          evidence: false,
          reporterIp: x.reporterIp ?? null,
          publicForm: x.publicForm ?? null,
          ambassadorPriority: x.ambassadorPriority === true,
          priors: [],
          status: x.status === 'open' || x.status === 'under_review' ? 'open' : x.status,
        })),
      );
    } else {
      // A failed load is an error state, never seeded rows that look real.
      setLoadError(true);
      setReports([]);
    }
  }, [filt]);

  useEffect(() => {
    void load();
  }, [load]);

  const rows: QueueRow[] = useMemo(() => {
    const ql = q.toLowerCase();
    return reports
      .filter(
        (r) =>
          (filt === 'all' || r.status === 'open') && (!ql || JSON.stringify(r).toLowerCase().includes(ql)),
      )
      .slice()
      .sort((a, b) => compareReportQueue(a, b))
      .map((r) => ({
        id: r.id,
        dot: sevCol(r.sev),
        title: `${r.reason} · ${r.target}`,
        meta: `by ${r.reporter} · ${agoLabel(r.ageMin)}`,
        tag: r.status === 'open' ? (r.sev === 3 ? 'SAFETY' : 'open') : r.status,
        tagCol: r.status === 'open' ? sevCol(r.sev) : '#78847F',
      }));
  }, [reports, filt, q]);

  const x = reports.find((r) => r.id === sel && (filt === 'all' || r.status === 'open')) ?? null;

  const filters = [
    { key: 'open', label: 'Open', n: reports.filter((r) => r.status === 'open').length },
    { key: 'all', label: 'All', n: reports.length },
  ];

  const resolveLocal = (id: string, status: string) => {
    setReports((rs) => rs.map((r) => (r.id === id ? { ...r, status } : r)));
    setSel(null);
    setNote('');
  };

  const dismiss = async () => {
    if (!x) return;
    if (configured) {
      const r = await fetch('/api/admin/reports', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: x.id, status: 'dismissed' }),
      }).catch(() => null);
      // On failure keep the report selected and say so — never report a dismissal that didn't happen.
      if (!r?.ok) {
        const j = r ? await r.json().catch(() => null) : null;
        return toast(j?.error ?? 'Could not dismiss the report.');
      }
      await load();
      setSel(null);
      setNote('');
    } else resolveLocal(x.id, 'dismissed');
    toast(`Dismissed ${x.id}.`);
  };

  const act = (step: 'warn' | 'limit' | 'suspend' | 'remove', verb: string) => async () => {
    if (!x) return;
    if (configured) {
      if (!x.targetId) return toast('No target user on this report.');
      const r = await fetch('/api/admin/mod-action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: x.targetId,
          step,
          reason: note.trim() || `${verb} after report ${x.id}`,
          ruleRef: rule,
          reportId: x.id,
        }),
      }).catch(() => null);
      if (!r?.ok) {
        const j = r ? await r.json().catch(() => null) : null;
        return toast(j?.error ?? 'Action failed.');
      }
      await load();
      setSel(null);
      setNote('');
    } else resolveLocal(x.id, 'actioned');
    toast(`${verb} ${x.target}. They’ll see the reason and can appeal.`);
  };

  return (
    <>
      <ConsoleHeader
        title="Reports"
        sub="Highest severity first · SLA: safety 4h, other 24h"
        search
        q={q}
        onQ={setQ}
      />
      {loadError ? (
        <LoadError onRetry={() => void load()} />
      ) : (
        <>
          <FilterChips
            filters={filters}
            active={filt}
            onPick={(k) => (setFilt(k as 'open' | 'all'), setSel(null))}
          />
          <QueueLayout
        rows={rows}
        selectedId={sel}
        onSelect={(id) => (setSel(id), setNote(''))}
        detail={
          !x ? (
            <NoSelection />
          ) : (
            <>
              <DetailHead title={x.reason} id={x.id} />
              <Facts
                items={[
                  { k: 'Reported user', v: x.target },
                  { k: 'Reporter', v: x.reporter },
                  { k: 'Received', v: agoLabel(x.ageMin) },
                  { k: 'Severity', v: severityLabel(x.sev) },
                ]}
              />
              <DetailBlock
                label={`Reporter says${x.evidence ? ' · messages attached (decrypted by reporter)' : ''}`}
              >
                <span className="text-[13px] leading-[1.5] text-fg-2">{x.details}</span>
                {x.evidence && (
                  <span className="text-[13px] leading-[1.5] text-fg-2">
                    “you up?” · “why aren’t you answering” · “I’ll find you anyway”
                  </span>
                )}
              </DetailBlock>
              {x.ambassadorPriority && (
                <DetailBlock label="Ambassador priority">
                  <span className="text-[13px] leading-[1.5] text-fg-2">
                    Filed by an active ambassador. Priority channel under the Ambassador Terms.
                  </span>
                </DetailBlock>
              )}
              {x.publicForm && (
                <DetailBlock label="Filed from the public form (no account)">
                  <span className="text-[13px] leading-[1.5] text-fg-2">
                    Reported: {x.publicForm.link || '— no link given —'}
                  </span>
                  <span className="text-[13px] leading-[1.5] text-fg-3">
                    {x.publicForm.contactEmail
                      ? `Reply to: ${x.publicForm.contactEmail}`
                      : 'No contact email left.'}
                  </span>
                  {x.publicForm.tida && (
                    <>
                      <span className="text-[13px] font-semibold leading-[1.5] text-fg">
                        TAKE IT DOWN Act removal request
                        {x.publicForm.tida.deadlineAt
                          ? `. Removal action due no later than ${new Date(
                              x.publicForm.tida.deadlineAt,
                            ).toLocaleString()}`
                          : ''}
                      </span>
                      <span className="text-[13px] leading-[1.5] text-fg-3">
                        Signed by {x.publicForm.tida.signature || 'an unnamed requester'}
                        {x.publicForm.tida.capacity === 'self'
                          ? ', the person shown in the image'
                          : x.publicForm.tida.capacity === 'authorized'
                            ? ', an authorized representative of the person shown'
                            : ''}
                        {x.publicForm.tida.receivedAt
                          ? `. Received ${new Date(x.publicForm.tida.receivedAt).toLocaleString()}`
                          : ''}
                      </span>
                    </>
                  )}
                </DetailBlock>
              )}
              {x.reporterIp && (
                <DetailBlock label="Origin (moderation only)">
                  <span className="font-mono text-[13px] leading-[1.5] text-fg-2">{x.reporterIp}</span>
                  <span className="text-[12px] leading-[1.5] text-fg-4">
                    Best-effort IP captured when the report was filed. Not shown to members; use only to spot
                    repeat or abusive reports.
                  </span>
                </DetailBlock>
              )}
              {x.priors.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <span className="text-[12px] font-semibold text-fg-3">History</span>
                  {x.priors.map((h) => (
                    <span key={h} className="text-[12px] text-fg-2">
                      · {h}
                    </span>
                  ))}
                </div>
              )}
              <label className="flex flex-col gap-1.5">
                <span className="text-[12px] text-fg-3">Rule</span>
                <select
                  value={rule}
                  onChange={(e) => setRule(e.target.value)}
                  className="h-10 rounded-input border border-line-2 bg-ink-800 px-2.5 text-[13px] text-fg outline-none focus:border-sel-border"
                >
                  {RULES.map((ro) => (
                    <option key={ro} value={ro}>
                      {ro}
                    </option>
                  ))}
                </select>
              </label>
              <NoteBox
                value={note}
                onChange={setNote}
                placeholder="Note to the user (shown with the decision)"
              />
              <ActionRow>
                <Action label="Dismiss" onClick={dismiss} />
                <Action label="Warn" onClick={act('warn', 'Warned')} />
                <Action label="Limit 7d" onClick={act('limit', 'Limited')} />
                <Action label="Suspend 30d" onClick={act('suspend', 'Suspended')} kind="danger" />
                <Action
                  label="Remove"
                  onClick={act('remove', 'Removed')}
                  kind="danger"
                  disabled={!admin}
                  title={admin ? '' : 'Admins only'}
                />
              </ActionRow>
              {(x.reason === 'underage' || x.reason === 'Underage') && (
                <Warn>
                  Possible minor. An in-app underage report hides the account from the map, nearby, and
                  search, blocks new messages and matches, and flags Require ID. Release that hold from the
                  user page if the report is unfounded. It is not a ban and it does not delete anything.
                </Warn>
              )}
              {(x.reason === 'csam' || x.reason === 'Illegal content') && (
                <Warn>
                  Possible child sexual exploitation. Do not download, copy, or forward the material, and do
                  not delete the account. A person decides the next step.
                </Warn>
              )}
            </>
          )
        }
      />
        </>
      )}
    </>
  );
}

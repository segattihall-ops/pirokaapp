import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import {
  PUBLIC_QUEUE_REASON,
  SEVERITY_RANK,
  reportAlertText,
  severityRank,
  sortReportQueue,
} from '../safety/reasons';
import {
  NCII_PUBLIC_LABEL,
  TIDA_REQUEST_VERSION,
  TidaRequestSchema,
  buildTidaEvidence,
  isNciiPublicReport,
  nciiIntakeError,
  tidaDeadline,
} from './tida';

const root = process.cwd();
const source = (path: string) => readFileSync(`${root}/${path}`, 'utf8');

const COMPLETE = {
  link: 'https://pirokaapp.com/members/example',
  email: 'person@example.com',
  tida: { signature: 'Jane Doe', capacity: 'self' as const, goodFaith: true as const },
};

describe('TAKE IT DOWN intake fields', () => {
  test('recognizes the public NCII report category', () => {
    assert.equal(isNciiPublicReport(NCII_PUBLIC_LABEL), true);
    assert.equal(isNciiPublicReport('Other'), false);
    assert.equal(isNciiPublicReport('Shared my photos'), false);
  });

  test('requires the written TAKE IT DOWN request fields', () => {
    assert.equal(
      TidaRequestSchema.safeParse({
        signature: 'Jane Doe',
        capacity: 'self',
        goodFaith: true,
      }).success,
      true,
    );

    assert.equal(
      TidaRequestSchema.safeParse({
        signature: '',
        capacity: 'self',
        goodFaith: true,
      }).success,
      false,
    );

    assert.equal(
      TidaRequestSchema.safeParse({
        signature: 'Jane Doe',
        capacity: 'authorized',
        goodFaith: false,
      }).success,
      false,
    );

    assert.equal(
      TidaRequestSchema.safeParse({
        signature: 'Jane Doe',
        capacity: 'lawyer',
        goodFaith: true,
      }).success,
      false,
    );
  });

  test('sets a 48 hour removal deadline', () => {
    const start = new Date('2026-10-24T12:00:00.000Z');
    assert.equal(tidaDeadline(start).toISOString(), '2026-10-26T12:00:00.000Z');
  });
});

describe('NCII intake validation and storage', () => {
  test('a complete public submission passes intake with nothing missing', () => {
    assert.equal(nciiIntakeError(COMPLETE), null);
    assert.equal(
      nciiIntakeError({ ...COMPLETE, tida: { ...COMPLETE.tida, capacity: 'authorized' } }),
      null,
    );
  });

  test('each missing written element is named, in intake order', () => {
    assert.match(nciiIntakeError({ ...COMPLETE, link: '' }) ?? '', /locate the image/);
    assert.match(nciiIntakeError({ ...COMPLETE, link: undefined }) ?? '', /locate the image/);
    assert.match(nciiIntakeError({ ...COMPLETE, email: '' }) ?? '', /contact email is required/);
    assert.match(nciiIntakeError({ ...COMPLETE, tida: undefined }) ?? '', /Signature/);
    assert.match(
      nciiIntakeError({ ...COMPLETE, tida: { ...COMPLETE.tida, goodFaith: false } }) ?? '',
      /Signature/,
    );
  });

  test('the stored evidence carries the request and its 48 hour deadline', () => {
    const receivedAt = new Date('2026-12-20T12:00:00.000Z');
    const evidence = buildTidaEvidence(COMPLETE.tida, receivedAt);
    assert.equal(evidence.signature, 'Jane Doe');
    assert.equal(evidence.capacity, 'self');
    assert.equal(evidence.good_faith, true);
    assert.equal(evidence.received_at, '2026-12-20T12:00:00.000Z');
    assert.equal(evidence.deadline_at, '2026-12-22T12:00:00.000Z');
    assert.equal(evidence.request_version, TIDA_REQUEST_VERSION);
  });
});

describe('NCII reports in the safety queue', () => {
  test('the public NCII category stores as the urgent critical reason', () => {
    const stored = PUBLIC_QUEUE_REASON[NCII_PUBLIC_LABEL];
    assert.equal(stored, 'Shared my photos');
    assert.equal(severityRank(stored), SEVERITY_RANK.critical);
  });

  test('the ops alert for an NCII report fires on the critical clock', () => {
    const text = reportAlertText({
      reason: PUBLIC_QUEUE_REASON[NCII_PUBLIC_LABEL],
      reportId: 'TS-10001',
      origin: 'https://app.pirokaapp.com',
    });
    assert.match(text, /severity=critical/);
    assert.match(text, /id=TS-10001/);
  });

  test('an NCII report sorts ahead of newer medium and low reports', () => {
    const rows = sortReportQueue([
      { reason: 'Scam or spam', createdAt: '2026-12-20T14:00:00.000Z' },
      { reason: 'Harassment', createdAt: '2026-12-20T13:00:00.000Z' },
      {
        reason: PUBLIC_QUEUE_REASON[NCII_PUBLIC_LABEL],
        createdAt: '2026-12-20T12:00:00.000Z',
      },
    ]);
    assert.equal(rows[0].reason, PUBLIC_QUEUE_REASON[NCII_PUBLIC_LABEL]);
    assert.equal(rows[1].reason, 'Harassment');
    assert.equal(rows[2].reason, 'Scam or spam');
  });
});

describe('NCII intake wiring', () => {
  test('the public route enforces the intake, stores the deadline, and fires the alert', () => {
    const route = source('app/api/help/report/route.ts');
    assert.match(route, /from '@\/lib\/legal\/tida'/);
    assert.match(route, /isNciiPublicReport\(type\)/);
    assert.match(route, /nciiIntakeError/);
    assert.match(route, /buildTidaEvidence/);
    assert.match(route, /deadlineAt/);
    assert.match(route, /report\.ncii_removal_filed/);
    // The existing alert path: every stored report, NCII included, alerts operations.
    assert.match(route, /opsAlert\('report', reportAlertText/);
  });

  test('the public form collects the written elements for the NCII category only', () => {
    const form = source('components/help/report-form.tsx');
    assert.match(form, /NCII_PUBLIC_LABEL/);
    assert.match(form, /tida:/);
    assert.match(form, /goodFaith/);
    assert.match(form, /deadlineAt/);
  });

  test('the admin queue reads the deadline back off the report evidence', () => {
    const route = source('app/api/admin/reports/route.ts');
    assert.match(route, /deadline_at/);
    assert.match(route, /tida/);
    const page = source('app/admin/reports/page.tsx');
    assert.match(page, /deadlineAt/);
  });
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compareReportQueue, sortReportQueue } from './reasons';

const T = (h: number) => new Date(Date.UTC(2026, 11, 19, h)).toISOString();

test('queue sorts critical severity ahead of lower severity', () => {
  const rows = sortReportQueue([
    { reason: 'spam', createdAt: T(12) },
    { reason: 'underage', createdAt: T(1) },
  ]);
  assert.equal(rows[0].reason, 'underage');
});

test('ambassador priority sorts ahead inside the same severity', () => {
  const rows = sortReportQueue([
    { reason: 'spam', createdAt: T(12) },
    { reason: 'spam', createdAt: T(1), ambassadorPriority: true },
  ]);
  assert.equal(rows[0].ambassadorPriority, true);
});

test('severity always beats ambassador priority', () => {
  const rows = sortReportQueue([
    { reason: 'spam', createdAt: T(12), ambassadorPriority: true },
    { reason: 'underage', createdAt: T(1) },
  ]);
  assert.equal(rows[0].reason, 'underage');
});

test('newer first inside the same severity and priority', () => {
  const a = { reason: 'spam', createdAt: T(1), ambassadorPriority: true };
  const b = { reason: 'spam', createdAt: T(12), ambassadorPriority: true };
  assert.ok(compareReportQueue(a, b) > 0);
});

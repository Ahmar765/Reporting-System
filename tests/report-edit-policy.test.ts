import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canChangeReport, canStartReportEdit, reportEditDeadline, reportEditExpired } from '../server/report-edit-policy.js';

test('an August 21 submission stays editable through August 22 in company time', () => {
  const report = { status: 'submitted', first_submitted_at: '2026-08-21T17:30:00.000Z', employee_edit_count: 0, employee_edit_open: 0 };
  assert.equal(reportEditDeadline(report), '2026-08-22T19:00:00.000Z');
  assert.equal(canStartReportEdit(report, new Date('2026-08-22T18:59:59.999Z')), true);
  assert.equal(canStartReportEdit(report, new Date('2026-08-22T19:00:00.000Z')), false);
  const open = { ...report, status: 'correction_requested', employee_edit_count: 1, employee_edit_open: 1 };
  assert.equal(canChangeReport(open, new Date('2026-08-22T18:59:59.999Z')), true);
  assert.equal(canChangeReport(open, new Date('2026-08-22T19:00:00.000Z')), false);
});

test('uses local submission date, handles month boundaries and never extends on resubmission', () => {
  const report = { status: 'submitted', first_submitted_at: '2026-08-31T20:00:00.000Z', submitted_at: '2026-09-02T10:00:00.000Z', employee_edit_count: 1, employee_edit_open: 0 };
  assert.equal(reportEditDeadline(report), '2026-09-02T19:00:00.000Z');
  assert.equal(canStartReportEdit(report, new Date('2026-09-01T20:00:00.000Z')), false);
  assert.equal(reportEditExpired(report, new Date('2026-09-02T19:00:00.000Z')), true);
  assert.equal(reportEditDeadline({ status: 'approved', submitted_at: '2026-08-21T18:59:59.000Z' }), '2026-08-22T19:00:00.000Z');
  assert.equal(canChangeReport({ status: 'draft' }), true);
  assert.equal(canStartReportEdit({ status: 'submitted' }), false);
});

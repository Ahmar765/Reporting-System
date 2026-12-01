import { test, expect } from './fixtures';
import { TEST_PASSWORD, reportBody } from '../helpers';
import { reportEditDeadline } from '../../server/report-edit-policy';

test('one edit resubmits as submitted and the open page locks at next-day midnight', async ({ page }) => {
  const login = await (await page.request.post('/api/auth/login', { data: { email: 'outreach@example.test', password: TEST_PASSWORD } })).json();
  const response = await page.request.post('/api/reports', { headers: { 'x-csrf-token': login.csrf }, data: { ...reportBody('2026-10-14'), submit: true } });
  expect(response.ok()).toBeTruthy();
  let report = await response.json();
  await page.goto('/reports/' + report.id);
  page.on('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Edit daily report (one chance)', exact: true }).click();
  await page.getByRole('button', { name: 'Resubmit and lock', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Report submitted successfully.' })).toBeVisible();
  report = await (await page.request.get('/api/reports/' + report.id)).json();
  expect(report.status).toBe('submitted');
  expect(report.employee_edit_count).toBe(1);
  expect(report.employee_edit_open).toBe(0);
  await expect(page.getByRole('button', { name: 'Edit daily report (one chance)', exact: true })).toHaveCount(0);

  const second = await page.request.post('/api/reports', { headers: { 'x-csrf-token': login.csrf }, data: { ...reportBody('2026-10-15'), submit: true } });
  expect(second.ok()).toBeTruthy();
  const openReport = await second.json();
  await page.request.post('/api/reports/' + openReport.id + '/edit', { headers: { 'x-csrf-token': login.csrf }, data: { version: openReport.version } });
  const cutoff = Date.parse(reportEditDeadline(openReport)!);
  await page.clock.install({ time: new Date(cutoff - 1000) });
  await page.goto('/reports/' + openReport.id);
  await expect(page.getByRole('button', { name: 'Resubmit and lock', exact: true })).toBeVisible();
  await page.clock.runFor(2000);
  await expect(page.getByText('The edit window has expired. This report is read-only.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Resubmit and lock', exact: true })).toHaveCount(0);
});

import { test, expect, type Page } from './fixtures';
import { TEST_PASSWORD, reportBody } from '../helpers.js';
import { localToday } from '../../server/domain.js';
async function login(page: Page, email: string) {
  await page.goto('/');
  await page.getByLabel('Work email').fill(email);
  await page.getByLabel('Password', {
    exact: true
  }).fill(TEST_PASSWORD);
  await page.getByRole('button', {
    name: 'Sign in to workspace'
  }).click();
  await expect(page.getByRole('heading', {
    name: /A clearer view|overview/
  })).toBeVisible();
}
test('employee drafts, submits and admin reviews a real persisted daily report', async ({
  page
}) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await login(page, 'outreach@example.test');
  await page.getByRole('button', {
    name: 'New daily report',
    exact: true
  }).click();
  await page.getByRole('button', { name: 'Custom activity', exact: true }).click();
  const activity = page.locator('details.activity').first();
  await activity.getByRole('group', { name: 'Activity category', exact: true }).getByRole('button', { name: 'Fiverr', exact: true }).click();
  await activity.getByLabel('Activity name', { exact: true }).fill('Qualified outreach');
  await page.getByLabel('Actual quantity').fill('18');
  await page.locator('.activity .evidence-links input[type=url]').nth(0).fill('https://example.test/prospect-list');
  await page.getByRole('button', {
    name: 'Add link'
  }).click();
  await page.locator('.activity .evidence-links input[type=url]').nth(1).fill('https://example.test/campaign');
  await expect(page.getByRole('heading',{name:'Reflect & plan',exact:true})).toHaveCount(0);
  await expect(page.getByLabel('Key achievements *',{exact:true})).toHaveCount(0);
  await expect(page.getByLabel('Plan for the next working day *',{exact:true})).toHaveCount(0);
  await page.locator('input[type=file]').setInputFiles([{
    name: 'fixture-leads.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Prospect,Replies,Meetings\r\nNorthstar,4,2\r\nOrchard,3,1\r\n')
  }, {
    name: 'notes.docx',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    buffer: Buffer.from('Fixture attachment')
  }]);
  await expect(page.getByRole('status')).toContainText('Draft and attachments saved');
  await expect(page.locator('.file-row').filter({
    hasText: 'fixture-leads.csv'
  }).first()).toBeVisible();
  await expect(page.locator('.file-row').filter({
    hasText: 'notes.docx'
  }).first()).toBeVisible();
  await page.getByRole('button', {
    name: 'Submit report',
    exact: true
  }).click();
  await expect(page.getByRole('status')).toContainText('Report submitted');
  await expect(page.getByText('submitted', {
    exact: true
  })).toBeVisible();
  await page.getByRole('button', {
    name: 'Sign out',
    exact: true
  }).click();
  await login(page, 'admin@example.test');
  await page.getByRole('button', {
    name: 'Daily reports',
    exact: true
  }).click();
  await page.getByRole('button', {
    name: 'Open report ' + localToday() + ' by Fixture Outreach', exact: true
  }).click();
  await expect(page.getByRole('link', { name: 'Open link 1' })).toHaveAttribute('href', 'https://example.test/prospect-list');
  await expect(page.getByRole('link', { name: 'Open link 2' })).toHaveAttribute('href', 'https://example.test/campaign');
  await page.getByLabel('Review comment').fill('Fixture: clear and measurable results');
  await page.getByLabel('Quality score (optional, 0–100)').fill('90');
  await page.getByLabel('Learning score (optional, 0–100)').fill('80');
  await page.getByLabel('Action', {
    exact: true
  }).selectOption('approve');
  await page.getByRole('button', {
    name: 'Record review'
  }).click();
  await expect(page.getByText('approved', {
    exact: true
  })).toBeVisible();
  await expect(page.getByRole('heading', {
    name: 'Uploaded file dashboard'
  })).toBeVisible();
  await expect(page.getByRole('button', { name: 'New daily report', exact: true })).toHaveCount(0);
  await expect(page.getByRole('cell', {
    name: 'Northstar'
  })).toBeVisible();
  const reportData = page.locator('.report-upload-insights');
  const prospectFilter = reportData.getByRole('group', { name: 'Filter - Prospect', exact: true });
  await prospectFilter.getByRole('button', { name: 'Northstar', exact: true }).click();
  await expect(reportData.locator('tbody tr')).toHaveCount(1);
  await expect(reportData.getByRole('cell', { name: 'Northstar' })).toBeVisible();
  await expect(reportData.getByRole('cell', { name: 'Orchard' })).toHaveCount(0);
  await prospectFilter.getByRole('button', { name: 'All Prospect', exact: true }).click();
  await expect(reportData.locator('tbody tr')).toHaveCount(2);
  await page.getByRole('button', {
    name: 'Team overview',
    exact: true
  }).click();
  await expect(page.getByRole('heading', {
    name: 'A clearer view of your team.'
  })).toBeVisible();
  await page.getByRole('button', { name: 'View Fixture Outreach' }).click();
  await expect(page.getByRole('heading', { name: 'Fixture Outreach’s overview' })).toBeVisible();
  const individualUploads = page.locator('.uploaded-insights');
  await expect(individualUploads.getByRole('heading', { name: 'Uploaded file graphs' })).toBeVisible();
  await individualUploads.getByRole('checkbox', { name: /fixture-leads.csv/ }).check();
  await expect(individualUploads.getByRole('img', { name: /across 1 selected files/ })).toBeVisible();
  await expect(individualUploads.locator('table')).toHaveCount(0);
  await page.getByRole('button', { name: 'Uploaded files', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Uploaded file graphs' })).toBeVisible();
  await page.getByRole('checkbox', { name: /fixture-leads.csv/ }).check();
  await expect(page.getByRole('img', { name: /across 1 selected files/ })).toBeVisible();
  await expect(page.locator('.uploaded-insights table')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Targets & KPIs', exact: true })).toHaveCount(0);
  await page.screenshot({
    path: 'test-results/dashboard-desktop.png',
    fullPage: true
  });
  await page.getByRole('button', {
    name: 'Reports & exports',
    exact: true
  }).click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', {
    name: /PDF report/
  }).click();
  const download = await downloadPromise;
  await download.saveAs('test-results/fixture-team.pdf');
  expect(errors).toEqual([]);
});
test('admin creates and deactivates an employee through the interface', async ({
  page
}) => {
  await login(page, 'admin@example.test');
  await page.getByRole('button', {
    name: 'Team members',
    exact: true
  }).click();
  await page.getByRole('button', {
    name: 'Add team member'
  }).click();
  await page.getByLabel('Full name', {
    exact: true
  }).fill('Fixture UI Employee');
  await page.getByLabel('Email address', {
    exact: true
  }).fill('ui@example.test');
  await page.getByLabel('Employee identifier').fill('UI-TEST-001');
  await page.getByLabel('Job role', {
    exact: true
  }).selectOption({
    label: 'Outreach Specialist'
  });
  await page.getByLabel('Initial password (12+ characters)').fill(TEST_PASSWORD);
  await page.getByLabel('LinkedIn', {
    exact: true
  }).check();
  await page.getByRole('button', {
    name: 'Save employee',
    exact: true
  }).click();
  await expect(page.getByRole('status')).toContainText('Employee profile saved');
  const row = page.getByRole('row').filter({
    hasText: 'Fixture UI Employee'
  });
  page.once('dialog', dialog => dialog.accept());
  await row.getByRole('button', {
    name: 'Deactivate',
    exact: true
  }).click();
  await expect(row.getByText('inactive', {
    exact: true
  })).toBeVisible();
  await page.getByRole('button', {
    name: 'Team overview',
    exact: true
  }).click();
  const employeeFilter = page.getByRole('region', { name: 'Report filters' }).getByRole('group', { name: 'Employee', exact: true });
  await employeeFilter.getByRole('button', { name: 'Fixture UI Employee (inactive)', exact: true }).click();
  await expect(page.getByRole('heading', {
    name: /Fixture UI Employee.*overview/
  })).toBeVisible();
});
test('mobile layouts, navigation, empty and error states remain usable', async ({
  page
}) => {
  // Own the record this scenario opens; another test's report is never a prerequisite.
  const employee = await (await page.request.post('/api/auth/login', { data: { email: 'outreach@example.test', password: TEST_PASSWORD } })).json();
  const created = await page.request.post('/api/reports', { headers: { 'x-csrf-token': employee.csrf }, data: { ...reportBody(localToday()), submit: true } });
  expect(created.ok()).toBeTruthy();
  await page.request.post('/api/auth/logout', { headers: { 'x-csrf-token': employee.csrf }, data: {} });
  await page.setViewportSize({
    width: 320,
    height: 740
  });
  await login(page, 'admin@example.test');
  await expect(page.getByRole('heading', {
    name: 'A clearer view of your team.'
  })).toBeVisible();
  for (const width of [320, 768, 1024, 1440]) {
    await page.setViewportSize({
      width,
      height: 900
    });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  }
  await page.setViewportSize({
    width: 320,
    height: 740
  });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
  await page.getByRole('button', {
    name: 'Open navigation'
  }).click();
  await page.getByRole('button', {
    name: 'Notifications',
    exact: true
  }).click();
  await expect(page.getByRole('heading', {
    name: 'Your reporting inbox.'
  })).toBeVisible();
  await page.screenshot({
    path: 'test-results/notifications-mobile.png',
    fullPage: true
  });
  await page.getByRole('button', {
    name: 'Open navigation'
  }).click();
  await page.getByRole('button', {
    name: 'Daily reports',
    exact: true
  }).click();
  await expect(page.getByRole('button', { name: 'New daily report', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Open report/ }).first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
  await page.getByRole('button', {
    name: 'Open navigation'
  }).click();
  await page.getByRole('button', {
    name: 'Team overview',
    exact: true
  }).click();
  await page.route('**/api/analytics?**', route => route.fulfill({
    status: 503,
    contentType: 'application/json',
    body: JSON.stringify({
      error: 'Fixture: service temporarily unavailable'
    })
  }));
  await page.getByRole('button', { name: /^Filters/ }).click();
  await page.getByLabel('From', {
    exact: true
  }).fill('2026-10-02');
  await expect(page.getByRole('alert')).toContainText('Fixture: service temporarily unavailable');
});

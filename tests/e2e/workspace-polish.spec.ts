import { test, expect } from './fixtures';
import { TEST_PASSWORD } from '../helpers';

test('page search supports keyboard navigation, empty results and employee permissions', async ({ page }) => {
  await page.request.post('/api/auth/login', { data: { email: 'outreach@example.test', password: TEST_PASSWORD } });
  await page.goto('/overview');
  await expect(page.locator('.overview-hero')).toBeVisible();
  await page.keyboard.press('Control+k');
  const dialog = page.getByRole('dialog', { name: 'Go to a workspace page' });
  const search = dialog.getByRole('searchbox', { name: 'Find a page' });
  await expect(search).toBeFocused();
  await expect(dialog.getByRole('button', { name: 'Team members', exact: true })).toHaveCount(0);
  await search.fill('does-not-exist');
  await expect(dialog.getByRole('status')).toContainText('No pages found');
  await search.fill('exports');
  await page.keyboard.press('ArrowDown');
  await expect(dialog.getByRole('button', { name: 'Reports & exports', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(dialog).not.toBeVisible();
  await expect(page).toHaveURL('/exports');
  await expect(page.getByRole('heading', { name: 'Reports, ready to share.' })).toBeVisible();
  await page.getByRole('button', { name: 'Search workspace', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Search workspace', exact: true })).toBeFocused();
});

test('page search respects unsaved report changes', async ({ page }) => {
  await page.request.post('/api/auth/login', { data: { email: 'outreach@example.test', password: TEST_PASSWORD } });
  await page.goto('/reports/new');
  await page.getByRole('button', { name: 'Custom activity', exact: true }).click();
  await page.keyboard.press('Control+k');
  const dialog = page.getByRole('dialog', { name: 'Go to a workspace page' });
  await dialog.getByRole('searchbox').fill('settings');
  page.once('dialog', prompt => prompt.dismiss());
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/reports/new');
  await expect(page.locator('.activity')).toHaveCount(1);
  await page.keyboard.press('Control+k');
  await dialog.getByRole('searchbox').fill('settings');
  page.once('dialog', prompt => prompt.accept());
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/settings');
});

test('mobile overview leads with content and keeps filter selections when collapsed', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.request.post('/api/auth/login', { data: { email: 'admin@example.test', password: TEST_PASSWORD } });
  await page.goto('/overview');
  const toggle = page.getByRole('button', { name: /^Filters/ });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('heading', { name: 'A clearer view of your team.' })).toBeInViewport();
  await toggle.click();
  const filters = page.getByRole('region', { name: 'Report filters' });
  await filters.getByRole('group', { name: 'Status', exact: true }).getByRole('button', { name: 'draft', exact: true }).click();
  const start = await filters.getByLabel('From', { exact: true }).inputValue();
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(toggle).toContainText('1');
  await page.getByRole('button', { name: 'Clear filters', exact: true }).click();
  await toggle.click();
  await expect(filters.getByRole('button', { name: 'All statuses', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(filters.getByLabel('From', { exact: true })).toHaveValue(start);
  await toggle.click();
  await expect(page.locator('.skeleton')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/workspace-overview-mobile.png', fullPage: true });
});

test('mobile navigation traps focus, closes on Escape and restores the menu button', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.request.post('/api/auth/login', { data: { email: 'admin@example.test', password: TEST_PASSWORD } });
  await page.goto('/overview');
  const menu = page.getByRole('button', { name: 'Open navigation', exact: true });
  await expect(page.locator('.sidebar')).toHaveAttribute('inert', '');
  await menu.click();
  const drawer = page.getByRole('dialog', { name: 'Workspace navigation', exact: true });
  await expect(drawer.getByRole('button', { name: 'Close navigation', exact: true })).toBeFocused();
  await expect(page.locator('.workspace')).toHaveAttribute('inert', '');
  await drawer.getByRole('button', { name: 'Sign out', exact: true }).focus();
  await page.keyboard.press('Tab');
  await expect(drawer.getByRole('link', { name: 'Aibit BD Reporting' })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(drawer.getByRole('button', { name: 'Sign out', exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('.workspace')).not.toHaveAttribute('inert');
  await expect(page.locator('.sidebar')).toHaveAttribute('inert', '');
});

test('login reveals a password on request and defers workspace code until sign in', async ({ page }) => {
  const scripts: string[] = [];
  page.on('request', request => { if (request.resourceType() === 'script') scripts.push(request.url()); });
  await page.goto('/');
  const password = page.getByLabel('Password', { exact: true });
  await password.fill(TEST_PASSWORD);
  await page.getByRole('button', { name: 'Show password', exact: true }).click();
  await expect(password).toHaveAttribute('type', 'text');
  await expect(password).toHaveValue(TEST_PASSWORD);
  await page.getByRole('button', { name: 'Hide password', exact: true }).click();
  await expect(password).toHaveAttribute('type', 'password');
  expect(scripts.some(url => /\/(Dashboard|Mailbox|ReportEditor|charts)-/.test(url))).toBe(false);
  await page.screenshot({ path: 'test-results/workspace-login.png' });
});

test('desktop workspace renders without runtime errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.request.post('/api/auth/login', { data: { email: 'admin@example.test', password: TEST_PASSWORD } });
  await page.goto('/overview');
  await expect(page.locator('.overview-hero')).toBeVisible();
  await expect(page.locator('.skeleton')).toHaveCount(0);
  await page.getByRole('button', { name: /^Filters/ }).click();
  await page.screenshot({ path: 'test-results/workspace-overview-desktop.png' });
  expect(errors).toEqual([]);
});

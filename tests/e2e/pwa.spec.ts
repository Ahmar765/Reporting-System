import { test, expect, chromium } from './fixtures';
import { TEST_PASSWORD } from '../helpers';
import { mkdtemp } from 'node:fs/promises';
import { resolve } from 'node:path';

test('PWA manifest and icons are valid, installation help works and offline navigation is safe', async () => {
  const profile = await mkdtemp(resolve('test-results/pwa-profile-'));
  const context = await chromium.launchPersistentContext(profile, { headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE, baseURL: 'http://127.0.0.1:3111' });
  const page = await context.newPage();
  try {
  await page.goto('/');
  const manifestLink = page.locator('link[rel=manifest]');
  await expect(manifestLink).toHaveAttribute('href', '/manifest.webmanifest');
  const manifest = await (await page.request.get('/manifest.webmanifest')).json();
  expect(manifest.name).toBe('Aibit BD Reporting');
  expect(manifest.display).toBe('standalone');
  expect(manifest.start_url).toBe('/overview');
  for (const icon of manifest.icons) {
    const dimension = await page.evaluate(async src => { const image = new Image(); image.src = src; await image.decode(); return `${image.naturalWidth}x${image.naturalHeight}`; }, icon.src);
    expect(dimension).toBe(icon.sizes);
  }
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  const login = await page.request.post('/api/auth/login', { data: { email: 'outreach@example.test', password: TEST_PASSWORD } });
  expect(login.ok()).toBeTruthy();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Install app', exact: true })).toBeVisible();
  await page.evaluate(() => {
    const event = new Event('beforeinstallprompt');
    Object.assign(event, { prompt: async () => { (window as any).installPromptCalled = true; }, userChoice: Promise.resolve({ outcome: 'dismissed' }) });
    window.dispatchEvent(event);
  });
  await page.getByRole('button', { name: 'Install app', exact: true }).click();
  await expect.poll(() => page.evaluate(() => !!(window as any).installPromptCalled)).toBe(true);
  await page.getByRole('button', { name: 'Install app', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Install Aibit BD Reporting', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  const client = await context.newCDPSession(page);
  const readiness = await client.send('Page.getInstallabilityErrors');
  expect(readiness.installabilityErrors).toEqual([]);
  const cached = await page.evaluate(async () => (await (await caches.open('aibit-public-v1')).keys()).map(request => new URL(request.url).pathname));
  expect(cached).toContain('/offline.html');
  expect(cached.some(path => path.startsWith('/api/') || path.includes('messages') || path.includes('attachment'))).toBe(false);
  await context.setOffline(true);
  await page.goto('/mail');
  await expect(page.getByRole('heading', { name: 'You’re offline', exact: true })).toBeVisible();
  await context.setOffline(false);
  await page.getByRole('link', { name: 'Try again', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Mailbox', exact: true })).toBeVisible();
  } finally { await context.close(); }
});

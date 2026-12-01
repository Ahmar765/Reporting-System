import { test, expect } from './fixtures';
import { TEST_PASSWORD } from '../helpers';

for (const [role, email] of [['admin', 'admin@example.test'], ['employee', 'outreach@example.test']]) {
  test(`Sales CRM is removed for ${role} accounts`, async ({ page }) => {
    const login = await page.request.post('/api/auth/login', { data: { email, password: TEST_PASSWORD } });
    expect(login.ok()).toBeTruthy();
    for (const path of ['/crm', '/crm/board', '/crm/prospects', '/crm/tasks', '/crm/settings']) {
      await page.goto(path);
      await expect(page).toHaveURL('/overview');
      await expect(page.getByRole('button', { name: 'Sales CRM', exact: true })).toHaveCount(0);
      await expect(page.getByRole('heading', { name: 'Sales CRM', exact: true })).toHaveCount(0);
    }
    await page.reload();
    await expect(page).toHaveURL('/overview');
    await expect(page.getByRole('button', { name: 'Daily reports', exact: true })).toBeVisible();
  });
}

import { test, expect } from './fixtures';
import { TEST_PASSWORD } from '../helpers';

for (const [role, email] of [['admin', 'admin@example.test'], ['employee', 'outreach@example.test']]) {
  test(`${role} sees three outcomes and opens the full list`, async ({ page }) => {
    const login = await page.request.post('/api/auth/login', { data: { email, password: TEST_PASSWORD } });
    expect(login.ok()).toBeTruthy();
    await page.route('**/api/analytics?**', async route => {
      const response = await route.fetch();
      const data = await response.json();
      data.results.forEach((result: { outcomes: object[] }, index: number) => {
        result.outcomes = index === 0 ? Array.from({ length: 25 }, (_, i) => ({ name: `Outcome ${i + 1}`, category: 'LinkedIn', actual: i + 1, unit: 'tasks' })) : [];
      });
      await route.fulfill({ response, json: data });
    });
    await page.goto('/overview');
    const card = page.getByRole('link', { name: 'View all outcomes', exact: true });
    await expect(card.locator('.outcome-list > div')).toHaveCount(3);
    await expect(card).toHaveAttribute('href', '/outcomes');
    await card.click();
    await expect(page).toHaveURL('/outcomes');
    const table = page.getByRole('table', { name: 'All outcomes', exact: true });
    await expect(table.getByRole('row')).toHaveCount(21);
    await expect(page.getByText('25 outcomes', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(table.getByRole('row')).toHaveCount(6);
    await expect(table).toContainText('Outcome 25');
    await page.reload();
    await expect(page).toHaveURL('/outcomes');
    await expect(table.getByRole('row')).toHaveCount(21);
    await expect(page.getByRole('region', { name: 'Report filters', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Back to overview', exact: true }).click();
    await expect(page).toHaveURL('/overview');
    await expect(card.locator('.outcome-list > div')).toHaveCount(3);
  });
}

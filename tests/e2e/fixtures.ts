import { test as base, expect } from '@playwright/test';

export * from '@playwright/test';

/** Each browser scenario owns a fresh in-memory company, including settings and reports. */
export const test = base.extend<{ isolatedWorkspace: void }>({
  isolatedWorkspace: [async ({ request }, use) => {
    const response = await request.post('/__test/reset');
    expect(response.status(), 'Reset the isolated test workspace').toBe(204);
    await use();
  }, { auto: true }]
});

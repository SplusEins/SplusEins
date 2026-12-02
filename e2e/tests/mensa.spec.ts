import { expect, test } from '@playwright/test';

test('shows the meals of today', async ({ page }) => {
  await page.goto('/mensa');
  await expect(page.getByRole('main')).toContainText('Heute');
  await expect(page.getByRole('main')).toContainText('Gemüsecurry');
});

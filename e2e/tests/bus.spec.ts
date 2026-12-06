import { expect, test } from '@playwright/test';

test('shows the departures at the chosen location', async ({ page }) => {
  await page.goto('/bus');
  await page.getByRole('radio', { name: 'Suderburg' }).check();
  await page.getByRole('button', { name: 'Weiter' }).click();
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { level: 1 })).toHaveText('Abfahrten');
  await expect(main).toContainText('Abfahrt ab Uelzen');
  await expect(main).toContainText('420');
});

import { expect, test, type Page } from '@playwright/test';

// the week of the lectures in server/tests/fixtures/graphical.html
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime('2026-11-10T08:00:00+01:00');
});

async function openPlan(page: Page) {
  await page.goto('/');
  await page.getByRole('radio', { name: 'Suderburg' }).check();
  await page.getByRole('button', { name: 'Weiter' }).click();
  await page
    .getByRole('main')
    .getByRole('textbox', { name: 'Plan suchen' })
    .fill('Betriebswirtschaft und');
  await page
    .getByRole('link', {
      name: /^Betriebswirtschaft und Management 1. Semester/,
    })
    .click();
  await expect(page).toHaveURL('/plan/h_bwm_1_ws26');
}

test('shows the lectures of a plan', async ({ page }) => {
  await openPlan(page);
  await expect(page.getByRole('banner')).toContainText(
    'Betriebswirtschaft und Management 1. Sem.',
  );
  await expect(page.getByRole('grid')).toContainText('Mathematik 1');
});

test('shows the next lectures of a saved plan', async ({ page }) => {
  await openPlan(page);
  const save = page.getByRole('button', { name: 'Merken', exact: true });
  await save.click();
  await expect(save).toHaveAttribute('aria-pressed', 'true');
  await page.goto('/');
  await page.reload();
  await expect(page.getByRole('main')).toContainText('Mathematik 1');
});

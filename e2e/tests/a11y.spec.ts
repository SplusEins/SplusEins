import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// caused by Vuetify: link and group items in lists, the calendar grid without rows, closed tooltips
const knownViolations = [
  'aria-required-children',
  'aria-required-parent',
  'aria-tooltip-name',
];

for (const isDark of [false, true]) {
  for (const path of [
    '/',
    '/plan/b_stgrp_bau_1_ws26',
    '/plaene',
    '/mensa',
    '/bus',
    '/impressum',
  ]) {
    test(`no accessibility violations on ${path}${isDark ? ' in dark mode' : ''}`, async ({
      page,
    }) => {
      await page.clock.setFixedTime('2026-11-10T08:00:00+01:00');
      await page.addInitScript((isDark) => {
        localStorage.setItem(
          'spluseins-state',
          JSON.stringify({
            version: 19,
            ui: { isDark, hasSeenDisclaimer: true },
          }),
        );
      }, isDark);
      await page.goto(path);
      await expect(page.getByRole('main')).toBeVisible();
      await page.waitForLoadState('networkidle');
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .disableRules(knownViolations)
        .analyze();
      expect(
        violations.map(
          (v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`,
        ),
      ).toEqual([]);
    });
  }
}

import { test, expect } from '@playwright/test';
import { completeOnboarding, noHorizontalOverflow, assertAccessibility, recordPageErrors } from './helpers.mjs';

// Exercise all published top-level sections with the ordinary sample-data context.
const sections = [
  ['home', page => page.getByRole('heading', { name: 'Everyday life with type 1 diabetes.', exact: true })],
  ['my-day', page => page.getByRole('region', { name: 'Glucose overview' })],
  ['quick-log', page => page.getByRole('group', { name: 'Record actions' })],
  ['food-library', page => page.getByRole('searchbox', { name: 'Search Indian foods' })],
  ['knowledge-hub', page => page.getByRole('heading', { name: 'Understand T1D. Beyond the Numbers.', exact: true })],
  ['t1d-essentials', page => page.getByRole('heading', { name: 'Featured essentials', exact: true })],
  ['go-to-doctors', page => page.getByRole('searchbox', { name: 'Search doctors by name' })],
  ['devices', page => page.getByRole('heading', { name: 'Devices & Data Sources', exact: true })],
  ['privacy', page => page.getByRole('region', { name: 'What is stored on this device' })],
  ['feedback', page => page.getByRole('navigation', { name: 'Feedback steps' })],
  ['about', page => page.getByRole('heading', { name: 'About GlucoNest', exact: true })],
  ['legal', page => page.getByRole('heading', { name: 'Privacy, terms & contact', exact: true })],
];

for (const theme of ['light', 'dark']) {
  test(`all 12 sections and key dialogs: ${theme} theme, no WCAG A/AA axe violations or page overflow`, async ({ page }) => {
    test.setTimeout(180_000);
    const errors = recordPageErrors(page);
    await page.goto('/#my-day');
    await completeOnboarding(page);
    if (theme === 'dark') {
      await page.getByRole('button', { name: 'Preferences' }).click();
      await page.getByRole('dialog', { name: 'Quick Settings' }).getByRole('button', { name: 'Dark', exact: true }).click();
      await expect(page.locator('html')).toHaveClass(/\bdark\b/);
      await page.keyboard.press('Escape');
    }
    for (const [section, ready] of sections) {
      await test.step(section, async () => {
        await page.goto('/#' + section);
        await expect(ready(page)).toBeVisible();
        await expect(page.locator('main .gn-skeleton')).toHaveCount(0);
        if (section === 'my-day') await expect(ready(page)).toHaveCSS('border-top-width', '1px');
        await noHorizontalOverflow(page);
        await assertAccessibility(page);
      });
    }

    await test.step('Contact-only emergency dialog', async () => {
      const trigger = page.getByRole('button', { name: 'Hypo SOS', exact: true });
      await trigger.click();
      const dialog = page.getByRole('dialog', { name: 'Hypo SOS' });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole('note')).toContainText('unavailable until review is complete');
      await assertAccessibility(page);
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(trigger).toBeFocused();
    });
    await test.step('Food portion dialog', async () => {
      await page.goto('/#food-library');
      const trigger = page.locator('main button[aria-haspopup="dialog"]').first();
      await trigger.click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      await assertAccessibility(page);
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(trigger).toBeFocused();
    });
    await test.step('Fictional doctor profile dialog', async () => {
      await page.goto('/#go-to-doctors');
      const trigger = page.getByRole('button', { name: /View Profile for/ }).first();
      await trigger.click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      await expect(dialog.getByText('Demo profile · fictional')).toBeVisible();
      await assertAccessibility(page);
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(trigger).toBeFocused();
    });
    expect(errors).toEqual([]);
  });
}

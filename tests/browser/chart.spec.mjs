import { test, expect } from '@playwright/test';
import { completeOnboarding, noHorizontalOverflow, recordPageErrors } from './helpers.mjs';

// Deliberately fabricated records. Distinct runs of three readings are divided
// by a long gap so the browser verifies the actual SVG, not only the line planner.
function fixture(offsets, values) {
  const now = Date.now();
  return offsets.map((minutes, index) => ({
    id: 'chart-test-' + index,
    timestamp: new Date(now - minutes * 60_000).toISOString(),
    timeLabel: 'Synthetic time ' + index,
    value: values[index],
    unit: 'mg/dL',
    source: 'manual',
    notes: 'Synthetic reading ' + (index + 1),
  }));
}

test('glucose chart preserves gaps, zoom, event selection, units and sparse readings', async ({ page }) => {
  const errors = recordPageErrors(page);
  const readings = fixture([345, 340, 335, 75, 70, 65], [111, 121, 131, 145, 155, 165]);
  const meal = { id: 'chart-test-meal', timestamp: readings[1].timestamp, mealType: 'snack',
    name: 'Synthetic chart meal', items: [], totalCarbs: 20 };
  await page.addInitScript(({ readings, meal }) => {
    if (localStorage.getItem('gluconest_manual_readings') === null) {
      localStorage.setItem('gluconest_manual_readings', JSON.stringify(readings));
      localStorage.setItem('gluconest_meals', JSON.stringify([meal]));
    }
  }, { readings, meal });
  await page.goto('/#my-day');
  await completeOnboarding(page);
  const chart = page.getByRole('region', { name: 'Glucose chart', exact: true });
  await expect(chart).toBeVisible();
  await expect(chart.locator('path.recharts-area-curve[stroke="#527e5e"]')).toHaveCount(2);
  await expect(chart.locator('path.recharts-area-curve[stroke="#527e5e"]').first()).toBeVisible();
  await expect(page.getByText('Where the line stops, no readings were recorded.', { exact: false })).toBeVisible();

  const mark = chart.getByRole('button', { name: /Synthetic chart meal.*Show details/ });
  await expect(mark).toBeVisible();
  await mark.press('Enter');
  const details = page.getByRole('region', { name: 'Selected event details' });
  await expect(details).toContainText('Synthetic chart meal');

  await page.getByText('Text alternative: view chart readings', { exact: true }).click();
  const table = page.getByRole('table', { name: 'Glucose readings shown in the chart' });
  await expect(table.locator('tbody tr')).toHaveCount(6);
  await expect(table.getByRole('cell', { name: '111', exact: true })).toBeVisible();
  await expect(table.getByRole('cell', { name: '165', exact: true })).toBeVisible();

  const handles = chart.getByRole('slider');
  await expect(handles).toHaveCount(2);
  await handles.first().press('ArrowRight');
  await expect(page.getByText('Zoomed selection', { exact: false })).toBeVisible();
  await expect(table.locator('tbody tr')).toHaveCount(5);
  await expect(table.getByRole('cell', { name: '111', exact: true })).toHaveCount(0);

  // Changing the period resets the brush to the new range and drops older rows.
  await page.getByRole('button', { name: '3h', exact: true }).click();
  await expect(table.locator('tbody tr')).toHaveCount(3);
  await expect(page.getByText('Zoomed selection', { exact: false })).toHaveCount(0);
  await expect(chart.locator('path.recharts-area-curve[stroke="#527e5e"]')).toHaveCount(1);

  await page.getByRole('button', { name: 'Target band on', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Target band off', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await expect(chart.locator('.recharts-reference-area')).toHaveCount(0);
  await page.getByRole('button', { name: 'Target band off', exact: true }).click();
  await expect(chart.locator('.recharts-reference-area')).toHaveCount(1);

  await page.getByRole('button', { name: 'Preferences' }).click();
  await page.getByRole('dialog', { name: 'Quick Settings' }).getByRole('button', { name: 'mmol/L', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(table.getByRole('columnheader', { name: 'Glucose (mmol/L)' })).toBeVisible();
  await expect(table.getByRole('cell', { name: (165 / 18.0182).toFixed(1), exact: true })).toBeVisible();
  await noHorizontalOverflow(page);

  // Individually recorded, widely separated points must stay as dots, not a
  // connected line; reload using a second set of fabricated local records.
  const sparse = fixture([150, 90, 30], [115, 135, 155]);
  await page.evaluate(records => localStorage.setItem('gluconest_manual_readings', JSON.stringify(records)), sparse);
  await page.reload();
  await expect(chart).toBeVisible();
  await expect(page.getByText('Readings here are spread out, so each one is shown as a dot', { exact: false })).toBeVisible();
  await expect(chart.locator('.recharts-area-dot')).toHaveCount(3);
  await expect(chart.locator('path.recharts-area-curve[stroke="#527e5e"]')).toHaveCount(0);
  expect(errors).toEqual([]);
});

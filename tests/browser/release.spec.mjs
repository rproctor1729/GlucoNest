import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

// These tests run only on the loopback Worker defined in playwright.config.mjs.
// Each test has a fresh browser context and uses fabricated records only.
async function completeOnboarding(page) {
  const dialog = page.getByRole('dialog', { name: 'Welcome to GlucoNest' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Continue' }).click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await dialog.getByRole('checkbox').check();
  await dialog.getByRole('button', { name: 'Continue' }).click();
  await expect(dialog).toBeHidden();
}

async function noHorizontalOverflow(page) {
  await expect.poll(() => page.evaluate(() =>
    document.documentElement.scrollWidth - document.documentElement.clientWidth
  )).toBeLessThanOrEqual(1);
}

async function assertAccessibility(page) {
  await page.evaluate(() => document.fonts.ready);
  if (!await page.evaluate(() => Boolean(window.axe))) {
    await page.addScriptTag({ path: require.resolve('axe-core') });
  }
  const violations = await page.evaluate(async () => {
    const result = await window.axe.run({
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    });
    return result.violations.map(rule => ({
      rule: rule.id,
      impact: rule.impact,
      nodes: rule.nodes.map(node => ({ target: node.target, detail: node.failureSummary })),
    }));
  });
  expect(violations).toEqual([]);
}

function recordPageErrors(page) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  return errors;
}

test('home, My Day, emergency boundary, keyboard dialogs and doctor-report navigation', async ({ page }) => {
  const errors = recordPageErrors(page);
  await page.goto('/#home');
  await expect(page.getByRole('heading', { name: 'Everyday life with type 1 diabetes.' })).toBeVisible();
  await noHorizontalOverflow(page);
  await assertAccessibility(page);
  await page.getByRole('button', { name: 'Open My Day' }).click();
  await completeOnboarding(page);
  await expect(page.getByRole('heading', { name: 'My Day', exact: true })).toBeVisible();
  const actions = page.getByRole('region', { name: 'Quick actions' });
  await expect(actions).toBeVisible();
  await expect(page.getByRole('region', { name: 'Glucose overview' })).toHaveCSS('border-top-width', '1px');
  await noHorizontalOverflow(page);
  await assertAccessibility(page);

  const emergency = page.getByRole('button', { name: 'Hypo SOS', exact: true });
  await emergency.click();
  const sos = page.getByRole('dialog', { name: 'Hypo SOS' });
  await expect(sos.getByRole('note')).toContainText('unavailable until review is complete');
  // Verify that the emergency link exists, without ever clicking it.
  await expect(sos.getByRole('link', { name: /Call .*India/ })).toHaveAttribute('href', /^tel:/);
  await expect(sos.getByRole('button', { name: /start.*timer/i })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(sos).toBeHidden();
  await expect(emergency).toBeFocused();

  const quickAdd = page.getByRole('button', { name: 'Quick add' });
  await quickAdd.click();
  const oneTap = page.getByRole('dialog', { name: 'One-tap log' });
  await expect(oneTap).toBeVisible();
  await noHorizontalOverflow(page);
  await page.keyboard.press('Escape');
  await expect(oneTap).toBeHidden();
  await expect(quickAdd).toBeFocused();

  const preferences = page.getByRole('button', { name: 'Preferences' });
  await preferences.click();
  const settings = page.getByRole('dialog', { name: 'Quick Settings' });
  await settings.getByRole('button', { name: 'Dark', exact: true }).click();
  await expect(page.locator('html')).toHaveClass(/\bdark\b/);
  await page.keyboard.press('Escape');
  await expect(settings).toBeHidden();
  await noHorizontalOverflow(page);
  await assertAccessibility(page);

  await actions.getByRole('button', { name: 'Doctor report' }).click();
  await expect(page).toHaveURL(/#devices#doctor-report$/);
  const report = page.getByRole('region', { name: 'Doctor Report', exact: true });
  await expect(report).toBeVisible();
  await expect(report).toBeFocused();
  await noHorizontalOverflow(page);
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'My Day', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('manual record survives reload and encrypted backup restores it after confirmed deletion', async ({ page }) => {
  const errors = recordPageErrors(page);
  const syntheticNote = 'Synthetic browser test record';
  const password = 'browser-test-only-passphrase';
  await page.goto('/#quick-log');
  await completeOnboarding(page);
  await page.getByRole('button', { name: '+ Glucose', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'Add or edit a record' });
  await expect(form.getByRole('heading', { name: 'Add Glucose Reading' })).toBeVisible();
  await form.getByLabel('Glucose Value (mg/dL)').fill('123');
  await form.getByLabel('Context / Note').fill(syntheticNote);
  await form.getByRole('button', { name: 'Save Reading' }).click();
  await expect(form).toBeHidden();
  await expect(page.getByText(syntheticNote, { exact: false })).toBeVisible();
  await page.reload();
  await expect(page.getByText(syntheticNote, { exact: false })).toBeVisible();
  await noHorizontalOverflow(page);

  await page.goto('/#privacy');
  const stored = page.getByRole('region', { name: 'What is stored on this device' });
  const count = stored.getByText('Glucose readings', { exact: true }).locator('..').locator('dd');
  await expect(count).toHaveText('1');
  await assertAccessibility(page);
  const exportRegion = page.getByRole('region', { name: 'Export a backup' });
  await expect(exportRegion.getByRole('checkbox', { name: /Protect with a password/ })).toBeChecked();
  await exportRegion.getByLabel(/Backup password/).fill(password);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    exportRegion.getByRole('button', { name: 'Export encrypted backup' }).click(),
  ]);
  const file = await download.path();
  const text = await readFile(file, 'utf8');
  const encrypted = JSON.parse(text);
  expect(encrypted).toMatchObject({ app: 'GlucoNest', encrypted: true, cipher: 'AES-256-GCM' });
  expect(text).not.toContain(syntheticNote);
  expect(text).not.toContain(password);

  const deletion = page.getByRole('region', { name: 'Delete all personal data' });
  const deleteButton = deletion.getByRole('button', { name: 'Delete all personal data' });
  await expect(deletion).toContainText('Version 3 backups include appointment questions and kit items.');
  await expect(deleteButton).toBeDisabled();
  await deletion.getByLabel('Type DELETE to confirm').fill('DELETE');
  await deleteButton.click();
  await expect(count).toHaveText('0');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('gluconest_manual_readings'))).toBeNull();

  await page.getByLabel('Choose GlucoNest backup file').setInputFiles(file);
  await page.getByLabel('This backup is password protected. Enter its password').fill(password);
  await page.getByRole('button', { name: 'Unlock backup' }).click();
  await expect(page.getByRole('button', { name: 'Confirm restore' })).toBeVisible();
  await expect(count).toHaveText('0');
  await page.getByRole('button', { name: 'Confirm restore' }).click();
  await expect(count).toHaveText('1');
  await expect(page.getByRole('status').filter({ hasText: 'Restore complete' })).toBeVisible();
  await noHorizontalOverflow(page);
  await page.goto('/#quick-log');
  await expect(page.getByText(syntheticNote, { exact: false })).toBeVisible();
  expect(errors).toEqual([]);
});

test('offline shell works after a controlled online load', async ({ page, context }) => {
  await page.goto('/#home');
  const home = page.getByRole('heading', { name: 'Everyday life with type 1 diabetes.' });
  await expect(home).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  // Warm the app shell and bundles through the controlling service worker.
  await page.reload();
  await expect(home).toBeVisible();
  // Wait for the app's own cache to contain the initial script files before cutting connectivity.
  await page.waitForFunction(async () => {
    const scripts = [...document.scripts].map(script => script.src).filter(src => src.includes('/_next/static/'));
    const cache = await caches.open('gluconest-shell-v4');
    const entries = await Promise.all(scripts.map(src => cache.match(src)));
    return scripts.length > 0 && entries.every(Boolean);
  });
  await context.setOffline(true);
  try {
    await page.reload();
    await expect(home).toBeVisible();
    await expect(page.getByRole('status', { name: '' }).filter({ hasText: 'Offline' })).toBeVisible();
    await noHorizontalOverflow(page);
  } finally {
    await context.setOffline(false);
  }
});

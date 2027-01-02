import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { completeOnboarding, noHorizontalOverflow, assertAccessibility, recordPageErrors } from './helpers.mjs';

test('home, My Day, emergency boundary, keyboard dialogs and doctor-report navigation', async ({ page }) => {
  const errors = recordPageErrors(page);
  const response = await page.goto('/#home');
  // Guard against an HTTP-only preview or a weakened production CSP. WebKit
  // upgrades subresource requests to HTTPS when this directive is present.
  expect(new URL(page.url()).protocol).toBe('https:');
  expect(await page.evaluate(() => window.isSecureContext)).toBe(true);
  expect(await response.headerValue('content-security-policy')).toContain('upgrade-insecure-requests');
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
  // WebKit can update dark backgrounds before inherited foreground colors.
  // Wait for the actual heading, chart stats and visible navigation icon to
  // resolve the new foreground; a persistent contrast defect still fails.
  const darkForeground = 'rgb(239, 241, 237)';
  await expect(page.locator('.brand-button > span')).toHaveCSS('color', darkForeground);
  await expect(page.getByRole('heading', { name: 'Reading details', exact: true })).toHaveCSS('color', darkForeground);
  const stats = page.locator('[class*="periodStats"] strong');
  await expect(stats).toHaveCount(3);
  for (const stat of await stats.all()) await expect(stat).toHaveCSS('color', darkForeground);
  const menu = page.getByRole('button', { name: 'Open navigation', exact: true });
  if (await menu.isVisible()) await expect(menu.locator('svg')).toHaveCSS('stroke', darkForeground);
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
  // Fail with a useful bounded assertion if TLS or registration is broken,
  // rather than leaving serviceWorker.ready pending until the test times out.
  await expect.poll(() => page.evaluate(async () =>
    Boolean((await navigator.serviceWorker.getRegistration())?.active)
  )).toBe(true);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  // Warm the app shell and bundles through the controlling service worker.
  await page.reload();
  await expect(home).toBeVisible();
  // Wait for the app's own cache to contain the initial script files before cutting connectivity.
  await page.waitForFunction(async () => {
    const scripts = [...document.scripts].map(script => script.src).filter(src => src.includes('/_next/static/'));
    const entries = await Promise.all(scripts.map(src => caches.match(src)));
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

test('home requests one responsive hero photo and supports intentional rotation and navigation', async ({ page }) => {
  await page.goto('/#home');
  const carousel = page.getByRole('region', { name: 'Everyday life with type 1', exact: true });
  const photo = carousel.getByRole('img');
  await expect(carousel).toBeVisible();
  // The caption remains readable on the page surface, not on the photograph.
  const caption = carousel.getByText('Insulin in everyday life', { exact: true });
  await expect(caption).toBeVisible();
  const photoBounds = await photo.boundingBox();
  const captionBounds = await caption.boundingBox();
  expect(captionBounds.y).toBeGreaterThanOrEqual(photoBounds.y + photoBounds.height - 1);
  await expect(page.locator('#discover > a')).toHaveCount(2);
  await expect(page.getByRole('link', { name: 'Export a backup', exact: true })).toHaveAttribute('href', '#devices');
  await expect(photo).toHaveCount(1);
  await expect.poll(() => photo.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
  const resources = await page.evaluate(() => performance.getEntriesByType('resource')
    .filter(entry => entry.name.includes('/images/hero/'))
    .map(entry => ({ path: new URL(entry.name).pathname, bytes: entry.decodedBodySize })));
  expect(resources).toHaveLength(1);
  expect(resources[0].path).toMatch(/\/images\/hero\/insulin-(720|1080)\.webp$/);
  expect(resources[0].bytes).toBeGreaterThan(0);
  expect(resources[0].bytes).toBeLessThanOrEqual(90 * 1024);

  const next = carousel.getByRole('button', { name: 'Next photo' });
  await next.click();
  await expect(photo).toHaveAttribute('alt', /woman holding a glucometer/);
  await expect.poll(() => photo.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
  await next.press('ArrowLeft');
  await expect(photo).toHaveAttribute('alt', /person administering insulin/);
  await carousel.getByRole('button', { name: 'Previous photo' }).click();
  await expect(photo).toHaveAttribute('alt', /Hands holding a glucometer/);

  await carousel.getByRole('button', { name: 'Play slideshow' }).click();
  await carousel.getByRole('button', { name: 'Pause slideshow' }).click();
  await expect(carousel.getByRole('button', { name: 'Play slideshow' })).toBeVisible();
  await noHorizontalOverflow(page);
});

test('narrow and landscape layouts keep navigation, settings and offline status usable', async ({ page, context }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/#home');
  await expect(page.getByRole('heading', { name: 'Everyday life with type 1 diabetes.' })).toBeVisible();
  await noHorizontalOverflow(page);
  await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(320);
  const primaryAction = page.getByRole('button', { name: 'Open My Day' });
  await expect(primaryAction).toBeInViewport({ ratio: 1 });
  for (const name of ['Preferences', 'Hypo SOS', 'Open navigation']) {
    const button = page.getByRole('button', { name, exact: true });
    await expect(button).toBeVisible();
    const rect = await button.boundingBox();
    expect(rect.width).toBeGreaterThanOrEqual(44);
    expect(rect.height).toBeGreaterThanOrEqual(44);
    expect(rect.x).toBeGreaterThanOrEqual(0);
    expect(rect.x + rect.width).toBeLessThanOrEqual(320);
  }

  await page.getByRole('button', { name: 'Open My Day' }).click();
  await completeOnboarding(page);
  const overview = page.getByRole('region', { name: 'Glucose overview' });
  await expect(overview).toHaveCSS('border-top-width', '1px');
  await expect(page.locator('.recharts-wrapper').first()).toBeVisible();
  const chart = page.getByRole('region', { name: 'Glucose chart', exact: true });
  const statistics = page.locator('#period-stats-title');
  await expect(statistics).toBeVisible();
  expect((await chart.boundingBox()).y).toBeLessThan((await statistics.boundingBox()).y);
  const quickNav = page.getByRole('navigation', { name: 'Quick navigation' });
  await expect(quickNav.getByRole('button', { name: 'Food Library', exact: true })).toHaveText('Food');
  await expect(quickNav.getByRole('button', { name: 'T1D Knowledge Hub', exact: true })).toHaveText('Knowledge');
  await noHorizontalOverflow(page);
  await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(320);
  await page.getByRole('button', { name: 'Custom range', exact: true }).click();
  await noHorizontalOverflow(page);

  await page.setViewportSize({ width: 667, height: 375 });
  await page.getByRole('button', { name: 'Preferences' }).click();
  const settings = page.getByRole('dialog', { name: 'Quick Settings' });
  await expect(settings).toBeVisible();
  const bounds = await settings.boundingBox();
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(375);
  const unit = settings.getByRole('button', { name: 'mmol/L', exact: true });
  await unit.scrollIntoViewIfNeeded();
  await unit.click();
  await expect(unit).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(settings).toBeHidden();

  await page.getByRole('button', { name: 'Open navigation' }).click();
  const drawer = page.getByRole('dialog', { name: 'Application navigation' });
  await expect(drawer).toBeVisible();
  await expect.poll(() => drawer.evaluate(el => {
    const main = el.querySelector('.sidebar-main');
    return main.clientHeight >= 200 && main.clientHeight === main.scrollHeight && el.scrollHeight > el.clientHeight;
  })).toBe(true);
  const privacy = drawer.getByRole('link', { name: 'Privacy & Data' });
  await privacy.scrollIntoViewIfNeeded();
  await privacy.click();
  await expect(page.getByRole('heading', { name: 'Privacy & Data', exact: true })).toBeVisible();
  await expect(drawer).toBeHidden();
  await noHorizontalOverflow(page);

  await context.setOffline(true);
  try {
    const status = page.getByRole('status').filter({ hasText: 'Offline' });
    await expect(status).toBeVisible();
    const notification = await status.boundingBox();
    const nav = await page.getByRole('navigation', { name: 'Quick navigation' }).boundingBox();
    expect(notification.y + notification.height).toBeLessThan(nav.y);
  } finally {
    await context.setOffline(false);
  }
});

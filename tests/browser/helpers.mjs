import { expect } from '@playwright/test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

// These tests run only on the loopback Worker defined in playwright.config.mjs.
// Each test has a fresh browser context and uses fabricated records only.
export async function completeOnboarding(page) {
  const dialog = page.getByRole('dialog', { name: 'Welcome to GlucoNest' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Continue' }).click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await dialog.getByRole('checkbox').check();
  await dialog.getByRole('button', { name: 'Continue' }).click();
  await expect(dialog).toBeHidden();
}

export async function noHorizontalOverflow(page) {
  await expect.poll(() => page.evaluate(() =>
    document.documentElement.scrollWidth - document.documentElement.clientWidth
  )).toBeLessThanOrEqual(1);
}

export async function assertAccessibility(page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    // Give the browser a completed render after a theme or dialog change.
    // WebKit may otherwise expose stale foreground styles during an axe scan.
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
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

export function recordPageErrors(page) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  return errors;
}

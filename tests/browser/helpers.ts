import { expect, type Page } from '@playwright/test';
import fs from 'node:fs';

/** The Kuiper belt the app draws from its catalog: the eight named objects plus the catalog's rows. */
export const KUIPER_CATALOG_OBJECTS = 8 + (JSON.parse(fs.readFileSync(
  new URL('../../public/data/kuiper-catalog/kuiper_sbdb_tno.meta.json', import.meta.url), 'utf8')) as { stored_count: number }).stored_count;
/** The modelled belt the app falls back to when the catalog does not load. */
export const KUIPER_FALLBACK_OBJECTS = 5_000;
export async function loadShell(page: Page) {
  await page.route(/\/src\/main\.ts(?:\?.*)?$/, route => route.fulfill({
    contentType: 'application/javascript', body: "import '/tests/browser/fixtures/ui-shell.ts'",
  }));
  await page.goto('/');
  await page.waitForFunction(() => Boolean(window.__uiFixture));
}

// The flight panel also contains the independent Orbit & solar motion disclosure.
export async function expandPanelDisclosures(page: Page) {
  for (const disclosure of await page.locator('#control-panel .panel-disclosure').all()) {
    if (!(await disclosure.evaluate(node => (node as HTMLDetailsElement).open))) {
      await disclosure.locator(':scope > summary').click();
    }
  }
  await expect(page.locator('#trigger-agn-shockwave')).toBeVisible();
}

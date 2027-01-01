import { expect, type Page } from '@playwright/test';
export async function loadShell(page: Page) {
  await page.route(/\/src\/main\.ts(?:\?.*)?$/, route => route.fulfill({
    contentType: 'application/javascript', body: "import '/tests/browser/fixtures/ui-shell.ts'",
  }));
  await page.goto('/');
  await page.waitForFunction(() => Boolean(window.__uiFixture));
}

// The flight panel also contains the independent Orbit & solar motion disclosure.
// A disclosure in another workspace tab cannot be reached until that tab is selected.
export async function expandPanelDisclosures(page: Page) {
  for (const disclosure of await page.locator('#control-panel .panel-disclosure').all()) {
    if (!(await disclosure.evaluate(node => (node as HTMLDetailsElement).open || node.closest('[role=tabpanel][hidden]') !== null))) {
      await disclosure.locator(':scope > summary').click();
    }
  }
  await expect(page.locator('#trigger-agn-shockwave')).toBeVisible();
}

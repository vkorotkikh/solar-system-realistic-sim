import { test, expect, type Page } from '@playwright/test';
import { loadShell } from './helpers';

const sources = {
  SagittariusA: [8, 1.4, 'Sgr A* jet speed and inclination are hypothetical inputs.'],
  CentaurusA: [9.5, 1.1, 'Cen A knot apparent speeds are observed'],
  Maffei1: [10.5, 0.7, 'AGN status is unknown.'],
  M87: [12, 0.5, 'M87 uses an illustrative 6.3 c apparent knot speed'],
} as const;

type Source = keyof typeof sources;
type Model = 'compound' | 'h29';

async function checkEvent(page: Page, source: Source, model: Model, preset = '', energyErg = 1e56) {
  const [time, intensity, note] = sources[source];
  const h29 = model === 'h29';
  const trigger = page.locator('#trigger-agn-shockwave');
  const status = page.locator('#experiment-status');
  await expect(page.locator('#agn-source')).toHaveValue(source);
  await expect(page.locator('#agn-hypothesis')).toHaveValue(model);
  await expect(page.locator('#agn-preset')).toHaveValue(preset);
  await expect(trigger).toHaveText(h29 ? 'Trigger H29 slipstream' : 'Trigger compound shockwave');
  await expect(trigger.locator('svg')).toHaveCount(1);
  await expect(status).toHaveAttribute('data-model', h29 ? 'speculative' : 'standard');
  await expect(status).toContainText(h29 ? 'canonical orbits unchanged.' : 'compressed educational timeline.');
  await expect(status).toContainText(note);

  await trigger.click();
  const options = { ...(preset ? { preset } : {}), ...(h29 ? { hypothesis: 'h29' } : {}) };
  const event = await page.evaluate(() => ({
    dispatch: window.__uiFixture.calls.at(-1),
    engine: window.__uiFixture.eventState(),
  }));
  expect(event.dispatch).toEqual(['trigger', source, time, intensity, options]);
  expect(event.engine).toEqual({ source, energyErg, h29 });
}

async function openExperiment(page: Page) {
  await loadShell(page);
  await page.locator('.panel-disclosure--danger summary').click();
}

async function checkPresetCopy(page: Page) {
  await expect(page.locator('label[for="agn-preset"]')).toHaveText('Event preset');
  await expect(page.locator('#agn-preset option[value="SgrA_WarpWave_H29"]')).toHaveText('Sgr A* H29 slipstream (5×10⁵⁴ erg)');
  await expect(page.locator('#energy-preset-help')).toHaveText(
    'Event presets select the source, energy and propagation model. Changing source or propagation model clears the preset.',
  );
}

test.describe('before the experiment controller starts', () => {
  test.use({ javaScriptEnabled: false });
  test('the initial page describes the same event presets', async ({ page }) => {
    await page.goto('/');
    await checkPresetCopy(page);
  });
});

test('manual choices preserve each source and propagation model at the default energy', async ({ page }) => {
  await openExperiment(page);
  await expect(page.locator('#trigger-agn-shockwave')).toHaveText('Trigger compound shockwave');
  for (const model of ['h29', 'compound'] as const) {
    await page.locator('#agn-hypothesis').selectOption(model);
    for (const source of Object.keys(sources) as Source[]) {
      await page.locator('#agn-source').selectOption(source);
      await checkEvent(page, source, model);
    }
  }
  await page.getByText('Continuous stochastic flaring').click();
  expect(await page.evaluate(() => window.__uiFixture.calls.at(-1))).toEqual(['stochastic', true]);
  await expect(page.locator('#agn-observer-frame')).toHaveCount(0);
});

test('each event preset overrides conflicting manual choices and dispatches its energy', async ({ page }) => {
  await openExperiment(page);
  await checkPresetCopy(page);
  const presets = [
    ['SgrA_WarpWave_H29', 'SagittariusA', 'h29', 5e54],
    ['M87_Monster', 'M87', 'compound', 1e58],
    ['CenA_CurrentJet', 'CentaurusA', 'compound', 1e56],
    ['Maffei1_Hypothetical', 'Maffei1', 'compound', 1e55],
    ['SgrA_CurrentFlare', 'SagittariusA', 'compound', 1e39],
    ['SgrA_SuperFlare', 'SagittariusA', 'compound', 1e43],
    ['SgrA_FermiBubble_Inner', 'SagittariusA', 'compound', 1e56],
    ['SgrA_FermiBubble_Outer', 'SagittariusA', 'compound', 1e57],
    ['MW_M31_Merger', 'SagittariusA', 'compound', 1e62],
  ] as const;
  for (const [preset, source, model, energy] of presets) {
    await page.locator('#agn-source').selectOption(source === 'M87' ? 'CentaurusA' : 'M87');
    await page.locator('#agn-hypothesis').selectOption(model === 'h29' ? 'compound' : 'h29');
    await page.locator('#agn-preset').selectOption(preset);
    await checkEvent(page, source, model, preset, energy);
  }
});

test('a manual source or propagation change clears the preset and restores default energy', async ({ page }) => {
  await openExperiment(page);
  await page.locator('#agn-preset').selectOption('SgrA_WarpWave_H29');
  await page.locator('#agn-source').selectOption('M87');
  await checkEvent(page, 'M87', 'h29');

  await page.locator('#agn-preset').selectOption('CenA_CurrentJet');
  await page.locator('#agn-hypothesis').selectOption('h29');
  await checkEvent(page, 'CentaurusA', 'h29');

  await page.locator('#agn-preset').selectOption('SgrA_WarpWave_H29');
  await page.locator('#agn-preset').selectOption('');
  await checkEvent(page, 'SagittariusA', 'h29');
});

test('restored controls resolve on mount and dispatch exactly once', async ({ page }) => {
  await openExperiment(page);
  await page.evaluate(() => {
    (document.querySelector('#agn-hypothesis') as HTMLSelectElement).value = 'h29';
    window.__uiFixture.remountExperiment();
  });
  await checkEvent(page, 'SagittariusA', 'h29');
  await page.evaluate(() => {
    (document.querySelector('#agn-preset') as HTMLSelectElement).value = 'M87_Monster';
    window.__uiFixture.remountExperiment();
  });
  await checkEvent(page, 'M87', 'compound', 'M87_Monster', 1e58);
  expect(await page.evaluate(() => window.__uiFixture.calls)).toHaveLength(2);
});

import { expect, type Page } from '@playwright/test';

export type XYZ = [number, number, number];
export interface LabelDraw {
  index: number; sunName: string; candidates: number; cameraQuaternion: number[];
  bodyWorld: XYZ; labelWorld: XYZ; bodyView: XYZ; labelView: XYZ;
  bodyNdc: XYZ; labelNdc: XYZ; viewDelta: XYZ; worldMagnitude: number;
  localMagnitude: number; scale: number[]; visible: boolean; parentVisible: boolean;
  materialId: string; mapId: string; imageSize: number[]; pixelHeight: number;
}
export interface LabelProbe<Frame extends LabelDraw = LabelDraw> {
  rendererCount: number; draws: number; first: Frame | null; latest: Frame | null; errors: string[];
}

const BACKEND = 'http://127.0.0.1:9142';
export async function observeLabelServices(page: Page, baseURL: string) {
  const consoleErrors: string[] = [], pageErrors: string[] = [], messages: string[] = [], unexpectedRequests: string[] = [];
  const origin = new URL(baseURL).origin;
  page.on('console', message => {
    messages.push(`[${message.type()}] ${message.text()}`);
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin === origin) return route.continue();
    let payload: unknown;
    if (request.method() === 'GET' && url.origin === BACKEND && url.pathname === '/solar/realtime' && url.search === '') {
      const unavailable = () => ({ ok: false, error: 'FE041 synthetic fixture: no observed input delivered' });
      payload = { schema: { name: 'solar_realtime_endpoint', version: 1 }, source: 'backend', snapshot: {
        schema: { name: 'solar_realtime_context', version: 1 }, fetched_at_utc: '2026-10-24T00:00:00Z',
        source_status: { swpc: unavailable(), silso: unavailable(), sdo_aia: unavailable(), gong_synoptic: unavailable() },
        swpc: null, silso: null, sdo_aia: null, gong_synoptic: null, combined_activity_proxy: null,
      } };
    } else if (request.method() === 'GET' && url.origin === BACKEND && url.pathname === '/solar/physics'
      && url.searchParams.has('jd_tdb') && Number.isFinite(Number(url.searchParams.get('jd_tdb')))
      && url.searchParams.get('forcing') === 'hybrid' && url.searchParams.get('live_data') === 'true') {
      const jd = Number(url.searchParams.get('jd_tdb'));
      payload = { schema: { name: 'solar_physics_state', version: 2 }, epoch_jd_tdb: jd, wall_epoch_jd_tdb: jd,
        jd_time_scale: 'TDB', forcing: 'hybrid', effective_forcing: 'synthetic', live_data_requested: true,
        live_data_enabled: false, fallback_reason: 'disabled_unvalidated', activity_index: 0.42,
        forcing_status: { requested: 'hybrid', effective: 'synthetic', observed_input_status: 'disabled_unvalidated',
          runtime_eligible: false, fallback_reason: 'disabled_unvalidated' } };
    } else {
      unexpectedRequests.push(`${request.method()} ${url.href}`);
      return route.abort('blockedbyclient');
    }
    return route.fulfill({ status: 200, contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': origin }, body: JSON.stringify(payload) });
  });
  return { consoleErrors, pageErrors, messages, unexpectedRequests };
}

export async function openLabelScene(page: Page) {
  const response = await page.goto('/?uiWidth=700&uiHeight=600&renderScale=0.5&maxPixelRatio=1', { waitUntil: 'domcontentloaded' });
  expect(response?.ok(), 'actual page navigation succeeds').toBe(true);
  await expect.poll(() => page.evaluate(() => (window as unknown as { __labelProbe: LabelProbe }).__labelProbe.draws), { timeout: 60_000 }).toBeGreaterThan(2);
  await expect(page.locator('#renderer-unavailable')).toBeHidden();
  await expect(page.locator('#toggle-labels')).toBeChecked();
}

export function healthy(probe: LabelProbe, errors: Awaited<ReturnType<typeof observeLabelServices>>) {
  expect(errors.consoleErrors).toEqual([]); expect(errors.pageErrors).toEqual([]); expect(errors.unexpectedRequests).toEqual([]);
  expect(probe.errors).toEqual([]); expect(probe.rendererCount).toBe(1); expect(probe.first?.index).toBe(1);
  expect(probe.first?.sunName).toBe('Sun'); expect(probe.first?.candidates).toBe(1);
  expect(probe.first?.localMagnitude).toBeGreaterThan(0);
}
export function compatible(draw: LabelDraw, first: LabelDraw) {
  expect([...draw.bodyWorld, ...draw.labelWorld, ...draw.bodyView, ...draw.labelView, ...draw.bodyNdc, ...draw.labelNdc].every(Number.isFinite)).toBe(true);
  expect(draw.visible).toBe(true); expect(draw.parentVisible).toBe(true);
  expect(draw.pixelHeight, `draw ${draw.index}: constant CSS-pixel label height`).toBeCloseTo(40, 6);
  expect(draw.scale[0]! / draw.scale[1]!).toBeCloseTo(4, 10); expect(draw.scale[2]).toBe(1);
  expect(draw.imageSize).toEqual([256, 64]);
  expect(draw.materialId).toBe(first.materialId); expect(draw.mapId).toBe(first.mapId);
  expect(draw.materialId.length).toBeGreaterThan(0); expect(draw.mapId.length).toBeGreaterThan(0);
  expect(draw.localMagnitude).toBeGreaterThan(0);
  expect(Math.abs(draw.worldMagnitude - draw.localMagnitude)).toBeLessThan(1e-10);
  expect(Math.abs(draw.bodyNdc[0])).toBeLessThan(0.01); expect(Math.abs(draw.bodyNdc[1])).toBeLessThan(0.01);
}
export function screenUp(draw: LabelDraw) {
  const [x, y, z] = draw.viewDelta, magnitude = draw.worldMagnitude;
  expect.soft(Math.abs(x) / magnitude, `draw ${draw.index}: horizontal camera-space offset`).toBeLessThan(1e-8);
  expect.soft(Math.abs(z) / magnitude, `draw ${draw.index}: depth component is not screen-up`).toBeLessThan(1e-8);
  expect.soft(y / magnitude, `draw ${draw.index}: positive screen-up component`).toBeGreaterThan(1 - 1e-8);
  expect.soft(Math.abs(draw.labelNdc[0] - draw.bodyNdc[0]), `draw ${draw.index}: projected label centered above body`).toBeLessThan(1e-8);
  expect.soft(draw.labelNdc[1] - draw.bodyNdc[1], `draw ${draw.index}: projected label is above body`).toBeGreaterThan(1e-8);
}

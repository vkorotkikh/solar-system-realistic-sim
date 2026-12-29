import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSolarThermalClient, type ThermalEvent, type ThermalWindow } from './solarThermalClient';

const ORIGIN = 'https://simulation.example:8400';
const JD = 2_461_390.5123456786;
const MIN_JD = 2_447_892.5;
const MAX_JD = 2_469_807.5;

function eruption(start = JD, region = 1): ThermalEvent {
  return {
    event_id: `ar-${String(region).padStart(3, '0')}@${start - 18}`,
    start_jd_tdb: start, duration_s: 200, energy_j: 1e23,
    negative: [1, 0, 0], positive: [Math.cos(0.1), Math.sin(0.1), 0], rotation_rad_day: 0.25,
    samples: [
      { age_s: 0, temperature_k: 1e6, thermal_excess_j: 0, xray_w: 1e12, euv_w: 1e15 },
      { age_s: 200, temperature_k: 2e6, thermal_excess_j: 9e22, xray_w: 1e13, euv_w: 9e14 },
      { age_s: 259200, temperature_k: 1e6, thermal_excess_j: 0, xray_w: 1e12, euv_w: 1e15 },
    ],
  };
}

function windowFor(jd = JD, events = [eruption(jd)]): ThermalWindow {
  return {
    model: 'synthetic-thermal-eruptions-v1',
    start_jd_tdb: Math.max(MIN_JD, jd - 2),
    end_jd_tdb: Math.min(MAX_JD, jd + 2),
    events,
  };
}

function respond(response: Response) {
  const fetchMock = vi.fn().mockResolvedValueOnce(response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const load = (jd = JD, signal = new AbortController().signal, origin = ORIGIN) =>
  createSolarThermalClient({ baseUrl: () => origin }).load(jd, signal);

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('thermal eruption windows', () => {
  it('requests the exact TDB date and accepts ordered ties and both inclusive edges', async () => {
    const payload = windowFor(JD, [eruption(JD - 5, 0), eruption(), eruption(JD, 2), eruption(JD + 2, 3)]);
    const fetchMock = respond(Response.json(payload));
    await expect(load(JD, undefined, ORIGIN + '/')).resolves.toEqual(payload);
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      `${ORIGIN}/solar/eruptions?jd_tdb=${JD}`,
      expect.objectContaining({ cache: 'no-store', redirect: 'error', signal: expect.any(AbortSignal) }),
    );
  });

  it.each([MIN_JD, MAX_JD])('accepts the clipped window at %s, including cooling from earlier events', async jd => {
    const payload = windowFor(jd, [eruption(jd - 3)]);
    respond(Response.json(payload));
    await expect(load(jd)).resolves.toEqual(payload);
  });

  it('accepts a quiet interval', async () => {
    respond(Response.json(windowFor(JD, [])));
    await expect(load()).resolves.toMatchObject({ events: [] });
  });

  it.each([
    [MIN_JD - 1e-8, ORIGIN], [MAX_JD + 1e-8, ORIGIN], [NaN, ORIGIN], [Infinity, ORIGIN],
    [JD, ORIGIN + '/extra'], [JD, 'https://user:password@example.com'], [JD, 'http://example.com'],
  ] as const)('checks TDB and the configured HTTP origin before fetching (%s, %s)', async (jd, origin) => {
    vi.stubGlobal('location', { origin: 'https://app.example' });
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(load(jd, undefined, origin)).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  const mutations: [string, (event: ThermalEvent, window: ThermalWindow) => void][] = [
    ['different model', (_, w) => Object.assign(w, { model: 'observed' })],
    ['unexpected fields', (_, w) => Object.assign(w, { measured: true })],
    ['wrong start', (_, w) => w.start_jd_tdb -= 1e-8],
    ['truncated coverage', (_, w) => w.end_jd_tdb -= 1e-8],
    ['missing events', (_, w) => Reflect.deleteProperty(w, 'events')],
    ['excess events', (_, w) => w.events = Array.from({ length: 106 }, (_, i) => eruption(JD, i))],
    ['repeated identity', (e, w) => w.events.push({ ...e, start_jd_tdb: JD + 1 })],
    ['unsorted onset', (_, w) => w.events.push(eruption(JD - 1, 2))],
    ['unsorted tie', (_, w) => w.events.push(eruption(JD, 0))],
    ['non-overlapping tail', (_, w) => w.events = [eruption(JD - 5.001)]],
    ['future event', e => e.start_jd_tdb = JD + 2.001],
    ['missing birth', e => e.event_id = 'ar-001'],
    ['birth after onset', e => e.event_id = `ar-001@${JD + 1}`],
    ['wrong pulse duration', e => e.duration_s = 199],
    ['zero heat', e => e.energy_j = 0],
    ['degrees per day', e => e.rotation_rad_day = 14.713],
    ['negative rotation', e => e.rotation_rad_day = -0.25],
    ['faster than equatorial rotation', e => e.rotation_rad_day = 0.3],
    ['zero direction', e => e.negative = [0, 0, 0]],
    ['wrong direction length', e => e.positive = [0.1, 0.1, 0.1]],
    ['coincident footpoints', e => e.positive = e.negative],
    ['antipodal footpoints', e => e.positive = [-1, 0, 0]],
    ['incomplete curve', e => e.samples.length = 1],
    ['excess samples', e => {
      const tail = e.samples.pop()!;
      for (let i = 0; i < 127; i++) e.samples.push({ ...tail, age_s: 300 + i });
    }],
    ['missing onset', e => e.samples[0].age_s = 1],
    ['missing shutoff', e => e.samples[1].age_s = 201],
    ['duplicate ages', e => e.samples[2].age_s = 200],
    ['indistinguishable TDB ages', e => e.samples[2].age_s = 200 + 1e-9],
    ['descending ages', e => e.samples[2].age_s = 199],
    ['excess cooling horizon', e => e.samples[2].age_s += 1],
    ['missing field', e => Reflect.deleteProperty(e.samples[1], 'euv_w')],
    ['numeric string', e => Object.assign(e.samples[1], { xray_w: '123' })],
    ['negative emission', e => e.samples[1].euv_w = -1],
    ['below equilibrium', e => e.samples[0].temperature_k = 0],
    ['hot before injection', e => e.samples[0].temperature_k = 2e6],
    ['negative excess', e => e.samples[2].thermal_excess_j = -1],
    ['excess before heating', e => e.samples[0].thermal_excess_j = 1],
    ['more heat than injected', e => e.samples.splice(1, 0, { ...e.samples[1], age_s: 100 })],
  ];
  it.each(mutations)('rejects %s', async (_, mutate) => {
    const payload = windowFor();
    mutate(payload.events[0], payload);
    respond(Response.json(payload));
    await expect(load()).rejects.toThrow();
  });

  it('rejects numbers that overflow during decoding and invalid JSON', async () => {
    respond(new Response(JSON.stringify(windowFor()).replace('"temperature_k":1000000', '"temperature_k":1e400')));
    await expect(load()).rejects.toThrow();
    respond(new Response('{'));
    await expect(load()).rejects.toThrow();
  });

  it('discards an overloaded response and reports the server backoff without retrying', async () => {
    const cancel = vi.fn();
    const fetchMock = respond(new Response(new ReadableStream({ cancel }), {
      status: 429, headers: { 'Retry-After': '12' },
    }));
    await expect(load()).rejects.toMatchObject({ message: expect.stringMatching(/429/), retryAfterMs: 12_000 });
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('bounds both declared and streamed responses', async () => {
    const cancel = vi.fn();
    respond(new Response(new ReadableStream({ cancel }), { headers: { 'Content-Length': '2097153' } }));
    await expect(load()).rejects.toThrow(/byte budget/);
    expect(cancel).toHaveBeenCalledTimes(1);
    respond(new Response(' '.repeat(2 * 1024 * 1024) + JSON.stringify(windowFor())));
    await expect(load()).rejects.toThrow(/byte budget/);
  });

  it('aborts before fetch or while reading a stalled body', async () => {
    const cancel = vi.fn();
    const response = new Response(new ReadableStream({ cancel }));
    const fetchMock = respond(response);
    await expect(load(JD, AbortSignal.abort())).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetchMock).not.toHaveBeenCalled();

    const controller = new AbortController();
    const pending = load(JD, controller.signal);
    await vi.waitFor(() => expect(response.body?.locked).toBe(true));
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(response.body?.locked).toBe(false);
  });

  it('uses the same deadline to cancel a stalled body and clears it on success', async () => {
    vi.useFakeTimers();
    const cancel = vi.fn();
    respond(new Response(new ReadableStream({ cancel })));
    const rejection = expect(load()).rejects.toMatchObject({ name: 'TimeoutError' });
    await vi.advanceTimersByTimeAsync(10_000);
    await rejection;
    expect(cancel).toHaveBeenCalledTimes(1);
    respond(Response.json(windowFor()));
    await load();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('bounds delivery even when fetch ignores cancellation, and discards its late body', async () => {
    vi.useFakeTimers();
    const cancel = vi.fn();
    const fetchMock = vi.fn(() => new Promise(resolve => {
      setTimeout(() => resolve(new Response(new ReadableStream({ cancel }))), 12_000);
    }));
    vi.stubGlobal('fetch', fetchMock);
    const rejection = expect(load()).rejects.toMatchObject({ name: 'TimeoutError' });
    await vi.advanceTimersByTimeAsync(10_000);
    await rejection;
    await vi.advanceTimersByTimeAsync(2_000);
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

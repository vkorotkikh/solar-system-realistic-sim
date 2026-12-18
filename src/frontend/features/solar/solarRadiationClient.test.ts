import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchSolarRadiation, type RadiationSnapshot } from './solarRadiationClient';

const ORIGIN = 'https://simulation.example:8400';
const JD = 2_461_390.5123456786;
const MU = 0.25;

function snapshot(epoch = JD, mu = MU): RadiationSnapshot {
  function receiver(body: 'earth' | 'moon' | 'mars', distance: number) {
    const lightTime = distance * 499.004783836;
    function band(normal: number, transmission: number) {
      return {
        normal_w_m2: normal,
        upper_w_m2: mu > 0 ? Math.max(Number.MIN_VALUE, normal * mu * transmission) : 0,
        transmission_upper: transmission,
        kind: body === 'moon' ? 'airless' as const : 'upper_bound' as const,
      };
    }
    return {
      body, distance_au: distance, light_time_s: lightTime,
      emission_jd_tdb: epoch - lightTime / 86_400,
      xray: band(1e-8, body === 'moon' ? 1 : body === 'mars' ? 1e-6 : 1e-30),
      euv: band(0.002, body === 'moon' ? 1 : 1e-30),
    };
  }
  return {
    model: 'synthetic-thermal-continuum-v1', epoch_jd_tdb: epoch, mu,
    source: {
      magnetic_j: 5e24, injected_j: 3e22, thermal_excess_j: 1e22,
      radiated_j: 1e22, conducted_j: 1e22, active_regions: 4,
      temperature_k: 1e6, xray_w: 3e15, euv_w: 6e20,
    },
    receivers: [receiver('earth', 1), receiver('moon', 1.002), receiver('mars', 1.5)],
  };
}

function dailySnapshot(mu = MU): RadiationSnapshot {
  const payload = snapshot(JD, mu);
  for (const receiver of payload.receivers) {
    const normal = 0.003 / receiver.distance_au ** 2;
    receiver.daily_euv = {
      ...receiver.euv,
      normal_w_m2: normal,
      upper_w_m2: normal * Math.max(0, mu) * receiver.euv.transmission_upper,
    };
  }
  return payload;
}

function respond(response: Response) {
  const fetchMock = vi.fn().mockResolvedValueOnce(response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const request = (signal = new AbortController().signal) => fetchSolarRadiation(ORIGIN, JD, MU, signal);

afterEach(() => { vi.unstubAllGlobals(); });

describe('solar radiation client', () => {
  it('uses the configured origin and preserves the requested epoch and angle', async () => {
    const { signal } = new AbortController();
    const payload = snapshot();
    const fetchMock = respond(Response.json(payload));
    await expect(fetchSolarRadiation(ORIGIN + '/', JD, MU, signal)).resolves.toEqual(payload);
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      `${ORIGIN}/solar/radiation?jd_tdb=${JD}&mu=0.25`,
      expect.objectContaining({ cache: 'no-store', redirect: 'error', signal }),
    );
  });

  it.each([
    [2_447_892.5, 1], [2_469_807.5, -1], [JD, 0], [JD, Number.MIN_VALUE],
  ])('accepts the boundary case JD %s and mu %s', async (epoch, mu) => {
    const payload = snapshot(epoch, mu);
    payload.receivers.reverse();
    respond(Response.json(payload));
    await expect(fetchSolarRadiation(ORIGIN, epoch, mu, new AbortController().signal)).resolves.toEqual(payload);
  });

  it.each([
    [ORIGIN, 2_447_892.49, 0], [ORIGIN, 2_469_807.51, 0], [ORIGIN, NaN, 0],
    [ORIGIN, JD, -1.1], [ORIGIN, JD, 1.1], [ORIGIN, JD, NaN],
    [ORIGIN + '/other', JD, MU], ['https://user:pass@example.com', JD, MU],
  ] as const)('refuses invalid inputs before fetch (%s, %s, %s)', async (origin, epoch, mu) => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(fetchSolarRadiation(origin, epoch, mu, new AbortController().signal)).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  const mutations: [string, (s: RadiationSnapshot) => void][] = [
    ['other model', s => Object.assign(s, { model: 'observations' })],
    ['wrong epoch', s => s.epoch_jd_tdb += 1e-8],
    ['wrong angle', s => s.mu = 1],
    ['missing source', s => Reflect.deleteProperty(s, 'source')],
    ['missing source field', s => Reflect.deleteProperty(s.source, 'euv_w')],
    ['unexpected field', s => Object.assign(s.source, { measured: true })],
    ['negative power', s => s.source.xray_w = -1],
    ['numeric string', s => Object.assign(s.source, { temperature_k: '1000000' })],
    ['fractional active region', s => s.source.active_regions = 1.5],
    ['no regions but a hot source', s => s.source.active_regions = 0],
    ['active regions at absolute zero', s => s.source.temperature_k = 0],
    ['unbalanced heat', s => s.source.radiated_j = 0],
    ['excess injection', s => s.source.magnetic_j = 0],
    ['missing receiver', s => s.receivers.pop()],
    ['duplicate receiver', s => s.receivers[0] = s.receivers[1]],
    ['other body', s => Object.assign(s.receivers[0], { body: 'venus' })],
    ['zero distance', s => s.receivers[2].distance_au = 0],
    ['inconsistent light time', s => s.receivers[2].light_time_s += 0.01],
    ['inconsistent emission', s => s.receivers[0].emission_jd_tdb += 1 / 86_400],
    ['missing band', s => Reflect.deleteProperty(s.receivers[0], 'xray')],
    ['negative irradiance', s => s.receivers[0].euv.normal_w_m2 = -1e-30],
    ['airless Earth', s => s.receivers[0].xray.kind = 'airless'],
    ['attenuated Moon', s => Object.assign(s.receivers[1].euv, { transmission_upper: 0.5, upper_w_m2: 0.00025 })],
    ['unprojected Moon', s => s.receivers[1].xray.upper_w_m2 = 1e-8],
    ['above projected beam', s => s.receivers[1].euv.upper_w_m2 *= 1 + Number.EPSILON],
    ['amplified Mars', s => s.receivers[2].xray.transmission_upper = 2],
    ['missing attenuation', s => s.receivers[2].xray.upper_w_m2 = MU * 1e-8],
    ['tiny positive bound rounded to zero', s => s.receivers[0].euv.upper_w_m2 = 0],
  ];

  it.each(mutations)('rejects %s', async (_, mutate) => {
    const payload = snapshot();
    mutate(payload);
    respond(Response.json(payload));
    await expect(request()).rejects.toThrow();
  });

  it.each([MU, 0, -1])('keeps the optional daily EUV scenario separate at mu %s', async mu => {
    const payload = dailySnapshot(mu);
    payload.receivers.reverse();
    respond(Response.json(payload));
    await expect(fetchSolarRadiation(ORIGIN, JD, mu, new AbortController().signal)).resolves.toEqual(payload);
  });

  it.each([0, 1, 2])('rejects a missing daily EUV receiver at index %s', async index => {
    const payload = dailySnapshot();
    delete payload.receivers[index].daily_euv;
    respond(Response.json(payload));
    await expect(request()).rejects.toThrow();
  });

  it('checks the common daily irradiance at 1 AU even at night', async () => {
    const payload = dailySnapshot(-1);
    payload.receivers[2].daily_euv!.normal_w_m2 *= 1.001;
    respond(Response.json(payload));
    await expect(fetchSolarRadiation(ORIGIN, JD, -1, new AbortController().signal)).rejects.toThrow();
  });

  it('requires the same atmospheric bounds for both EUV scenarios', async () => {
    const payload = dailySnapshot();
    const band = payload.receivers[0].daily_euv!;
    band.transmission_upper *= 2;
    band.upper_w_m2 *= 2;
    respond(Response.json(payload));
    await expect(request()).rejects.toThrow();
  });

  it('rejects an unprojected daily lunar beam', async () => {
    const payload = dailySnapshot();
    const band = payload.receivers[1].daily_euv!;
    band.upper_w_m2 = band.normal_w_m2;
    respond(Response.json(payload));
    await expect(request()).rejects.toThrow();
  });

  it('rejects unexpected fields on the optional daily band', async () => {
    const payload = dailySnapshot();
    Object.assign(payload.receivers[0].daily_euv!, { measured: true });
    respond(Response.json(payload));
    await expect(request()).rejects.toThrow();
  });

  it('allows an empty source at reception with light still in flight', async () => {
    const payload = snapshot();
    for (const key of Object.keys(payload.source) as (keyof RadiationSnapshot['source'])[]) payload.source[key] = 0;
    respond(Response.json(payload));
    await expect(request()).resolves.toEqual(payload);
  });

  it('requires exactly zero surface irradiance at night', async () => {
    const payload = snapshot(JD, -0.5);
    payload.receivers[1].xray.upper_w_m2 = Number.MIN_VALUE;
    respond(Response.json(payload));
    await expect(fetchSolarRadiation(ORIGIN, JD, -0.5, new AbortController().signal)).rejects.toThrow();
  });

  it('rejects nonfinite JSON numbers', async () => {
    respond(new Response(JSON.stringify(snapshot()).replace('"temperature_k":1000000', '"temperature_k":1e400')));
    await expect(request()).rejects.toThrow();
  });

  it('rejects unreadable and error responses without retrying', async () => {
    respond(new Response('{'));
    await expect(request()).rejects.toThrow();
    const fetchMock = respond(Response.json(snapshot(), { status: 503 }));
    await expect(request()).rejects.toThrow(/503/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('bounds the streamed body even without Content-Length', async () => {
    respond(new Response(' '.repeat(2 * 1024 * 1024) + JSON.stringify(snapshot())));
    await expect(request()).rejects.toThrow(/byte budget/);
  });

  it('honors cancellation before fetch and while waiting for the body', async () => {
    const cancel = vi.fn();
    const response = new Response(new ReadableStream({ cancel }));
    const fetchMock = respond(response);
    await expect(request(AbortSignal.abort())).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetchMock).not.toHaveBeenCalled();

    const controller = new AbortController();
    const pending = request(controller.signal);
    await vi.waitFor(() => expect(response.body?.locked).toBe(true));
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(response.body?.locked).toBe(false);
  });
});

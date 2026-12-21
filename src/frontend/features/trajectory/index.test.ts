import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Vector3 } from 'three';
import { createRuntimeUiConfig } from '../../app/runtimeConfig';
import { createTrajectoryClient, TrajectoryApiError } from './index';
import earthMars from './fixtures/earth-mars-leg.json';
import { solvedLeg } from './tripTrack';

const BASE_OPTIONS = {
  fromId: 'earth',
  toId: 'mars',
  departureJd: 2_460_500.5,
  objective: 'min_distance',
  maxAssists: 0,
  assistPool: [] as string[],
  ephemerisProvider: 'auto'
};

function stubWindow(): void {
  vi.stubGlobal('window', {
    location: { protocol: 'http:', hostname: 'localhost' },
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis)
  });
}

function localModel() {
  return {
    sampleBodyStateAt(bodyId: string) {
      return {
        position: bodyId === 'earth' ? new Vector3(1, 0, 0) : new Vector3(1.5, 0.1, 0),
        velocity: bodyId === 'earth' ? new Vector3(0, 0.017, 0) : new Vector3(0, 0.014, 0)
      };
    }
  };
}

describe('configured trajectory backend origin', () => {
  it('transmits the optional full-tank vehicle ID only when selected', async () => {
    stubWindow();
    const post = vi.fn(async (_url: string, _request: RequestInit) => new Response('{}'));
    vi.stubGlobal('fetch', post);
    const client = createTrajectoryClient({ backendBaseUrl: () => '' });
    const request = { ...BASE_OPTIONS, targetId: 'mars', returnId: 'earth' };
    await client.planMissionProfile(request);
    await client.planMissionProfile({ ...request, vehicleId: 'battlecruiser-heavy-v3' });
    const bodies = post.mock.calls.map(([, init]) => JSON.parse(String(init.body)));
    expect(bodies[0]).not.toHaveProperty('vehicle_id');
    expect(bodies[1].vehicle_id).toBe('battlecruiser-heavy-v3');
  });
  const operations = [
    {
      path: '/trajectory/plan',
      invoke: (client: ReturnType<typeof createTrajectoryClient>) =>
        client.planInterplanetaryRoute({}, new Map(), BASE_OPTIONS)
    },
    {
      path: '/trajectory/lambert',
      invoke: (client: ReturnType<typeof createTrajectoryClient>) =>
        client.solveLambertTransfer({
          fromId: 'earth',
          toId: 'mars',
          departureJd: 2_460_500.5,
          arrivalJd: 2_460_700.5
        })
    },
    {
      path: '/trajectory/porkchop',
      invoke: (client: ReturnType<typeof createTrajectoryClient>) =>
        client.scanPorkchopWindow({
          fromId: 'earth',
          toId: 'mars',
          departureStartJd: 2_460_500.5,
          departureEndJd: 2_460_510.5,
          departureStepDays: 5,
          tofMinDays: 100,
          tofMaxDays: 200,
          tofStepDays: 50
        })
    },
    {
      path: '/mission/plan',
      invoke: (client: ReturnType<typeof createTrajectoryClient>) =>
        client.planMissionProfile({
          fromId: 'earth',
          targetId: 'mars',
          returnId: 'earth',
          departureJd: 2_460_500.5
        })
    }
  ];

  it.each(operations)('routes every trajectory operation through the configured backend origin', async ({ path, invoke }) => {
    const config = createRuntimeUiConfig({
      search: '',
      env: { VITE_BACKEND_ORIGIN: 'http://127.0.0.1:9000' },
      pageOrigin: 'http://127.0.0.1:8042'
    });
    const client = createTrajectoryClient({ backendBaseUrl: () => config.backendOrigin });
    const requestedUrls: string[] = [];
    vi.stubGlobal('window', {
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: globalThis.clearTimeout.bind(globalThis)
    });
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      requestedUrls.push(url);
      const payload = url.endsWith('/trajectory/plan')
        ? { best: { legs: [] }, alternatives: [] }
        : url.endsWith('/trajectory/lambert')
          ? { solution: {} }
          : url.endsWith('/trajectory/porkchop')
            ? { points: [] }
            : { recommendation: {} };
      return new Response(JSON.stringify(payload), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }));

    await invoke(client);

    expect(requestedUrls).toEqual([`http://127.0.0.1:9000${path}`]);
  });
});

describe('trajectory leg hydration', () => {
  const client = createTrajectoryClient({ backendBaseUrl: () => '' });

  beforeEach(stubWindow);
  afterEach(() => vi.unstubAllGlobals());

  async function hydratedLegs(raw: unknown) {
    const route = { legs: [raw] };
    // Stub decoded values directly so JSON serialization cannot replace Infinity or NaN with null.
    const response = (payload: unknown) => ({ ok: true, json: async () => payload });
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(response({ best: route, alternatives: [route] }))
      .mockResolvedValueOnce(response({ solution: raw }))
      .mockResolvedValueOnce(response({ recommendation: { outbound: route, return: route } })));

    const plan = await client.planInterplanetaryRoute({}, new Map(), earthMars);
    const lambert = await client.solveLambertTransfer(earthMars);
    const mission = await client.planMissionProfile({
      fromId: 'earth', targetId: 'mars', returnId: 'earth', departureJd: earthMars.departureJd
    });
    return {
      best: plan.best.legs[0],
      alternative: plan.alternatives[0].legs[0],
      lambert: lambert.solution,
      outbound: mission.recommendation.outbound.legs[0],
      return: mission.recommendation.return.legs[0]
    };
  }

  // Value: protects=valid solved legs; fails_when=conversion loses state or changes planet arrays; why_new=all planner response shapes; seam=none; no_claim=live backend
  it('hydrates only the four spacecraft state vectors for each planner response', async () => {
    for (const [source, leg] of Object.entries(await hydratedLegs(earthMars))) {
      expect(leg, source).toStrictEqual({
        ...earthMars,
        startPosition: new Vector3().fromArray(earthMars.startPosition),
        endPosition: new Vector3().fromArray(earthMars.endPosition),
        departureVelocityApprox: new Vector3().fromArray(earthMars.departureVelocityApprox),
        arrivalVelocityApprox: new Vector3().fromArray(earthMars.arrivalVelocityApprox)
      });
      expect(solvedLeg(leg), source).not.toBeNull();
    }
  });

  // Value: protects=illustrative paths; fails_when=missing velocities discard valid endpoints; why_new=zero components are real coordinates; seam=none; no_claim=rendering
  it('keeps both endpoints when a leg has no velocity data', async () => {
    const legs = await hydratedLegs({ startPosition: [1, 0, 0], endPosition: [0, -1.5, 0] });
    for (const [source, leg] of Object.entries(legs)) {
      expect(leg, source).toStrictEqual({
        startPosition: new Vector3(1, 0, 0),
        endPosition: new Vector3(0, -1.5, 0),
        departureVelocityApprox: new Vector3(),
        arrivalVelocityApprox: new Vector3()
      });
      expect(solvedLeg(leg), source).toBeNull();
    }
  });

  // Value: protects=playback eligibility; fails_when=a corrupt vector becomes usable; why_new=checks inputs before numeric coercion; seam=none; no_claim=orbit precision
  it.each([
    { field: 'departureVelocityApprox', value: undefined },
    { field: 'arrivalVelocityApprox', value: [0, 0, 0] },
    { field: 'arrivalVelocityApprox', value: [0.01, null, 0.02] },
    { field: 'departureVelocityApprox', value: [0, 0.01, null] },
    { field: 'departureVelocityApprox', value: earthMars.departureVelocityApprox.map(String) },
    { field: 'startPosition', value: [1, false, 0] },
    { field: 'endPosition', value: [1, Infinity, 0] },
    { field: 'arrivalVelocityApprox', value: [NaN, 0.01, 0] },
    { field: 'arrivalVelocityApprox', value: [0.01, 0] }
  ])('marks the whole $field unusable for $value', async ({ field, value }) => {
    const legs = await hydratedLegs({ ...earthMars, [field]: value });
    for (const [source, leg] of Object.entries(legs)) {
      expect(leg[field], source).toStrictEqual(new Vector3());
      expect(solvedLeg(leg), source).toBeNull();
    }
  });
});

describe('trajectory API fallback policy', () => {
  const client = createTrajectoryClient({ backendBaseUrl: () => 'http://localhost:8042' });

  beforeEach(() => {
    stubWindow();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it.each([413, 422, 429, 503, 504])('does not run local planning after HTTP %s', async (status) => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          detail: {
            code: 'trajectory_rejected',
            message: 'bounded request rejected',
            retryable: status >= 500,
            context: { status }
          }
        }),
        {
          status,
          headers: { 'Content-Type': 'application/json', 'Retry-After': '2' }
        }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      client.planInterplanetaryRoute({}, new Map(), BASE_OPTIONS)
    ).rejects.toMatchObject({
      name: 'TrajectoryApiError',
      status,
      code: 'trajectory_rejected',
      retryAfter: '2'
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('uses a visibly degraded bounded fallback only for an auto connection failure', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    }));

    const result = await client.planInterplanetaryRoute(
      localModel(),
      new Map([
        ['earth', { name: 'Earth' }],
        ['mars', { name: 'Mars' }]
      ]),
      BASE_OPTIONS
    );

    expect(result).toMatchObject({
      source: 'local',
      degraded: true,
      fallbackReason: 'backend_unreachable',
      search: {
        strategy: 'bounded_local_routes_v1',
        estimatedRouteCount: 1,
        evaluatedTopologies: 1
      }
    });
  });

  // `npm run dev` alone: Vite answers the planner's POST with a bare 404; a static host with 405.
  it.each([404, 405])('treats a bare HTTP %s as no trajectory service and plans locally', async (status) => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status })));

    const result = await client.planInterplanetaryRoute(
      localModel(),
      new Map([
        ['earth', { name: 'Earth' }],
        ['mars', { name: 'Mars' }]
      ]),
      BASE_OPTIONS
    );

    expect(result).toMatchObject({ source: 'local', degraded: true, fallbackReason: 'backend_unreachable' });
  });

  it('says the backend could not be reached when a bare 404 answers a Lambert request', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 404 })));

    await expect(
      client.solveLambertTransfer({ fromId: 'earth', toId: 'mars', departureJd: 2_460_500.5, arrivalJd: 2_460_760.5 })
    ).rejects.toMatchObject({
      name: 'TrajectoryConnectionError',
      message: 'Trajectory backend could not be reached'
    });
  });

  it('keeps a 404 that the backend explains as a rejected request', async () => {
    vi.stubGlobal('fetch', vi.fn(async () =>
      new Response(
        JSON.stringify({ detail: { code: 'trajectory_unknown_body', message: 'Unknown body `vulcan`' } }),
        { status: 404, headers: { 'Content-Type': 'application/json' } }
      )
    ));

    await expect(
      client.planInterplanetaryRoute(localModel(), new Map(), BASE_OPTIONS)
    ).rejects.toMatchObject({ name: 'TrajectoryApiError', status: 404, code: 'trajectory_unknown_body' });
  });

  it('never plans locally after a proxy error page', async () => {
    vi.stubGlobal('fetch', vi.fn(async () =>
      new Response('<html>Bad Gateway</html>', { status: 502, headers: { 'Content-Type': 'text/html' } })
    ));

    await expect(
      client.planInterplanetaryRoute(localModel(), new Map(), BASE_OPTIONS)
    ).rejects.toMatchObject({ name: 'TrajectoryApiError', status: 502 });
  });

  it('never substitutes local data for an explicit Horizons failure', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    }));

    await expect(
      client.planInterplanetaryRoute(localModel(), new Map(), {
        ...BASE_OPTIONS,
        ephemerisProvider: 'horizons'
      })
    ).rejects.toBeInstanceOf(TypeError);
  });

  it('does not mistake a malformed successful payload for an offline connection', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ best: null, alternatives: {} }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      client.planInterplanetaryRoute(
        localModel(),
        new Map([
          ['earth', { name: 'Earth' }],
          ['mars', { name: 'Mars' }]
        ]),
        BASE_OPTIONS
      )
    ).rejects.toBeInstanceOf(TypeError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('never starts local fallback when an aborted fetch rejects with TypeError', async () => {
    vi.useFakeTimers();
    stubWindow();
    const fetchMock = vi.fn((_url: string, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new TypeError('aborted')));
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    const outcome = client.planInterplanetaryRoute(
      localModel(),
      new Map([
        ['earth', { name: 'Earth' }],
        ['mars', { name: 'Mars' }]
      ]),
      BASE_OPTIONS
    );
    const rejection = expect(outcome).rejects.toThrow('aborted');
    await vi.advanceTimersByTimeAsync(10_000);

    await rejection;
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('retains structured error details', () => {
    const error = new TrajectoryApiError({
      operation: 'Trajectory',
      status: 503,
      detail: {
        code: 'trajectory_saturated',
        message: 'busy',
        retryable: true,
        context: { limit: 1 }
      },
      retryAfter: '2'
    });

    expect(error).toMatchObject({
      message: 'busy',
      status: 503,
      code: 'trajectory_saturated',
      retryable: true,
      retryAfter: '2',
      context: { limit: 1 }
    });
  });
});

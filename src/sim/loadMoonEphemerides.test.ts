import { expect, it, vi } from 'vitest';
import canonical from '../data/moonEphemerisChebyshev.json';
import repairs from '../data/moonEphemerisRepairs.json';
import native from '../data/moonEphemerisSpkRepairs.json';
import daphnis from '../data/moonEphemerisDaphnis.json';
import s2023s38 from '../data/moonEphemerisS2023S38.json';
import { loadAllMoonEphemerides, loadMoonEphemerides } from './loadMoonEphemerides';
import { publicShardFetch } from './moonRepairTestInputs.mjs';

it('loads both versioned artifacts without replacing any canonical record', async () => {
  const bodies = await loadMoonEphemerides();
  expect(Object.keys(canonical.bodies).sort()).toEqual(['cordelia', 'iapetus', 'phoebe', 'titan']);
  expect(Object.keys(bodies)).toHaveLength(4 + Object.keys(repairs.bodies).length + Object.keys(native.bodies).length + 2);
  for (const [key, body] of Object.entries(canonical.bodies)) expect(bodies[key]).toEqual(body);
  for (const [key, body] of Object.entries(repairs.bodies)) expect(bodies[key]).toEqual(body);
  for (const [key, body] of Object.entries(native.bodies)) expect(bodies[key]).toEqual(body);
  expect(bodies.daphnis).toEqual(daphnis.bodies.daphnis);
  expect(bodies.s2023_s38).toEqual(s2023s38.bodies.s2023_s38);
});

it('keeps completed fits but aborts the active shard and cancels its reader at the startup budget', async () => {
  vi.useFakeTimers();
  const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const cancel = vi.fn();
  let stalled!: () => void;
  const started = new Promise<void>(resolve => { stalled = resolve; });
  let signal: AbortSignal | null | undefined;
  let requests = 0;
  const fetcher: typeof fetch = async (input, init) => {
    // Use the real manifest and one valid shard, then stall during the next body.
    if (++requests <= 2) return publicShardFetch(input);
    signal = init?.signal;
    stalled();
    return new Response(new ReadableStream({ cancel }));
  };
  try {
    const loading = loadAllMoonEphemerides({ fetch: fetcher, maxConcurrentRequests: 1 }, 100);
    await started;
    await vi.advanceTimersByTimeAsync(100);
    expect(Object.keys(await loading)).toHaveLength(14);
    expect(signal?.aborted).toBe(true);
    expect(cancel).toHaveBeenCalledOnce();
    expect(requests).toBe(3);
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    warning.mockRestore();
    vi.useRealTimers();
  }
});

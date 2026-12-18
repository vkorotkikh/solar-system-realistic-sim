import { expect, it, vi } from 'vitest';
import { DAY_SECONDS, J2000_JD as JD } from '../../../constants';
import {
  THERMAL_MIN_JD_TDB as MIN, THERMAL_MAX_JD_TDB as MAX,
  type ThermalEvent, type ThermalWindow,
} from './solarThermalClient';
import { createSolarThermalStream } from './solarThermalStream';

const at = (seconds: number) => JD + seconds / DAY_SECONDS;

function pulse(start = JD): ThermalEvent {
  return {
    event_id: `ar-001@${start - 10}`, start_jd_tdb: start, duration_s: 200, energy_j: 100,
    positive: [1, 0, 0], negative: [0, 1, 0], rotation_rad_day: 0.25,
    samples: [0, 200, 600].map((age_s, i) => ({
      age_s, temperature_k: i === 1 ? 4e6 : 1e6, thermal_excess_j: i === 1 ? 90 : 0,
      xray_w: i === 1 ? 20 : 0, euv_w: i === 1 ? 10 : 0,
    })),
  };
}

function windowAt(jd: number, events: ThermalEvent[] = []): ThermalWindow {
  return {
    model: 'synthetic-thermal-eruptions-v1',
    start_jd_tdb: Math.max(MIN, jd - 2), end_jd_tdb: Math.min(MAX, jd + 2), events,
  };
}

function deferred() {
  const requests: {
    jd: number; signal: AbortSignal; resolve: (events?: ThermalEvent[]) => void; reject: (error: Error) => void;
  }[] = [];
  const stream = createSolarThermalStream({
    client: {
      load(jd, signal) {
        return new Promise((resolve, reject) => {
          requests.push({ jd, signal, resolve: events => resolve(windowAt(jd, events)), reject });
        });
      },
    },
  });
  return { ...stream, requests };
}

it('samples exact TDB while paused and in either direction, and offers a pulse before crossing it', async () => {
  const { update, requests } = deferred();
  const event = pulse();
  expect(update(at(-1), 0, 0)).toEqual({ status: 'loading', active: [], replay: null });
  for (let i = 1; i <= 50; i++) update(at(-1), 0, i);
  expect(requests.map(r => r.jd)).toEqual([at(-1)]);
  requests[0].resolve([event]);
  await Promise.resolve();
  expect(update(at(-1), 0, 100)).toEqual({ status: 'ready', active: [], replay: event });
  const peak = update(at(200), 0.01, 400);
  expect(peak.active).toEqual([{ event, sample: event.samples[1] }]);
  expect(update(at(200), 0, 120_000)).toEqual(peak);
  expect(update(at(400), 0.01, 120_300).active[0].sample.xray_w).toBeCloseTo(10);
  expect(update(at(601), 0.01, 120_600).active).toEqual([]);
  expect(update(at(200), -0.01, 121_100)).toEqual(peak);
  expect(update(at(-1), -0.01, 121_500).active).toEqual([]);
  expect(requests).toHaveLength(1);
});

it.each([1, -1])('retains a skipped pulse ahead of a nearer upcoming pulse in direction %i', async sign => {
  const { update, requests } = deferred();
  const skipped = pulse();
  const upcoming = pulse(at(sign * 1350));
  const events = sign > 0 ? [skipped, upcoming] : [upcoming, skipped];
  update(at(-sign * 700), sign, 0);
  requests[0].resolve(events);
  await Promise.resolve();
  const after = update(at(sign * 700), sign, 16);
  expect(after).toEqual({ status: 'ready', active: [], replay: skipped });
  expect(update(at(sign * 700), 0, 5000)).toEqual(after);
  expect(update(at(sign * 700), -sign, 5100).replay).toEqual(upcoming);
});

it.each([1, -1])('prefetches adjacent windows in direction %i and samples overlapping cooling once', async sign => {
  const { update, requests } = deferred();
  const edge = JD + sign * 2;
  const event = pulse(edge - 150 / DAY_SECONDS);
  update(JD, sign, 0);
  requests[0].resolve([event]);
  await Promise.resolve();
  update(JD + sign * 1.1, sign, 1100);
  expect(requests).toHaveLength(1);
  update(JD + sign * 1.6, sign, 1600);
  expect(requests[1].jd).toBe(JD + sign * 4);
  requests[1].resolve([event]);
  await Promise.resolve();
  for (const offset of [-50, 0, 100]) {
    const frame = update(edge + sign * offset / DAY_SECONDS, sign, 2000 + offset);
    expect(frame.active).toHaveLength(1);
    expect(frame.active[0].sample.age_s).toBeCloseTo(150 + sign * offset);
  }
  expect(update(edge, -sign, 2200).active).toHaveLength(1);
  expect(requests).toHaveLength(2);
});

it.each([4, -4])('covers default playback at %i days/s with 200 ms latency for one minute', async rate => {
  const { update, requests } = deferred();
  let answered = 0;
  for (let tick = 0; tick < 600; tick++) {
    if (tick % 2 === 0 && answered < requests.length) {
      requests[answered++].resolve();
      await Promise.resolve();
    }
    const frame = update(JD + rate * tick / 10, rate, tick * 100);
    if (tick >= 2) expect(frame.status).toBe('ready');
  }
  expect(requests.length).toBeLessThanOrEqual(62);
});

it('keeps a late reply for replay at high speed without showing stale activity, then replays from cache', async () => {
  const { update, requests } = deferred();
  const event = pulse(JD + 1);
  for (let tick = 0; tick < 10; tick++) update(JD + tick * 2, 120, tick * 1000 / 60);
  expect(requests).toHaveLength(1);
  expect(requests[0].signal.aborted).toBe(false);
  requests[0].resolve([event]);
  await Promise.resolve();
  expect(update(JD + 20, 120, 167)).toEqual({ status: 'loading', active: [], replay: event });
  expect(requests[1].jd).toBe(JD + 22);
  requests[1].reject(new Error('offline'));
  await Promise.resolve();
  expect(update(JD + 20, 0, 200)).toEqual({ status: 'unavailable', active: [], replay: event });
  const replay = update(event.start_jd_tdb, 20 / DAY_SECONDS, 210);
  expect(replay.status).toBe('ready');
  expect(replay.active).toEqual([{ event, sample: event.samples[0] }]);
  expect(requests).toHaveLength(2);
});

it('retains usable coverage when prefetch fails and respects server backoff', async () => {
  const { update, requests } = deferred();
  update(JD, 1, 0);
  requests[0].resolve([]);
  await Promise.resolve();
  update(JD + 1.8, 1, 1800);
  requests[1].reject(Object.assign(new Error('rate limited'), { retryAfterMs: 30_000 }));
  await Promise.resolve();
  expect(update(JD + 1.9, 1, 1900).status).toBe('ready');
  expect(update(JD + 2.1, 0, 31_799).status).toBe('unavailable');
  expect(requests).toHaveLength(2);
  expect(update(JD + 2.1, 0, 31_800).status).toBe('loading');
  requests[2].resolve();
  await Promise.resolve();
  expect(update(JD + 2.1, 0, 31_816).status).toBe('ready');
});

it('ignores a superseded load that resolves after a seek, cancels on disposal, and stays inert', async () => {
  const { update, requests, dispose } = deferred();
  update(JD, 0, 0);
  update(JD + 100, 0, 1);
  expect(requests[0].signal.aborted).toBe(true);
  requests[1].resolve([]);
  requests[0].resolve([pulse()]);
  await Promise.resolve();
  expect(update(JD + 100, 0, 2)).toEqual({ status: 'ready', active: [], replay: null });
  expect(update(JD, 0, 3)).toEqual({ status: 'loading', active: [], replay: null });
  dispose();
  dispose();
  expect(requests[2].signal.aborted).toBe(true);
  requests[2].resolve([pulse()]);
  await Promise.resolve();
  expect(update(JD, 0, 30_000)).toEqual({ status: 'unavailable', active: [], replay: null });
  expect(requests).toHaveLength(3);
});

it('shows cooling across the support boundary without offering an impossible replay or fetching past the edge', async () => {
  const { update, requests } = deferred();
  const event = pulse(MIN - 250 / DAY_SECONDS);
  update(MIN, -4, 0);
  requests[0].resolve([event]);
  await Promise.resolve();
  const frame = update(MIN, -4, 100);
  expect(frame.active[0].event).toBe(event);
  expect(frame.replay).toBeNull();
  update(MAX, 4, 200);
  requests[1].resolve();
  await Promise.resolve();
  expect(update(MAX, 4, 300).status).toBe('ready');
  for (const t of [MIN - 0.0001, MAX + 0.0001, NaN, Infinity]) {
    expect(update(t, 120, 5000)).toEqual({ status: 'unavailable', active: [], replay: null });
  }
  expect(requests.map(r => r.jd)).toEqual([MIN, MAX]);
});

it('bounds request rate during fast playback and scrubbing, leaving a slot for pause', async () => {
  const load = vi.fn(async (jd: number) => windowAt(jd));
  const { update } = createSolarThermalStream({ client: { load } });
  for (let tick = 0; tick < 3000; tick++) {
    update(JD + tick * 2.4, 120, tick * 20);
    await Promise.resolve();
  }
  expect(load.mock.calls.length).toBeLessThanOrEqual(77);
  update(JD + 7200, 0, 60_000);
  expect(load.mock.lastCall?.[0]).toBe(JD + 7200);
  load.mockClear();
  for (let tick = 0; tick < 3000; tick++) {
    update(JD + tick * 5, 0, 60_020 + tick * 20);
    await Promise.resolve();
  }
  expect(load.mock.calls.length).toBeLessThanOrEqual(79);
});

it('keeps reverse replay available offline even when the latest crossing was only cached as a cooling tail', async () => {
  const { update, requests } = deferred();
  const tail = pulse(JD - 2.001);
  const covered = pulse(JD - 1);
  update(JD, -120, 0);
  requests[0].resolve([tail, covered]);
  await Promise.resolve();
  update(JD - 24, -120, 200);
  requests[1].reject(new Error('offline'));
  await Promise.resolve();
  const frame = update(JD - 24, 0, 216);
  expect(frame.replay).toBe(covered);
  expect(update(covered.start_jd_tdb, 20 / DAY_SECONDS, 300).active[0].sample.age_s).toBe(0);
});

it('keeps the three most recently used windows, including the one revisited before a seek', async () => {
  const { update, requests } = deferred();
  for (let i = 0; i < 3; i++) {
    update(JD + 10 * i, 0, i * 1000);
    requests[i].resolve();
    await Promise.resolve();
  }
  expect(update(JD, 0, 3000).status).toBe('ready');
  update(JD + 30, 0, 4000);
  requests[3].resolve();
  await Promise.resolve();
  expect(update(JD, 0, 5000).status).toBe('ready');
  expect(update(JD + 10, 0, 6000).status).toBe('loading');
  expect(requests.map(r => r.jd)).toEqual([JD, JD + 10, JD + 20, JD + 30, JD + 10]);
});

it.each([4, -4])('catches up after 700 ms requests outrun a centered window at %i days/s', async rate => {
  const { update, requests } = deferred();
  let due = Infinity;
  let sent = 0;
  for (let tick = 0; tick < 150; tick++) {
    if (tick === due) {
      requests[sent - 1].resolve();
      await Promise.resolve();
    }
    const frame = update(JD + rate * tick / 10, rate, tick * 100);
    if (requests.length > sent) {
      due = tick + 7;
      sent++;
    }
    if (tick > 40) expect(frame.status).toBe('ready');
  }
});

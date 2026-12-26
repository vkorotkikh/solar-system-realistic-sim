import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { AP_BY_KP_THIRD, decodeTimeline, loadTimeline, tdbFromUnixMs } from './timeline';
import { STORMS, kpLabel, stormLevel } from './storms';

const metadata = JSON.parse(readFileSync('public/data/space-weather.json', 'utf8')) as { firstDay: string; lastDay: string; days: number };
const bytes = Uint8Array.from(readFileSync('public/data/space-weather.bin')).buffer;
const timeline = decodeTimeline(metadata, bytes);
const at = (utc: string) => timeline.at(tdbFromUnixMs(Date.parse(utc)));
const DAY = 86_400_000;

/** The eight Kp values of a day in tenths, as the indices are published. */
const kpTenths = (date: string) => Array.from({ length: 8 }, (_, i) =>
  Math.round(10 * timeline.kpAt(Date.parse(`${date}T00:00:00Z`) + i * DAY / 8)!));

describe('measured space weather', () => {
  // Published values from CelesTrak and GFZ.
  it.each([
    ['2022-02-03', [20, 43, 50, 53, 40, 30, 30, 27], 26.5, 126.5],
    ['2022-02-04', [40, 40, 37, 37, 40, 53, 50, 40], 32, 129.6],
    ['2024-05-10', [27, 27, 23, 20, 37, 77, 87, 87], 105.125, 223.4],
    ['2024-05-11', [90, 83, 83, 90, 87, 83, 77, 77], 270.75, 213.7],
  ])('replays %s', (date, kp, ap, flux) => {
    expect(kpTenths(date)).toEqual(kp);
    expect(at(`${date}T12:00:00Z`).ap).toBe(ap);
    // NRLMSISE-00 takes the flux of the day before.
    expect(timeline.at(tdbFromUnixMs(Date.parse(`${date}T12:00:00Z`) + DAY)).f107).toBe(flux);
  });

  it('builds the model inputs for May 11, 2024 at 10:30', () => {
    const now = at('2024-05-11T10:30:00Z');
    expect(now).toMatchObject({ source: 'measured', kp: 9, ap3h: 400, ap: 270.75, f107: 223.4 });
    expect(now.f107A).toBeCloseTo(177.1, 1); // CelesTrak's own centered mean
    // Daily, now, 3, 6 and 9 h ago, then 12 to 33 h and 36 to 57 h ago.
    expect(now.apHistory).toEqual([270.75, 400, 236, 236, 400, 105.125, 5]);
  });

  it('changes interval at the exact UTC boundary, though the clock runs in TDB', () => {
    expect(at('2024-05-11T08:59:59.990Z').ap3h).toBe(236);
    expect(at('2024-05-11T09:00:00Z').ap3h).toBe(400);
    expect(at('2024-05-10T23:59:59.990Z').ap).toBe(105.125);
    expect(at('2024-05-11T00:00:00Z').ap).toBe(270.75);
  });

  it('lists storms at their highest Kp', () => {
    for (const { peakUtc } of STORMS) {
      const peak = Date.parse(peakUtc), kp = timeline.kpAt(peak)!;
      expect(stormLevel(kp).g, peakUtc).toBeGreaterThan(0);
      for (let hours = -24; hours <= 24; hours += 3) {
        expect(timeline.kpAt(peak + hours * 3_600_000)!, peakUtc).toBeLessThanOrEqual(kp);
      }
    }
  });
});

describe('dates without measurements', () => {
  const first = Date.parse(metadata.firstDay), last = Date.parse(metadata.lastDay);
  const sampleAt = (unixMs: number) => timeline.at(tdbFromUnixMs(unixMs));

  it('says that its values are typical, before 1957 and after the last day', () => {
    expect(sampleAt(last + DAY - 1000).source).toBe('measured');
    expect(sampleAt(last + DAY).source).toBe('typical');
    expect(sampleAt(first).source).toBe('measured');
    expect(sampleAt(first - 1000).source).toBe('typical');
    expect(timeline.kpAt(last + DAY)).toBeUndefined();
  });

  it('starts near the last measured level, then follows the cycle without inventing a storm', () => {
    expect(Math.abs(sampleAt(last + DAY).f107A - sampleAt(last).f107A)).toBeLessThan(2);
    let low = Infinity, high = 0;
    for (let day = 1; day < 40 * 365; day += 20) {
      const { f107A, kp } = sampleAt(last + day * DAY);
      low = Math.min(low, f107A);
      high = Math.max(high, f107A);
      expect(kp).toBeLessThan(4);
    }
    expect(low).toBeGreaterThan(65);
    expect(low).toBeLessThan(85);
    expect(high).toBeGreaterThan(140);
    expect(high).toBeLessThan(220);
  });

  it('returns finite values centuries away and refuses a date that is not a number', () => {
    for (const year of [1000, 1850, 2500]) {
      const { f107A, ap, apHistory } = sampleAt(Date.UTC(year, 5, 1));
      expect([f107A, ap, ...apHistory].every(value => Number.isFinite(value) && value > 0)).toBe(true);
    }
    expect(() => timeline.at(NaN)).toThrow(RangeError);
  });
});

it('refuses a record that does not match its description', () => {
  expect(() => decodeTimeline(metadata, bytes.slice(10))).toThrow('does not match');
  const damaged = bytes.slice(0);
  new Uint8Array(damaged)[3] = AP_BY_KP_THIRD.length;
  expect(() => decodeTimeline(metadata, damaged)).toThrow('invalid Kp');
});

it('loads both files and reports a missing one', async () => {
  const fetcher = vi.fn(async (url: string) => new Response(url.endsWith('.json') ? JSON.stringify(metadata) : bytes));
  const loaded = await loadTimeline(undefined, fetcher as unknown as typeof fetch);
  expect(loaded.lastDayMs).toBe(timeline.lastDayMs);
  expect(fetcher.mock.calls.map(([url]) => url)).toEqual(['/data/space-weather.json', '/data/space-weather.bin']);
  const missing = vi.fn(async () => new Response('', { status: 404 }));
  await expect(loadTimeline(undefined, missing as unknown as typeof fetch)).rejects.toThrow('unavailable');
});

it('writes Kp and storm levels the way NOAA and GFZ do', () => {
  expect([14 / 3, 5, 16 / 3, 26 / 3, 9].map(kpLabel)).toEqual(['5−', '5', '5+', '9−', '9']);
  expect([13 / 3, 14 / 3, 6, 23 / 3, 26 / 3, 9].map(kp => stormLevel(kp).g)).toEqual([0, 1, 2, 4, 4, 5]);
});

import { expect, it } from 'vitest';
import { describePlace, kpWindow } from './spaceWeatherPanel';

const DAY = 86_400_000;

it('charts eight days around the date and leaves gaps where nothing was measured', () => {
  const lastDay = Date.UTC(2024, 4, 12);
  const timeline = { kpAt: (unixMs: number) => unixMs < lastDay + DAY ? (unixMs / 10_800_000) % 8 : undefined };
  const { startMs, now, bars } = kpWindow(timeline, Date.UTC(2024, 4, 11, 10, 30));
  expect(new Date(startMs).toISOString()).toBe('2024-05-08T00:00:00.000Z');
  expect(now).toBe(3 * 8 + 3);
  expect(bars).toHaveLength(64);
  expect(bars[now]).toBe(3); // 9 to 12 h, the fourth interval of its day
  expect(bars[39]).toBe(7);
  expect(bars[40]).toBeUndefined();
});

it('names places by hemisphere', () => {
  expect(describePlace({ latitudeDeg: -22.6, longitudeDeg: -60 })).toBe('23° S, 60° W');
  expect(describePlace({ latitudeDeg: 59.5, longitudeDeg: 134.8 })).toBe('60° N, 135° E');
});

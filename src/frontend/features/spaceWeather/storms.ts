/** Kp in thirds is written with a sign: 4.67 is 5−, 5 is 5 and 5.33 is 5+. */
export function kpLabel(kp: number): string {
  const third = Math.round(3 * kp), whole = Math.round(third / 3);
  return whole + (third > 3 * whole ? '+' : third < 3 * whole ? '−' : '');
}

const NAMES = ['no storm', 'minor storm', 'moderate storm', 'strong storm', 'severe storm', 'extreme storm'] as const;

/** NOAA's G scale, 0 for no storm. NOAA counts 9− as G4. https://www.spaceweather.gov/noaa-scales-explanation */
export function stormLevel(kp: number): { g: number; name: string } {
  const third = Math.round(3 * kp);
  const g = third >= 27 ? 5 : Math.min(4, Math.max(0, Math.round(third / 3) - 4));
  return { g, name: NAMES[g] };
}

/** Storms to visit. Each time starts a three-hour interval at the storm's highest Kp. */
export const STORMS = [
  { name: 'January 19, 2026', peakUtc: '2026-01-19T21:00:00Z' },
  { name: 'November 12, 2025', peakUtc: '2025-11-12T00:00:00Z' },
  { name: 'May 11, 2024 · first Kp 9 since 2003', peakUtc: '2024-05-11T00:00:00Z' },
  { name: 'February 3, 2022 · 38 Starlink satellites lost', peakUtc: '2022-02-03T09:00:00Z' },
  { name: 'October 29, 2003 · Halloween storms', peakUtc: '2003-10-29T06:00:00Z' },
  { name: 'July 15, 2000 · Bastille Day', peakUtc: '2000-07-15T18:00:00Z' },
  { name: 'March 13, 1989 · Quebec blackout', peakUtc: '1989-03-13T21:00:00Z' },
] as const;

// Item 2 of #200. Counts the frames in which an engine goes dark, or lights up, for one frame only during a turn at real-time speed.
import { Vector3 } from 'three';
import { MarsFlight } from '../../../../src/frontend/features/flight/marsFlight';
import { arsia, scirocco } from '../../../../src/frontend/features/flight/vehicles';
const field = () => [{ name: 'Mars', centre: new Vector3(), velocity: new Vector3(), radius: 3_389_500, mu: 0 }];
for (const [label, ship] of [['Hyperion', arsia], ['Scirocco', scirocco]] as const)
for (const [g, taps] of [[1, 18], [.38, 18], [.38, 9], [.5, 12], [5, 30], [-1, 18]] as const) {
  const f: any = new MarsFlight(2461394.5, field, ship); f.demand = g;
  for (let i = 0; i < taps; i++) f.nudge(-5 * Math.PI / 180, 0);
  const rows: number[][] = []; const t: number[] = [];
  while (f.elapsed < 60) { f.advance(1 / 60); rows.push([...(f.driveFractions ?? f.vehicle.nozzles.map(() => 1))]); t.push(f.elapsed); if (f.elapsed > 2 && f.turnRemaining < .002 && f.attitude.omega.length() < .001) break; }
  let flips = 0, first = 0, last = 0, run = 0, best = 0;
  for (let i = 1; i < rows.length - 1; i++) {
    const jump = rows[i].some((v, k) => v < .01 && rows[i-1][k] > .04 && rows[i+1][k] > .04) || rows[i].some((v, k) => v > .04 && rows[i-1][k] < .01 && rows[i+1][k] < .01);
    if (jump) { flips++; first ||= t[i]; last = t[i]; run++; best = Math.max(best, run); } else run = 0;
  }
  const mid = rows.findIndex((_, i) => t[i] >= (first + last) / 2);
  console.log(`${label.padEnd(16)} ${String(g).padStart(4)} g, ${taps * 5}° turn: settles ${f.elapsed.toFixed(1)} s, frames that jump and jump back ${flips}, longest run ${best}, from ${first.toFixed(1)} to ${last.toFixed(1)} s`, flips ? '| shares of the main engines in 4 frames in a row: ' + rows.slice(mid, mid + 4).map(r => '[' + r.map(x => x.toFixed(2)).join(' ') + ']').join(' ') : '');
}

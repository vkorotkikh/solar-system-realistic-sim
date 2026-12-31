// Item 3 of #200. How long one course forecast takes while a braking burn passes through zero speed (Hyperion, 1 g, Retrograde).
import { createSolarSystemCatalog } from '../../../../src/sim/catalog';
import { SolarSystemModel } from '../../../../src/sim/solarSystemModel';
import { MarsFlight, solarField } from '../../../../src/frontend/features/flight/marsFlight';
import { arsia } from '../../../../src/frontend/features/flight/vehicles';
import { predictCourse } from '../../../../src/frontend/features/flight/flightCourse';
const catalog = createSolarSystemCatalog();
const field = solarField(new SolarSystemModel(catalog), new Map(catalog.bodies.map((b: any) => [b.id, b])));
for (const assist of [true, false]) {
  const f: any = new MarsFlight(2461394.5, field, arsia); f.driveAssist = assist; f.steer('retrograde'); f.demand = 1;
  const cost: number[] = [];
  for (let t = 0; t < 600 && !f.impact; t += 30) { let best = 1e9; for (let i = 0; i < 2; i++) { const a = performance.now(); predictCourse(f, field); best = Math.min(best, performance.now() - a); } cost.push(best); for (let i = 0; i < 60; i++) f.advance(.5); }
  cost.sort((a, b) => a - b);
  console.log(`assist ${assist ? 'on ' : 'off'}: forecast median ${cost[cost.length >> 1].toFixed(0)} ms, worst ${cost.at(-1)!.toFixed(0)} ms (a frame at 60 fps lasts 16.7 ms)`);
}

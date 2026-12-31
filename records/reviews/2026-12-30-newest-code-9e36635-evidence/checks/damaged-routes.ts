// #194 with #200 or #202, so it needs a tree with both. Does a "clear" escape route still clear Mars after one or two hits on Scirocco?
import { createSolarSystemCatalog } from '../../../../src/sim/catalog';
import { SolarSystemModel } from '../../../../src/sim/solarSystemModel';
import { MarsFlight, solarField } from '../../../../src/frontend/features/flight/marsFlight';
import { predictCourse } from '../../../../src/frontend/features/flight/flightCourse';
import { scirocco } from '../../../../src/frontend/features/flight/vehicles';
import { damagePresets } from '../../../../backend/shipyard/Martian/assault-carrier/damage.mjs';
const catalog = createSolarSystemCatalog();
const field = solarField(new SolarSystemModel(catalog), new Map(catalog.bodies.map((b: any) => [b.id, b])));
const t = { offered: [0, 0, 0], hit: [0, 0, 0] } as any;
for (const hits of [0, 1, 2]) for (const height of [250, 350, 500, 700, 900]) for (const down of [600, 1000]) {
  const f: any = new MarsFlight(2461394.5, field, scirocco); const b = f.navBody('Mars');
  const u = f.position.clone().normalize(), v = f.velocity.clone().normalize(), r = b.radius + height * 1e3;
  f.position.copy(u).multiplyScalar(r); f.velocity.copy(v).multiplyScalar(Math.sqrt(b.mu / r) * .8).addScaledVector(u, -down);
  for (let i = 0; i < hits; i++) f.simulateHit({ ...(damagePresets as any)[0], kind: 'rail' });
  f.steer('manual'); f.demand = 0; f.advance(5);
  const report: any = predictCourse(f, field); if (!report?.alternative?.burn) continue;
  f.flyRoute(report); if (!f.route) continue; t.offered[hits]++;
  const t0 = f.elapsed; let low = 1e12; while (!f.impact && f.elapsed - t0 < 1500) { f.advance(1); low = Math.min(low, f.altitude); }
  if (f.impact) t.hit[hits]++;
  console.log(`hits ${hits}, ${height} km up, falling at ${down} m/s: "${report.alternative.action}" clear by ${(report.alternative.clearance/1000).toFixed(0)} km -> lowest ${(low/1000).toFixed(0)} km ${f.impact ? 'HIT ' + f.impact : 'missed'}`);
}
for (const h of [0, 1, 2]) console.log(`after ${h} hits: ${t.offered[h]} routes offered and accepted, ${t.hit[h]} hit Mars`);

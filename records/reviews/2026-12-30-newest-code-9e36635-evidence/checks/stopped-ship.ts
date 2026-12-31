// Item 1 of #200. From the app's own Low orbit (400 km): Retrograde at 1 g until the ship stands still, `extra` seconds more, then Level off or Autopilot.
import { createSolarSystemCatalog } from '../../../../src/sim/catalog';
import { SolarSystemModel } from '../../../../src/sim/solarSystemModel';
import { MarsFlight, solarField } from '../../../../src/frontend/features/flight/marsFlight';
import { arsia, scirocco, pavonis } from '../../../../src/frontend/features/flight/vehicles';
const catalog = createSolarSystemCatalog();
const field = solarField(new SolarSystemModel(catalog), new Map(catalog.bodies.map((b: any) => [b.id, b])));
const deg = 180 / Math.PI;
for (const ship of [arsia, scirocco, pavonis].filter(s => !process.env.SHIP || s.id === process.env.SHIP)) for (const assist of [true, false]) for (const [name, mode] of [['Level off', 'level'], ['Autopilot', 'orbit']] as const) {
  const cells: string[] = []; let hits = 0, n = 0;
  for (const extra of [0, 15, 30, 45, 60, 90, 120, 180, 240, 300, 420, 600]) {
    const f: any = new MarsFlight(2461394.5, field, ship); f.driveAssist = assist; const dt = 1;
    f.startNavigation('Mars', 'orbit', undefined, true); while (f.pilot?.active && f.elapsed < 6 * 3600) f.advance(dt);
    f.steer('retrograde'); f.demand = 1; const t1 = f.elapsed; let stopped = 0, best = Infinity;
    // "Stands still" = the moment the speed relative to Mars is lowest.
    while (!f.impact && f.elapsed - t1 < 3600) { f.advance(dt); const v = f.velocity.distanceTo(f.navBody('Mars').velocity); if (!stopped) { if (v > best && best < 200) stopped = f.elapsed; best = Math.min(best, v); } if (stopped && f.elapsed >= stopped + extra) break; }
    const spin = f.attitude.omega.length() * deg, t0 = f.elapsed, alt0 = f.altitude; f.startNavigation('Mars', mode, undefined, true);
    let engines = 0; const fuel = f.propellant; let firstFire = 0;
    while (f.pilot?.active && !f.impact && f.elapsed - t0 < 3 * 3600) { f.advance(dt); if (!firstFire && f.propellant < fuel - 1) firstFire = f.elapsed - t0; }
    n++; if (f.impact) hits++;
    cells.push(`+${extra}s ${spin.toFixed(0)}°/s ${f.impact ? 'HIT ' + ((f.elapsed - t0) / 60).toFixed(1) + 'min' + (firstFire ? ' fired@' + firstFire : ' never fired') : f.pilot?.complete ? 'ok' : 'still ' + f.pilot?.phase}`);
  }
  console.log(ship.id.padEnd(9), 'assist', assist ? 'on ' : 'off', name, `${hits} of ${n} hit |`, cells.join(' | '));
}

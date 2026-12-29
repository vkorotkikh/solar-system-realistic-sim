import { Vector3 } from 'three';
import type { MarsFlight } from './marsFlight';
import type { FlightVehicle } from './vehicles';

type Jet = { origin: Vector3; direction: Vector3 };
type Drive = { mode: 'main' | 'reverse' | 'idle'; power: number; jets: readonly Jet[] };
const idle: Drive = { mode: 'idle', power: 0, jets: [] };
const mounts = new WeakMap<FlightVehicle, { main: Jet[]; reverse: Jet[] }>();

function jetsFor(vehicle: FlightVehicle) {
  const cached = mounts.get(vehicle);
  if (cached) return cached;

  const { nozzles, nozzleStationM = 0, brakes } = vehicle;
  const mid = vehicle.lengthM / 2;
  const main = nozzles.map(([x, y]) => ({
    origin: new Vector3(x, y, nozzleStationM - mid),
    direction: new Vector3(0, 0, -1),
  }));
  const reverse: Jet[] = [];
  if (brakes) {
    // Hyperion's brake mouths sit on the diagonal drive struts. See arsia_brakes.py MOUTH.
    const axial = brakes.axialFraction;
    const outward = Math.sqrt(1 - axial * axial);
    for (const [x, y] of nozzles) {
      reverse.push({
        origin: new Vector3(x, y, 0).setLength(44).setZ(283.25 - mid),
        direction: new Vector3(x, y, 0).setLength(outward).setZ(axial),
      });
    }
  }
  const jets = { main, reverse };
  mounts.set(vehicle, jets);
  return jets;
}

/** Match the exterior plumes using delivered acceleration and cached, hull-centred mounts. */
export function pilotHoloDrive(f: MarsFlight): Drive {
  if (!Number.isFinite(f.demand) || !Number.isFinite(f.requestedThrust)) return idle;
  // The instantaneous axialG getter updates the thermal limiter's live indicator.
  const limited = f.thermal.limited;
  const g = f.axialG;
  f.thermal.limited = limited;
  if (!Number.isFinite(g) || g === 0) return idle;
  if (g > 0) {
    return { mode: 'main', power: Math.sqrt(g / (1 + g)), jets: jetsFor(f.vehicle).main };
  }
  const { brakes } = f.vehicle;
  if (!brakes || f.brakeDoors !== 1) return idle;
  const power = Math.sqrt(Math.min(1, -g / brakes.maxG));
  return { mode: 'reverse', power, jets: jetsFor(f.vehicle).reverse };
}

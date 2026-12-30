import { Vector3 } from 'three';
import { driveLighting } from './driveGlare';
import type { MarsFlight } from './marsFlight';
import type { FlightVehicle } from './vehicles';

type Jet = { origin: Vector3; direction: Vector3 };
type Drive = { mode: 'main' | 'reverse' | 'idle'; power: number; jetPowers?: readonly number[]; jets: readonly Jet[] };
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
    const axial = brakes.axialFraction;
    const outward = Math.sqrt(1 - axial * axial);
    for (const [x, y, z] of brakes.mountsM) {
      reverse.push({
        origin: new Vector3(x, y, z - mid),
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
    return { mode: 'main', ...driveLighting(g, f.driveFractions), jets: jetsFor(f.vehicle).main };
  }
  const { brakes } = f.vehicle;
  if (!brakes || f.brakeDoors !== 1) return idle;
  return { mode: 'reverse', ...driveLighting(-g, f.driveFractions, brakes.maxG), jets: jetsFor(f.vehicle).reverse };
}

import { Vector3 } from 'three';
import { driveBankOutput, driveLighting } from './driveGlare';
import type { MarsFlight } from './marsFlight';
import type { FlightVehicle } from './vehicles';

type Jet = { origin: Vector3; direction: Vector3 };
type Bank = { mode: 'main' | 'reverse' | 'idle'; power: number; jetPowers?: readonly number[]; jets: readonly Jet[] };
type Drive = Bank & { assist?: Bank };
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
  const { mainG, mainFractions, brakeG, brakeFractions } = driveBankOutput(f);
  const total = mainG + brakeG;
  if (!Number.isFinite(total) || total === 0) return idle;
  const { main, reverse } = jetsFor(f.vehicle);
  const engines: Bank | undefined = mainG > 0
    ? { mode: 'main', ...driveLighting(mainG, mainFractions), jets: main }
    : undefined;
  const brakes: Bank | undefined = brakeG > 0
    ? { mode: 'reverse', ...driveLighting(brakeG, brakeFractions, f.brakeCapacityG), jets: reverse }
    : undefined;
  if (!engines || !brakes) return engines ?? brakes ?? idle;
  return f.brakesSelected ? { ...brakes, assist: engines } : { ...engines, assist: brakes };
}

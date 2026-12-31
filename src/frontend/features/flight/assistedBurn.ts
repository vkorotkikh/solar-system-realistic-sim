import type { DriveMixer } from './driveMixer';
import type { MarsFlight } from './marsFlight';
import { createPairedDriveMixer, prepareDrivePair, type DrivePair } from './pairedDriveMixer';
import type { DriveThermal } from './thermal';
import { driveImpulsePerKg } from './vehicles';

/** Share the power and fuel margin between banks only where opposing
 * force buys more torque at the commanded axial acceleration.
 * During deployment, sense saturation but fly on the ordinary mixer. */
export function assistedBurn(
  f: MarsFlight, primary: DriveMixer | undefined, force: number, mass: number, fuel: number,
  thermal: DriveThermal, doors: number, dt: number, pair?: DrivePair,
) {
  const { vehicle, properties } = f;
  const brakes = vehicle.brakes;
  if (!primary || !brakes) return { mixer: primary };

  const fuelLimit = (fuel / dt - f.attitude.maxFlow) * driveImpulsePerKg(vehicle);
  const limit = Math.min(thermal.ceiling(dt), fuelLimit);
  pair ??= prepareDrivePair(vehicle, properties.com, mass, f.brakesSelected);
  const paired = createPairedDriveMixer(pair, force, limit, primary);
  if (!paired) return { mixer: primary };
  if (doors === 1) return { mixer: paired };

  let deploy = false;
  const mixer: DriveMixer = {
    capacity: axis => primary.capacity(axis),
    allocate(request) {
      const drive = primary.allocate(request);
      if (!deploy && (drive.torque.x !== request.x || drive.torque.y !== request.y)) {
        deploy = !!paired.allocate(request).counterThrustN;
      }
      return drive;
    },
  };
  return { mixer, get deploy() { return deploy; } };
}

export function timeToOpen(f: MarsFlight, doors: number) {
  const brakes = f.vehicle.brakes;
  return brakes && doors < 1 ? (1 - doors) * brakes.travelSeconds : Infinity;
}

export function advanceDoors(f: MarsFlight, doors: number, dt: number, opening: boolean) {
  const brakes = f.vehicle.brakes;
  if (!brakes) return 0;
  const next = doors + (opening ? dt : -dt) / brakes.travelSeconds;
  return next >= 1 - 1e-12 ? 1 : next <= 1e-12 ? 0 : next;
}

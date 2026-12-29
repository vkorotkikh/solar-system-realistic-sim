import { Vector3 } from 'three';
import { CourseForecastAttitude } from './courseForecastAttitude';
import type { NavBody } from './guidance';
import type { MarsFlight } from './marsFlight';
import { DriveThermal } from './thermal';
import { driveImpulsePerKg } from './vehicles';

/** A detached copy of the current command, never a run of the flight director. */
export function heldDrive(f: MarsFlight) {
  const attitude = new CourseForecastAttitude(f);
  const thermal = new DriveThermal(f.vehicle);
  thermal.reactor.temperature = f.thermal.reactor.temperature;
  thermal.nozzle.temperature = f.thermal.nozzle.temperature;
  const brakes = f.brakesSelected ? f.vehicle.brakes : undefined;
  const ignition = brakes ? (1 - f.brakeDoors) * brakes.travelSeconds : 0;
  const axial = brakes ? -brakes.axialFraction : 1;
  const requested = f.requestedThrust / f.mass;
  const impulse = driveImpulsePerKg(f.vehicle);
  const dry = f.mass - f.propellant;
  let fuel = f.propellant;
  const thrust = new Vector3();

  return (time: number, end: number, position: Vector3, velocity: Vector3, sources: NavBody[]) => {
    if (!fuel) return { until: end, thrust: thrust.set(0, 0, 0) };

    // As in MarsFlight.advance, no thrust through closed doors. Use the
    // full nozzle impulse for heat and fuel, only the axial part for motion.
    const mass = dry + fuel;
    const opening = time < ignition;
    const interval = Math.min((opening ? Math.min(ignition, end) : end) - time,
      attitude.interval(position, velocity, sources, requested));
    const a = opening ? 0 : thermal.limit(requested * mass, interval) / mass;
    const untilDry = a ? impulse * Math.log1p(fuel / dry) / a : Infinity;
    const dt = Math.min(interval, untilDry);
    const canSteer = fuel > dt * (attitude.maxFlow + mass * a / impulse);
    thrust.copy(attitude.step(dt, canSteer)).multiplyScalar(a * axial);

    // Integrate simultaneous constant-g and steering flows over this step.
    const x = a * dt / impulse;
    const loss = -Math.expm1(-x);
    const jets = attitude.rcsFlow * dt;
    const total = mass * loss + jets * (x ? loss / x : 1);
    thermal.step(Math.max(0, total - jets) * impulse / dt, dt);
    fuel = dt >= untilDry ? 0 : Math.max(0, fuel - total);
    return { until: time + dt, thrust };
  };
}

import { Vector3 } from 'three';
import { advanceDoors, assistedBurn, timeToOpen } from './assistedBurn';
import { CourseForecastAttitude } from './courseForecastAttitude';
import type { CourseBurn } from './coursePropagation';
import type { NavBody } from './guidance';
import type { MarsFlight } from './marsFlight';
import { prepareDrivePair } from './pairedDriveMixer';
import { DriveThermal } from './thermal';
import { driveImpulsePerKg } from './vehicles';

function copyThermal(f: MarsFlight) {
  const thermal = new DriveThermal(f.vehicle);
  thermal.reactor.temperature = f.thermal.reactor.temperature;
  thermal.nozzle.temperature = f.thermal.nozzle.temperature;
  return thermal;
}

/** Once both loops can sustain ignition, constant-g thrust only decreases
 * as fuel is spent. Reserve maximum steering flow through the entire turn. */
export function canDeliverBurn(f: MarsFlight, { acceleration, delay, duration }: CourseBurn) {
  const thrust = f.mass * acceleration;
  const fuel = thrust * duration / driveImpulsePerKg(f.vehicle) + (delay + duration) * f.attitude.maxFlow;
  if (f.driveLocked || !(delay >= 0 && duration > 0 && acceleration > 0
    && f.propellant >= fuel && acceleration <= f.sustainedGravity * f.vehicle.standardGravity)
    || !Number.isFinite(f.thermal.temperature)) return false;
  if (Math.min(f.thermal.nozzle.ceiling(0), f.thermal.reactor.ceiling(0)) >= thrust) return true;
  const thermal = copyThermal(f);
  thermal.step(0, delay);
  return Number.isFinite(thermal.temperature) && thermal.limit(thrust, 0) >= thrust;
}

/** A detached copy of the current command, never a run of the flight director. */
export function forecastDrive(f: MarsFlight, burn: CourseBurn | null) {
  const attitude = new CourseForecastAttitude(f, burn?.target);
  const thermal = copyThermal(f);
  const assist = !burn && f.driveAssist;
  const brakes = !burn && f.brakesSelected ? f.vehicle.brakes : undefined;
  const pair = assist && f.vehicle.brakes?.ratedMassKg
    ? prepareDrivePair(f.vehicle, f.properties.com, f.mass, !!brakes) : undefined;
  const ignition = burn?.delay ?? (brakes ? (1 - f.brakeDoors) * brakes.travelSeconds : 0);
  let cutoff = burn ? ignition + burn.duration : Infinity;
  const axial = brakes ? -brakes.axialFraction : 1;
  const requested = burn?.acceleration ?? f.requestedThrust / f.mass;
  const impulse = driveImpulsePerKg(f.vehicle);
  const dry = f.mass - f.propellant;
  let fuel = f.propellant;
  let doors = f.brakeDoors;
  const thrust = new Vector3();
  let until = 0;

  return (time: number, end: number, position: Vector3, velocity: Vector3, sources: NavBody[]) => {
    // An off-grid ignition can put the next flight substep across a sample.
    // Continue that impulse instead of retrying a hot engine at the sample.
    if (time < until) return { until, thrust };
    if (time >= cutoff) return { until: end, thrust: thrust.set(0, 0, 0) };
    // Missing the turn cancels a timed route. A thermal interruption only
    // limits delivered thrust, so keep cooling until the scheduled cutoff.
    if (!fuel || f.driveLocked || (burn && time >= ignition && !attitude.aligned)) {
      cutoff = time;
      return { until: end, thrust: thrust.set(0, 0, 0), interrupted: !!burn };
    }

    // As in MarsFlight.advance, no thrust through closed doors. Use the
    // full nozzle impulse for heat and fuel, and the net force for motion.
    const mass = dry + fuel;
    const opening = time < ignition;
    let primary = assist && !opening ? f.driveMixer(thermal.limit(requested * mass, 0), mass) : undefined;
    const interval = Math.min((opening ? ignition : cutoff) - time, burn ? Infinity : end - time,
      primary && !brakes && doors > 0 ? timeToOpen(f, doors) : Infinity,
      attitude.interval(position, velocity, sources, requested, !!primary));
    const force = opening ? 0 : thermal.limit(requested * mass, interval);
    const a = force / mass;
    const untilDry = a ? impulse * Math.log1p(fuel / dry) / a : Infinity;
    const dt = Math.min(interval, untilDry);
    const canSteer = fuel > dt * (attitude.maxFlow + mass * a / impulse);
    if (!canSteer) primary = undefined;
    else if (assist && thermal.limited) primary = f.driveMixer(force, mass);
    const step = assistedBurn(f, primary, force, mass, fuel, thermal, doors, dt, pair);
    thrust.copy(attitude.step(dt, canSteer, a * axial, mass, step.mixer));
    doors = advanceDoors(f, doors, dt, !!brakes || step.deploy || attitude.extraThrustN > 0);

    // Integrate simultaneous constant-g and steering flows over this step.
    const x = (force + attitude.extraThrustN) / mass * dt / impulse;
    const loss = -Math.expm1(-x);
    const jets = attitude.rcsFlow * dt;
    const total = mass * loss + jets * (x ? loss / x : 1);
    thermal.step(Math.max(0, total - jets) * impulse / dt, dt);
    fuel = dt >= untilDry ? 0 : Math.max(0, fuel - total);
    until = time + dt;
    const interrupted = !!burn && !opening && (force < requested * mass || dt < interval);
    return { until, thrust, interrupted };
  };
}

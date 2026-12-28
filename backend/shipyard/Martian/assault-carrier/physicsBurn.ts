import { massProperties } from '../../../../src/frontend/features/flight/massProperties';
import { DriveThermal } from '../../../../src/frontend/features/flight/thermal';
import {
  carrierStructure, driveImpulsePerKg, DROPSHIP_STATIONS, scirocco,
} from '../../../../src/frontend/features/flight/vehicles';

type Plan = {
  gravity: number;
  hours: number;
  fuelPercent: number;
  released: boolean[];
};

const impulse = driveImpulsePerKg(scirocco);
export const maxRcsFlow = 2 * scirocco.rcs.jetN / impulse;
// The guide compares each plan with a fully crewed, fully loaded departure.
export const departureMassKg = massProperties(scirocco.propellantKg, 0, 0, true, scirocco).mass;
export const departureThrustN = departureMassKg * scirocco.maxGravityG * scirocco.standardGravity;

/** A straight, fixed-attitude run from thermal equilibrium. No orbital or steering forces. */
export function calculateBurn({ gravity, hours, fuelPercent, released }: Plan) {
  if (![gravity, hours, fuelPercent].every(Number.isFinite)
    || gravity < 0 || hours < 0 || hours > 24 || fuelPercent < 0 || fuelPercent > 100
    || !Array.isArray(released) || released.length !== DROPSHIP_STATIONS.length
    || DROPSHIP_STATIONS.some((_, index) => typeof released[index] !== 'boolean')) {
    throw new RangeError('Check the burn settings and the three dropship berths.');
  }
  const ship = { ...scirocco, ...carrierStructure(released) };
  const thermal = new DriveThermal(ship);
  const initialFuel = ship.propellantKg * (fuelPercent / 100);
  const start = massProperties(initialFuel, 0, 0, true, ship);
  const dry = start.mass - initialFuel;
  // Full tanks at 8 g are already below both sustainable cooling and rated thrust.
  // As fuel drains the same acceleration takes less force.
  const acceleration = Math.min(gravity, ship.maxGravityG) * ship.standardGravity;
  if (acceleration * start.mass > thermal.sustainableN) {
    throw new RangeError('This burn exceeds the sustained rating.');
  }
  const endurance = acceleration ? impulse * Math.log1p(initialFuel / dry) / acceleration : Infinity;
  const seconds = 3600 * hours;
  const powered = acceleration ? Math.min(seconds, endurance) : 0;
  const dv = acceleration * powered;
  const fuel = seconds >= endurance ? 0 : Math.max(0, initialFuel + start.mass * Math.expm1(-dv / impulse));
  const end = massProperties(fuel, 0, 0, true, ship);
  const thrust = fuel ? acceleration * end.mass : 0;
  const flow = thrust / impulse;
  const load = thermal.instruments(thrust).generation / ship.reactorPowerW;

  // Feed the shared coolant solver mean force over the same five-second steps
  // as MarsFlight. Split the final interval at tank exhaustion, then coast.
  const trace = [];
  let peak = thermal.temperature;
  const sample = (t: number) => ({ t, nozzle: thermal.nozzle.temperature, reactor: thermal.reactor.temperature });
  trace.push(sample(0));
  const stride = Math.max(5, Math.ceil(seconds / 5 / 180) * 5);
  let t = 0, next = stride;
  while (t < seconds) {
    const dt = Math.min(5, (t < powered ? powered : seconds) - t);
    const mass = start.mass * Math.exp(-acceleration * t / impulse);
    const spent = t < powered ? -mass * Math.expm1(-acceleration * dt / impulse) : 0;
    thermal.step(spent * impulse / dt, dt);
    peak = Math.max(peak, thermal.temperature);
    t += dt;
    if (t >= next || t === powered || t === seconds) trace.push(sample(t));
    if (t >= next) next += stride;
  }
  const remainingHours = acceleration ? (endurance - powered) / 3600 : null;
  return { start, end, initialFuel, fuel, dv, thrust, flow, load, remainingHours, powered, peak, trace };
}

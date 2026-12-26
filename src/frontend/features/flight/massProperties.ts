import { Matrix3, Vector3 } from 'three';
import { arsia, type FlightVehicle } from './vehicles';
import { KITE } from './bayDynamics';

export function crewMassKg({ crew, marines = 0 }: FlightVehicle) {
  return (crew.complement + marines) * crew.kgPerPerson;
}
export const CREW_KG = crewMassKg(arsia);

/** Body frame (+z toward the bow). SI inertia is about the current centre of mass. */
export function massProperties(propellantKg: number, carriedKg = 0, carriedYM = 0, crewed = false, ship: FlightVehicle = arsia): {
  mass: number; com: Vector3; inertia: Matrix3;
} {
  if (!Number.isFinite(propellantKg) || propellantKg < 0 || propellantKg > ship.propellantKg) {
    throw new RangeError(ship.name + ' propellant load must be between zero and full capacity.');
  }
  if (carriedKg && !ship.hasHangar) throw new RangeError(ship.name + ' cannot carry Kite.');
  if (!Number.isFinite(carriedKg) || carriedKg < 0 || !Number.isFinite(carriedYM)) {
    throw new RangeError('Invalid carried mass or hangar position.');
  }
  const crewKg = crewed ? crewMassKg(ship) : 0;
  const mass = ship.dryMassKg + propellantKg + carriedKg + crewKg;
  const com = new Vector3();
  let [[xx, xy, xz], [, yy, yz], [, , zz]] = ship.dryInertiaKgM2;

  // Parallel-axis term m (|d|² I - d dᵀ). Accumulate about the stern origin.
  function shift(m: number, x: number, y: number, z: number) {
    xx += m * (y * y + z * z);
    yy += m * (x * x + z * z);
    zz += m * (x * x + y * y);
    xy -= m * x * y;
    xz -= m * x * z;
    yz -= m * y * z;
  }

  function addBody(m: number, x: number, y: number, z: number, radius = 0, height = 0) {
    com.x += m * x;
    com.y += m * y;
    com.z += m * z;
    shift(m, x, y, z);
    // Intrinsic moments for a uniform +z cylinder. Dry moments are already in the tensor.
    const across = m * (3 * radius ** 2 + height ** 2) / 12;
    xx += across;
    yy += across;
    zz += m * radius ** 2 / 2;
  }

  // Equal feed. Each propellant column settles against its aft face as in flight.vehicle.MassModel.
  const fill = propellantKg / ship.propellantKg;
  for (const { capacityKg, radiusM, lengthM, aftEndM } of ship.tanks) {
    const [x, y, z] = aftEndM;
    const height = fill * lengthM;
    addBody(fill * capacityKg, x, y, z + height / 2, radiusM, height);
  }
  const [x, y, z] = ship.dryComM;
  addBody(ship.dryMassKg, x, y, z);
  if (crewed) {
    const { berthsPerDeck, kgPerPerson } = ship.crew;
    const deckKg = (i: number) => Array.isArray(berthsPerDeck)
      ? berthsPerDeck[i] * kgPerPerson : crewKg / ship.quartersM.length;
    if (ship.quartersSizeM) {
      // Spread the personnel across the room one metre above its floor.
      for (let i = 0; i < ship.quartersM.length; i++) {
        addBody(deckKg(i), 0, 0, ship.quartersM[i] + 1);
      }
      const [width, depth] = ship.quartersSizeM;
      xx += crewKg * depth ** 2 / 12;
      yy += crewKg * width ** 2 / 12;
      zz += crewKg * (width ** 2 + depth ** 2) / 12;
    } else {
      // An annulus has the moments of a solid cylinder with R² = Router² + Rinner².
      const { innerM, outerM, plateM } = ship.quartersRing ?? { innerM: 6.8, outerM: 19.8, plateM: .16 };
      const radius = Math.hypot(innerM, outerM);
      for (let i = 0; i < ship.quartersM.length; i++) {
        addBody(deckKg(i), 0, 0, ship.quartersM[i] + plateM + .9, radius, 1.8);
      }
    }
  }
  // A clamped corvette shares the ship axes. Remove its contribution at
  // release, before the corvette starts turning under its own power.
  if (carriedKg) {
    addBody(carriedKg, 0, carriedYM, KITE.centreZ + KITE.comOffsetZM);
    const [ix, iy, iz] = KITE.specificInertiaM2;
    xx += carriedKg * ix;
    yy += carriedKg * iy;
    zz += carriedKg * iz;
  }

  com.divideScalar(mass);
  shift(-mass, com.x, com.y, com.z);
  return { mass, com, inertia: new Matrix3(xx, xy, xz, xy, yy, yz, xz, yz, zz) };
}

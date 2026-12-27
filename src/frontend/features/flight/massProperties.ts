import { Matrix3, Vector3 } from 'three';
import ship from '../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/flight.json';
import { KITE } from './bayDynamics';

export const CREW_KG = ship.crew.complement * ship.crew.kgPerPerson;
const quarters = ship.decks.filter(deck => deck.kind === 'cabins');

/** Body frame (+z toward the bow). SI inertia is about the current centre of mass. */
export function massProperties(waterKg: number, carriedKg = 0, carriedYM = 0, crewed = false): {
  mass: number; com: Vector3; inertia: Matrix3;
} {
  if (!Number.isFinite(waterKg) || waterKg < 0 || waterKg > ship.waterKg) {
    throw new RangeError('Arsia water load must be between zero and full capacity.');
  }
  if (!Number.isFinite(carriedKg) || carriedKg < 0 || !Number.isFinite(carriedYM)) {
    throw new RangeError('Invalid carried mass or hangar position.');
  }
  const mass = ship.dryMassKg + waterKg + carriedKg + (crewed ? CREW_KG : 0);
  const com = new Vector3();
  let [[xx, xy, xz], [, yy, yz], [, , zz]] = ship.dryInertiaKgM2;

  // Parallel-axis term m (|d|² I - d dᵀ). Accumulate about the nozzle plane origin.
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

  // Equal feed. Each water column settles against its aft face as in flight.vehicle.MassModel.
  const fill = waterKg / ship.waterKg;
  for (const { capacityKg, radiusM, lengthM, aftEndM } of ship.tanks) {
    const [x, y, z] = aftEndM;
    const height = fill * lengthM;
    addBody(fill * capacityKg, x, y, z + height / 2, radiusM, height);
  }
  const [x, y, z] = ship.dryComM;
  addBody(ship.dryMassKg, x, y, z);
  if (crewed) {
    // Uniform personnel load in the annulus between the two ring aisles.
    // Its inertia equals that of a solid cylinder with R² = Router² + Rinner².
    for (const deck of quarters) {
      addBody(CREW_KG / quarters.length, 0, 0, deck.floor_m + .16 + .9, Math.hypot(6.8, 19.8), 1.8);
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

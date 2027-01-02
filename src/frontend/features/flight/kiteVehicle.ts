import hull from '../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/flight.json';
import type { FlightVehicle } from './vehicles';

// Hyperion carries Kite fully provisioned. The berth model uses the hull
// midpoint as its origin, while independent flight measures from the feet.
const { corvette } = hull;
const mid = corvette.lengthM / 2;
const loadedZ = mid + corvette.comOffsetZM;
const quartersM = [4, 3].map(deck => mid + corvette.deckBaseM + deck * corvette.pitchM);
const berthsPerDeck = [2, 4]; // Two officer berths, then the four crew bunks.
const quartersSizeM: [number, number] = [10, 4];
const crew = { complement: berthsPerDeck.reduce((a, b) => a + b), kgPerPerson: hull.crew.kgPerPerson, berthsPerDeck };
const crewKg = crew.complement * crew.kgPerPerson;

// Estimated midship stores, four 50 m³ columns around the cabins. Use the
// fleet's 1,000 kg/m³ CO₂ loading and equal feed to the centreline engine.
const tankX = 2.75, tankY = 3.65, lengthM = 12;
const radiusM = Math.sqrt(50 / (Math.PI * lengthM));
const tanks = [-tankX, tankX].flatMap(x => [-tankY, tankY].map(y => ({
  capacityKg: 50_000, radiusM, lengthM, aftEndM: [x, y, mid - lengthM / 2],
})));
const propellantKg = tanks.reduce((sum, tank) => sum + tank.capacityKg, 0);

// Recover the dry centre and tensor by subtracting the laden tanks and
// personnel about the berth COM. The paired loads preserve both mirror planes.
const dryMassKg = corvette.massKg - propellantKg - crewKg;
const passengers = quartersM.map((floor, i) => ({ kg: berthsPerDeck[i] * crew.kgPerPerson, z: floor + 1 }));
const crewMoment = passengers.reduce((sum, { kg, z }) => sum + kg * (z - loadedZ), 0);
const dryZ = loadedZ - (propellantKg * (mid - loadedZ) + crewMoment) / dryMassKg;
const x2 = propellantKg * (tankX ** 2 + radiusM ** 2 / 4) + crewKg * quartersSizeM[0] ** 2 / 12;
const y2 = propellantKg * (tankY ** 2 + radiusM ** 2 / 4) + crewKg * quartersSizeM[1] ** 2 / 12;
const z2 = propellantKg * ((mid - loadedZ) ** 2 + lengthM ** 2 / 12)
  + passengers.reduce((sum, { kg, z }) => sum + kg * (z - loadedZ) ** 2, 0)
  + dryMassKg * (dryZ - loadedZ) ** 2;
const [xx, yy, zz] = corvette.specificInertiaM2.map(moment => moment * corvette.massKg);

export const kite: FlightVehicle = {
  id: 'kite', name: 'Kite', vehicleId: 'kite-corvette', tier: 'fiction', hasHangar: false,
  lengthM: corvette.lengthM, nozzles: [[0, 0]], nozzleRadiusM: 4.45, nozzleStationM: corvette.nozzleStationM,
  crew, quartersM, quartersSizeM,
  dryMassKg, dryComM: [0, 0, dryZ],
  dryInertiaKgM2: [[xx - y2 - z2, 0, 0], [0, yy - x2 - z2, 0], [0, 0, zz - x2 - y2]],
  tanks, propellantKg,
  propellantName: hull.propellantName, propellantEfficiency: hull.propellantEfficiency,
  exhaustMps: hull.exhaustMps, jetEfficiency: hull.jetEfficiency, standardGravity: hull.standardGravity,
  // Estimated plant for 10 g at departure. Steering banks use the hull's
  // port spacing and one quarter of the 250 kN bay departure budget each.
  thrustN: 250e6, maxGravityG: 10, reactorPowerW: 4.3e15, radiatorAreaM2: 240,
  rcs: { pitchArmM: 2 * 22.98, rollArmM: 2 * 6.5, jetN: 250_000 / 4 },
};

import hull from '../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/flight.json';
import carrier from '../../../../backend/shipyard/Martian/assault-carrier/layout.json' with { type: 'json' };
import battleship from '../../../../backend/shipyard/Martian/tharsis/layout.json';
export { kite } from './kiteVehicle';

export type FlightVehicle = Omit<typeof hull, 'hangar' | 'corvette' | 'decks' | 'rcs' | 'brakes' | 'crew'> & {
  brakes?: typeof hull.brakes;
  id: 'arsia' | 'pavonis' | 'ascraeus' | 'scirocco' | 'tharsis' | 'kite';
  name: string;
  hasHangar: boolean;
  nozzleRadiusM: number;
  nozzleStationM?: number; // Exit plane ahead of the stern, e.g. Kite's landing feet.
  crew: Omit<typeof hull.crew, 'berthsPerDeck'> & { berthsPerDeck: number | number[] };
  marines?: number;
  quartersM: number[];
  quartersSizeM?: [number, number]; // Width and depth for rectangular pressure decks.
  quartersRing?: { innerM: number; outerM: number; plateM: number };
  rcs: { pitchArmM: number; rollArmM: number; jetN: number };
};

/** Shared CO₂ budget for propulsion, braking and attitude jets (N·s/kg).
 * The fictional multiplier only changes consumables. Power and cooling use exhaustMps. */
export function driveImpulsePerKg(vehicle: FlightVehicle) {
  return vehicle.propellantEfficiency * vehicle.exhaustMps;
}

export const arsia: FlightVehicle = {
  ...hull, id: 'arsia', name: 'Hyperion', hasHangar: true, nozzleRadiusM: 18,
  quartersM: hull.decks.filter(deck => deck.kind === 'cabins').map(deck => deck.floor_m),
  rcs: { ...hull.rcs, rollArmM: 135, jetN: 10e6 },
};

// Provisional sister-ship estimate. At comparable density mass scales with
// volume, principal inertia with mass × length² and radiator area with length².
// The real model fixes the drive/tank axes. The shorter hull carries no cutter.
const lengthM = 455;
const scale = lengthM / arsia.lengthM;
const volume = scale ** 3;
const nozzles = [[39, 36], [-39, 36], [-39, -36], [39, -36]];
const tanks = arsia.tanks.map((tank, i) => ({
  capacityKg: tank.capacityKg * volume,
  lengthM: tank.lengthM * scale,
  radiusM: tank.radiusM * scale,
  aftEndM: [...nozzles[i], tank.aftEndM[2] * scale],
}));
const quartersM = Array.from({ length: 6 }, (_, i) => 256 + 3.5 * i);
// The earlier plant has 80% of Hyperion's thrust and power per tonne.
const rating = volume * .8;

export const pavonis: FlightVehicle = {
  id: 'pavonis', name: 'Pavonis', vehicleId: 'battlecruiser-precursor', tier: 'fiction',
  lengthM, nozzles, nozzleRadiusM: 16.8, tanks, quartersM, hasHangar: false,
  crew: { ...hull.crew, complement: quartersM.length * hull.crew.berthsPerDeck },
  dryMassKg: arsia.dryMassKg * volume,
  // Hold the original 455 m estimate fixed when Hyperion-only fittings change.
  dryComM: [0, 0, 177.26128114430986],
  dryInertiaKgM2: [
    [2246496651644.285, 0, 0],
    [0, 2244437759811.0713, 0],
    [0, 0, 238638665951.75198],
  ],
  propellantName: arsia.propellantName,
  propellantEfficiency: arsia.propellantEfficiency,
  propellantKg: tanks.reduce((sum, tank) => sum + tank.capacityKg, 0),
  thrustN: arsia.thrustN * rating,
  maxGravityG: 12,
  exhaustMps: arsia.exhaustMps,
  reactorPowerW: arsia.reactorPowerW * rating,
  jetEfficiency: arsia.jetEfficiency,
  radiatorAreaM2: arsia.radiatorAreaM2 * scale ** 2,
  standardGravity: arsia.standardGravity,
  rcs: {
    pitchArmM: 292.28, // Retain the original single forward ring estimate on both 455 m hulls.
    rollArmM: 2 * Math.hypot(...nozzles[0]),
    jetN: arsia.rcs.jetN * volume,
  },
};

// Provisional estimate for Acheron's armor, batteries and reinforcement.
// Distribute the extra dry mass like the hull, retaining its balance and
// scaling its inertia. The drive plant, tanks and steering jets are unchanged.
const heavyMassFactor = 1.2;
export const ascraeus: FlightVehicle = {
  ...pavonis,
  id: 'ascraeus', name: 'Acheron', vehicleId: 'battlecruiser-ascraeus',
  dryMassKg: pavonis.dryMassKg * heavyMassFactor,
  dryInertiaKgM2: pavonis.dryInertiaKgM2.map(row => row.map(moment => moment * heavyMassFactor)),
  maxGravityG: 10,
};

export const DROPSHIP_MASS_KG = 300_000;
export const DROPSHIP_STATIONS: readonly number[] = carrier.dropshipStations;
export const DROPSHIP_BERTH_Y_M = -29;
export const DROPSHIP_COM_Z_M = -22.2 - DROPSHIP_BERTH_Y_M; // From the docking seal toward the lander's bow.
export const DROPSHIP_SIZE_M = [17, 14, 8.5] as const; // In carrier axes.

// Each uniform box gives tonnes, centre (x,y,z), beam, height and length.
// The nominal dry manifest includes all three landers and twelve pods.
// Recompute the actual dry tensor only when a berth is vacated.
export function carrierStructure(released: readonly boolean[] = []) {
  const boxes = [
    ...carrier.nozzles.map(([x, y]) => [1_300, x, y, 22, 19, 19, 44]),
    [3_800, 0, 0, 30, 18, 18, 46], // reactor and thrust frame
    [3_600, 0, 0, carrier.tankAftM + carrier.tankLengthM / 2, 48, 38, 32], // armour and empty tankage
    [7_620, 0, 1, 124, 54, 46, 76], // pressure hull and dorsal equipment
    [3_400, 0, 0, 178, 46, 38, 32], // command section and bow
    ...[-1, 1].map(side => [500, side * 29, 20, 72, 10, 10, 20]), // shoulder batteries
    ...DROPSHIP_STATIONS.filter((_, i) => !released[i])
      .map(z => [DROPSHIP_MASS_KG / 1_000, 0, DROPSHIP_BERTH_Y_M, z, ...DROPSHIP_SIZE_M]),
    ...carrier.podStations.flatMap(z => [-1, 1].map(side => [40, side * 26, -3, z, 10, 6, 6])),
  ];
  const tonnes = boxes.reduce((sum, [mass]) => sum + mass, 0);
  const dryComM = [1, 2, 3].map(axis => boxes.reduce((sum, box) => sum + box[0] * box[axis], 0) / tonnes);
  // Port/starboard symmetry cancels xy and xz. Ventral loads contribute yz.
  let xx = 0, yy = 0, zz = 0, yz = 0;
  for (const [mass, x, y, z, width, height, length] of boxes) {
    const kg = mass * 1_000;
    const dx = x - dryComM[0], dy = y - dryComM[1], dz = z - dryComM[2];
    const sx = dx ** 2 + width ** 2 / 12;
    const sy = dy ** 2 + height ** 2 / 12;
    const sz = dz ** 2 + length ** 2 / 12;
    xx += kg * (sy + sz);
    yy += kg * (sx + sz);
    zz += kg * (sx + sy);
    yz -= kg * dy * dz;
  }
  return { dryMassKg: tonnes * 1_000, dryComM, dryInertiaKgM2: [[xx, 0, 0], [0, yy, yz], [0, yz, zz]] };
}

// Same chilled CO₂ loading as Hyperion (1,000 kg/m³ including headspace).
const carrierTanks = carrier.tankAxes.map(([x, y]) => ({
  capacityKg: 1_000 * Math.PI * carrier.tankRadiusM ** 2 * carrier.tankLengthM,
  radiusM: carrier.tankRadiusM, lengthM: carrier.tankLengthM, aftEndM: [x, y, carrier.tankAftM],
}));

export const scirocco: FlightVehicle = {
  id: 'scirocco', name: 'Scirocco', vehicleId: 'assault-carrier', tier: 'fiction',
  lengthM: carrier.lengthM, nozzles: carrier.nozzles, nozzleRadiusM: carrier.nozzleRadiusM,
  hasHangar: false, // No Hyperion-style rear bay or Kite launch mechanism.
  crew: {
    complement: carrier.crewDecks.length * carrier.berthsPerDeck,
    berthsPerDeck: carrier.berthsPerDeck, kgPerPerson: hull.crew.kgPerPerson,
  },
  marines: carrier.troopDecks.length * carrier.berthsPerDeck,
  quartersM: [...carrier.crewDecks, ...carrier.troopDecks],
  quartersSizeM: [40, 29],
  ...carrierStructure(),
  tanks: carrierTanks,
  propellantKg: carrierTanks.reduce((sum, tank) => sum + tank.capacityKg, 0),
  propellantName: hull.propellantName, propellantEfficiency: hull.propellantEfficiency,
  exhaustMps: hull.exhaustMps, jetEfficiency: hull.jetEfficiency, standardGravity: hull.standardGravity,
  // Four estimated 800 MN drives cover 8 g at departure. Allow half of the
  // five exposed 8 × 32 m flats per nacelle for heat rejection.
  thrustN: 3.2e9, maxGravityG: 8, reactorPowerW: 55e15, radiatorAreaM2: 4 * 5 * 8 * 32 / 2,
  rcs: { pitchArmM: 166 - 16, rollArmM: 2 * 30.5, jetN: 1e6 },
};

// Keep the prototype's exhaust and 3 g sprint rating. The thirty tank volumes
// now carry the fleet's chilled CO₂ with the same fictional impulse multiplier.
const { berthsPerDeck, ...tharsisHull } = battleship;
const tharsisThrustN = 300e6 * 3 * hull.standardGravity;
const tharsisExhaustMps = 3e6;
export const tharsis: FlightVehicle = {
  ...tharsisHull,
  id: 'tharsis', name: 'Tharsis', vehicleId: 'tharsis-battleship', tier: 'fiction',
  hasHangar: false, // Six radial berths, no rear launch mechanism.
  crew: { berthsPerDeck, complement: tharsisHull.quartersM.length * berthsPerDeck, kgPerPerson: hull.crew.kgPerPerson },
  quartersRing: { innerM: 2.5, outerM: 20, plateM: .02 },
  propellantKg: tharsisHull.tanks.reduce((sum, tank) => sum + tank.capacityKg, 0),
  propellantName: hull.propellantName, propellantEfficiency: hull.propellantEfficiency,
  standardGravity: hull.standardGravity, jetEfficiency: hull.jetEfficiency,
  thrustN: tharsisThrustN, exhaustMps: tharsisExhaustMps, maxGravityG: 3,
  // Allow 2% plant headroom above the ideal sprint requirement.
  reactorPowerW: 1.02 * tharsisThrustN * tharsisExhaustMps / (2 * hull.jetEfficiency),
  rcs: { pitchArmM: 430 - 90, rollArmM: 2 * 35, jetN: 20e6 },
};

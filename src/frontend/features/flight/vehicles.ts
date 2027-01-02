import hull from '../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/flight.json';
import carrier from '../../../../backend/shipyard/Martian/assault-carrier/layout.json' with { type: 'json' };
import { aftJet, foreJet } from '../../../../backend/shipyard/Martian/assault-carrier/jetLayout.mjs';
import { hullScale } from '../../../../backend/shipyard/Martian/assault-carrier/scale.mjs';
import { angle, flankPoint, flankTilt, podT, railgunSeat } from '../../../../backend/shipyard/Martian/assault-carrier/section.mjs';
export { kite } from './kiteVehicle';

export type FlightVehicle = Omit<typeof hull, 'hangar' | 'corvette' | 'decks' | 'rcs' | 'brakes' | 'crew'> & {
  brakes?: typeof hull.brakes;
  id: 'arsia' | 'pavonis' | 'ascraeus' | 'scirocco' | 'kite';
  name: string;
  hasHangar: boolean;
  nozzleRadiusM: number;
  nozzleStationM?: number; // Exit plane ahead of the stern, e.g. Kite's landing feet.
  crew: Omit<typeof hull.crew, 'berthsPerDeck'> & { berthsPerDeck: number | number[] };
  marines?: number; // Includes Force Recon, when embarked.
  forceRecon?: number;
  quartersM: number[];
  quartersSizeM?: [number, number]; // Width and depth for rectangular pressure decks.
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
// scaling its inertia. Four tanks follow the lowered corner nacelles.
const heavyMassFactor = 1.2;
const acheronCorners = [[41, 32], [-41, 32], [-41, -32], [41, -32]];
const acheronOuter = [[66, 0], [-66, 0]];
const acheronNozzles = [...acheronCorners, ...acheronOuter];
// Six identical drives. Each adds the thrust, reactor power and nacelle
// radiators of one Pavonis drive.
const driveRatio = acheronNozzles.length / pavonis.nozzles.length;
// The outer pair also add their own mass: Hyperion's engine and nacelle solids
// (arsia.py, per drive) at this hull's scale. Centre ahead of the nozzle plane,
// squared radii of gyration across and about the thrust axis.
const outerDrive = {
  massKg: 20_524_437 * volume,
  zM: 78.738 * scale,
  acrossM2: 3_213.19 * scale ** 2,
  axialM2: 648.49 * scale ** 2,
};

function acheronStructure() {
  const hullKg = pavonis.dryMassKg * heavyMassFactor;
  const drivesKg = acheronOuter.length * outerDrive.massKg;
  const dryMassKg = hullKg + drivesKg;
  const [comX, comY, hullZ] = pavonis.dryComM;
  const comZ = (hullKg * hullZ + drivesKg * outerDrive.zM) / dryMassKg;
  // The mirrored pair adds no products of inertia.
  const along = hullKg * (hullZ - comZ) ** 2 + drivesKg * (outerDrive.zM - comZ) ** 2;
  const spanM2 = acheronOuter[0][0] ** 2;
  const added = [
    along + drivesKg * outerDrive.acrossM2,
    along + drivesKg * (outerDrive.acrossM2 + spanM2),
    drivesKg * (outerDrive.axialM2 + spanM2),
  ];
  return {
    dryMassKg,
    dryComM: [comX, comY, comZ],
    dryInertiaKgM2: pavonis.dryInertiaKgM2.map((row, i) =>
      row.map((moment, j) => moment * heavyMassFactor + (i === j ? added[i] : 0))),
  };
}

export const ascraeus: FlightVehicle = {
  ...pavonis,
  id: 'ascraeus', name: 'Acheron', vehicleId: 'battlecruiser-ascraeus',
  nozzles: acheronNozzles,
  tanks: tanks.map((tank, i) => ({ ...tank, aftEndM: [...acheronCorners[i], tank.aftEndM[2]] })),
  ...acheronStructure(),
  thrustN: pavonis.thrustN * driveRatio,
  reactorPowerW: pavonis.reactorPowerW * driveRatio,
  radiatorAreaM2: pavonis.radiatorAreaM2 * driveRatio,
  maxGravityG: 13, // Crew and structure. Six drives could reach about 14.8 g with full tanks.
};

// Fixed all-up estimate. Test launches leave the ship's complement aboard.
export const DROPSHIP_MASS_KG = 300_000;
export const DROPSHIP_STATIONS: readonly number[] = carrier.dropshipStations.map(z => z * hullScale);
// The seal scales with the carrier. Each boat extends along −Y at its own size.
// The retracted skids and the forward PDC are asymmetric about the docking
// axis. Use the full height for inertia, but the taller reach for clearance.
export const DROPSHIP_Y_M = [-3.78, 5.05] as const; // In boat axes.
export const DROPSHIP_SIZE_M = [carrier.dropshipWidthM, carrier.dropshipLengthM, DROPSHIP_Y_M[1] - DROPSHIP_Y_M[0]] as const;
export const DROPSHIP_RADIUS_M = Math.hypot(carrier.dropshipWidthM / 2, carrier.dropshipLengthM / 2, DROPSHIP_Y_M[1]);
export const DROPSHIP_COM_Z_M = carrier.dropshipLengthM / 2;
export const DROPSHIP_BERTH_Y_M = -22.2 * hullScale - DROPSHIP_COM_Z_M;

// Each reference box gives relative mass, centre (x,y,z), dimensions and optional
// roll in the exterior drawing. Reserve the three boats' fixed masses first, then
// distribute the remaining dry mass across the permanent fittings in proportion.
export function carrierStructure(released: readonly boolean[] = []) {
  const podDepth = 10; // Inward from the flush hatch along the flank normal.
  const structure = [
    ...carrier.nozzles.map(([x, y]) => [1_300, x, y, 22, 19, 19, 44]),
    [3_800, 0, 0, 30, 18, 18, 46], // reactor and thrust frame
    [3_600, 0, 0, carrier.tankAftM + carrier.tankLengthM / 2, 48, 38, 32], // armour and empty tankage
    [7_620, 0, 1, 124, 54, 46, 76], // pressure hull and dorsal equipment
    [3_400, 0, 0, 178, 46, 38, 32], // forward avionics, magazines and bow
    // Allow for the housing above the race and the forward rails.
    ...[-1, 1].map(side => [
      500, ...flankPoint(side, railgunSeat.t, railgunSeat.depth + 5.1), railgunSeat.z + 3, 10, 10, 20, flankTilt(side),
    ]),
    ...carrier.podStations.flatMap(z => [-1, 1].map(side => [
      40, ...flankPoint(side, podT, -podDepth / 2), z, podDepth, 6, 6, side * angle,
    ])),
  ];
  const structureKg = carrier.dryMassT * 1_000 - DROPSHIP_STATIONS.length * DROPSHIP_MASS_KG;
  const kgPerUnit = structureKg / structure.reduce((sum, [mass]) => sum + mass, 0);
  const boxes = structure.map(([mass, x, y, z, w, h, l, roll = 0]) => [
    mass * kgPerUnit, x * hullScale, y * hullScale, z * hullScale,
    w * hullScale, h * hullScale, l * hullScale, roll,
  ]);
  const occupied = DROPSHIP_STATIONS.filter((_, i) => !released[i]);
  for (const z of occupied) boxes.push([DROPSHIP_MASS_KG, 0, DROPSHIP_BERTH_Y_M, z, ...DROPSHIP_SIZE_M]);
  const dryMassKg = structureKg + occupied.length * DROPSHIP_MASS_KG;
  const dryComM = [1, 2, 3].map(axis => boxes.reduce((sum, box) => sum + box[0] * box[axis], 0) / dryMassKg);
  // Port/starboard symmetry cancels xy and xz, including mirrored batteries and pods.
  let xx = 0, yy = 0, zz = 0, yz = 0;
  for (const [kg, x, y, z, width, height, length, roll = 0] of boxes) {
    const dx = x - dryComM[0], dy = y - dryComM[1], dz = z - dryComM[2];
    const sin2 = Math.sin(roll) ** 2, cos2 = 1 - sin2;
    const sx = dx ** 2 + (width ** 2 * cos2 + height ** 2 * sin2) / 12;
    const sy = dy ** 2 + (width ** 2 * sin2 + height ** 2 * cos2) / 12;
    const sz = dz ** 2 + length ** 2 / 12;
    xx += kg * (sy + sz);
    yy += kg * (sx + sz);
    zz += kg * (sx + sy);
    yz -= kg * dy * dz;
  }
  return { dryMassKg, dryComM, dryInertiaKgM2: [[xx, 0, 0], [0, yy, yz], [0, yz, zz]] };
}

// Same chilled CO₂ loading as Hyperion (1,000 kg/m³ including headspace).
const tankRadiusM = carrier.tankRadiusM * hullScale;
const tankLengthM = carrier.tankLengthM * hullScale;
const carrierTanks = carrier.tankAxes.map(([x, y]) => ({
  capacityKg: 1_000 * Math.PI * tankRadiusM ** 2 * tankLengthM,
  radiusM: tankRadiusM, lengthM: tankLengthM,
  aftEndM: [x * hullScale, y * hullScale, carrier.tankAftM * hullScale],
}));

// Flight uses the same bow-to-stern order as the lift. Only occupied
// berths contribute to mass. The Marine total includes Force Recon on D13.
const watchCrew = carrier.crew - carrier.crewDecks.length * carrier.berthsPerDeck;
const watchCount = carrier.watchDecks.length;
const bowToStern = (stations: number[]) => [...stations].sort((a, b) => b - a);
const carrierQuarters = [
  ...bowToStern(carrier.crewDecks).map(z => ({ z, people: carrier.berthsPerDeck })),
  ...bowToStern(carrier.troopDecks).map((z, i) => ({
    z, people: Math.min(carrier.berthsPerDeck, Math.max(0, carrier.marines - i * carrier.berthsPerDeck)),
  })),
  ...bowToStern(carrier.watchDecks).map((z, i) => ({
    z, people: Math.floor(watchCrew / watchCount) + Number(i < watchCrew % watchCount),
  })),
];

export const scirocco: FlightVehicle = {
  id: 'scirocco', name: 'Scirocco', vehicleId: 'assault-carrier', tier: 'fiction',
  lengthM: carrier.lengthM, nozzles: carrier.nozzles.map(axis => axis.map(v => v * hullScale)),
  nozzleRadiusM: carrier.nozzleRadiusM * hullScale,
  hasHangar: false, // No Hyperion-style rear bay or Kite launch mechanism.
  crew: {
    complement: carrier.crew, berthsPerDeck: carrierQuarters.map(deck => deck.people), kgPerPerson: hull.crew.kgPerPerson,
  },
  marines: carrier.marines, forceRecon: carrier.forceRecon,
  quartersM: carrierQuarters.map(deck => deck.z + carrier.deckOffsetM),
  quartersSizeM: [40, 29],
  ...carrierStructure(),
  tanks: carrierTanks,
  propellantKg: carrierTanks.reduce((sum, tank) => sum + tank.capacityKg, 0),
  propellantName: hull.propellantName, propellantEfficiency: hull.propellantEfficiency,
  exhaustMps: hull.exhaustMps, jetEfficiency: hull.jetEfficiency, standardGravity: hull.standardGravity,
  // Four estimated 2.4 GN drives cover 8 g at departure. Allow half of the
  // five exposed flats per nacelle for heat rejection.
  thrustN: 9.6e9, maxGravityG: 8, reactorPowerW: 165e15, radiatorAreaM2: 4 * 5 * 8 * 32 * hullScale ** 2 / 2,
  rcs: {
    pitchArmM: (foreJet.stations[1] - aftJet.station) * hullScale,
    rollArmM: 2 * Math.hypot(...carrier.nozzles[0]) * hullScale,
    jetN: 1e6,
  },
};

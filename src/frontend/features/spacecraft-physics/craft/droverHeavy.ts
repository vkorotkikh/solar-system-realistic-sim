import { HullBuilder, type Hull, type ReadonlyVec3, type Vec3 } from '../hull/hull';
import { WALL_METALS, type Sourced } from '../hull/materials';
import { annulus, dome, tube } from '../hull/primitives';
import type { Shield } from '../hull/shields';

/**
 * Drover Heavy as the impact physics sees it: plain cylinders, domes and
 * discs at the stations of its design, no 3D model needed.
 *
 * Body frame: metres, +Z forward from the engines' nozzle plane, +Y toward
 * the living ship and the crew lander, as in backend/shipyard/drover.py.
 * Stations and layers are the design's own: the tanks, crew hulls, haven and
 * nodes from drover.py on main, the forward ends and the lander sleeves from
 * docs/drover-heavy/{carrier,protection}.md in PR 166. A test pins them.
 *
 * Not assessed: the engines, the tank end domes behind their skirts, the
 * tubes between the hulls, the service section, the arrays and the landers'
 * own walls.
 */
const DESIGN = 'backend/shipyard/drover.py';
const REVISION_1 = 'docs/drover-heavy, revision 1 (PR 166)';

/** Stations along Z and radii, m. */
export const HEAVY_LAYOUT = {
  hullRadiusM: 4.5,
  tankCount: 6,
  /** Start of the first tank's aft dome, and from one tank to the next. */
  firstTankZ: 11.01,
  tankPitchM: 31.9636,
  tankDomeM: 3.182,
  tankBarrelM: 25.1996,
  tankCapacityM3: 1870,
  tankBumperRadiusM: 4.601,
  /** The crew hulls: aft skirt, where the old steel barrel ends, the storage head and the forward shoulder. */
  crewAftZ: 246.8277,
  steelEndZ: 285.2577,
  headZ: 293.4177,
  shoulderZ: 297.1977,
  crewAxisY: 6,
  frontSkinRadiusM: 4.622,
  berthBoreM: 0.79,
  haven: { z: 242.2597, halfLengthM: 12, shelterHalfM: 5, bumperRadiusM: 2.72 },
  nodes: { x: 3.1271, aftZ: 266.6777, forwardZ: 279.5777, bumperRadiusM: 2.116 },
  /** The sleeves that stay on the carrier round each docked lander. */
  matingZ: 297.4177,
  sleeve: { radiusM: 5.62, crewM: 9.56, freightM: 5.9 }
} as const;

/** The design's shield cloth: 300 kg/m³ (assumed there), so 0.03 g/cm² for each millimetre. */
const CLOTH_GCM2_PER_MM = 0.03;
const fromDesign = (source: string): Sourced => ({ evidence: 'assumed', source: `${source}; layers chosen for the design, none tested` });

export const HEAVY_SHIELDS = {
  tank: {
    kind: 'whipple', id: 'heavy-tank', name: 'Hydrogen tank, 1 mm over 3.15 mm',
    bumper: { metal: 'Al 6061-T6', thicknessCm: 0.1 }, rearWall: { metal: 'Al-Li 2195', thicknessCm: 0.315 }, standoffCm: 10.4,
    ...fromDesign(DESIGN), note: 'The insulation in the gap is not counted. A holed tank under pressure may tear open; that is not modelled.'
  },
  steelHull: {
    kind: 'single-wall', id: 'heavy-steel-hull', name: 'Crew hull, bare 3.97 mm steel',
    wall: { metal: 'Stainless 301', thicknessCm: 0.397 },
    ...fromDesign(DESIGN), note: 'The single-wall equation was fitted to aluminium; steel is an extrapolation with recalled properties.'
  },
  frontSide: {
    kind: 'stuffed-whipple', id: 'heavy-front-side', name: 'Forward sides, 2 mm and cloth over 5 mm',
    bumper: { metal: 'Al 6061-T6', thicknessCm: 0.2 }, stuffingGcm2: 8 * CLOTH_GCM2_PER_MM,
    rearWall: { metal: 'Al-Li 2195', thicknessCm: 0.5 }, standoffCm: 12.7, ...fromDesign(REVISION_1)
  },
  frontFace: {
    kind: 'stuffed-whipple', id: 'heavy-front-face', name: 'Forward face, 2 mm and cloth over 4 mm',
    bumper: { metal: 'Al 6061-T6', thicknessCm: 0.2 }, stuffingGcm2: 8 * CLOTH_GCM2_PER_MM,
    rearWall: { metal: 'Al 6061-T6', thicknessCm: 0.4 }, standoffCm: 15.8,
    ...fromDesign(REVISION_1), note: 'Its 14 mm of polyethylene is not counted, nor is the pressure head behind it.'
  },
  haven: {
    kind: 'stuffed-whipple', id: 'heavy-haven', name: 'Safe haven ends, 2 mm and cloth over 4 mm',
    bumper: { metal: 'Al 6061-T6', thicknessCm: 0.2 }, stuffingGcm2: 10 * CLOTH_GCM2_PER_MM,
    rearWall: { metal: 'Al 2219-T87', thicknessCm: 0.4 }, standoffCm: 11.6, ...fromDesign(DESIGN)
  },
  shelter: {
    kind: 'single-wall', id: 'heavy-shelter', name: 'Storm shelter, behind 200 mm of water',
    wall: { metal: 'Al 2219-T87', thicknessCm: 20 / WALL_METALS['Al 2219-T87'].densityGcm3 + 0.6 },
    ...fromDesign(DESIGN), note: 'Water is counted as aluminium of the same mass, an assumption; its bumper and cloth are not counted.'
  },
  sleeve: {
    kind: 'stuffed-whipple', id: 'heavy-sleeve', name: 'Lander sleeve, 2 mm and cloth over 3 mm',
    bumper: { metal: 'Al 6061-T6', thicknessCm: 0.2 }, stuffingGcm2: 8 * CLOTH_GCM2_PER_MM,
    rearWall: { metal: 'Al 6061-T6', thicknessCm: 0.3 }, standoffCm: 11.0,
    ...fromDesign(REVISION_1), note: 'A strike that beats the sleeve reaches the lander; the lander\'s own wall is not counted.'
  }
} as const satisfies Record<string, Shield>;

const along = (y: number, z: number, x = 0): Vec3 => [x, y, z];
const FORWARD: ReadonlyVec3 = [0, 0, 1];
const AFT: ReadonlyVec3 = [0, 0, -1];

/** Which way a wall faces, in the ship's own words. */
function side(normal: ReadonlyVec3): string {
  if (Math.abs(normal[2]) > 0.7) return normal[2] > 0 ? 'forward' : 'aft';
  if (Math.abs(normal[1]) >= Math.abs(normal[0])) return normal[1] > 0 ? '+y' : '-y';
  return normal[0] > 0 ? '+x' : '-x';
}

export interface HeavyOptions {
  /** Which landers are on their berths behind closed doors. Default both. */
  landers?: ReadonlyArray<'crew' | 'freight'>;
  /** Depth of the wall pieces shadowing is decided for, m. Default 2.5. */
  maxEdgeM?: number;
}

export function droverHeavyHull(options: HeavyOptions = {}): Hull {
  const landers = options.landers ?? ['crew', 'freight'];
  const L = HEAVY_LAYOUT;
  const ship = new HullBuilder('drover-heavy', 'Drover Heavy', '+Z forward from the nozzle plane, +Y to the living ship', options.maxEdgeM ?? 2.5);
  const zones = new Set<string>();
  const wall = (triangles: readonly number[], compartmentId: string, name: string, shield: Shield): void => {
    ship.shield(shield).wall(triangles, (normal) => {
      const id = `${compartmentId}/${shield.id}/${side(normal)}`;
      if (!zones.has(id)) {
        zones.add(id);
        ship.zone({ id, name: `${name}, ${side(normal)} side`, compartmentId, shieldId: shield.id });
      }
      return id;
    });
  };

  // Hydrogen tanks. The skirts between barrels and the domes inside them only cast shadows.
  for (let k = 0; k < L.tankCount; k += 1) {
    const aft = L.firstTankZ + k * L.tankPitchM + L.tankDomeM;
    const id = `tank-${k + 1}`;
    ship.compartment({
      id, name: `Hydrogen tank ${k + 1}`, kind: 'tank', volumeM3: L.tankCapacityM3, volume: { evidence: 'derived', source: DESIGN }
    });
    wall(tube(along(0, aft), along(0, aft + L.tankBarrelM), L.tankBumperRadiusM), id, `Tank ${k + 1}`, HEAVY_SHIELDS.tank);
    ship.blocker(tube(along(0, aft - L.tankDomeM), along(0, aft), L.hullRadiusM));
    ship.blocker(tube(along(0, aft + L.tankBarrelM), along(0, aft + L.tankBarrelM + L.tankDomeM + 0.4), L.hullRadiusM));
  }

  // The two crew hulls: bare steel, then the shielded forward ends.
  for (const [id, name, y] of [['living', 'Living ship', L.crewAxisY], ['working', 'Working ship', -L.crewAxisY]] as const) {
    ship.compartment({
      id, name, kind: 'cabin', volumeM3: Math.PI * L.hullRadiusM ** 2 * (L.headZ - L.crewAftZ),
      volume: { evidence: 'derived', source: 'the whole barrel to the storage head, decks and stores not taken out' }
    });
    wall(tube(along(y, L.crewAftZ), along(y, L.steelEndZ), L.hullRadiusM), id, name, HEAVY_SHIELDS.steelHull);
    wall(dome(along(y, L.crewAftZ), AFT, L.hullRadiusM, 0.3), id, name, HEAVY_SHIELDS.steelHull);
    wall(tube(along(y, L.steelEndZ), along(y, L.shoulderZ), L.frontSkinRadiusM), id, name, HEAVY_SHIELDS.frontSide);
    wall(annulus(along(y, L.shoulderZ), FORWARD, L.frontSkinRadiusM), id, name, HEAVY_SHIELDS.frontFace);
  }

  // The safe haven, a drum across the ship.
  const haven = L.haven;
  ship.compartment({
    id: 'haven', name: 'Safe haven', kind: 'cabin', volumeM3: Math.PI * 2.4 ** 2 * 2 * haven.halfLengthM,
    volume: { evidence: 'derived', source: 'the whole drum inside its shell, water and stores not taken out' }
  });
  for (const hand of [1, -1]) {
    wall(
      tube(along(hand * haven.shelterHalfM, haven.z), along(hand * haven.halfLengthM, haven.z), haven.bumperRadiusM),
      'haven', 'Safe haven end', HEAVY_SHIELDS.haven
    );
    wall(annulus(along(hand * haven.halfLengthM, haven.z), [0, hand, 0], haven.bumperRadiusM), 'haven', 'Safe haven end', HEAVY_SHIELDS.haven);
  }
  wall(tube(along(-haven.shelterHalfM, haven.z), along(haven.shelterHalfM, haven.z), haven.bumperRadiusM), 'haven', 'Storm shelter', HEAVY_SHIELDS.shelter);

  // The docking nodes either side, in the gap between the crew hulls.
  for (const [id, name, x] of [['node-a', 'Docking node +x', L.nodes.x], ['node-b', 'Docking node -x', -L.nodes.x]] as const) {
    ship.compartment({
      id, name, kind: 'cabin', volumeM3: Math.PI * 2 ** 2 * (L.nodes.forwardZ - L.nodes.aftZ),
      volume: { evidence: 'derived', source: 'the barrel inside its shell' }
    });
    wall(tube(along(0, L.nodes.aftZ, x), along(0, L.nodes.forwardZ, x), L.nodes.bumperRadiusM), id, name, HEAVY_SHIELDS.haven);
    wall(dome(along(0, L.nodes.forwardZ, x), FORWARD, L.nodes.bumperRadiusM, 0.6), id, name, HEAVY_SHIELDS.haven);
    wall(dome(along(0, L.nodes.aftZ, x), AFT, L.nodes.bumperRadiusM, 0.6), id, name, HEAVY_SHIELDS.haven);
  }

  // Each lander inside the sleeve that stays on the carrier, doors shut.
  for (const [lander, y, lengthM] of [['crew', L.crewAxisY, L.sleeve.crewM], ['freight', -L.crewAxisY, L.sleeve.freightM]] as const) {
    if (!landers.includes(lander)) continue;
    const id = `${lander}-lander`;
    const name = lander === 'crew' ? 'Crew lander' : 'Freight lander';
    ship.compartment({
      id, name, kind: 'equipment', volumeM3: Math.PI * 5.5 ** 2 * lengthM,
      volume: { evidence: 'derived', source: 'the space inside the sleeve' }
    });
    wall(tube(along(y, L.matingZ), along(y, L.matingZ + lengthM), L.sleeve.radiusM), id, `${name} sleeve`, HEAVY_SHIELDS.sleeve);
    wall(annulus(along(y, L.matingZ + lengthM), FORWARD, L.sleeve.radiusM), id, `${name} doors`, HEAVY_SHIELDS.sleeve);
    ship.blocker(annulus(along(y, L.matingZ), AFT, L.sleeve.radiusM, L.frontSkinRadiusM));
  }
  return ship.build();
}


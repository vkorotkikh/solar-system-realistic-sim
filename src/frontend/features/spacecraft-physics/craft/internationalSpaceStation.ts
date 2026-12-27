import { internationalSpaceStation } from '../../satellites/models/stations/iss';
import type { SpacecraftModel } from '../../satellites/models/spacecraftModel';
import { dot, type Hull } from '../hull/hull';
import type { Sourced } from '../hull/materials';
import { LIGHT_STUFFED, SHIELDS, ZARYA_HONEYCOMB, type Shield } from '../hull/shields';
import type { LowEarthOrbitThreat } from '../impact/threat';
import { hullFromModel, type Facing, type ModuleRule } from './modelHull';

/**
 * The International Space Station as the impact physics sees it: the walls
 * of its 3D model, one compartment to a pressurised module.
 *
 * What is published: the layups of the NASA, Japanese and European stuffed
 * shields, that heavier shields are on the front and sides and lighter ones
 * aft and Earth-facing, that Kibo's stuffed shield covers 150 degrees of its
 * front, and a few Russian zones. What is not: which shield is on which side
 * of each US module, the space-facing side, and nearly all of the Russian
 * segment and the visiting craft. Those are filled with the nearest published
 * shield, and the shield's own `note` says so.
 */
const GUIDE = 'NASA Reference Guide to the International Space Station, November 2010';
const guide = (m3: number): { m3: number } & Sourced => ({ m3, evidence: 'sourced', source: GUIDE });

const frontAndSides = (stuffed: Shield, plain: Shield) => (facing: Facing): Shield => (
  facing === 'forward' || facing === 'starboard' || facing === 'port' ? stuffed : plain
);
const everywhere = (shield: Shield) => (): Shield => shield;

const american = frontAndSides(SHIELDS['iss-nasa-stuffed'], SHIELDS['iss-us-whipple']);
const european = frontAndSides(SHIELDS['iss-esa-stuffed'], SHIELDS['iss-us-whipple']);
/** Kibo's stuffed shield covers 150 degrees of the front: up to 75 degrees either side of the flight direction. */
const KIBO_HALF_ARC_COS = Math.cos((75 * Math.PI) / 180);
const japanese: ModuleRule['shieldOf'] = (_facing, normal) => (
  dot(normal, [1, 0, 0]) >= KIBO_HALF_ARC_COS ? SHIELDS['iss-jaxa-stuffed'] : SHIELDS['iss-jaxa-whipple']
);
const screen = everywhere(SHIELDS['russian-screen']);
const honeycomb = everywhere(ZARYA_HONEYCOMB);
const compartment = everywhere(SHIELDS['russian-compartment']);
const visiting = everywhere(SHIELDS['light-whipple']);

/** In order: the first rule whose pattern fits a part takes it. */
export const ISS_MODULES: readonly ModuleRule[] = [
  { id: 'unity', name: 'Unity', walls: /^Unity/, shieldOf: american },
  { id: 'destiny', name: 'Destiny', walls: /^Destiny/, shieldOf: american },
  { id: 'harmony', name: 'Harmony', walls: /^Harmony/, shieldOf: american },
  { id: 'tranquility', name: 'Tranquility', walls: /^Tranquility/, shieldOf: american },
  { id: 'quest', name: 'Quest', walls: /^Quest/, shieldOf: american },
  { id: 'cupola', name: 'Cupola', walls: /^Cupola/, shieldOf: everywhere(SHIELDS['iss-us-whipple']) },
  { id: 'bishop', name: 'Bishop airlock', walls: /^Bishop/, shieldOf: everywhere(SHIELDS['iss-us-whipple']) },
  { id: 'adapters', name: 'Docking adapters', walls: /^(PMA|docking adapter)/, shieldOf: everywhere(SHIELDS['iss-us-whipple']) },
  { id: 'columbus', name: 'Columbus', walls: /^Columbus/, shieldOf: european },
  { id: 'kibo-logistics', name: 'Kibo logistics module', walls: /^Kibo logistics/, shieldOf: japanese },
  { id: 'kibo', name: 'Kibo laboratory', walls: /^Kibo (laboratory|airlock)/, shieldOf: japanese },
  { id: 'leonardo', name: 'Leonardo', walls: /^Leonardo/, shieldOf: everywhere(LIGHT_STUFFED), volume: guide(76.7) },
  // A fabric module; its layup is not published, so it is given Leonardo's rating.
  { id: 'beam', name: 'BEAM', walls: /^BEAM/, shieldOf: everywhere(LIGHT_STUFFED) },
  { id: 'zarya', name: 'Zarya', walls: /^Zarya/, shieldOf: honeycomb, volume: guide(71.5) },
  { id: 'zvezda', name: 'Zvezda', walls: /^Zvezda/, shieldOf: screen },
  // Built from Zarya's back-up hull.
  { id: 'nauka', name: 'Nauka', walls: /^Nauka/, shieldOf: honeycomb },
  // Neither layup is published. NASA's 2025 figures give both a lower risk than Zarya, so they get its shield, not Poisk's.
  { id: 'prichal', name: 'Prichal', walls: /^Prichal/, shieldOf: honeycomb },
  { id: 'poisk', name: 'Poisk', walls: /^Poisk/, shieldOf: compartment, volume: guide(14.8) },
  { id: 'rassvet', name: 'Rassvet', walls: /^Rassvet/, shieldOf: honeycomb, volume: guide(17.4) }
];

/** The pressurised parts of the craft that visit, by the words the model puts after the craft's name. */
const VISITORS: ReadonlyArray<{ id: string; name: (model: SpacecraftModel) => string | null; walls: RegExp; volume?: ModuleRule['volume'] }> = [
  { id: 'dragon', walls: / (docking ring|nose|capsule)$/, name: named(/^(.*Dragon.*?) capsule$/), volume: { m3: 9.3, evidence: 'assumed', source: 'recalled figure for the Dragon capsule, not read from a source' } },
  { id: 'cygnus', walls: /^Cygnus.* cargo module$/, name: named(/^(Cygnus.*?) cargo module$/) },
  { id: 'soyuz', walls: /^Soyuz.* (orbital|descent) module$/, name: named(/^(Soyuz.*?) orbital module$/), volume: guide(10.5) }
];

function labelsOf(model: SpacecraftModel): string[] {
  const labels: string[] = model.parts.map((part) => part.label);
  const visit = (assemblies: SpacecraftModel['assemblies']): void => {
    for (const assembly of assemblies ?? []) {
      for (const part of assembly.parts) labels.push(part.label);
      visit(assembly.children);
    }
  };
  visit(model.assemblies);
  return labels;
}

function named(pattern: RegExp): (model: SpacecraftModel) => string | null {
  return (model) => {
    for (const label of labelsOf(model)) {
      const match = pattern.exec(label);
      if (match) return match[1];
    }
    return null;
  };
}

/** A rule for each visiting craft that is in the model now. Each Progress is its own compartment. */
function visitorRules(model: SpacecraftModel): ModuleRule[] {
  const rules: ModuleRule[] = [];
  for (const visitor of VISITORS) {
    const name = visitor.name(model);
    if (name === null) continue;
    const walls = visitor.id === 'dragon' ? new RegExp(`^${name}${visitor.walls.source}`) : visitor.walls;
    rules.push({ id: visitor.id, name, walls, shieldOf: visiting, volume: visitor.volume });
  }
  const freighters = new Set(labelsOf(model).flatMap((label) => /^(Progress.*?) cargo hold$/.exec(label)?.[1] ?? []));
  for (const name of freighters) {
    rules.push({
      id: name.toLowerCase().replaceAll(' ', '-'), name, walls: new RegExp(`^${name} cargo hold$`), shieldOf: visiting, volume: guide(7.0)
    });
  }
  return rules;
}

export const ISS_RISK_SOURCE = 'Hyde, Lear and Cline, "MMOD Risk to the International Space Station and its Sensitivity to Particle Size", '
  + '9th European Conference on Space Debris (2025), paper 63, Table 6';

/**
 * NASA's own assessment of each module, with its present debris and meteoroid
 * models (ORDEM 3.2 and MEM 3): beaten shields expected over the module's time
 * in orbit up to 2030, and that time in years. Kibo's two parts share a row.
 * The visiting craft are given only as fleets, so they have none here.
 */
const NASA_2025: Readonly<Record<string, readonly [expected: number, years: number]>> = {
  unity: [2.60e-3, 32.07], destiny: [2.68e-3, 29.89], harmony: [5.89e-3, 24.18], tranquility: [3.77e-3, 20.89],
  quest: [4.23e-3, 29.47], cupola: [8.26e-3, 20.89], bishop: [1.09e-4, 10.00], adapters: [1.04e-2, 32.07],
  columbus: [1.11e-2, 23.89], kibo: [2.28e-2, 23.80], 'kibo-logistics': [2.28e-2, 23.80], leonardo: [1.95e-2, 19.84],
  beam: [2.96e-4, 14.71], zarya: [1.52e-2, 32.11], zvezda: [2.50e-1, 30.43], nauka: [1.70e-2, 9.42],
  prichal: [1.51e-3, 9.10], poisk: [1.80e-2, 21.13], rassvet: [1.34e-3, 20.63]
};

/** Beaten shields a year NASA expects on a module, or null where it gives no figure for it alone. */
export function nasaRiskPerYr(moduleId: string): number | null {
  const row = NASA_2025[moduleId];
  return row ? row[0] / row[1] : null;
}

/** NASA's published total for the station, m³, for a check on the volumes estimated here. */
export const ISS_PRESSURISED_VOLUME_M3 = 1_005;

/** The station's modules and the craft docked to it in `model`, in the order they are listed. */
export function issRules(model: SpacecraftModel): ModuleRule[] {
  return [...ISS_MODULES, ...visitorRules(model)];
}

export function issHull(model: SpacecraftModel = internationalSpaceStation(), maxEdgeM?: number): Hull {
  return hullFromModel(model, issRules(model), {
    maxEdgeM,
    volumeShare: {
      share: 0.74, evidence: 'derived',
      source: 'set so that the modules together hold NASA\'s published 1,005 m³; Leonardo\'s own published share of its drawn walls is 0.81'
    }
  });
}

/** The station's orbit and attitude at the end of 2026: 415 km, 51.6 degrees, flying +X with +Z to the Earth. */
export const ISS_ORBIT: LowEarthOrbitThreat = {
  altitudeKm: 415, inclinationDeg: 51.6, year: 2026.98, solarFluxF107: 130, ram: [1, 0, 0], nadir: [0, 0, 1]
};

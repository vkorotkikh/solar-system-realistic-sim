import type { ReadonlyVec3 } from '../physics/vec';
import { box, cylinder, dish, heading, type Heading } from './partBuilders';
import { axisIndex, type Assembly, type AttitudeMode, type Axis, type Part, type SpacecraftKind, type SpacecraftModel } from './spacecraftModel';
import { panel, BLANKET_THICKNESS_M } from './stations/common';

/** One solar wing of rigid panels. */
export interface WingSpec {
  /** From the body to the tip, yoke included, m. */
  lengthM: number;
  /** Across the wing, m. */
  widthM: number;
  /** Rigid panels along it. */
  panels: number;
  /** Bare yoke between the body and the first panel, m. Default 0.8. */
  yokeM?: number;
  /** Mass of the panels for each square metre, kg. Default `PANEL_KG_M2`. */
  arealDensityKgM2?: number;
}

/**
 * Mass of a rigid solar panel with its cells, hinges and harness for each
 * square metre, kg: a representative figure. MetOp's published 255 kg array
 * comes to about 8 over the area drawn for it, mechanisms included; bare
 * panels are nearer 3.
 */
export const PANEL_KG_M2 = 4;

/**
 * How a deployment is shared out: the yoke swings out first, the panels open
 * while it finishes, and only then does the drive turn the wing to the Sun.
 */
const YOKE_DONE = 0.3;
const PANELS_BEGIN = 0.25;
const PANELS_DONE = 0.9;

/**
 * A wing of rigid panels on a Sun-tracking drive, folded for launch like a
 * concertina. It leaves the body at `originM` along `direction`. Stowed, the
 * yoke lies along the body's side and each panel is folded back flat on the
 * one before; on deployment the yoke swings out first and the panels then
 * open together.
 *
 * The wing is written along its own +X with the cells toward +Z. Each panel
 * is hinged about the wing's width at the outer edge of the one before, a
 * panel's thickness to one side and the other in turn, which is what lets
 * the folded panels lie in a stack.
 */
export function foldingWing(label: string, originM: ReadonlyVec3, direction: Heading, spec: WingSpec): Assembly {
  const yokeM = spec.yokeM ?? 0.8;
  const each = (spec.lengthM - yokeM) / spec.panels;
  // Weighed by area, not by sharing the spacecraft's mass by volume: a panel is far lighter than its outline suggests.
  const panelKg = each * spec.widthM * (spec.arealDensityKgM2 ?? PANEL_KG_M2);
  let outer: Assembly | undefined;
  for (let index = spec.panels - 1; index >= 0; index -= 1) {
    const side = index % 2 === 0 ? 1 : -1;
    outer = {
      label: `${label} panel ${index + 1}`,
      // The first panel hangs from the end of the yoke; the others from the end of the panel before.
      originM: [index === 0 ? yokeM : each, 0, side * BLANKET_THICKNESS_M],
      drive: { kind: 'hinge', axis: 'y', stowedDeg: -side * 180, from: PANELS_BEGIN, to: PANELS_DONE },
      parts: [{ ...panel(`${label} panel`, [each / 2, 0, 0], each, spec.widthM), massKg: panelKg }],
      children: outer ? [outer] : []
    };
  }
  const yoke: Assembly = {
    label: `${label} yoke`,
    originM: [0.1, 0, 0],
    drive: { kind: 'hinge', axis: 'y', stowedDeg: 90, from: 0, to: YOKE_DONE },
    parts: [box(`${label} yoke`, 'bare-metal', [yokeM / 2 - 0.05, 0, 0], [yokeM - 0.1, 0.08, 0.06])],
    children: outer ? [{ ...outer, originM: [yokeM - 0.1, 0, BLANKET_THICKNESS_M] }] : []
  };
  return {
    label,
    originM,
    mount: heading(direction),
    drive: { kind: 'sun', axis: 'x', normal: 'z', from: PANELS_DONE },
    parts: [cylinder(`${label} drive`, 'bare-metal', 'x', [0.05, 0, 0], 0.1, 0.09)],
    children: [yoke]
  };
}

export interface CraftSpec {
  id: string;
  name: string;
  kind: SpacecraftKind;
  massKg: number;
  massBasis: string;
  sources: readonly string[];
  assumptions: string;
  attitude?: AttitudeMode;
  spinPeriodS?: number;
  /** The fixed parts. The first is the body the rest must reach. */
  parts: readonly Part[];
  /** Half the body's width along Y, where the wings leave it, m. */
  halfWidthM?: number;
  wing?: WingSpec;
  /** Wings on +Y and -Y, or one side only. Default both. */
  wingSides?: readonly (1 | -1)[];
  /** Where the array drive sits along X and Z, m. */
  wingAtM?: readonly [number, number];
  /** Other moving structure. */
  assemblies?: readonly Assembly[];
}

/** A spacecraft with folding Sun-tracking wings along body ±Y. */
export function craft(spec: CraftSpec): SpacecraftModel {
  const wings: Assembly[] = [];
  if (spec.wing) {
    const [xM, zM] = spec.wingAtM ?? [0, 0];
    for (const side of spec.wingSides ?? [1, -1]) {
      const name = (spec.wingSides ?? [1, -1]).length === 1 ? 'solar array' : side > 0 ? 'starboard solar array' : 'port solar array';
      wings.push(foldingWing(name, [xM, side * (spec.halfWidthM ?? 1), zM], side > 0 ? '+y' : '-y', spec.wing));
    }
  }
  return {
    id: spec.id,
    name: spec.name,
    kind: spec.kind,
    massKg: spec.massKg,
    massBasis: spec.massBasis,
    sources: spec.sources,
    assumptions: spec.assumptions,
    attitude: spec.attitude ?? 'nadir',
    ...(spec.spinPeriodS === undefined ? {} : { spinPeriodS: spec.spinPeriodS }),
    cd: 2.2,
    cr: 1.3,
    parts: spec.parts,
    joints: [],
    assemblies: [...wings, ...(spec.assemblies ?? [])]
  };
}

/** A straight strut between two points that differ along one axis only. */
export function strut(label: string, fromM: ReadonlyVec3, toM: ReadonlyVec3, thicknessM = 0.08): Part {
  const centre: [number, number, number] = [(fromM[0] + toM[0]) / 2, (fromM[1] + toM[1]) / 2, (fromM[2] + toM[2]) / 2];
  const size: [number, number, number] = [
    Math.max(thicknessM, Math.abs(toM[0] - fromM[0])), Math.max(thicknessM, Math.abs(toM[1] - fromM[1])),
    Math.max(thicknessM, Math.abs(toM[2] - fromM[2]))
  ];
  return box(label, 'bare-metal', centre, size);
}

/** A dish with the back of its bowl at `backM`, looking along `facing` of `axis`. */
export function dishOn(
  label: string, axis: Axis, facing: 1 | -1, backM: ReadonlyVec3, radiusM: number, depthM = radiusM * 0.3
): Part {
  const centre: [number, number, number] = [backM[0], backM[1], backM[2]];
  centre[axisIndex(axis)] += (facing * depthM) / 2;
  return dish(label, axis, facing, centre, radiusM, depthM);
}

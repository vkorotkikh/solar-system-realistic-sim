import { describe, expect, it } from 'vitest';
import { REWIND_BAND_RAD, articulate, bodyAssemblies, driveList, everyPart, placeParts, rotate, type PlacedPart } from '../assembly';
import { drawPlan } from '../drawPlan';
import { partTriangleCount } from '../partGeometry';
import { spacecraftModelById } from '../spacecraftCatalog';
import {
  ballisticCoefficientKgM2, detachedParts, envelopeM, massProperties, partHalfExtentM, partMassesKg, spacecraftProperties,
  type Assembly, type Part, type SpacecraftModel
} from '../spacecraftModel';
import { ISS_DOCKED_DECEMBER_2026, dockedMassKg, internationalSpaceStation } from './iss';

const unit = (x: number, y: number, z: number): [number, number, number] => {
  const length = Math.hypot(x, y, z);
  return [x / length, y / length, z / length];
};
const SUNS = [unit(1, 0, 0), unit(0.3, -0.5, -0.81), unit(-0.45, 0.8, 0.25), unit(0.1, 0.2, 1), unit(-0.7, -0.1, -0.7), unit(0, 1, 0.02)];
const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function find(model: SpacecraftModel, label: string): Assembly {
  const search = (assemblies: readonly Assembly[]): Assembly | undefined => {
    for (const assembly of assemblies) {
      if (assembly.label === label) return assembly;
      const below = assembly.children && search(assembly.children);
      if (below) return below;
    }
    return undefined;
  };
  const found = search(bodyAssemblies(model));
  if (!found) throw new Error(`${model.id} has no assembly called ${label}`);
  return found;
}

/** Mass of an assembly with everything it carries, kg. */
function massOf(model: SpacecraftModel, label: string): number {
  const masses = partMassesKg(model);
  const sum = (assembly: Assembly): number => assembly.parts.reduce((total, part) => total + (masses.get(part) ?? 0), 0)
    + (assembly.children ?? []).reduce((total, child) => total + sum(child), 0);
  return sum(find(model, label));
}

/** How far the parts whose label matches reach along a body axis, m. */
function span(placed: readonly PlacedPart[], pattern: RegExp, axis: 0 | 1 | 2): number {
  let min = Infinity;
  let max = -Infinity;
  for (const part of placed) {
    if (!pattern.test(part.source.label)) continue;
    // The half-length of the part along the axis, from its own shape turned into the body frame.
    const half = partHalfExtentM(part.shape);
    const row = [part.rotation[axis * 3], part.rotation[axis * 3 + 1], part.rotation[axis * 3 + 2]];
    const reach = Math.abs(row[0]) * half[0] + Math.abs(row[1]) * half[1] + Math.abs(row[2]) * half[2];
    min = Math.min(min, part.centreM[axis] - reach);
    max = Math.max(max, part.centreM[axis] + reach);
  }
  return max - min;
}

/** The way each matching flat part faces: its own +Z in the body frame. */
function faces(placed: readonly PlacedPart[], pattern: RegExp): [number, number, number][] {
  return placed.filter((part) => pattern.test(part.source.label)).map((part) => rotate(part.rotation, [0, 0, 1]));
}

const total = (model: SpacecraftModel) => [...partMassesKg(model).values()].reduce((sum, mass) => sum + mass, 0);

/** What drawing a model costs. Pinned so that a change is seen; README and docs quote these figures. */
function cost(model: SpacecraftModel): { parts: number; drives: number; pieces: number; triangles: number } {
  const plan = drawPlan(model);
  return { parts: everyPart(model).length, drives: plan.driveCount, pieces: plan.pieceCount, triangles: plan.triangleCount };
}

describe('the three stations', () => {
  it.each(['iss', 'mir', 'tiangong'])('%s is whole: no part hangs loose, every kilogram is placed, its sources are named', (id) => {
    const model = spacecraftModelById(id);
    expect(model.kind).toBe('station');
    expect(detachedParts(model).map((part) => part.label)).toEqual([]);
    expect(total(model)).toBeCloseTo(model.massKg, 6);
    expect(model.sources.length).toBeGreaterThan(5);
    // Each state of the drives is a finite number, and none is left out.
    const states = articulate([], model, { sunBody: SUNS[1], flowBody: [7.66, 0, 0], deployment: 0.4 });
    expect(states).toHaveLength(driveList(model).length);
    for (const state of states) expect(Number.isFinite(state)).toBe(true);
  });
});

describe('International Space Station', () => {
  const iss = spacecraftModelById('iss');
  const deployed = placeParts(iss);
  const parts = everyPart(iss);
  const labelled = (pattern: RegExp) => parts.filter((part) => pattern.test(part.label));

  it('measures what NASA gives: 109 m across the arrays end to end, 73 m along a pair of wings, 67 m of modules with a craft at each end', () => {
    const [x, y, z] = envelopeM(iss);
    expect(y).toBeCloseTo(109, 1);
    expect(z).toBeCloseTo(73, 1);
    // December 2026: Harmony's forward port is empty, so the module line ends at its docking adapter.
    expect(x).toBeCloseTo(59, 0);
    // From that adapter to the aft end of Zvezda: the permanent structure.
    expect(span(deployed, /^(docking adapter 2|Zvezda aft port)$/, 0)).toBeGreaterThan(51);
    expect(span(deployed, /^(docking adapter 2|Zvezda aft port)$/, 0)).toBeLessThan(52.5);
    const ends = internationalSpaceStation([...ISS_DOCKED_DECEMBER_2026, { port: 'harmony-forward', craft: 'cargo-dragon', name: 'Cargo Dragon' }]);
    expect(envelopeM(ends)[0]).toBeCloseTo(67, 0);
  });

  it('gives its size as the arrays stand: the box round it changes as the joints turn', () => {
    const atRest = envelopeM(iss);
    // Sun overhead of the truss: the alpha joints turn the wings a quarter turn, to lie fore and aft.
    const turned = envelopeM(iss, articulate([], iss, { sunBody: [0, 0, -1] }));
    expect(turned[1]).toBeCloseTo(atRest[1], 0);
    expect(turned[0]).toBeGreaterThan(atRest[0] + 10);
    expect(turned[2]).toBeLessThan(atRest[2] - 15);
  });

  it('carries each module, arm and vehicle at its published mass, and 419,725 kg in all', () => {
    expect(iss.massKg).toBe(419_725);
    expect(massOf(iss, 'Zarya')).toBeCloseTo(24_968, 6);
    expect(massOf(iss, 'Zvezda')).toBeCloseTo(24_604, 6);
    expect(massOf(iss, 'Quest')).toBeCloseTo(9_923, 6);
    expect(massOf(iss, 'Poisk')).toBeCloseTo(3_670, 6);
    expect(massOf(iss, 'Rassvet')).toBeCloseTo(5_075, 6);
    expect(massOf(iss, 'Prichal')).toBeCloseTo(3_890, 6);
    expect(massOf(iss, 'BEAM')).toBeCloseTo(1_413, 6);
    expect(massOf(iss, 'Canadarm2')).toBeCloseTo(1_497, 6);
    expect(massOf(iss, 'Dextre')).toBeCloseTo(1_662, 6);
    expect(massOf(iss, 'European Robotic Arm')).toBeCloseTo(630, 6);
    expect(massOf(iss, 'Kibo arm')).toBeCloseTo(780, 6);
    // Four control moment gyros of about 272 kg on the Z1 truss.
    expect(labelled(/^control moment gyro$/).map((part) => part.massKg)).toEqual([272, 272, 272, 272]);
    expect(labelled(/^mobile transporter$/)[0].massKg).toBe(885);
  });

  it('has an open lattice truss in its segments: six longerons, bulkheads between, the rails on the forward face', () => {
    const lattices = labelled(/^[SP][013] truss lattice$/);
    expect(lattices.map((part) => part.label).sort()).toEqual(['P1 truss lattice', 'P3 truss lattice', 'S0 truss lattice', 'S1 truss lattice', 'S3 truss lattice']);
    for (const part of lattices) expect(part.shape === 'truss' && part.outline?.length).toBe(6);
    const s0 = lattices.find((part) => part.label === 'S0 truss lattice')!;
    // Five bays (published).
    expect(s0.shape === 'truss' && Math.round(s0.lengthM / s0.bayM)).toBe(5);
    // The section is flat fore and aft: two longerons share the forward-most x.
    const xs = (s0.shape === 'truss' ? s0.outline! : []).map((corner) => corner[0]);
    expect(xs.filter((x) => x === Math.max(...xs))).toHaveLength(2);
    // Segments are bolted across a gap: four attachments on the fixed truss, each a frame of its own.
    expect(labelled(/^[SP][01] to [SP][13] attachment$/)).toHaveLength(4);
    expect(labelled(/truss bulkhead$/).length).toBeGreaterThanOrEqual(10);
    // The rails run along the edges of the forward face, as far apart as the transporter is wide: 2.62 m (published).
    const rails = labelled(/^transporter rail$/);
    expect(rails).toHaveLength(2);
    expect(Math.abs(rails[0].centreM[2] - rails[1].centreM[2])).toBeCloseTo(2.6, 6);
    const transporter = labelled(/^mobile transporter$/)[0];
    expect(transporter.shape === 'box' && transporter.sizeM).toEqual([0.97, 2.74, 2.62]);
  });

  it('has alpha joints as published: a race ring 3.2 m across each side of the joint, twelve bearings and two drives', () => {
    for (const side of ['starboard', 'port']) {
      expect(labelled(new RegExp(`^${side} alpha joint bearing$`))).toHaveLength(12);
      expect(labelled(new RegExp(`^${side} alpha joint drive$`))).toHaveLength(2);
      const race = labelled(new RegExp(`^${side} alpha joint inboard race$`))[0];
      expect(race.shape === 'revolve' && Math.max(...race.profile.map((point) => point[1]))).toBeCloseTo(1.6, 9);
    }
    // The outboard ring turns with everything outboard of it.
    expect(find(iss, 'starboard alpha joint').parts.some((part) => part.label === 'S alpha joint outboard race')).toBe(true);
    const joints = labelled(/alpha joint (inboard race|bearing|drive|hub|strut)$/).filter((part) => /^(starboard|port)/.test(part.label));
    expect(joints.reduce((sum, part) => sum + (part.massKg ?? 0), 0)).toBeCloseTo(2 * 1_161, 6);
  });

  it('stands each pair of wings on gimbals at the outboard end of its equipment assembly', () => {
    for (const side of ['starboard', 'port']) {
      const joint = find(iss, `${side} alpha joint`);
      const way = side === 'starboard' ? 1 : -1;
      for (const segment of ['4', '6']) {
        const name = `${side === 'starboard' ? 'S' : 'P'}${segment}`;
        const equipment = joint.parts.filter((part) => part.label === `${name} lattice` || part.label === `${name} battery`);
        const outboardEnd = Math.max(...equipment.map((part) => way * part.centreM[1] + (part.shape === 'truss' ? part.lengthM / 2 : 0.5)));
        const wing = find(iss, `${name} upper wing`);
        expect(way * wing.originM[1]).toBeGreaterThan(outboardEnd);
        expect(way * wing.originM[1] - outboardEnd).toBeLessThan(1.2);
        // Three lithium-ion batteries to a power channel, two channels to a module (published).
        expect(joint.parts.filter((part) => part.label === `${name} battery`)).toHaveLength(6);
      }
    }
  });

  it('has eight wings on two alpha joints, each wing on a beta joint with a roll-out array in front', () => {
    const drives = driveList(iss);
    expect(drives).toHaveLength(32);
    const alpha = drives.filter((drive) => / alpha joint$/.test(drive.label));
    expect(alpha.map((drive) => drive.children?.length)).toEqual([4, 4]);
    const wings = drives.filter((drive) => /^[SP][46] (upper|lower) wing$/.test(drive.label));
    expect(wings).toHaveLength(8);
    for (const wing of wings) expect(wing.drive).toEqual({ kind: 'sun', axis: 'x', normal: 'z' });
    expect(drives.filter((drive) => drive.label === 'roll-out array blanket')).toHaveLength(8);
    // Each wing: two blankets of cells 4.6 m wide down a 31.8 m mast, pleated in 82 panels (published).
    const blankets = labelled(/^S4 upper wing blanket$/);
    expect(blankets).toHaveLength(2);
    for (const blanket of blankets) expect(blanket.shape === 'box' && blanket.strips).toEqual({ along: 'x', count: 82, gapM: 0.05 });
    const cells = blankets.reduce((sum, part) => sum + (part.shape === 'box' ? part.sizeM[0] * part.sizeM[1] : 0), 0);
    expect(cells).toBeGreaterThan(285);
    expect(cells).toBeLessThan(295);
    // Published: 19 m by 6 m.
    expect(span(deployed, /^roll-out array/, 2) / 2).toBeGreaterThan(18);
  });

  it('turns all eight wings square to the Sun with its two joints, wherever the Sun is', () => {
    for (const sun of SUNS) {
      const placed = placeParts(iss, articulate([], iss, { sunBody: sun }));
      const wings = faces(placed, /wing blanket$/);
      expect(wings).toHaveLength(8 * 2);
      for (const face of wings) expect(dot(face, sun)).toBeGreaterThan(1 - 1e-9);
      // The roll-out arrays are canted ten degrees from the wings behind them.
      for (const face of faces(placed, /^roll-out array blanket$/)) expect(dot(face, sun)).toBeCloseTo(Math.cos((10 * Math.PI) / 180), 9);
    }
  });

  it('keeps the big radiators edge-on to the Sun: three units a side, eight hinged panels each', () => {
    const units = labelled(/^[SP]1 radiator$/);
    expect(units).toHaveLength(6);
    for (const unit of units) {
      expect(unit.shape === 'box' && unit.strips?.count).toBe(8);
      // 23.3 m by 3.4 m (published), base included.
      expect(unit.shape === 'box' && unit.sizeM[0] + 0.5).toBeCloseTo(23.3, 6);
      expect(unit.shape === 'box' && unit.sizeM[1]).toBe(3.4);
    }
    expect(labelled(/^[SP]1 radiator scissor beam$/)).toHaveLength(12);
    // The four array radiators have seven panels each (published).
    expect(labelled(/^[SP][46] array radiator$/).map((part) => part.shape === 'box' && part.strips?.count)).toEqual([7, 7, 7, 7]);
    for (const sun of SUNS) {
      const placed = placeParts(iss, articulate([], iss, { sunBody: sun }));
      const radiators = faces(placed, /^[SP]1 radiator$/);
      expect(radiators).toHaveLength(6);
      // The beam turns about Y: the Sun's X and Z are what it can turn away from. Edge-on would stand the
      // panels straight up or down when the Sun is within 20° of overhead or underfoot; there they swing back
      // through rest instead.
      const fromVertical = Math.atan2(Math.abs(sun[0]), Math.abs(sun[2]));
      for (const face of radiators) {
        if (fromVertical > REWIND_BAND_RAD) expect(Math.abs(face[0] * sun[0] + face[2] * sun[2])).toBeLessThan(1e-9);
        else expect(Math.abs(face[2])).toBeGreaterThan(Math.sin(REWIND_BAND_RAD));
      }
    }
  });

  it('keeps the radiators behind the truss: edge-on is never taken by swinging them forward through it', () => {
    for (const sun of [...SUNS, unit(0.5, -0.35, -0.8), unit(-0.2, 0.1, -0.97), unit(0.9, 0, 0.44)]) {
      const placed = placeParts(iss, articulate([], iss, { sunBody: sun }));
      const radiators = placed.filter((part) => /^[SP]1 radiator$/.test(part.source.label));
      // The truss's aft face is 5 m forward of Unity; a radiator's middle stays aft of it.
      for (const radiator of radiators) expect(radiator.centreM[0]).toBeLessThan(5);
    }
  });

  it('feathers the wings edge-on to the flight direction in shadow', () => {
    const placed = placeParts(iss, articulate([], iss, { sunBody: SUNS[3], flowBody: [7.66, 0, 0], feathered: true }));
    for (const face of faces(placed, /wing blanket$/)) expect(Math.abs(face[0])).toBeLessThan(1e-9);
  });

  it('folds its wings: the station launched 73 m across the arrays is under 20 m with them stowed', () => {
    const stowed = placeParts(iss, articulate([], iss, { sunBody: [1, 0, 0], deployment: 0 }));
    expect(span(stowed, /wing (blanket|mast|tip beam)$/, 2)).toBeLessThan(20);
    expect(span(deployed, /wing (blanket|mast|tip beam)$/, 2)).toBeCloseTo(73, 1);
  });

  it('has arms of the published lengths, each an articulated chain of joints, booms and end effectors', () => {
    // Laid out straight: Canadarm2 17.6 m, the European arm 11.3 m, the Japanese arm 10 m, a Dextre arm 3.51 m.
    const chain = (label: string): Part[] => {
      const out: Part[] = [];
      const gather = (assembly: Assembly): void => {
        out.push(...assembly.parts);
        for (const child of assembly.children ?? []) gather(child);
      };
      gather(find(iss, label));
      return out;
    };
    const straight = (label: string): number => {
      const all = chain(label);
      const length = (pattern: RegExp): number => all.filter((part) => pattern.test(part.label))
        .reduce((sum, part) => sum + (part.shape === 'cylinder' && part.axis === 'x' ? part.lengthM : 0), 0);
      const drum = all.find((part) => / shoulder yaw joint$/.test(part.label))!;
      const radius = drum.shape === 'cylinder' ? drum.radiusM : 0;
      return length(/ (base|tip) end effector$/) + length(/ (shoulder|wrist) roll joint$/) + length(/ (upper|lower) boom$/) + 10 * radius;
    };
    expect(straight('Canadarm2')).toBeCloseTo(17.6, 1);
    expect(straight('European Robotic Arm')).toBeCloseTo(11.3, 1);
    expect(straight('Kibo arm')).toBeCloseTo(10, 1);
    expect(straight('Dextre right arm')).toBeCloseTo(3.51, 1);
    // Seven joints on Canadarm2 (published): three at the shoulder, an elbow, three at the wrist.
    expect(chain('Canadarm2').filter((part) => / joint$/.test(part.label))).toHaveLength(7);
    const boom = chain('Canadarm2').find((part) => / upper boom$/.test(part.label))!;
    expect(boom.shape === 'cylinder' && boom.radiusM * 2).toBeCloseTo(0.35, 9);
    // Dextre: 3.7 m tall and 2.37 m across the shoulders (published), with two arms.
    const dextre = find(iss, 'Dextre');
    expect(dextre.children).toHaveLength(2);
    const shoulders = dextre.parts.find((part) => part.label === 'Dextre shoulders')!;
    expect(shoulders.shape === 'cylinder' && shoulders.lengthM).toBe(2.37);
    const top = Math.max(...dextre.parts.map((part) => part.centreM[0] + (part.shape === 'cylinder' && part.axis === 'x' ? part.lengthM / 2 : 0)));
    expect(top).toBeCloseTo(3.7, 6);
  });

  it('carries the six craft NASA listed in December 2026, each at its port, and takes any other line-up', () => {
    expect(ISS_DOCKED_DECEMBER_2026.map((entry) => `${entry.name} at ${entry.port}`)).toEqual([
      'Crew-13 Dragon at harmony-zenith', 'Cygnus XL at unity-nadir', 'Soyuz MS-29 at prichal',
      'Progress 95 at zvezda-aft', 'Progress 96 at poisk', 'Progress 97 at rassvet'
    ]);
    for (const entry of ISS_DOCKED_DECEMBER_2026) expect(find(iss, entry.name).parts.length).toBeGreaterThan(5);
    // The Dragon stands on Harmony's space-facing port: above the module line, on the forward node.
    const dragon = placeParts(iss).filter((placed) => /^Crew-13 Dragon/.test(placed.source.label));
    for (const placed of dragon) expect(placed.centreM[2]).toBeLessThan(-5);
    // Cygnus XL: 7.89 m long (published).
    const cygnus = find(iss, 'Cygnus XL');
    expect(Math.max(...cygnus.parts.map((part) => part.centreM[0]))).toBeGreaterThan(7.2);
    expect(Math.max(...cygnus.parts.map((part) => part.centreM[0] + (part.shape === 'cylinder' && part.axis === 'x' ? part.lengthM / 2 : 0)))).toBeCloseTo(7.89, 1);

    // Undock everything: no craft assemblies, and the station is lighter by what left.
    const alone = internationalSpaceStation([]);
    expect(bodyAssemblies(alone).some((assembly) => /Dragon|Cygnus|Soyuz|Progress/.test(assembly.label))).toBe(false);
    expect(alone.massKg).toBe(419_725 - dockedMassKg(ISS_DOCKED_DECEMBER_2026));
    expect(total(alone)).toBeCloseTo(alone.massKg, 3);
    expect(detachedParts(alone)).toEqual([]);
    // Dock one craft somewhere else: it is an assembly of its own at that port.
    const one = internationalSpaceStation([{ port: 'harmony-forward', craft: 'crew-dragon', name: 'Dragon' }]);
    expect(find(one, 'Dragon').originM[0]).toBeGreaterThan(20);
    expect(one.massKg).toBe(alone.massKg + 12_000);
    expect(detachedParts(one)).toEqual([]);
  });

  it('has a plain stand-in for when it is small on screen, the same size and a fraction of the triangles', () => {
    const standIn = iss.distant!;
    expect(everyPart(standIn).length).toBeLessThan(40);
    expect(drawPlan(standIn).triangleCount).toBeLessThan(drawPlan(iss).triangleCount / 50);
    const [, y, z] = envelopeM(standIn);
    expect(y).toBeCloseTo(109, 0);
    expect(z).toBeCloseTo(73, 0);
    expect(standIn.distant).toBeUndefined();
  });

  it('has inertia of the size and order of NASA\'s check case', () => {
    // NESC flight-simulation check case, an idealised 400 t station: 1.02e8, 0.91e8 and 1.64e8 kg m².
    const [ixx, iyy, izz] = massProperties(iss).inertiaKgM2;
    expect(iyy).toBeLessThan(ixx);
    expect(ixx).toBeLessThan(izz);
    expect(ixx / 1.02e8).toBeGreaterThan(0.7);
    expect(ixx / 1.02e8).toBeLessThan(1.6);
    expect(iyy / 0.91e8).toBeGreaterThan(0.7);
    expect(iyy / 0.91e8).toBeLessThan(1.6);
    expect(izz / 1.64e8).toBeGreaterThan(0.7);
    expect(izz / 1.64e8).toBeLessThan(1.6);
    // Turning the wings moves mass about: the inertia is not one fixed tensor.
    const turned = massProperties(iss, articulate([], iss, { sunBody: [0, 0, 1] })).inertiaKgM2;
    expect(Math.abs(turned[0] - ixx)).toBeGreaterThan(1e5);
  });

  it('keeps a ballistic coefficient near 100 kg/m², its parts hiding one another from the flow', () => {
    const ballistic = ballisticCoefficientKgM2(spacecraftProperties(iss));
    expect(ballistic).toBeGreaterThan(90);
    expect(ballistic).toBeLessThan(110);
  });

  it('is drawn in about a hundred and fifty pieces, not one for each of its 856 parts', () => {
    expect(cost(iss)).toEqual({ parts: 856, drives: 32, pieces: 149, triangles: 93_348 });
  });

  it('keeps its small fittings for a close look: bearings, collars, hoses, cameras and scissor beams', () => {
    const fine = everyPart(iss).filter((part) => part.fine);
    expect(fine.length).toBe(149);
    const kinds = new Set(fine.map((part) => part.label.split(' ').slice(-2).join(' ')));
    for (const kind of ['joint bearing', 'boom collar', 'radiator hose', 'scissor beam', 'guide wire', 'grapple fixture']) {
      expect([...kinds]).toContain(kind);
    }
    // Left off, they take about a tenth of the triangles with them and nothing the eye misses from afar.
    const triangles = fine.reduce((sum, part) => sum + partTriangleCount(part), 0);
    expect(triangles).toBe(9_932);
    // None of them is longer than a truss segment or thicker than half a metre, bar the flat adapter plates.
    for (const part of fine) {
      const [least, middle] = [...partHalfExtentM(part)].sort((a, b) => a - b);
      expect(`${part.label}: ${2 * least <= 0.5}`).toBe(`${part.label}: true`);
      if (!/adapter plate|camera and lights/.test(part.label)) expect(`${part.label}: ${2 * middle <= 0.9}`).toBe(`${part.label}: true`);
    }
  });
});

describe('Mir', () => {
  const mir = spacecraftModelById('mir');
  const placed = placeParts(mir);

  it('carries each module at its published mass, and 129,700 kg in all', () => {
    expect(mir.massKg).toBe(129_700);
    expect(massOf(mir, 'Mir core')).toBeCloseTo(20_400, 6);
    expect(massOf(mir, 'Kvant-1') - massOf(mir, 'Sofora girder') - massOf(mir, 'Rapana girder')).toBeCloseTo(11_000, 6);
    expect(massOf(mir, 'Kvant-2')).toBeCloseTo(19_565, 6);
    expect(massOf(mir, 'Spektr')).toBeCloseTo(19_640, 6);
    expect(massOf(mir, 'Kristall')).toBeCloseTo(19_640, 6);
    expect(massOf(mir, 'Priroda')).toBeCloseTo(19_700, 6);
    expect(massOf(mir, 'docking module')).toBeCloseTo(4_090, 6);
    expect(massOf(mir, 'Soyuz-TM')).toBeCloseTo(7_070, 6);
    expect(massOf(mir, 'Progress-M')).toBeCloseTo(7_130, 6);
  });

  it('measures what is published along its three lines of modules', () => {
    // Core and Kvant-1 together 19 m; 33 m with the Soyuz and the Progress on the ends.
    expect(span(placed, /^(Mir core|Kvant-1)( |$)/, 0)).toBeCloseTo(18.9, 0);
    expect(span(placed, /^(Mir core|Kvant-1|Soyuz-TM|Progress-M)( |$)/, 0)).toBeCloseTo(33.1, 0);
    // Kvant-2 to Spektr across the docking ball: 31 m.
    expect(span(placed, /^(Kvant-2|Spektr)( |$)/, 1)).toBeCloseTo(31, 0);
    // The main arrays of the core span 29.73 m.
    expect(span(placed, /^core array/, 1)).toBeCloseTo(29.73, 0);
    expect(span(placed, /^Sofora girder$/, 2)).toBeGreaterThan(13.5);
  });

  it('flies held against the stars, eleven wings each on its own drive', () => {
    expect(mir.attitude).toBe('inertial');
    const drives = driveList(mir);
    expect(drives).toHaveLength(11);
    for (const drive of drives) expect(drive.drive?.kind).toBe('sun');
    // One drive each: a wing faces the Sun as far as a turn about its own length allows.
    for (const sun of SUNS) {
      const turned = placeParts(mir, articulate([], mir, { sunBody: sun }));
      const wing = turned.filter((part) => part.source.label === 'Kvant-2 array panel');
      expect(wing).toHaveLength(8);
      for (const panel of wing) {
        const along = dot(rotate(panel.rotation, [1, 0, 0]), sun);
        expect(dot(rotate(panel.rotation, [0, 0, 1]), sun)).toBeCloseTo(Math.sqrt(1 - along * along), 9);
      }
    }
    // Six of the twelve gyrodynes ride outside, on Kvant-2.
    expect(everyPart(mir).filter((part) => part.label === 'gyrodyne')).toHaveLength(6);
  });

  it('is drawn in 32 pieces', () => {
    expect(cost(mir)).toEqual({ parts: 172, drives: 11, pieces: 32, triangles: 17_112 });
  });
});

describe('Tiangong', () => {
  const tiangong = spacecraftModelById('tiangong');
  const placed = placeParts(tiangong);

  it('carries each module and vehicle at its published mass', () => {
    expect(tiangong.massKg).toBe(90_000);
    expect(massOf(tiangong, 'Wentian')).toBeCloseTo(23_000, 6);
    expect(massOf(tiangong, 'Mengtian')).toBeCloseTo(23_000, 6);
    expect(massOf(tiangong, 'Shenzhou')).toBeCloseTo(8_000, 6);
    expect(massOf(tiangong, 'Tianzhou')).toBeCloseTo(13_500, 6);
    // What is left is Tianhe with its wings and arm: 22,500 kg.
    expect(total(tiangong) - 2 * 23_000 - 8_000 - 13_500).toBeCloseTo(22_500, 6);
  });

  it('measures what is published: modules of 16.6 and 17.9 m, laboratory wings spanning over 55 m', () => {
    expect(span(placed, /^Tianhe (?!wing|arm)/, 0)).toBeCloseTo(16.6, 0);
    expect(span(placed, /^(Shenzhou |Tianzhou |Tianhe (?!wing|arm))/, 0)).toBeCloseTo(9.25 + 16.6 + 10.6, 0);
    expect(span(placed, /^Wentian wing/, 0)).toBeGreaterThan(55);
    expect(span(placed, /^Wentian wing/, 0)).toBeLessThan(56);
    // Tianhe's own wings: 12.6 m each, out from a hull 2.8 m across.
    expect(span(placed, /^Tianhe wing/, 1)).toBeCloseTo(2 * 12.6 + 2.8, 0);
    expect(everyPart(tiangong).filter((part) => part.label === 'control moment gyro')).toHaveLength(6);
  });

  it('turns the laboratory wings square to the Sun on two axes, and the core wings as far as one allows', () => {
    for (const sun of SUNS) {
      const turned = placeParts(tiangong, articulate([], tiangong, { sunBody: sun }));
      const big = faces(turned, /^(Wentian|Mengtian) wing panel$/);
      expect(big).toHaveLength(40);
      for (const face of big) expect(dot(face, sun)).toBeGreaterThan(1 - 1e-9);
      // The core wings run along Y and turn about it.
      for (const face of faces(turned, /^Tianhe wing panel$/)) {
        expect(dot(face, sun)).toBeCloseTo(Math.sqrt(1 - sun[1] * sun[1]), 9);
      }
    }
  });

  it('is drawn in 27 pieces', () => {
    expect(cost(tiangong)).toEqual({ parts: 145, drives: 12, pieces: 27, triangles: 16_720 });
  });
});

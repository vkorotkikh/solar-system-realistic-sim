import { describe, expect, it } from 'vitest';
import { everyPart, mountRotation, placeParts, rotate } from './assembly';
import {
  capsuleProfile, capsuleVolumeM3, closure, grouped, inside, massBudgetKg, reactionWheel, tank, thruster, withMassBudget
} from './kit';
import { aim, assembly, box } from './partBuilders';
import { solidMeasure } from './solids';
import { partMassesKg, partVolumeM3, shadowAreaM2, type Part, type PartGroup, type SpacecraftModel } from './spacecraftModel';

function craft(parts: Part[], assemblies: SpacecraftModel['assemblies'] = []): SpacecraftModel {
  return {
    id: 'kit', name: 'kit craft', kind: 'generic', massKg: 100, massBasis: 'representative', sources: [], assumptions: 'a test body',
    attitude: 'nadir', cd: 2.2, cr: 1.3, parts, joints: [], assemblies
  };
}

const unit = (x: number, y: number, z: number): [number, number, number] => {
  const length = Math.hypot(x, y, z);
  return [x / length, y / length, z / length];
};

describe('aiming an assembly', () => {
  it('carries its own +X onto any direction', () => {
    for (const direction of [unit(1, 0, 0), unit(-1, 0, 0), unit(0, 1, 0), unit(0, -1, 0), unit(0, 0, 1), unit(0, 0, -1), unit(1, 2, 3), unit(-0.3, 0.2, -0.93)]) {
      const pointed = rotate(mountRotation(aim(direction)), [1, 0, 0]);
      for (let k = 0; k < 3; k += 1) expect(pointed[k]).toBeCloseTo(direction[k], 12);
    }
    expect(aim([1, 0, 0])).toEqual([]);
    expect(() => aim([0, 0, 0])).toThrow();
  });
});

describe('the kit of fitted parts', () => {
  it('draws a thruster back from its exit along its jet, and fires it from the same point along the same line', () => {
    const exhaust = unit(0.3, -0.2, -0.93);
    const { assembly: drawn, fitting } = thruster({
      label: 'thruster', exitM: [1, 2, 3], exhaust, thrustN: 22, ispS: 228, role: 'attitude', exitRadiusM: 0.03, bellM: 0.09, massKg: 0.6
    });
    expect({ ...fitting, exhaust: null }).toEqual({ label: 'thruster', positionM: [1, 2, 3], exhaust: null, thrustN: 22, ispS: 228, role: 'attitude' });
    for (let k = 0; k < 3; k += 1) expect(fitting.exhaust[k]).toBeCloseTo(exhaust[k], 12);
    const placed = placeParts(craft([box('body', 'dark', [1, 2, 3.5], [1, 1, 1])], [drawn]));
    const bell = placed.find((part) => part.source.label === 'thruster bell')!;
    // The bell's exit end is at the fitting: its centre lies half its length back along the jet.
    for (let k = 0; k < 3; k += 1) expect(bell.centreM[k] + 0.045 * exhaust[k]).toBeCloseTo([1, 2, 3][k], 9);
    const along = rotate(bell.rotation, [1, 0, 0]);
    for (let k = 0; k < 3; k += 1) expect(along[k]).toBeCloseTo(exhaust[k], 12);
    // Chamber and valve lie further back still, and the three weigh what the thruster does.
    for (const label of ['thruster chamber', 'thruster valve']) {
      const part = placed.find((one) => one.source.label === label)!;
      const back = (part.centreM[0] - 1) * exhaust[0] + (part.centreM[1] - 2) * exhaust[1] + (part.centreM[2] - 3) * exhaust[2];
      expect(back).toBeLessThan(-0.09);
    }
    expect(drawn.parts.reduce((sum, part) => sum + (part.massKg ?? 0), 0)).toBeCloseTo(0.6, 12);
    expect(drawn.parts.every((part) => part.group === 'propulsion')).toBe(true);
  });

  it('draws a reaction wheel about its spin axis, inside the hull', () => {
    const axis = unit(0.8, -0.58, 0.1);
    const { assembly: drawn, fitting } = reactionWheel({ label: 'wheel', centreM: [0.5, -0.8, -1.4], axis, radiusM: 0.19, heightM: 0.16, massKg: 12 });
    expect(fitting.positionM).toEqual([0.5, -0.8, -1.4]);
    for (let k = 0; k < 3; k += 1) expect(fitting.axis[k]).toBeCloseTo(axis[k], 12);
    const placed = placeParts(craft([box('body', 'dark', [0.5, -0.8, -1.4], [1, 1, 1])], [drawn]));
    const housing = placed.find((part) => part.source.label === 'wheel housing')!;
    expect(housing.centreM).toEqual([0.5, -0.8, -1.4]);
    const spin = rotate(housing.rotation, [1, 0, 0]);
    for (let k = 0; k < 3; k += 1) expect(spin[k]).toBeCloseTo(axis[k], 12);
    expect(drawn.parts.reduce((sum, part) => sum + (part.massKg ?? 0), 0)).toBeCloseTo(12, 12);
    expect(drawn.parts.every((part) => part.areaFactor === 0 && part.group === 'attitude')).toBe(true);
  });

  it('turns a tank with domes that holds the volume asked of it', () => {
    const made = tank({ label: 'tank', axis: 'z', centreM: [0.77, 0, 1.2], radiusM: 0.4, lengthM: 1.574, massKg: 24 });
    expect(made.centreM).toEqual([0.77, 0, 1.2]);
    expect(capsuleVolumeM3(0.4, 1.574)).toBeCloseTo(0.657, 3);
    // Drawn with flat sides, it encloses a little less than the round tank.
    expect(solidMeasure(made).volumeM3 / capsuleVolumeM3(0.4, 1.574)).toBeGreaterThan(0.95);
    expect(solidMeasure(made).volumeM3 / capsuleVolumeM3(0.4, 1.574)).toBeLessThan(1);
    const profile = capsuleProfile(0.4, 1.574);
    expect(profile[0]).toEqual([0, 0]);
    expect(profile[profile.length - 1][0]).toBeCloseTo(1.574, 12);
    expect(Math.max(...profile.map((point) => point[1]))).toBeCloseTo(0.4, 12);
    expect(made.areaFactor).toBe(0);
  });

  it('marks closure panels as skin, and keeps a part\'s own subsystem when a list is grouped', () => {
    const panel = closure('panel', 'gold-foil', [1, 0, 0], [0.03, 2, 4]);
    expect(panel.skin).toBe(true);
    const [a, b] = grouped('payload', [box('a', 'dark', [0, 0, 0], [1, 1, 1]), box('b', 'dark', [0, 0, 0], [1, 1, 1], { group: 'thermal' })]);
    expect([a.group, b.group]).toEqual(['payload', 'thermal']);
    expect(inside([a])[0].areaFactor).toBe(0);
  });

  it('casts the same shadow with the equipment inside as without it', () => {
    const hull = box('hull', 'gold-foil', [0, 0, 0], [2, 2, 4]);
    const within = inside([box('box inside', 'black-box', [0.3, 0.2, 1], [0.4, 0.3, 0.5]), box('another', 'black-box', [-0.5, 0, -1], [0.5, 0.5, 0.5])]);
    for (const direction of [unit(1, 0, 0), unit(1, 2, 3)]) {
      expect(shadowAreaM2(craft([hull, ...within]), direction)).toBeCloseTo(shadowAreaM2(craft([hull]), direction), 9);
    }
  });
});

describe('a mass budget by subsystem', () => {
  const budget: Record<PartGroup, number> = {
    structure: 40, propulsion: 20, attitude: 10, power: 0, thermal: 0, payload: 30, communications: 0, avionics: 0
  };
  const parts: Part[] = [
    box('frame', 'composite', [0, 0, 0], [1, 1, 1]),
    box('panel', 'composite', [0, 0, 1], [1, 1, 0.5], { densityFactor: 0.5 }),
    box('tank', 'titanium', [0, 0, 2], [1, 1, 1], { group: 'propulsion', massKg: 12 }),
    box('line', 'bare-metal', [0, 0, 3], [1, 1, 1], { group: 'propulsion' })
  ];
  const moving = [assembly('arm', [0, 0, 4], [box('camera', 'dark', [0, 0, 0], [1, 1, 1], { group: 'payload' })], {
    children: [assembly('wheel', [0, 0, 1], [box('wheel', 'bare-metal', [0, 0, 0], [1, 1, 1], { group: 'attitude', massKg: 10 })])]
  })];

  it('keeps stated masses, shares the rest of each subsystem by volume and density, and adds up to the budget', () => {
    const weighed = withMassBudget(parts, moving, budget);
    const model = craft(weighed.parts, weighed.assemblies);
    const masses = Object.fromEntries([...partMassesKg(model)].map(([part, mass]) => [part.label, Number(mass.toFixed(9))]));
    expect(masses).toEqual({ frame: 32, panel: 8, tank: 12, line: 8, camera: 30, wheel: 10 });
    expect(everyPart(model).every((part) => part.massKg !== undefined && part.group !== undefined)).toBe(true);
    expect(massBudgetKg(partMassesKg(model))).toEqual({ ...budget, other: 0 });
    expect(partVolumeM3(parts[0])).toBe(1);
  });

  it('refuses a budget its stated masses exceed, or one with nothing left to carry it', () => {
    expect(() => withMassBudget(parts, moving, { ...budget, propulsion: 10 })).toThrow(/propulsion/);
    expect(() => withMassBudget(parts, moving, { ...budget, attitude: 15 })).toThrow(/attitude/);
  });
});

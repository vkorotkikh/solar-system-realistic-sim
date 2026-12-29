import { describe, expect, it } from 'vitest';
import {
  IDENTITY, REWIND_BAND_RAD, articulate, axisRotation, driveList, edgeOnAngle, everyPart, multiply, placeParts, rotate, rotateBack,
  trackingAngleAbout, type Mat3
} from './assembly';
import { assembly, box, cylinder, heading, pointed, sphere, truss } from './partBuilders';
import {
  envelopeM, massProperties, projectedAreaM2, trackingAngleRad, type Assembly, type Axis, type SpacecraftModel
} from './spacecraftModel';

const DEG = Math.PI / 180;

function craft(assemblies: readonly Assembly[], extra: Partial<SpacecraftModel> = {}): SpacecraftModel {
  return {
    id: 'test', name: 'test craft', kind: 'generic', massKg: 1_000, massBasis: 'representative', sources: [],
    assumptions: 'a test body', attitude: 'nadir', cd: 2.2, cr: 1.3,
    parts: [box('bus', 'gold-foil', [0, 0, 0], [1, 1, 1])], joints: [], assemblies, ...extra
  };
}

const unit = (x: number, y: number, z: number): [number, number, number] => {
  const length = Math.hypot(x, y, z);
  return [x / length, y / length, z / length];
};

const SUNS = [unit(1, 0, 0), unit(0.3, -0.5, -0.81), unit(-0.45, 0.8, 0.25), unit(0, 0.2, 1), unit(-0.7, -0.1, -0.7)];

/** The face normal of a placed part, as a body vector. */
const facing = (rotation: Mat3, normal: Axis) => rotate(rotation, normal === 'x' ? [1, 0, 0] : normal === 'y' ? [0, 1, 0] : [0, 0, 1]);

describe('rotations', () => {
  it('turns right-handed about each axis, and back again', () => {
    expect(rotate(axisRotation('z', 90 * DEG), [1, 0, 0])[1]).toBeCloseTo(1, 12);
    expect(rotate(axisRotation('x', 90 * DEG), [0, 1, 0])[2]).toBeCloseTo(1, 12);
    expect(rotate(axisRotation('y', 90 * DEG), [0, 0, 1])[0]).toBeCloseTo(1, 12);
    const m = multiply(axisRotation('x', 0.4), multiply(axisRotation('y', -1.1), axisRotation('z', 2.3)));
    const v: [number, number, number] = [0.2, -0.7, 0.5];
    const back = rotateBack(m, rotate(m, v));
    for (let k = 0; k < 3; k += 1) expect(back[k]).toBeCloseTo(v[k], 12);
  });

  it('carries +X onto each of the six headings', () => {
    const cases = [['+x', [1, 0, 0]], ['-x', [-1, 0, 0]], ['+y', [0, 1, 0]], ['-y', [0, -1, 0]], ['+z', [0, 0, 1]], ['-z', [0, 0, -1]]] as const;
    for (const [direction, expected] of cases) {
      const placed = placeParts(craft([pointed('boom', [0, 0, 0], direction, [box('tip', 'dark', [2, 0, 0], [0.1, 0.1, 0.1])])]));
      const tip = placed[placed.length - 1].centreM;
      for (let k = 0; k < 3; k += 1) expect(tip[k]).toBeCloseTo(2 * expected[k], 12);
    }
    expect(heading('+x')).toEqual([]);
  });
});

describe('the simple array drives as assemblies', () => {
  const model = craft([], {
    joints: [{
      label: 'wings', axis: 'y', cellNormal: 'z', pivotM: [0.2, 0, 0.1],
      parts: [box('wing', 'solar-cell', [0.2, 3, 0.1], [2, 4, 0.04])]
    }, {
      label: 'fixed panel', axis: 'x', cellNormal: 'z', pivotM: [0, 0, 0], tracksSun: false,
      parts: [box('panel', 'solar-cell', [0, 0, -0.6], [1, 1, 0.04])]
    }]
  });

  it('lists one drive for each, in joint order, and finds the same angles as before', () => {
    expect(driveList(model).map((drive) => drive.label)).toEqual(['wings', 'fixed panel']);
    for (const sun of SUNS) {
      const states = articulate([], model, { sunBody: sun });
      expect(states).toHaveLength(2);
      expect(states[0]).toBeCloseTo(trackingAngleRad(model.joints[0], sun), 12);
      expect(states[1]).toBe(0);
    }
  });

  it('keeps each part where the joint put it', () => {
    const placed = placeParts(model, [0, 0]);
    expect(placed.map((part) => part.source.label)).toEqual(['bus', 'wing', 'panel']);
    expect(placed[1].centreM).toEqual([0.2, 3, 0.1]);
    // A quarter turn about the pivot's Y axis swings the wing's normal from +Z to +X.
    const turned = placeParts(model, [90 * DEG, 0]);
    expect(facing(turned[1].rotation, 'z')[0]).toBeCloseTo(1, 12);
    expect(turned[1].centreM[1]).toBeCloseTo(3, 12);
  });

  it('feathers a tracking wing edge-on to the flight direction', () => {
    const states = articulate([], model, { sunBody: unit(0, 0, 1), flowBody: [7.6, 0, 0], feathered: true });
    const wing = placeParts(model, states)[1];
    expect(Math.abs(facing(wing.rotation, 'z')[0])).toBeLessThan(1e-12);
    // A fixed panel does not feather.
    expect(states[1]).toBe(0);
  });
});

describe('two drives in a chain', () => {
  // An alpha joint about Y carrying a wing on a beta joint about the wing's own length.
  const wing: Assembly = {
    label: 'wing', originM: [0, 2, 0], mount: [{ axis: 'y', deg: 90 }], drive: { kind: 'sun', axis: 'x', normal: 'z' },
    parts: [box('blanket', 'solar-cell', [5, 0, 0], [10, 3, 0.02])]
  };
  const model = craft([{
    label: 'alpha', originM: [0, 4, 0], drive: { kind: 'sun', axis: 'y', normal: 'x' },
    parts: [box('outboard truss', 'truss', [0, 2, 0], [1, 4, 1])], children: [wing]
  }]);

  it('points the wing square at the Sun wherever the Sun is', () => {
    for (const sun of SUNS) {
      const placed = placeParts(model, articulate([], model, { sunBody: sun }));
      const blanket = placed.find((part) => part.source.label === 'blanket');
      if (!blanket) throw new Error('no blanket');
      const normal = facing(blanket.rotation, 'z');
      expect(normal[0] * sun[0] + normal[1] * sun[1] + normal[2] * sun[2]).toBeCloseTo(1, 9);
    }
  });

  it('shows the Sun the whole wing: the sunlit area is the area of the blanket and nothing is lost to the angle', () => {
    for (const sun of SUNS) {
      const states = articulate([], model, { sunBody: sun });
      const withWing = projectedAreaM2(model, sun, states);
      const without = projectedAreaM2(craft([{ ...model.assemblies![0], children: [] }]), sun, [states[0]]);
      expect(withWing - without).toBeCloseTo(30, 6);
    }
  });

  it('holds a radiator edge-on to the Sun with the same drive a quarter turn on', () => {
    const radiator = craft([{
      label: 'radiator beam', originM: [0, 0, 1], drive: { kind: 'edge-on', axis: 'y', normal: 'z' },
      parts: [box('radiator', 'radiator', [-5, 0, 0], [10, 3, 0.05])]
    }]);
    for (const sun of SUNS) {
      // Within 20° of a quarter turn it swings back instead: tested below.
      if (Math.atan2(Math.abs(sun[0]), Math.abs(sun[2])) <= REWIND_BAND_RAD) continue;
      const placed = placeParts(radiator, articulate([], radiator, { sunBody: sun }));
      const normal = facing(placed[1].rotation, 'z');
      // Square to the Sun as far as one axis allows: no component of the Sun line left in the plane the drive sweeps.
      const inPlane = normal[0] * sun[0] + normal[2] * sun[2];
      expect(Math.abs(inPlane)).toBeLessThan(1e-9);
    }
  });

  it('keeps an edge-on drive within a quarter turn of rest, swinging back through rest where it would have to flip', () => {
    const limit = Math.PI / 2 - REWIND_BAND_RAD;
    let last = edgeOnAngle(-Math.PI);
    let largestStep = 0;
    for (let i = 1; i <= 3600; i += 1) {
      const tracking = -Math.PI + (i / 3600) * 2 * Math.PI;
      const turn = edgeOnAngle(tracking);
      // Never past the limit, so what it carries stays on its own side of the mount.
      expect(Math.abs(turn)).toBeLessThanOrEqual(limit + 1e-12);
      // And never a jump: at most a few times as fast as the Sun moves.
      largestStep = Math.max(largestStep, Math.abs(turn - last));
      last = turn;
      // Outside the band it is exactly edge-on: a quarter turn from where a Sun-tracking drive would be, either way up.
      const edge = ((tracking + Math.PI / 2) % Math.PI + Math.PI) % Math.PI;
      const fromQuarter = Math.abs(edge - Math.PI / 2);
      if (fromQuarter > REWIND_BAND_RAD + 1e-9) expect(Math.abs(Math.sin(turn - tracking - Math.PI / 2))).toBeLessThan(1e-9);
    }
    expect(largestStep).toBeLessThan(6 * ((2 * Math.PI) / 3600));
    expect(edgeOnAngle(0)).toBeCloseTo(0, 12);
  });
});

describe('deployment', () => {
  const panel: Assembly = {
    label: 'panel', originM: [0.5, 0, 0], drive: { kind: 'hinge', axis: 'y', stowedDeg: -90, from: 0.2, to: 0.6 },
    parts: [box('panel', 'solar-cell', [1, 0, 0], [2, 1, 0.04], { massKg: 20 })]
  };
  const mast: Assembly = {
    label: 'mast', originM: [-0.5, 0, 0], mount: heading('-x'), drive: { kind: 'extend', axis: 'x', from: 0.5, to: 1 },
    parts: [
      truss('mast', 'x', [5, 0, 0], 10, [0.3, 0.3], 1, { massKg: 30 }),
      box('blanket', 'solar-cell', [5, 1, 0], [10, 1.6, 0.02], { massKg: 40 }),
      sphere('tip mass', 'dark', [10, 0, 0], 0.1, { massKg: 5 }),
      cylinder('cross beam', 'bare-metal', 'y', [10, 0, 0], 2, 0.05, { massKg: 5 })
    ]
  };
  const model = craft([panel, mast]);

  it('runs each drive over its own share of the deployment', () => {
    const at = (deployment: number) => articulate([], model, { sunBody: [1, 0, 0], deployment });
    expect(at(0)).toEqual([-90 * DEG, 0]);
    expect(at(0.2)).toEqual([-90 * DEG, 0]);
    expect(at(0.4)[0]).toBeCloseTo(-45 * DEG, 12); // halfway, where the eased motion is at its midpoint
    expect(at(0.6)[0]).toBeCloseTo(0, 12);
    expect(at(0.75)[1]).toBeCloseTo(0.5, 12);
    expect(at(1)).toEqual([0, 1]);
    // No deployment given means deployed, and no state given places everything deployed.
    expect(articulate([], model, { sunBody: [1, 0, 0] })).toEqual([0, 1]);
    expect(placeParts(model).map((part) => part.centreM)).toEqual(placeParts(model, [0, 1]).map((part) => part.centreM));
  });

  it('folds the hinged panel against the bus and swings it out', () => {
    const stowed = placeParts(model, [-90 * DEG, 1]).find((part) => part.source.label === 'panel');
    const open = placeParts(model, [0, 1]).find((part) => part.source.label === 'panel');
    if (!stowed || !open) throw new Error('no panel');
    // Turned -90° about Y the panel's length, written along +X, stands along +Z.
    expect(stowed.centreM[0]).toBeCloseTo(0.5, 12);
    expect(stowed.centreM[2]).toBeCloseTo(1, 12);
    expect(open.centreM).toEqual([1.5, 0, 0]);
  });

  it('draws a mast and its blanket out along the mast, carrying what rides on the tip', () => {
    const half = placeParts(model, [0, 0.5]);
    const find = (label: string) => {
      const part = half.find((placed) => placed.source.label === label);
      if (!part) throw new Error(`no ${label}`);
      return part;
    };
    const blanket = find('blanket');
    expect(blanket.shape.shape === 'box' && blanket.shape.sizeM[0]).toBeCloseTo(5, 12);
    expect(blanket.centreM[0]).toBeCloseTo(-0.5 - 2.5, 12); // mounted pointing along -X
    const girder = find('mast');
    expect(girder.shape.shape === 'truss' && [girder.shape.lengthM, girder.shape.bayM]).toEqual([5, 0.5]);
    // The tip mass and the cross beam move in without being squashed.
    expect(find('tip mass').centreM[0]).toBeCloseTo(-5.5, 12);
    const tip = find('tip mass').shape;
    expect(tip.shape === 'sphere' && tip.radiusM).toBe(0.1);
    const beam = find('cross beam').shape;
    expect(beam.shape === 'cylinder' && beam.lengthM).toBe(2);
    // Fully stowed it is drawn as a stub, not as nothing.
    const stub = placeParts(model, [0, 0]).find((placed) => placed.source.label === 'blanket');
    expect(stub && stub.shape.shape === 'box' && stub.shape.sizeM[0]).toBeCloseTo(0.3, 12);
    expect(envelopeM(model)[0]).toBeCloseTo(13.1, 6);
    // Measured with its drives as they stand, it is shorter by the half of the mast still stowed.
    expect(envelopeM(model, [0, 0.5])[0]).toBeCloseTo(8.1, 6);
  });

  it('keeps the mass and moves the centre of mass and the inertia as the parts move', () => {
    const stowed = massProperties(model, [-90 * DEG, 0]);
    const deployed = massProperties(model, [0, 1]);
    expect(stowed.massKg).toBeCloseTo(1_000, 9);
    expect(deployed.massKg).toBeCloseTo(1_000, 9);
    // 80 kg of mast, blanket and tip go out along -X.
    expect(deployed.centreOfMassM[0]).toBeLessThan(stowed.centreOfMassM[0] - 0.3);
    // Inertia about the axes across the mast grows many times over; about the mast itself hardly at all.
    expect(deployed.inertiaKgM2[1]).toBeGreaterThan(5 * stowed.inertiaKgM2[1]);
    expect(deployed.inertiaKgM2[2]).toBeGreaterThan(5 * stowed.inertiaKgM2[2]);
    expect(Math.abs(deployed.inertiaKgM2[0] / stowed.inertiaKgM2[0] - 1)).toBeLessThan(0.2);
  });

  it('holds a Sun-tracking drive at rest while its array is folded, when the drive says so', () => {
    const wing = (from?: number) => craft([assembly('wing', [0.5, 0, 0], [box('panel', 'solar-cell', [1, 0, 0], [2, 1, 0.02])], {
      drive: { kind: 'sun', axis: 'x', normal: 'z', ...(from === undefined ? {} : { from }) }
    })]);
    const sun = unit(0, 1, -1);
    const at = (model: SpacecraftModel, deployment: number) => articulate([], model, { sunBody: sun, deployment })[0];
    const tracking = at(wing(), 1);
    expect(Math.abs(tracking)).toBeGreaterThan(1);
    // Without a `from` the drive tracks whatever the deployment: the stations' arrays turn while their masts are drawn out.
    expect(at(wing(), 0)).toBe(tracking);
    expect(at(wing(), 0.5)).toBe(tracking);
    // With one it waits, then swings to the Sun over what is left.
    expect(at(wing(0.9), 0)).toBeCloseTo(0, 12);
    expect(at(wing(0.9), 0.9)).toBeCloseTo(0, 12);
    expect(at(wing(0.9), 0.95)).toBeCloseTo(tracking / 2, 9);
    expect(at(wing(0.9), 1)).toBe(tracking);
  });

  it('counts every part once, fixed parts first', () => {
    expect(everyPart(model).map((part) => part.label)).toEqual(['bus', 'panel', 'mast', 'blanket', 'tip mass', 'cross beam']);
    expect(placeParts(model)).toHaveLength(6);
    expect(placeParts(model)[0].rotation).toBe(IDENTITY);
  });
});

describe('the tracking angle', () => {
  it('turns the face onto the direction for every pair of axes', () => {
    const axes: Axis[] = ['x', 'y', 'z'];
    for (const axis of axes) {
      for (const normal of axes) {
        if (axis === normal) continue;
        for (const sun of SUNS) {
          const angle = trackingAngleAbout(axis, normal, sun);
          const face = facing(axisRotation(axis, angle), normal);
          const along = sun[axes.indexOf(axis)];
          // All of the Sun line that is not along the drive axis ends up along the face normal.
          expect(face[0] * sun[0] + face[1] * sun[1] + face[2] * sun[2]).toBeCloseTo(Math.sqrt(1 - along * along), 9);
        }
      }
    }
  });
});

import { describe, expect, it } from 'vitest';
import { EARTH_MU_KM3_S2 } from '../physics/constants';
import {
  ballisticCoefficientKgM2, boundingRadiusM, detachedParts, dragAreaM2, envelopeM, gravityGradientTorqueLimitNm, massProperties,
  meanProjectedAreaM2, partMassesKg, partProjectedAreaM2, principalMomentsKgM2, projectedAreaM2, spacecraftProperties,
  sunlitAreaM2, trackingAngleRad, type ArrayJoint, type Part, type SpacecraftModel
} from './spacecraftModel';

const cube: Part = { shape: 'box', label: 'cube', surface: 'bare-metal', centreM: [0, 0, 0], sizeM: [1, 1, 1] };
const brick: Part = { shape: 'box', label: 'brick', surface: 'bare-metal', centreM: [0, 0, 0], sizeM: [1, 2, 3] };

function craft(parts: Part[], joints: ArrayJoint[] = [], fields: Partial<SpacecraftModel> = {}): SpacecraftModel {
  return {
    id: 'test', name: 'Test', kind: 'generic', massKg: 100, massBasis: 'test', sources: [], assumptions: '',
    attitude: 'nadir', cd: 2.2, cr: 1.3, parts, joints, ...fields
  };
}

/** A 4 x 1 m panel along +Y on a drive about Y, cells facing +Z at angle zero. */
const wing: ArrayJoint = {
  label: 'wing', axis: 'y', cellNormal: 'z', pivotM: [0, 0, 0],
  parts: [{ shape: 'box', label: 'panel', surface: 'solar-cell', centreM: [0, 2.5, 0], sizeM: [1, 4, 0] }]
};

describe('projected area of a part', () => {
  it('is one face for a unit cube seen along an axis and sqrt(3) along its diagonal', () => {
    expect(partProjectedAreaM2(cube, [1, 0, 0])).toBeCloseTo(1, 12);
    const d = 1 / Math.sqrt(3);
    expect(partProjectedAreaM2(cube, [d, d, d])).toBeCloseTo(Math.sqrt(3), 12);
  });

  it('is 2rL side-on and pi r^2 end-on for a cylinder', () => {
    const rod: Part = { shape: 'cylinder', label: 'rod', surface: 'bare-metal', axis: 'z', centreM: [0, 0, 0], lengthM: 5, radiusM: 0.5 };
    expect(partProjectedAreaM2(rod, [1, 0, 0])).toBeCloseTo(5, 12);
    expect(partProjectedAreaM2(rod, [0, 0, 1])).toBeCloseTo(Math.PI * 0.25, 12);
  });

  // Cauchy: a convex body's mean shadow is a quarter of its surface area.
  it('averages to a quarter of the surface area for convex bodies', () => {
    expect(meanProjectedAreaM2([brick]) / (22 / 4)).toBeGreaterThan(0.995);
    expect(meanProjectedAreaM2([brick]) / (22 / 4)).toBeLessThan(1.005);
    const ball: Part = { shape: 'sphere', label: 'ball', surface: 'mirror', centreM: [0, 0, 0], radiusM: 0.3 };
    expect(meanProjectedAreaM2([ball])).toBeCloseTo(Math.PI * 0.09, 12);
  });
});

describe('array drives', () => {
  it('turn the cells to face a body-frame direction', () => {
    // Cells start facing +Z; the Sun along +X needs a quarter turn about +Y (Z goes to X).
    expect(trackingAngleRad(wing, [1, 0, 0])).toBeCloseTo(Math.PI / 2, 12);
    expect(trackingAngleRad(wing, [0, 0, 1])).toBeCloseTo(0, 12);
    expect(trackingAngleRad(wing, [0, 0, -1])).toBeCloseTo(Math.PI, 12);
    const aboutZ: ArrayJoint = { ...wing, axis: 'z', cellNormal: 'y' };
    // About +Z, +Y turns toward -X.
    expect(trackingAngleRad(aboutZ, [-1, 0, 0])).toBeCloseTo(Math.PI / 2, 12);
  });

  it('present the full panel when turned to the viewing direction and nothing when edge-on', () => {
    const model = craft([], [wing]);
    const quarter = trackingAngleRad(wing, [1, 0, 0]);
    expect(projectedAreaM2(model, [1, 0, 0], [quarter])).toBeCloseTo(4, 12);
    expect(projectedAreaM2(model, [1, 0, 0], [0])).toBeCloseTo(0, 12);
    expect(projectedAreaM2(model, [0, 0, 1], [0])).toBeCloseTo(4, 12);
  });

  it('average to 2/pi of the panel over a turn of a Sun-tracking drive, and half that when feathered in shadow', () => {
    const tracking = craft([], [wing]);
    expect(dragAreaM2(tracking)).toBeCloseTo((4 * 2) / Math.PI, 1);
    expect(dragAreaM2(craft([], [wing], { feathersInShadow: true }))).toBeCloseTo(4 / Math.PI, 1);
    expect(sunlitAreaM2(tracking)).toBeCloseTo(4, 12);
  });
});

describe('mass properties', () => {
  it('keeps stated part masses and spreads the rest by volume and density factor', () => {
    const light: Part = { ...cube, label: 'light', centreM: [2, 0, 0], densityFactor: 0.5 };
    const stated: Part = { ...cube, label: 'stated', centreM: [4, 0, 0], massKg: 40 };
    const masses = partMassesKg(craft([cube, light, stated]));
    expect(masses.get(stated)).toBe(40);
    expect(masses.get(cube)).toBeCloseTo(40, 12);
    expect(masses.get(light)).toBeCloseTo(20, 12);
    expect(() => partMassesKg(craft([{ ...cube, massKg: 500 }]))).toThrow(RangeError);
  });

  it('gives the textbook inertia of a box, a solid cylinder, a thin tube and a sphere', () => {
    const box = massProperties(craft([brick])).inertiaKgM2;
    expect(box[0]).toBeCloseTo((100 * (4 + 9)) / 12, 9);
    expect(box[1]).toBeCloseTo((100 * (1 + 9)) / 12, 9);
    expect(box[2]).toBeCloseTo((100 * (1 + 4)) / 12, 9);
    const rod: Part = { shape: 'cylinder', label: 'rod', surface: 'bare-metal', axis: 'x', centreM: [0, 0, 0], lengthM: 6, radiusM: 1 };
    const solid = massProperties(craft([rod])).inertiaKgM2;
    expect(solid[0]).toBeCloseTo(50, 9);
    expect(solid[1]).toBeCloseTo((100 * (3 + 36)) / 12, 9);
    const tube = massProperties(craft([{ ...rod, hollow: true }])).inertiaKgM2;
    expect(tube[0]).toBeCloseTo(100, 9);
    expect(tube[2]).toBeCloseTo((100 * (6 + 36)) / 12, 9);
    const ball: Part = { shape: 'sphere', label: 'ball', surface: 'mirror', centreM: [0, 0, 0], radiusM: 2 };
    expect(massProperties(craft([ball])).inertiaKgM2[0]).toBeCloseTo(0.4 * 100 * 4, 9);
  });

  it('moves the centre of mass and adds the parallel-axis term for offset parts', () => {
    const left: Part = { ...cube, centreM: [-3, 0, 0] };
    const right: Part = { ...cube, centreM: [3, 0, 0] };
    const properties = massProperties(craft([left, right]));
    expect(properties.centreOfMassM).toEqual([0, 0, 0]);
    // Two 50 kg unit cubes 3 m either side: Iyy = 2 * 50 * (1/6 + 9).
    expect(properties.inertiaKgM2[1]).toBeCloseTo(100 * (1 / 6 + 9), 9);
    expect(properties.inertiaKgM2[0]).toBeCloseTo(100 / 6, 9);
    const shifted = massProperties(craft([{ ...cube, centreM: [1, 2, 3] }]));
    expect(shifted.centreOfMassM).toEqual([1, 2, 3]);
    expect(shifted.inertiaKgM2[3]).toBeCloseTo(0, 12);
  });

  it('finds principal moments of a tensor with products of inertia', () => {
    // A dumbbell along the x = y diagonal: two point-like masses.
    const tiny = 1e-6;
    const a: Part = { shape: 'sphere', label: 'a', surface: 'mirror', centreM: [1, 1, 0], radiusM: tiny };
    const b: Part = { shape: 'sphere', label: 'b', surface: 'mirror', centreM: [-1, -1, 0], radiusM: tiny };
    const moments = principalMomentsKgM2(massProperties(craft([a, b])).inertiaKgM2).sort((p, q) => p - q);
    expect(moments[0]).toBeCloseTo(0, 6);
    expect(moments[1]).toBeCloseTo(200, 6);
    expect(moments[2]).toBeCloseTo(200, 6);
  });

  it('bounds the gravity-gradient torque by (3 mu / 2 r^3)(Imax - Imin)', () => {
    const rod: Part = { shape: 'cylinder', label: 'rod', surface: 'bare-metal', axis: 'z', centreM: [0, 0, 0], lengthM: 10, radiusM: 0.1 };
    const properties = massProperties(craft([rod]));
    const [low, , high] = principalMomentsKgM2(properties.inertiaKgM2).sort((p, q) => p - q);
    const radiusKm = 6_778;
    // mu/r^3 has units 1/s^2 whether r is in km or m.
    const expected = 1.5 * (EARTH_MU_KM3_S2 / radiusKm ** 3) * (high - low);
    expect(gravityGradientTorqueLimitNm(properties, radiusKm, EARTH_MU_KM3_S2)).toBeCloseTo(expected, 12);
    expect(expected).toBeGreaterThan(1e-3);
    expect(expected).toBeLessThan(2e-3);
  });
});

describe('size', () => {
  it('reports the envelope and a bounding radius that holds every part', () => {
    const model = craft([brick], [wing]);
    expect(envelopeM(model)).toEqual([1, 5.5, 3]);
    expect(boundingRadiusM(model)).toBeCloseTo(Math.hypot(0.5, 4.5, 0), 12);
  });

  it('finds a part that touches nothing, through a chain of touching parts', () => {
    const boom: Part = { shape: 'box', label: 'boom', surface: 'bare-metal', centreM: [1.5, 0, 0], sizeM: [2, 0.1, 0.1] };
    const dishAt = (x: number): Part => (
      { shape: 'dish', label: 'dish', surface: 'white-paint', axis: 'x', facing: 1, centreM: [x, 0, 0], radiusM: 0.5, depthM: 0.2 }
    );
    // The boom runs from the cube's face (x = 0.5) to x = 2.5; a dish 0.2 m deep centred on 2.6 starts there.
    expect(detachedParts(craft([cube, boom, dishAt(2.6)]))).toEqual([]);
    expect(detachedParts(craft([cube, boom, dishAt(2.9)])).map((part) => part.label)).toEqual(['dish']);
    // Without the boom the dish hangs 2 m off the cube; a panel on a drive counts like any other part.
    expect(detachedParts(craft([cube, dishAt(2.6)])).map((part) => part.label)).toEqual(['dish']);
    expect(detachedParts(craft([cube], [wing]))).toEqual([]);
    const far: ArrayJoint = { ...wing, parts: [{ ...wing.parts[0], centreM: [0, 3.5, 0] }] };
    expect(detachedParts(craft([cube], [far])).map((part) => part.label)).toEqual(['panel']);
  });

  it('derives the force-model numbers and the ballistic coefficient', () => {
    const properties = spacecraftProperties(craft([cube]));
    expect(properties).toEqual({ massKg: 100, dragAreaM2: 1, cd: 2.2, srpAreaM2: meanProjectedAreaM2([cube]), cr: 1.3 });
    expect(ballisticCoefficientKgM2(properties)).toBeCloseTo(100 / 2.2, 12);
  });
});

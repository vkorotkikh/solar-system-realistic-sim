import type { ThrusterRole } from '../control/actuators';
import type { SpacecraftProperties } from '../physics/forceModel';
import type { ReadonlyVec3, Vec3 } from '../physics/vec';
import {
  articulate, bodyAssemblies, everyPart, placeParts, rotate, rotateBack, trackingAngleAbout, type PlacedPart
} from './assembly';
import { shadedAreaM2 } from './shading';
import { solidMeasure, solidShadowM2 } from './solids';

/**
 * A spacecraft as a handful of axis-aligned solids, in metres, in its body
 * frame. The same parts draw the 3D model and give the physics its numbers:
 * mass, centre of mass, inertia, and the areas the air and sunlight push on
 * (the "box-wing" picture orbit analysts use). Parts never shade each other
 * here, so areas of a cluttered spacecraft come out somewhat high.
 *
 * Body frame of a spacecraft that keeps one face to the Earth: +X along the
 * flight direction, +Z toward the Earth, +Y completing the right-handed set
 * (opposite the orbit's angular momentum).
 */
export type Axis = 'x' | 'y' | 'z';

export type Surface =
  | 'gold-foil' | 'silver-foil' | 'white-paint' | 'bare-metal' | 'solar-cell'
  | 'radiator' | 'dark' | 'truss' | 'orange-foam' | 'mirror'
  // The amber back of a flexible array blanket, the grey-green blankets of Soyuz and Progress, a docking ring.
  | 'array-back' | 'blanket-grey' | 'ring'
  // Inside a spacecraft: black-anodised equipment boxes, bare titanium tanks, carbon-fibre structure,
  // the black blanket of an optical bench, copper of a heat pipe or a harness.
  | 'black-box' | 'titanium' | 'composite' | 'black-blanket' | 'copper';

/**
 * The subsystem a part belongs to. The mass budget is added up by these, and
 * the inspector lists parts under them.
 */
export type PartGroup =
  | 'structure' | 'propulsion' | 'attitude' | 'power' | 'thermal' | 'payload' | 'communications' | 'avionics';

interface PartCommon {
  label: string;
  surface: Surface;
  /** Centre of the solid, body frame, m. */
  centreM: ReadonlyVec3;
  /** This part's own mass, when a source gives it. */
  massKg?: number;
  /** Mass per volume relative to a filled equipment box (1). Thin panels and open truss are lighter. */
  densityFactor?: number;
  /**
   * Share of this part's shadow that counts toward the drag and sunlight
   * areas. Zero for a layer that lies against another part, such as the
   * backing of a blanket, which would otherwise be counted twice. Default 1.
   */
  areaFactor?: number;
  group?: PartGroup;
  /**
   * Outer closure: a panel or a blanket that hides what is inside. It is left
   * out when the hull is opened to show the equipment.
   */
  skin?: boolean;
  /** Small detail, drawn only once the spacecraft is large on screen. */
  fine?: boolean;
}

/**
 * A box drawn as strips side by side: the pleats of a blanket, the hinged
 * panels of a radiator. The strips run across `along`, with `gapM` between
 * them, each leaning `tiltDeg` one way and the next the other like a
 * concertina. The physics takes the plain box.
 */
export interface Strips {
  along: Axis;
  count: number;
  gapM: number;
  tiltDeg?: number;
}

export interface BoxPart extends PartCommon {
  shape: 'box';
  /** Full lengths along body x, y, z, m. */
  sizeM: ReadonlyVec3;
  strips?: Strips;
}

export interface CylinderPart extends PartCommon {
  shape: 'cylinder';
  axis: Axis;
  lengthM: number;
  radiusM: number;
  /** Radius at the +axis end, for a cone or a nozzle. Default: radiusM. */
  endRadiusM?: number;
  /** A thin-walled tank or stage, not a solid: changes the inertia only. */
  hollow?: boolean;
  /** Drawn without end caps: a nozzle or a telescope tube. */
  openEnded?: boolean;
  /** Flat sides around the axis, for a six- or eight-sided structure. Default: round. */
  sides?: number;
  /** Turn of those sides about the axis, degrees. At zero a corner lies on the first of the two cross axes. */
  phaseDeg?: number;
}

/** A point of an outline in the two axes across a part's own axis, taken in x, y, z order, m. */
export type Point2 = readonly [number, number];

/** An open lattice girder: a longeron along each corner of its section, with battens and diagonals. */
export interface TrussPart extends PartCommon {
  shape: 'truss';
  axis: Axis;
  lengthM: number;
  /** Cross-section, m, along the other two body axes in x, y, z order. */
  sectionM: readonly [number, number];
  /** Length of one bay, m. */
  bayM: number;
  /** Thickness of a member, m. Default 0.06. */
  memberM?: number;
  /**
   * The corners of the cross-section in the two cross axes, m, about the
   * centre line: a longeron runs along each. Default: the four corners of
   * `sectionM`, which must still give the box that holds the outline.
   */
  outline?: readonly Point2[];
}

export interface SpherePart extends PartCommon {
  shape: 'sphere';
  radiusM: number;
}

export interface DishPart extends PartCommon {
  shape: 'dish';
  /** The dish looks along +axis or -axis. */
  axis: Axis;
  facing: 1 | -1;
  radiusM: number;
  depthM: number;
}

export interface LoftSection {
  /** Place along the part's axis from its centre, m. */
  atM: number;
  /** The outline there: convex, with as many corners as every other section, in the same order. */
  outline: readonly Point2[];
}

/**
 * A hull section: outlines joined by flat faces along an axis, the way plating
 * is lofted between frames. Closed by flat ends, or with `wallM` a shell of
 * that thickness open at both ends. `centreM` is the middle of the box that
 * holds it.
 */
export interface LoftPart extends PartCommon {
  shape: 'loft';
  axis: Axis;
  sections: readonly LoftSection[];
  wallM?: number;
}

/**
 * An outline turned about an axis: a tank with its domes, a nozzle bell, a
 * wheel in its housing, a baffle. `centreM` is on the axis, at the middle of
 * the part's length.
 */
export interface RevolvePart extends PartCommon {
  shape: 'revolve';
  axis: Axis;
  /**
   * Points (place along the axis, radius), m, in order. A profile that starts
   * and ends on the axis, or returns to its first point, bounds a solid. Any
   * other is a thin shell, drawn on both sides.
   */
  profile: readonly Point2[];
  /** Flat sides around the axis. Default 24. */
  sides?: number;
  /** Shade the profile as one curve instead of creasing it at each point: a dome. */
  smooth?: boolean;
  /** Thickness a thin shell is weighed at, m. Default 2 mm. */
  shellM?: number;
}

/** A round bar between two points: a strut, a pipe, a boom at any angle. */
export interface RodPart extends PartCommon {
  shape: 'rod';
  /** From one end to the other, m. `centreM` is the middle. */
  spanM: ReadonlyVec3;
  radiusM: number;
  /** Flat sides around it. Default 8. */
  sides?: number;
}

export type Part = BoxPart | CylinderPart | SpherePart | DishPart | TrussPart | LoftPart | RevolvePart | RodPart;

/** A thruster where it is bolted on: the physics fires it from here and the plume leaves the drawn nozzle. */
export interface ThrusterFitting {
  label: string;
  /** Centre of the nozzle's exit, body frame, m. */
  positionM: ReadonlyVec3;
  /** The way the jet leaves, unit vector. The spacecraft is pushed the other way. */
  exhaust: ReadonlyVec3;
  /**
   * Thrust, N, and specific impulse, s, where the model knows them. A bus
   * fitted out to a usual layout leaves them to the hardware table, which
   * rates the thrusters it finds here.
   */
  thrustN?: number;
  ispS?: number;
  role: ThrusterRole;
}

/** A reaction wheel where it is bolted on. */
export interface WheelFitting {
  label: string;
  /** Centre of the rotor, body frame, m. */
  positionM: ReadonlyVec3;
  /** Spin axis, unit vector. */
  axis: ReadonlyVec3;
}

/**
 * The steering hardware as placed in the model. When a model carries these,
 * the control physics uses exactly these thrusters and wheel axes, so what is
 * drawn is what acts.
 */
export interface Fittings {
  thrusters: readonly ThrusterFitting[];
  wheels: readonly WheelFitting[];
}

/** Parts that turn together about one body axis: a solar array on its drive. */
export interface ArrayJoint {
  label: string;
  /** The drive axis, body frame. */
  axis: Axis;
  /** The side the cells face when the drive angle is zero. Must differ from `axis`. */
  cellNormal: Axis;
  /** A point on the drive axis, m. */
  pivotM: ReadonlyVec3;
  /** False for an array held at angle zero instead of following the Sun. Default true. */
  tracksSun?: boolean;
  parts: readonly Part[];
}

/** A fixed turn about one axis of the frame it is applied in, right-handed, degrees. */
export interface Turn {
  axis: Axis;
  deg: number;
}

/**
 * What moves an assembly about its origin.
 *
 * `sun`: turns about `axis` until the face `normal` looks at the Sun as far as
 * one axis allows. Two of them in a chain, the outer one's `normal` square to
 * the inner one's axis, point a wing fully at the Sun: the alpha and beta
 * joints of the International Space Station.
 * `edge-on`: the same drive a quarter turn on, for a radiator that keeps its
 * faces away from the Sun. With a `from`, either holds at rest until the
 * spacecraft's deployment reaches it and turns to the Sun over the rest.
 * `hinge`: unfolds from `stowedDeg` to `deployedDeg` (default 0) while the
 * spacecraft's deployment runs from `from` to `to` (default 0 to 1).
 * `extend`: draws out along `axis` from nothing to full length over the same
 * span: a mast with its blanket. It can hold parts but no further assemblies.
 * `held`: able to turn, kept at zero.
 */
export type JointDrive =
  | { kind: 'sun' | 'edge-on'; axis: Axis; normal: Axis; from?: number }
  | { kind: 'hinge'; axis: Axis; stowedDeg: number; deployedDeg?: number; from?: number; to?: number }
  | { kind: 'extend'; axis: Axis; from?: number; to?: number }
  | { kind: 'held'; axis: Axis };

/**
 * Parts that move together, in a frame of their own: an origin in the parent's
 * frame, fixed mounting turns, then the drive's motion about the origin.
 * Assemblies nest, so a wing can sit on a gimbal that sits on a rotating truss.
 */
export interface Assembly {
  label: string;
  /** Origin in the parent's frame, m. */
  originM: ReadonlyVec3;
  /** Fixed turns from the parent's frame, applied in order, each about the axes as already turned. */
  mount?: readonly Turn[];
  drive?: JointDrive;
  /** Parts, centred in this assembly's frame. */
  parts: readonly Part[];
  children?: readonly Assembly[];
}

/**
 * How the spacecraft holds itself. `nadir`: one face to the Earth, +X forward.
 * `yaw-steering`: +Z to the Earth while turning about it so the array axis
 * stays square to the Sun (navigation satellites). `inertial`: fixed against
 * the stars. `spin`: turning about body +Z, held along the Earth's pole.
 * `tumbling`: uncontrolled, turning about a fixed axis.
 */
export type AttitudeMode = 'nadir' | 'yaw-steering' | 'inertial' | 'spin' | 'tumbling';

export type SpacecraftKind =
  | 'station' | 'observatory' | 'communications' | 'navigation' | 'earth-observation'
  | 'weather' | 'relay' | 'science' | 'geodesy' | 'cubesat' | 'rocket-body' | 'debris' | 'generic';

export interface SpacecraftModel {
  id: string;
  name: string;
  kind: SpacecraftKind;
  /** Mass the physics uses, kg, and what kind of figure it is. */
  massKg: number;
  massBasis: string;
  /** Pages the published mass and sizes were read from. */
  sources: readonly string[];
  /** What was chosen for the model because no source gave it. */
  assumptions: string;
  attitude: AttitudeMode;
  /** One turn of a spinning or tumbling body, s. */
  spinPeriodS?: number;
  /** Arrays are turned edge-on to the flight direction while in Earth's shadow (the ISS "night glider" mode). */
  feathersInShadow?: boolean;
  /** Drag coefficient on the projected area. */
  cd: number;
  /** Radiation pressure coefficient: 1 absorbs all light, 2 reflects it straight back. */
  cr: number;
  parts: readonly Part[];
  joints: readonly ArrayJoint[];
  /** Moving or tilted groups of parts beyond the simple array drives of `joints`. */
  assemblies?: readonly Assembly[];
  /** Thrusters and wheels where they sit, for a model built down to its equipment. */
  fittings?: Fittings;
  /**
   * A plain stand-in that is drawn while the spacecraft is small on screen.
   * The physics always takes this model, never the stand-in.
   */
  distant?: SpacecraftModel;
}

const AXIS_INDEX: Record<Axis, 0 | 1 | 2> = { x: 0, y: 1, z: 2 };
const SAMPLES_AROUND = 24;

export function axisIndex(axis: Axis): 0 | 1 | 2 {
  return AXIS_INDEX[axis];
}

function meanRadiusM(part: CylinderPart): number {
  return (part.radiusM + (part.endRadiusM ?? part.radiusM)) / 2;
}

/** The two axes across a part's own axis, in x, y, z order. */
function crossAxes(axis: Axis): [0 | 1 | 2, 0 | 1 | 2] {
  return axis === 'x' ? [1, 2] : axis === 'y' ? [0, 2] : [0, 1];
}

/** The corners of a girder's cross-section in its two cross axes, m. */
export function trussCorners(part: TrussPart): readonly Point2[] {
  if (part.outline) return part.outline;
  const [a, b] = [part.sectionM[0] / 2, part.sectionM[1] / 2];
  return [[-a, -b], [a, -b], [a, b], [-a, b]];
}

/**
 * The members of a lattice girder as line segments about its centre, m: a
 * longeron along each corner, a ring of battens at every bay boundary, and
 * one diagonal across each face of each bay, leaning the other way in the
 * next bay.
 */
export function trussMembers(part: TrussPart): Array<[Vec3, Vec3]> {
  const a = AXIS_INDEX[part.axis];
  const [u, v] = crossAxes(part.axis);
  const bays = Math.max(1, Math.round(part.lengthM / part.bayM));
  const corners = trussCorners(part);
  const count = corners.length;
  const at = (corner: number, station: number): Vec3 => {
    const point: Vec3 = [0, 0, 0];
    point[a] = -part.lengthM / 2 + (station * part.lengthM) / bays;
    point[u] = corners[corner % count][0];
    point[v] = corners[corner % count][1];
    return point;
  };
  const members: Array<[Vec3, Vec3]> = [];
  for (let corner = 0; corner < count; corner += 1) members.push([at(corner, 0), at(corner, bays)]);
  for (let station = 0; station <= bays; station += 1) {
    for (let corner = 0; corner < count; corner += 1) members.push([at(corner, station), at(corner + 1, station)]);
  }
  for (let bay = 0; bay < bays; bay += 1) {
    for (let corner = 0; corner < count; corner += 1) {
      members.push(bay % 2 === 0 ? [at(corner, bay), at(corner + 1, bay + 1)] : [at(corner + 1, bay), at(corner, bay + 1)]);
    }
  }
  return members;
}

/** Default thickness of a lattice member, m. */
export const TRUSS_MEMBER_M = 0.06;

export function partVolumeM3(part: Part): number {
  switch (part.shape) {
    case 'box':
      return part.sizeM[0] * part.sizeM[1] * part.sizeM[2];
    case 'cylinder': {
      const a = part.radiusM;
      const b = part.endRadiusM ?? part.radiusM;
      return (Math.PI * part.lengthM * (a * a + a * b + b * b)) / 3;
    }
    case 'sphere':
      return (4 / 3) * Math.PI * part.radiusM ** 3;
    case 'dish':
      // A thin shell: its face area times a nominal 2 cm.
      return Math.PI * part.radiusM * part.radiusM * 0.02;
    case 'truss': {
      const thickness = part.memberM ?? TRUSS_MEMBER_M;
      let length = 0;
      for (const [from, to] of trussMembers(part)) length += Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
      return length * thickness * thickness;
    }
    case 'loft':
    case 'revolve':
      return solidMeasure(part).volumeM3;
    case 'rod':
      return Math.PI * part.radiusM * part.radiusM * Math.hypot(part.spanM[0], part.spanM[1], part.spanM[2]);
  }
}

/** Shadow area of one part seen along a unit direction, m², times its `areaFactor`. */
export function partProjectedAreaM2(part: Part, direction: ReadonlyVec3): number {
  const factor = part.areaFactor ?? 1;
  return factor === 0 ? 0 : factor * shapeProjectedAreaM2(part, direction);
}

function shapeProjectedAreaM2(part: Part, direction: ReadonlyVec3): number {
  switch (part.shape) {
    case 'box': {
      const [sx, sy, sz] = part.sizeM;
      return Math.abs(direction[0]) * sy * sz + Math.abs(direction[1]) * sx * sz + Math.abs(direction[2]) * sx * sy;
    }
    case 'cylinder': {
      const along = Math.abs(direction[AXIS_INDEX[part.axis]]);
      const across = Math.sqrt(Math.max(0, 1 - along * along));
      const widest = Math.max(part.radiusM, part.endRadiusM ?? part.radiusM);
      return 2 * meanRadiusM(part) * part.lengthM * across + Math.PI * widest * widest * along;
    }
    case 'sphere':
      return Math.PI * part.radiusM * part.radiusM;
    case 'dish': {
      const along = Math.abs(direction[AXIS_INDEX[part.axis]]);
      const across = Math.sqrt(Math.max(0, 1 - along * along));
      // Face-on it is a disc; edge-on, the bowl's side profile (a parabolic segment).
      return Math.PI * part.radiusM * part.radiusM * along + (4 / 3) * part.radiusM * part.depthM * across;
    }
    case 'truss': {
      // Each member is a thin rod; members do not shade each other.
      const thickness = part.memberM ?? TRUSS_MEMBER_M;
      let area = 0;
      for (const [from, to] of trussMembers(part)) {
        const dx = to[0] - from[0];
        const dy = to[1] - from[1];
        const dz = to[2] - from[2];
        const along = dx * direction[0] + dy * direction[1] + dz * direction[2];
        area += thickness * Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - along * along));
      }
      return area;
    }
    case 'loft':
    case 'revolve':
      return solidShadowM2(part, direction);
    case 'rod': {
      const [sx, sy, sz] = part.spanM;
      const along = Math.abs(sx * direction[0] + sy * direction[1] + sz * direction[2]);
      const length = Math.hypot(sx, sy, sz);
      const across = Math.sqrt(Math.max(0, length * length - along * along));
      return 2 * part.radiusM * across + (length > 0 ? (Math.PI * part.radiusM * part.radiusM * along) / length : 0);
    }
  }
}

function sumProjected(parts: readonly Part[], direction: ReadonlyVec3): number {
  let area = 0;
  for (const part of parts) area += partProjectedAreaM2(part, direction);
  return area;
}

/** Rotate a direction about a body axis by an angle (right-handed). */
function rotateAbout(axis: Axis, angleRad: number, v: ReadonlyVec3): Vec3 {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  if (axis === 'x') return [v[0], c * v[1] - s * v[2], s * v[1] + c * v[2]];
  if (axis === 'y') return [c * v[0] + s * v[2], v[1], -s * v[0] + c * v[2]];
  return [c * v[0] - s * v[1], s * v[0] + c * v[1], v[2]];
}

/** Shadow area of parts placed in the body frame, along a body-frame unit direction, m². */
function placedProjectedAreaM2(placed: readonly PlacedPart[], direction: ReadonlyVec3): number {
  let area = 0;
  for (const { shape, rotation } of placed) area += partProjectedAreaM2(shape, rotateBack(rotation, direction));
  return area;
}

/**
 * Shadow area of the whole spacecraft along a body-frame unit direction, with
 * each drive in the given state (radians, in drive order: the array joints
 * first; default zero, masts out and hinges open).
 */
export function projectedAreaM2(model: SpacecraftModel, direction: ReadonlyVec3, driveStates: readonly number[] = []): number {
  return placedProjectedAreaM2(placeParts(model, driveStates), direction);
}

/**
 * Shadow area of the whole spacecraft along a body-frame unit direction with
 * its parts hiding one another: what the air flow or the sunlight meets. See
 * `shading.ts`. `projectedAreaM2` is the plain sum of the parts' own shadows.
 */
export function shadowAreaM2(model: SpacecraftModel, direction: ReadonlyVec3, driveStates: readonly number[] = []): number {
  return shadedAreaM2(placeParts(model, driveStates), direction);
}

/** Shadow area with parts hiding one another, averaged over every viewing direction, the drives at rest. */
function meanShadowAreaM2(model: SpacecraftModel): number {
  const placed = placeParts(model);
  let total = 0;
  for (const direction of SPHERE_DIRECTIONS) total += shadedAreaM2(placed, direction);
  return total / SPHERE_DIRECTIONS.length;
}

/** Drive angle that turns a joint's cells as far toward a body-frame direction as its one axis allows. */
export function trackingAngleRad(joint: ArrayJoint, towardBody: ReadonlyVec3): number {
  return trackingAngleAbout(joint.axis, joint.cellNormal, towardBody);
}

/** Evenly spread unit directions over the sphere (a Fibonacci spiral). */
function sphereDirections(count: number): Vec3[] {
  const golden = Math.PI * (3 - Math.sqrt(5));
  const directions: Vec3[] = [];
  for (let i = 0; i < count; i += 1) {
    const z = 1 - (2 * i + 1) / count;
    const ring = Math.sqrt(1 - z * z);
    directions.push([ring * Math.cos(golden * i), ring * Math.sin(golden * i), z]);
  }
  return directions;
}

const SPHERE_DIRECTIONS = sphereDirections(96);

/** Shadow area averaged over every viewing direction: what a tumbling body presents. */
export function meanProjectedAreaM2(parts: readonly Part[]): number {
  let total = 0;
  for (const direction of SPHERE_DIRECTIONS) total += sumProjected(parts, direction);
  return total / SPHERE_DIRECTIONS.length;
}

/** Every part as written. Good for what does not depend on where a part sits or how it is turned. */
function allParts(model: SpacecraftModel): Part[] {
  return everyPart(model);
}

/** Cell-side face area of a joint's parts, m². */
function faceAreaM2(joint: ArrayJoint): number {
  const normal: Vec3 = [0, 0, 0];
  normal[AXIS_INDEX[joint.cellNormal]] = 1;
  return sumProjected(joint.parts, normal);
}

/** Mean over a full turn of the drive of the joint's shadow area along a direction. */
function jointAreaAveragedOverDriveM2(joint: ArrayJoint, direction: ReadonlyVec3): number {
  let total = 0;
  for (let i = 0; i < SAMPLES_AROUND; i += 1) {
    total += sumProjected(joint.parts, rotateAbout(joint.axis, (-2 * Math.PI * i) / SAMPLES_AROUND, direction));
  }
  return total / SAMPLES_AROUND;
}

/** Where the Sun stands in the body frame through one orbit of an Earth-pointing spacecraft, the Sun in the orbit plane. */
const SUN_AROUND_ORBIT: ReadonlyVec3[] = Array.from({ length: SAMPLES_AROUND }, (_, i) => {
  const angle = (2 * Math.PI * i) / SAMPLES_AROUND;
  return [Math.cos(angle), 0, Math.sin(angle)] as const;
});
const FLOW_AHEAD: ReadonlyVec3 = [1, 0, 0];

/**
 * Drag area of a model with assemblies, m²: the mean over one orbit of the
 * shadow it casts along the flow, parts hiding one another, each drive where
 * its law puts it as the Sun goes round. An array that feathers in shadow is edge-on to the flow for the
 * half of the orbit with the Sun on the Earth's side. For `yaw-steering` and
 * `spin` the flow also swings around body +Z.
 */
function dragAreaOverOrbitM2(model: SpacecraftModel): number {
  const flows: ReadonlyVec3[] = model.attitude === 'nadir'
    ? [FLOW_AHEAD]
    : Array.from({ length: SAMPLES_AROUND }, (_, i) => {
      const angle = (2 * Math.PI * i) / SAMPLES_AROUND;
      return [Math.cos(angle), Math.sin(angle), 0] as const;
    });
  const state: number[] = [];
  let total = 0;
  for (const sunBody of SUN_AROUND_ORBIT) {
    // Body +Z points at the Earth: the Sun is behind it while its direction has a +Z part.
    const feathered = Boolean(model.feathersInShadow) && sunBody[2] > 1e-9;
    const placed = placeParts(model, articulate(state, model, { sunBody, flowBody: FLOW_AHEAD, feathered }));
    for (const flow of flows) total += shadedAreaM2(placed, flow);
  }
  return total / (SUN_AROUND_ORBIT.length * flows.length);
}

/**
 * Sunlit area of a model with assemblies, m²: the mean of the shadow it casts
 * along the Sun line, the drives following the Sun. An Earth-pointing
 * spacecraft sees the Sun go once round it per orbit; one that holds itself
 * against the stars, or spins, is averaged over every Sun direction.
 */
function sunlitAreaOverOrbitM2(model: SpacecraftModel): number {
  const suns = model.attitude === 'nadir' || model.attitude === 'yaw-steering' ? SUN_AROUND_ORBIT : SPHERE_DIRECTIONS;
  const state: number[] = [];
  let total = 0;
  for (const sunBody of suns) total += shadedAreaM2(placeParts(model, articulate(state, model, { sunBody })), sunBody);
  return total / suns.length;
}

/**
 * Area the air flow sees, averaged over an orbit, m².
 *
 * `nadir`: the fixed parts seen from ahead (+X); each array averaged over a
 * full turn of its Sun-tracking drive (or over half a turn plus edge-on for
 * the other half when it feathers in shadow), and a fixed array as it sits.
 * `yaw-steering` and `spin`: the
 * flow direction also swings around body +Z. `inertial` and `tumbling`: the
 * average over all directions.
 */
export function dragAreaM2(model: SpacecraftModel): number {
  if (model.attitude === 'inertial' || model.attitude === 'tumbling') {
    return model.assemblies ? meanShadowAreaM2(model) : meanProjectedAreaM2(allParts(model));
  }
  if (model.assemblies) return dragAreaOverOrbitM2(model);
  const flows: Vec3[] = [];
  if (model.attitude === 'nadir') flows.push([1, 0, 0]);
  else for (let i = 0; i < SAMPLES_AROUND; i += 1) {
    const angle = (2 * Math.PI * i) / SAMPLES_AROUND;
    flows.push([Math.cos(angle), Math.sin(angle), 0]);
  }
  let total = 0;
  for (const flow of flows) {
    let area = sumProjected(model.parts, flow);
    for (const joint of model.joints) {
      if (joint.tracksSun === false) {
        area += sumProjected(joint.parts, flow);
        continue;
      }
      const tracking = jointAreaAveragedOverDriveM2(joint, flow);
      if (!model.feathersInShadow) area += tracking;
      else {
        // Edge-on: the smallest shadow the drive can offer this flow.
        let least = Infinity;
        for (let i = 0; i < SAMPLES_AROUND; i += 1) {
          least = Math.min(least, sumProjected(joint.parts, rotateAbout(joint.axis, (-2 * Math.PI * i) / SAMPLES_AROUND, flow)));
        }
        area += (tracking + least) / 2;
      }
    }
    total += area;
  }
  return total / flows.length;
}

/** Area sunlight falls on, m²: Sun-tracking arrays face-on, everything else averaged over all directions. */
export function sunlitAreaM2(model: SpacecraftModel): number {
  if (model.attitude === 'tumbling') return model.assemblies ? meanShadowAreaM2(model) : meanProjectedAreaM2(allParts(model));
  if (model.assemblies) return sunlitAreaOverOrbitM2(model);
  let area = meanProjectedAreaM2(model.parts);
  for (const joint of model.joints) {
    area += joint.tracksSun === false ? meanProjectedAreaM2(joint.parts) : faceAreaM2(joint);
  }
  return area;
}

const PROPERTIES = new WeakMap<SpacecraftModel, SpacecraftProperties>();

/** What the forces need of a model. Worked out once for each model: the areas take a shadow for every step round the orbit. */
export function spacecraftProperties(model: SpacecraftModel): SpacecraftProperties {
  let properties = PROPERTIES.get(model);
  if (!properties) {
    properties = Object.freeze({
      massKg: model.massKg,
      dragAreaM2: dragAreaM2(model),
      cd: model.cd,
      srpAreaM2: sunlitAreaM2(model),
      cr: model.cr
    });
    PROPERTIES.set(model, properties);
  }
  return properties;
}

/** Mass over drag area times drag coefficient, kg/m²: the higher, the slower the decay. */
export function ballisticCoefficientKgM2(properties: SpacecraftProperties): number {
  return properties.massKg / (properties.cd * properties.dragAreaM2);
}

export interface MassProperties {
  massKg: number;
  centreOfMassM: Vec3;
  /**
   * About the centre of mass, body axes, kg m²: the moments Ixx, Iyy, Izz, then
   * the products Σm·x·y, Σm·x·z, Σm·y·z. The inertia tensor's off-diagonal
   * entries are minus these products.
   */
  inertiaKgM2: [number, number, number, number, number, number];
}

/** Mass of every part: stated masses are kept, the rest of the total is spread by volume times density factor. */
export function partMassesKg(model: SpacecraftModel): Map<Part, number> {
  const parts = allParts(model);
  let stated = 0;
  let weight = 0;
  for (const part of parts) {
    if (part.massKg !== undefined) stated += part.massKg;
    else weight += partVolumeM3(part) * (part.densityFactor ?? 1);
  }
  // Stated masses that are shares of a total add up to it only to rounding.
  const slack = 1e-9 * model.massKg;
  const rest = Math.abs(model.massKg - stated) <= slack ? 0 : model.massKg - stated;
  if (rest < 0 || (rest > 0 && weight <= 0)) {
    throw new RangeError(`${model.id}: part masses (${stated} kg) do not fit the total (${model.massKg} kg)`);
  }
  const masses = new Map<Part, number>();
  for (const part of parts) {
    masses.set(part, part.massKg ?? (rest * partVolumeM3(part) * (part.densityFactor ?? 1)) / weight);
  }
  return masses;
}

/** Principal moments of one part about its own centre, along body x, y, z, for unit mass. */
function unitInertia(part: Part): Vec3 {
  switch (part.shape) {
    case 'box': {
      const [sx, sy, sz] = part.sizeM;
      return [(sy * sy + sz * sz) / 12, (sx * sx + sz * sz) / 12, (sx * sx + sy * sy) / 12];
    }
    case 'cylinder': {
      const r = meanRadiusM(part);
      const along = part.hollow ? r * r : (r * r) / 2;
      const across = part.hollow ? (6 * r * r + part.lengthM * part.lengthM) / 12 : (3 * r * r + part.lengthM * part.lengthM) / 12;
      const out: Vec3 = [across, across, across];
      out[AXIS_INDEX[part.axis]] = along;
      return out;
    }
    case 'sphere': {
      const i = 0.4 * part.radiusM * part.radiusM;
      return [i, i, i];
    }
    case 'dish': {
      const out: Vec3 = [part.radiusM ** 2 / 4, part.radiusM ** 2 / 4, part.radiusM ** 2 / 4];
      out[AXIS_INDEX[part.axis]] = part.radiusM ** 2 / 2;
      return out;
    }
    case 'truss': {
      // Mass on the longerons: a thin-walled section through its corners.
      const [u, v] = crossAxes(part.axis);
      const corners = trussCorners(part);
      let uu = 0;
      let vv = 0;
      for (const [p, q] of corners) {
        uu += (p * p) / corners.length;
        vv += (q * q) / corners.length;
      }
      const out: Vec3 = [0, 0, 0];
      out[AXIS_INDEX[part.axis]] = uu + vv;
      out[u] = part.lengthM ** 2 / 12 + vv;
      out[v] = part.lengthM ** 2 / 12 + uu;
      return out;
    }
    case 'loft':
    case 'revolve':
      return solidMeasure(part).unitInertia;
    case 'rod': {
      // A slender bar: its length counts across each axis by how far it leans from it.
      const [sx, sy, sz] = part.spanM;
      const r = (part.radiusM * part.radiusM) / 4;
      return [(sy * sy + sz * sz) / 12 + r, (sx * sx + sz * sz) / 12 + r, (sx * sx + sy * sy) / 12 + r];
    }
  }
}

const NO_OFFSET: ReadonlyVec3 = [0, 0, 0];

/** Where a part's centre of mass lies from its `centreM`, in its own frame, m: off-centre for a tapered or lopsided solid. */
export function partMassOffsetM(part: Part): ReadonlyVec3 {
  return part.shape === 'loft' || part.shape === 'revolve' ? solidMeasure(part).centroidM : NO_OFFSET;
}

/** Centre of mass of a placed part in the body frame, m. */
function placedMassCentreM({ shape, centreM, rotation }: PlacedPart): ReadonlyVec3 {
  const offset = partMassOffsetM(shape);
  if (offset === NO_OFFSET) return centreM;
  const turned = rotate(rotation, offset);
  return [centreM[0] + turned[0], centreM[1] + turned[1], centreM[2] + turned[2]];
}

/**
 * Mass, centre of mass and inertia for a state of the drives (default: rotary
 * drives at zero, masts out, hinges open). A part turned by its assembly
 * brings its own inertia turned with it.
 */
export function massProperties(model: SpacecraftModel, driveStates: readonly number[] = []): MassProperties {
  const masses = partMassesKg(model);
  const placed = placeParts(model, driveStates);
  let mass = 0;
  const com: Vec3 = [0, 0, 0];
  const centres = placed.map(placedMassCentreM);
  placed.forEach(({ source }, index) => {
    const m = masses.get(source) as number;
    mass += m;
    for (let k = 0; k < 3; k += 1) com[k] += m * centres[index][k];
  });
  for (let k = 0; k < 3; k += 1) com[k] /= mass;

  const inertia: MassProperties['inertiaKgM2'] = [0, 0, 0, 0, 0, 0];
  for (const [index, { source, shape, rotation: r }] of placed.entries()) {
    const centreM = centres[index];
    const m = masses.get(source) as number;
    const own = unitInertia(shape);
    const x = centreM[0] - com[0];
    const y = centreM[1] - com[1];
    const z = centreM[2] - com[2];
    // The part's own tensor in the body frame is R · diag(own) · Rᵀ.
    const tensor = (i: number, j: number): number => (
      r[i * 3] * own[0] * r[j * 3] + r[i * 3 + 1] * own[1] * r[j * 3 + 1] + r[i * 3 + 2] * own[2] * r[j * 3 + 2]
    );
    inertia[0] += m * (tensor(0, 0) + y * y + z * z);
    inertia[1] += m * (tensor(1, 1) + x * x + z * z);
    inertia[2] += m * (tensor(2, 2) + x * x + y * y);
    // Products of inertia are minus the tensor's off-diagonal entries.
    inertia[3] += m * (x * y - tensor(0, 1));
    inertia[4] += m * (x * z - tensor(0, 2));
    inertia[5] += m * (y * z - tensor(1, 2));
  }
  return { massKg: mass, centreOfMassM: com, inertiaKgM2: inertia };
}

/** Half-extent of a part along each of its own axes, m. */
export function partHalfExtentM(part: Part): Vec3 {
  switch (part.shape) {
    case 'box':
      return [part.sizeM[0] / 2, part.sizeM[1] / 2, part.sizeM[2] / 2];
    case 'cylinder': {
      const widest = Math.max(part.radiusM, part.endRadiusM ?? part.radiusM);
      const out: Vec3 = [widest, widest, widest];
      out[AXIS_INDEX[part.axis]] = part.lengthM / 2;
      return out;
    }
    case 'sphere':
      return [part.radiusM, part.radiusM, part.radiusM];
    case 'dish': {
      const out: Vec3 = [part.radiusM, part.radiusM, part.radiusM];
      out[AXIS_INDEX[part.axis]] = part.depthM / 2;
      return out;
    }
    case 'truss': {
      const [u, v] = crossAxes(part.axis);
      const out: Vec3 = [0, 0, 0];
      out[AXIS_INDEX[part.axis]] = part.lengthM / 2;
      out[u] = part.sectionM[0] / 2;
      out[v] = part.sectionM[1] / 2;
      return out;
    }
    case 'loft':
    case 'revolve': {
      // Builders centre these on their box; one written off-centre is held by the larger side.
      const { lowM, highM } = solidMeasure(part);
      return [Math.max(-lowM[0], highM[0]), Math.max(-lowM[1], highM[1]), Math.max(-lowM[2], highM[2])];
    }
    case 'rod': {
      const length = Math.hypot(part.spanM[0], part.spanM[1], part.spanM[2]) || 1;
      return [0, 1, 2].map((k) => {
        const along = part.spanM[k] / length;
        return Math.abs(part.spanM[k]) / 2 + part.radiusM * Math.sqrt(Math.max(0, 1 - along * along));
      }) as Vec3;
    }
  }
}

/** Half-extent along each body axis of a part as placed: the box around it after its assembly's turn. */
function placedHalfExtentM({ shape, rotation: r }: PlacedPart): Vec3 {
  const half = partHalfExtentM(shape);
  return [
    Math.abs(r[0]) * half[0] + Math.abs(r[1]) * half[1] + Math.abs(r[2]) * half[2],
    Math.abs(r[3]) * half[0] + Math.abs(r[4]) * half[1] + Math.abs(r[5]) * half[2],
    Math.abs(r[6]) * half[0] + Math.abs(r[7]) * half[1] + Math.abs(r[8]) * half[2]
  ];
}

/** Largest distance from a frame's origin that a part can reach however the frame is turned, m. */
function partReachM(part: Part): number {
  const half = partHalfExtentM(part);
  return Math.hypot(part.centreM[0], part.centreM[1], part.centreM[2]) + Math.hypot(half[0], half[1], half[2]);
}

function assemblyReachM(assembly: Assembly): number {
  let reach = 0;
  for (const part of assembly.parts) reach = Math.max(reach, partReachM(part));
  for (const child of assembly.children ?? []) {
    reach = Math.max(reach, Math.hypot(child.originM[0], child.originM[1], child.originM[2]) + assemblyReachM(child));
  }
  return reach;
}

/** Radius of a sphere about the body origin that holds every part at any drive angle, m. */
export function boundingRadiusM(model: SpacecraftModel): number {
  let radius = 0;
  for (const part of model.parts) {
    const half = partHalfExtentM(part);
    radius = Math.max(radius, Math.hypot(
      Math.abs(part.centreM[0]) + half[0], Math.abs(part.centreM[1]) + half[1], Math.abs(part.centreM[2]) + half[2]
    ));
  }
  if (!model.assemblies) {
    for (const joint of model.joints) {
      for (const part of joint.parts) {
        const half = partHalfExtentM(part);
        radius = Math.max(radius, Math.hypot(
          Math.abs(part.centreM[0]) + half[0], Math.abs(part.centreM[1]) + half[1], Math.abs(part.centreM[2]) + half[2]
        ));
      }
    }
    return radius;
  }
  // Nested drives: bound each assembly by its origin's distance plus whatever it can reach about that origin.
  for (const assembly of bodyAssemblies(model)) {
    const [x, y, z] = assembly.originM;
    radius = Math.max(radius, Math.hypot(x, y, z) + assemblyReachM(assembly));
  }
  return radius;
}

/**
 * Full extent along body x, y, z for a state of the drives, m. By default
 * every rotary drive is at zero, masts are out and hinges open; given the
 * states a model is drawn with, it is the box round the spacecraft as its
 * arrays stand at that moment.
 */
export function envelopeM(model: SpacecraftModel, driveStates: readonly number[] = []): Vec3 {
  const low: Vec3 = [Infinity, Infinity, Infinity];
  const high: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const placed of placeParts(model, driveStates)) {
    const half = placedHalfExtentM(placed);
    for (let k = 0; k < 3; k += 1) {
      low[k] = Math.min(low[k], placed.centreM[k] - half[k]);
      high[k] = Math.max(high[k], placed.centreM[k] + half[k]);
    }
  }
  return [high[0] - low[0], high[1] - low[1], high[2] - low[2]];
}

/**
 * Parts that hang in space: with every drive at rest, each part's bounding
 * box has to come within `toleranceM` of another part, in a chain that leads
 * back to the first fixed part. Bounding boxes are generous for round parts
 * and for parts turned off the body axes, so this finds a part left clear of
 * the body, not a hairline gap.
 */
export function detachedParts(model: SpacecraftModel, toleranceM = 0.02): Part[] {
  const placed = placeParts(model);
  const halves = placed.map(placedHalfExtentM);
  const reached = placed.map((_, index) => index === 0);
  const queue = [0];
  while (queue.length > 0) {
    const from = queue.pop() as number;
    for (let to = 0; to < placed.length; to += 1) {
      if (reached[to]) continue;
      let gapSquared = 0;
      for (let k = 0; k < 3; k += 1) {
        const apart = Math.abs(placed[from].centreM[k] - placed[to].centreM[k]) - halves[from][k] - halves[to][k];
        if (apart > 0) gapSquared += apart * apart;
      }
      if (gapSquared <= toleranceM * toleranceM) {
        reached[to] = true;
        queue.push(to);
      }
    }
  }
  return placed.filter((_, index) => !reached[index]).map((entry) => entry.source);
}

/**
 * Largest gravity-gradient torque the Earth can put on the body at a
 * geocentric distance, N m: (3μ / 2r³) · (largest − smallest principal
 * moment), reached with those two axes at 45° to the local vertical.
 */
export function gravityGradientTorqueLimitNm(properties: MassProperties, radiusKm: number, muKm3S2: number): number {
  const [a, b, c] = principalMomentsKgM2(properties.inertiaKgM2);
  return ((1.5 * muKm3S2) / radiusKm ** 3) * (Math.max(a, b, c) - Math.min(a, b, c));
}

/** Eigenvalues of the symmetric inertia tensor, by Jacobi rotations. */
export function principalMomentsKgM2(inertia: MassProperties['inertiaKgM2']): Vec3 {
  // Tensor entries off the diagonal are minus the products of inertia.
  const a = [
    [inertia[0], -inertia[3], -inertia[4]],
    [-inertia[3], inertia[1], -inertia[5]],
    [-inertia[4], -inertia[5], inertia[2]]
  ];
  for (let sweep = 0; sweep < 12; sweep += 1) {
    const off = Math.abs(a[0][1]) + Math.abs(a[0][2]) + Math.abs(a[1][2]);
    if (off < 1e-15 * (Math.abs(a[0][0]) + Math.abs(a[1][1]) + Math.abs(a[2][2]))) break;
    for (const [p, q] of [[0, 1], [0, 2], [1, 2]] as const) {
      if (a[p][q] === 0) continue;
      // The rotation that zeroes a[p][q].
      const theta = (a[q][q] - a[p][p]) / (2 * a[p][q]);
      const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
      const c = 1 / Math.sqrt(t * t + 1);
      const s = t * c;
      const r = 3 - p - q;
      const apr = a[p][r];
      const aqr = a[q][r];
      a[p][p] -= t * a[p][q];
      a[q][q] += t * a[p][q];
      a[p][q] = a[q][p] = 0;
      a[p][r] = a[r][p] = c * apr - s * aqr;
      a[q][r] = a[r][q] = s * apr + c * aqr;
    }
  }
  return [a[0][0], a[1][1], a[2][2]];
}

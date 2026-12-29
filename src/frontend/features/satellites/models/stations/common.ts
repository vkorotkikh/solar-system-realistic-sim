import type { ReadonlyVec3 } from '../../physics/vec';
import { box, cylinder, dish, heading, moved, sharingMass, sphere, type Heading } from '../partBuilders';
import type { Assembly, BoxPart, Part, Surface } from '../spacecraftModel';

/**
 * Pieces that more than one station uses. Everything here is written along
 * its own +X, starting at the origin: a module from the port it is berthed
 * to, a ferry from its docking ring. `pointed` in partBuilders sets it down
 * along a station direction.
 *
 * Sizes marked "published" are in the research notes cited by the station
 * that uses the piece. Everything else (section lengths, cone lengths, where
 * an antenna sits) is a representative choice read off photographs' general
 * layout, not a measured figure.
 */

export const BLANKET_THICKNESS_M = 0.02;

/** A thin solar panel in the plane of local X and Y, cells toward +Z. */
export function panel(label: string, centreM: ReadonlyVec3, lengthXM: number, widthYM: number, surface: Surface = 'solar-cell'): BoxPart {
  return box(label, surface, centreM, [lengthXM, widthYM, BLANKET_THICKNESS_M], { densityFactor: 0.5 });
}

/**
 * A flat wing of several panels running out along +X from the origin: a yoke,
 * then panels with a hand's width between them. Width is along Y, cells face +Z.
 */
export function panelWing(label: string, lengthM: number, widthM: number, panels: number, yokeM = 0.8): Part[] {
  const gap = 0.06;
  const each = (lengthM - yokeM - gap * (panels - 1)) / panels;
  const parts: Part[] = [cylinder(`${label} yoke`, 'bare-metal', 'x', [yokeM / 2, 0, 0], yokeM, 0.06)];
  for (let i = 0; i < panels; i += 1) {
    parts.push(panel(`${label} panel`, [yokeM + i * (each + gap) + each / 2, 0, 0], each, widthM));
  }
  // A spar down the back holds the panels in line.
  parts.push(box(`${label} spar`, 'bare-metal', [yokeM + (lengthM - yokeM) / 2, 0, -0.05], [lengthM - yokeM, 0.08, 0.06]));
  return parts;
}

/**
 * A wing on a Sun-tracking drive about its own long axis, running out from
 * `originM` along a direction of the parent's frame. The parts are written
 * along +X with their cells toward +Z.
 */
export function trackingWing(label: string, originM: ReadonlyVec3, direction: Heading, parts: readonly Part[]): Assembly {
  return { label, originM, mount: heading(direction), drive: { kind: 'sun', axis: 'x', normal: 'z' }, parts };
}

/** A docking or berthing ring across the X axis at a station along it. */
export function ring(label: string, xM: number, radiusM: number, lengthM = 0.22): Part {
  return cylinder(label, 'ring', 'x', [xM + lengthM / 2, 0, 0], lengthM, radiusM);
}

export interface ShellOptions {
  surface?: Surface;
  /** Length of the tapered end at each end, m. Zero for a flat end. */
  coneM?: number;
  /** Radius the taper ends at, m. */
  neckM?: number;
  /** Raised bands round the barrel, as fractions of its length from the start. */
  bands?: readonly number[];
  bandSurface?: Surface;
}

/**
 * A pressurized module of the US, European or Japanese kind: a barrel with a
 * short taper to a berthing ring at each end, from x = 0 to x = `lengthM`.
 */
export function shell(label: string, lengthM: number, radiusM: number, options: ShellOptions = {}): Part[] {
  const { surface = 'silver-foil', coneM = 0.55, neckM = 1.25, bands = [0.25, 0.5, 0.75], bandSurface = 'bare-metal' } = options;
  const ringM = 0.22;
  const barrel = lengthM - 2 * (coneM + ringM);
  const parts: Part[] = [
    ring(`${label} berthing ring`, 0, neckM, ringM),
    cylinder(label, surface, 'x', [ringM + coneM + barrel / 2, 0, 0], barrel, radiusM),
    ring(`${label} berthing ring`, lengthM - ringM, neckM, ringM)
  ];
  if (coneM > 0) {
    parts.push(
      cylinder(`${label} end cone`, surface, 'x', [ringM + coneM / 2, 0, 0], coneM, neckM, { endRadiusM: radiusM }),
      cylinder(`${label} end cone`, surface, 'x', [lengthM - ringM - coneM / 2, 0, 0], coneM, radiusM, { endRadiusM: neckM })
    );
  }
  for (const fraction of bands) {
    parts.push(cylinder(`${label} band`, bandSurface, 'x', [ringM + coneM + barrel * fraction, 0, 0], 0.14, radiusM + 0.03, { densityFactor: 0.2, areaFactor: 0 }));
  }
  return parts;
}

/** A short stub with a ring on the side of a module that lies along X: where another module berths. */
export function sidePort(label: string, xM: number, direction: '+y' | '-y' | '+z' | '-z', barrelRadiusM: number, reachM: number, neckM = 1.25): Part[] {
  const axis = direction[1] as 'y' | 'z';
  const sign = direction[0] === '+' ? 1 : -1;
  const from = barrelRadiusM - 0.25;
  const length = reachM - from;
  const centre: [number, number, number] = [xM, 0, 0];
  centre[axis === 'y' ? 1 : 2] = sign * (from + length / 2);
  return [cylinder(label, 'ring', axis, centre, length, neckM)];
}

/**
 * Soyuz, from its docking ring back to its engine: 7.0 m long, 2.7 m across
 * the flared skirt, 10.7 m over its two panels (published for Soyuz MS;
 * Soyuz-TM is within a few centimetres). The panels do not turn.
 */
export function soyuz(label: string, massKg = 7_080): Part[] {
  return sharingMass([
    ring(`${label} docking ring`, 0, 0.62, 0.3),
    sphere(`${label} orbital module`, 'blanket-grey', [1.4, 0, 0], 1.1),
    cylinder(`${label} descent module`, 'blanket-grey', 'x', [3.5, 0, 0], 2.0, 0.95, { endRadiusM: 1.1 }),
    cylinder(`${label} instrument module`, 'white-paint', 'x', [5.35, 0, 0], 1.7, 1.1),
    cylinder(`${label} skirt`, 'blanket-grey', 'x', [6.6, 0, 0], 0.8, 1.1, { endRadiusM: 1.36 }),
    cylinder(`${label} engine`, 'dark', 'x', [6.9, 0, 0], 0.2, 0.35, { endRadiusM: 0.45, openEnded: true, hollow: true }),
    panel(`${label} solar panel`, [5.3, 3.2, 0], 1.4, 4.3),
    panel(`${label} solar panel`, [5.3, -3.2, 0], 1.4, 4.3),
    dish(`${label} rendezvous antenna`, 'z', -1, [1.6, 0, -1.14], 0.3, 0.1)
  ], massKg);
}

/** Progress: the same service module behind a cargo hold and a tank section. 7.4 m by 2.7 m, 10.7 m over the panels. */
export function progress(label: string, massKg = 7_290): Part[] {
  return sharingMass([
    ring(`${label} docking ring`, 0, 0.62, 0.3),
    cylinder(`${label} cargo hold`, 'blanket-grey', 'x', [0.65, 0, 0], 0.7, 0.62, { endRadiusM: 1.1 }),
    cylinder(`${label} cargo hold`, 'blanket-grey', 'x', [2.0, 0, 0], 2.0, 1.1),
    cylinder(`${label} tank section`, 'white-paint', 'x', [4.0, 0, 0], 2.0, 1.05),
    cylinder(`${label} instrument module`, 'white-paint', 'x', [5.8, 0, 0], 1.6, 1.1),
    cylinder(`${label} skirt`, 'blanket-grey', 'x', [7.0, 0, 0], 0.8, 1.1, { endRadiusM: 1.36 }),
    cylinder(`${label} engine`, 'dark', 'x', [7.3, 0, 0], 0.2, 0.35, { endRadiusM: 0.45, openEnded: true, hollow: true }),
    panel(`${label} solar panel`, [5.8, 3.2, 0], 1.4, 4.3),
    panel(`${label} solar panel`, [5.8, -3.2, 0], 1.4, 4.3),
    dish(`${label} rendezvous antenna`, 'z', -1, [1.8, 0, -1.14], 0.3, 0.1)
  ], massKg);
}

export interface SalyutCoreOptions {
  /** Ports round the forward ball besides the one on its nose: Mir's core has four, Zvezda two. */
  sidePorts: ReadonlyArray<'+y' | '-y' | '+z' | '-z'>;
  surface?: Surface;
}

/**
 * The hull that Mir's core and the Zvezda module share (the DOS line): a
 * docking ball, a narrow and a wide work compartment, and a transfer chamber
 * to the aft port. 13.1 m long and 4.15 m across (published); the split into
 * sections is representative. Arrays and engines are added by the station.
 */
export function salyutCore(label: string, options: SalyutCoreOptions): Part[] {
  const surface = options.surface ?? 'white-paint';
  const parts: Part[] = [
    ring(`${label} forward port`, 0, 0.75, 0.2),
    sphere(`${label} docking ball`, surface, [1.25, 0, 0], 1.1),
    cylinder(`${label} narrow compartment`, surface, 'x', [3.95, 0, 0], 3.5, 1.45),
    cylinder(`${label} band`, 'blanket-grey', 'x', [2.5, 0, 0], 0.6, 1.47, { densityFactor: 0.2 }),
    cylinder(`${label} cone`, surface, 'x', [6.3, 0, 0], 1.2, 1.45, { endRadiusM: 2.075 }),
    cylinder(`${label} wide compartment`, surface, 'x', [8.9, 0, 0], 4.0, 2.075),
    cylinder(`${label} radiator`, 'radiator', 'x', [8.9, 0, 0], 3.0, 2.1, { densityFactor: 0.1, areaFactor: 0 }),
    cylinder(`${label} aft cone`, 'blanket-grey', 'x', [11.2, 0, 0], 0.6, 2.075, { endRadiusM: 1.0 }),
    cylinder(`${label} transfer chamber`, surface, 'x', [12.2, 0, 0], 1.4, 1.0),
    ring(`${label} aft port`, 12.9, 0.75, 0.2),
    // The two main engines sit either side of the aft port.
    cylinder(`${label} engine`, 'dark', 'x', [11.7, 1.45, 0], 0.5, 0.2, { endRadiusM: 0.32, openEnded: true, hollow: true }),
    cylinder(`${label} engine`, 'dark', 'x', [11.7, -1.45, 0], 0.5, 0.2, { endRadiusM: 0.32, openEnded: true, hollow: true })
  ];
  for (const direction of options.sidePorts) {
    const axis = direction[1] as 'y' | 'z';
    const sign = direction[0] === '+' ? 1 : -1;
    const centre: [number, number, number] = [1.25, 0, 0];
    centre[axis === 'y' ? 1 : 2] = sign * 1.15;
    parts.push(cylinder(`${label} side port`, 'ring', axis, centre, 0.3, 0.75));
  }
  return parts;
}

export interface TksOptions {
  surface?: Surface;
  /** Length of the tapered nose, m, and the radius it starts at. */
  noseM?: number;
  noseRadiusM?: number;
  /** A ball with ports on the nose, as on Zarya. */
  noseBall?: boolean;
}

/**
 * The hull of Zarya and of Mir's four big add-on modules (the TKS line): a
 * tapered nose, a long barrel, a short tail cone to the aft port. Length and
 * diameter are published for each module; the taper is representative.
 */
export function tksHull(label: string, lengthM: number, radiusM: number, options: TksOptions = {}): Part[] {
  const { surface = 'white-paint', noseM = 2.4, noseRadiusM = 1.1, noseBall = false } = options;
  const ball = noseBall ? 2.2 : 0;
  const tail = 0.9;
  const barrel = lengthM - 0.2 - ball - noseM - tail - 0.2;
  const start = 0.2 + ball + noseM;
  const parts: Part[] = [
    ring(`${label} forward port`, 0, 0.75, 0.2),
    cylinder(`${label} nose`, surface, 'x', [0.2 + ball + noseM / 2, 0, 0], noseM, noseRadiusM, { endRadiusM: radiusM }),
    cylinder(label, surface, 'x', [start + barrel / 2, 0, 0], barrel, radiusM),
    cylinder(`${label} band`, 'blanket-grey', 'x', [start + barrel * 0.3, 0, 0], 0.5, radiusM + 0.02, { densityFactor: 0.2 }),
    cylinder(`${label} band`, 'blanket-grey', 'x', [start + barrel * 0.8, 0, 0], 0.5, radiusM + 0.02, { densityFactor: 0.2 }),
    cylinder(`${label} tail cone`, 'blanket-grey', 'x', [start + barrel + tail / 2, 0, 0], tail, radiusM, { endRadiusM: 0.9 }),
    ring(`${label} aft port`, lengthM - 0.2, 0.75, 0.2)
  ];
  if (noseBall) parts.push(sphere(`${label} docking ball`, surface, [0.2 + 1.1, 0, 0], 1.1));
  return parts;
}

/** Two straight booms with a bend between them: a robot arm frozen in a working pose, from its base at the origin. */
export function arm(label: string, boomM: number, radiusM: number, elbowDeg: number, surface: Surface = 'white-paint'): Assembly {
  const boom = (name: string): Part[] => [
    cylinder(`${label} ${name}`, surface, 'x', [boomM / 2, 0, 0], boomM, radiusM),
    sphere(`${label} joint`, 'bare-metal', [0, 0, 0], radiusM * 1.6),
    sphere(`${label} joint`, 'bare-metal', [boomM, 0, 0], radiusM * 1.6)
  ];
  return {
    label,
    originM: [0, 0, 0],
    parts: boom('upper boom'),
    children: [{
      label: `${label} forearm`,
      originM: [boomM, 0, 0],
      mount: [{ axis: 'y', deg: elbowDeg }],
      parts: [...boom('lower boom'), cylinder(`${label} hand`, 'bare-metal', 'x', [boomM + 0.5, 0, 0], 1.0, radiusM * 1.3)]
    }]
  };
}

export interface ArmSpec {
  /** Length of each of the two booms, m. */
  boomM: number;
  boomRadiusM: number;
  /** Radius and length of a joint housing, m. */
  jointRadiusM: number;
  jointLengthM: number;
  /** Radius and length of an end effector, m. */
  effectorRadiusM: number;
  effectorLengthM: number;
  /** False for a limb bolted on at its shoulder, with a hand at the far end only. */
  baseEffector?: boolean;
  /** Joint angles of the pose it is frozen in, degrees. */
  pose: { shoulderYaw: number; shoulderPitch: number; elbow: number; wristPitch: number; wristYaw: number };
  surface?: Surface;
}

/** Length of an arm laid out straight, m. */
export function armLengthM(spec: ArmSpec): number {
  return (spec.baseEffector === false ? 1 : 2) * spec.effectorLengthM + 2 * spec.jointLengthM + 2 * spec.boomM + 10 * spec.jointRadiusM;
}

/**
 * A robot arm of the kind the stations carry, from its base at the origin
 * along +X: an end effector, three shoulder joints (roll, yaw, pitch), a
 * boom, an elbow, a second boom beside the first, three wrist joints and the
 * other end effector. Each joint is a drum across the axis it turns about;
 * the two booms sit either side of the elbow so the arm can fold flat. It
 * is frozen in `pose`: no joint is driven.
 */
export function roboticArm(label: string, spec: ArmSpec): Assembly {
  const { boomM, boomRadiusM: b, jointRadiusM: j, jointLengthM: jl, effectorRadiusM: e, effectorLengthM: el, pose } = spec;
  const surface = spec.surface ?? 'white-paint';
  const offset = b + 0.02;
  const drum = (name: string, axis: 'y' | 'z', lengthM = jl * 1.4): Part => (
    cylinder(`${label} ${name} joint`, 'bare-metal', axis, [0, 0, 0], lengthM, j)
  );
  const effector = (name: string, fromX: number, way: 1 | -1): Part[] => [
    cylinder(`${label} ${name} end effector`, surface, 'x', [fromX + (way * el) / 2, 0, 0], el, e),
    // The open end that closes on a grapple fixture, and the camera beside it.
    cylinder(`${label} ${name} end effector rim`, 'dark', 'x', [fromX + way * (el - 0.04), 0, 0], 0.08, e * 1.08, { areaFactor: 0, fine: true }),
    box(`${label} ${name} camera`, 'bare-metal', [fromX + (way * el) / 2, 0, -e - 0.09], [el * 0.4, 0.16, 0.18], { fine: true })
  ];
  const boom = (name: string, side: 1 | -1): Part[] => [
    cylinder(`${label} ${name} boom`, surface, 'x', [j + boomM / 2, side * offset, 0], boomM, b),
    cylinder(`${label} ${name} boom collar`, 'bare-metal', 'x', [j + 0.12, side * offset, 0], 0.24, b * 1.15, { areaFactor: 0, fine: true }),
    cylinder(`${label} ${name} boom collar`, 'bare-metal', 'x', [j + boomM - 0.12, side * offset, 0], 0.24, b * 1.15, { areaFactor: 0, fine: true })
  ];
  const base = spec.baseEffector === false ? 0 : el;
  const hand: Assembly = {
    label: `${label} wrist yaw`,
    originM: [2 * j, 0, 0],
    mount: [{ axis: 'z', deg: pose.wristYaw }],
    parts: [
      drum('wrist yaw', 'z'),
      cylinder(`${label} wrist roll joint`, 'bare-metal', 'x', [j + jl / 2, 0, 0], jl, j),
      ...effector('tip', j + jl, 1)
    ]
  };
  const wrist: Assembly = {
    label: `${label} wrist pitch`,
    originM: [2 * j + boomM, 0, 0],
    mount: [{ axis: 'y', deg: pose.wristPitch }],
    parts: [drum('wrist pitch', 'y')],
    children: [hand]
  };
  const forearm: Assembly = {
    label: `${label} elbow`,
    originM: [2 * j + boomM, 0, 0],
    mount: [{ axis: 'y', deg: pose.elbow }],
    parts: [
      drum('elbow', 'y', 2 * offset + 2 * b),
      box(`${label} elbow camera`, 'bare-metal', [0, 0, -j - 0.12], [0.3, 0.2, 0.24], { fine: true }),
      ...boom('lower', -1)
    ],
    children: [wrist]
  };
  const upper: Assembly = {
    label: `${label} shoulder pitch`,
    originM: [2 * j, 0, 0],
    mount: [{ axis: 'y', deg: pose.shoulderPitch }],
    parts: [drum('shoulder pitch', 'y'), ...boom('upper', 1)],
    children: [forearm]
  };
  const shoulder: Assembly = {
    label: `${label} shoulder yaw`,
    originM: [base + jl + j, 0, 0],
    mount: [{ axis: 'z', deg: pose.shoulderYaw }],
    parts: [drum('shoulder yaw', 'z')],
    children: [upper]
  };
  return {
    label,
    originM: [0, 0, 0],
    parts: [
      ...(base > 0 ? effector('base', base, -1) : []),
      cylinder(`${label} shoulder roll joint`, 'bare-metal', 'x', [base + jl / 2, 0, 0], jl, j)
    ],
    children: [shoulder]
  };
}

/** Parts written along +X, shifted so that they start at `xM`. */
export function from(xM: number, parts: readonly Part[]): Part[] {
  return moved(parts, [xM, 0, 0]);
}

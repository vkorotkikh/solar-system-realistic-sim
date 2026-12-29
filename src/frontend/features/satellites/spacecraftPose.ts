import { rotateByQuaternion } from './control/quaternion';
import { articulate } from './models/assembly';
import type { SpacecraftModel } from './models/spacecraftModel';
import { bodyAxes, createBodyAxes, toBodyFrame, tumbleAxisFromSeed, type BodyAxes } from './physics/attitude';
import { DAY_SECONDS } from './physics/constants';
import { classicalToCartesian, type ClassicalElements } from './physics/elements';
import { eciToEcliptic } from './physics/frames';
import { sunlitFraction } from './physics/shadow';
import { sunPositionEciKm } from './physics/sunMoon';
import { sub, type Vec3 } from './physics/vec';

const J2000_JD = 2_451_545;

/** Where a spacecraft is, which way it faces and how its arrays are turned, at one instant. */
export interface SpacecraftPose {
  /** Geocentric position, km, and velocity, km/s, equatorial J2000. */
  rKm: Vec3;
  vKmS: Vec3;
  /** Geocentric Sun, km, equatorial J2000. */
  sunKm: Vec3;
  /** Body axes as unit vectors in the equatorial J2000 frame. */
  axes: BodyAxes;
  /** The same body axes in the scene's ecliptic J2000 frame. */
  xEcliptic: Vec3;
  yEcliptic: Vec3;
  zEcliptic: Vec3;
  /**
   * State of each drive in the model's drive order: an angle in radians, or
   * for a mast the share drawn out.
   */
  driveStates: number[];
  /** Sunlit fraction of the solar disc: 1 in sunlight, 0 in Earth's umbra. */
  illumination: number;
}

export function createSpacecraftPose(): SpacecraftPose {
  return {
    rKm: [0, 0, 0], vKmS: [0, 0, 0], sunKm: [0, 0, 0], axes: createBodyAxes(),
    xEcliptic: [1, 0, 0], yEcliptic: [0, 1, 0], zEcliptic: [0, 0, 1], driveStates: [], illumination: 1
  };
}

const towardSun: Vec3 = [0, 0, 0];
const towardSunBody: Vec3 = [0, 0, 0];
const flowBody: Vec3 = [0, 0, 0];
const UNIT_X: Vec3 = [1, 0, 0];
const UNIT_Y: Vec3 = [0, 1, 0];
const UNIT_Z: Vec3 = [0, 0, 1];

/**
 * Pose of a spacecraft model on an orbit. `elements` are the orbit's elements
 * at `jd` in the equatorial frame; `seed` fixes the turning axis of a tumbling
 * body so the same object always tumbles the same way. `deployment` runs from
 * 0, folded as launched, to 1, fully deployed.
 *
 * Sun-tracking arrays are turned as far toward the Sun as their drives allow:
 * one axis for most spacecraft, two in a chain for a station's wings. An array
 * that feathers in shadow is turned edge-on to the flight direction while the
 * Sun is more than half covered by the Earth.
 */
export function spacecraftPose(
  out: SpacecraftPose, model: SpacecraftModel, elements: ClassicalElements, jd: number, seed = 0, deployment = 1
): SpacecraftPose {
  classicalToCartesian(elements, out.rKm, out.vKmS);
  sunPositionEciKm(out.sunKm, jd);
  bodyAxes(out.axes, model.attitude, {
    rKm: out.rKm, vKmS: out.vKmS, sunKm: out.sunKm,
    elapsedS: (jd - J2000_JD) * DAY_SECONDS,
    spinPeriodS: model.spinPeriodS,
    tumbleAxis: model.attitude === 'tumbling' ? tumbleAxisFromSeed(seed) : undefined
  });
  eciToEcliptic(out.xEcliptic, out.axes.x);
  eciToEcliptic(out.yEcliptic, out.axes.y);
  eciToEcliptic(out.zEcliptic, out.axes.z);
  out.illumination = sunlitFraction(out.rKm, out.sunKm);
  return articulatePose(out, model, deployment);
}

/**
 * Turn the model's drives for the pose's body axes: arrays toward the Sun as
 * seen from the body, radiators edge-on. Call again after the axes change.
 */
export function articulatePose(out: SpacecraftPose, model: SpacecraftModel, deployment = 1): SpacecraftPose {
  driveStatesFor(out.driveStates, out, model, deployment);
  return out;
}

/**
 * The drive states of a model for a pose's body axes. With the pose's own
 * model this is what `articulatePose` stores; with another it turns a
 * stand-in drawn in its place the same way.
 */
export function driveStatesFor(out: number[], pose: SpacecraftPose, model: SpacecraftModel, deployment = 1): number[] {
  sub(towardSun, pose.sunKm, pose.rKm);
  toBodyFrame(towardSunBody, pose.axes, towardSun);
  toBodyFrame(flowBody, pose.axes, pose.vKmS);
  return articulate(out, model, {
    sunBody: towardSunBody,
    flowBody,
    feathered: Boolean(model.feathersInShadow) && pose.illumination < 0.5,
    deployment
  });
}

/**
 * Face the pose the way a simulated attitude says: `q` turns body components
 * into equatorial J2000, [w, x, y, z]. The drives are turned to suit.
 */
export function setPoseAttitude(
  out: SpacecraftPose, model: SpacecraftModel, q: readonly [number, number, number, number], deployment = 1
): SpacecraftPose {
  rotateByQuaternion(out.axes.x, q, UNIT_X);
  rotateByQuaternion(out.axes.y, q, UNIT_Y);
  rotateByQuaternion(out.axes.z, q, UNIT_Z);
  eciToEcliptic(out.xEcliptic, out.axes.x);
  eciToEcliptic(out.yEcliptic, out.axes.y);
  eciToEcliptic(out.zEcliptic, out.axes.z);
  return articulatePose(out, model, deployment);
}

/** One candidate for a close-up model: a satellite and how large it looks. */
export interface ModelCandidate {
  index: number;
  /** Radius on screen of the sphere that bounds the spacecraft, pixels. */
  apparentRadiusPx: number;
}

/**
 * Which satellites get a 3D model this frame: the followed one always, then
 * the largest on screen down to `minRadiusPx`, at most `maxModels` in all.
 */
export function pickModelsToShow(
  candidates: readonly ModelCandidate[], followedIndex: number, maxModels: number, minRadiusPx: number
): number[] {
  const shown = candidates
    .filter((candidate) => candidate.index !== followedIndex && candidate.apparentRadiusPx >= minRadiusPx)
    .sort((a, b) => b.apparentRadiusPx - a.apparentRadiusPx || a.index - b.index)
    .map((candidate) => candidate.index);
  if (followedIndex >= 0) shown.unshift(followedIndex);
  return shown.slice(0, Math.max(followedIndex >= 0 ? 1 : 0, maxModels));
}

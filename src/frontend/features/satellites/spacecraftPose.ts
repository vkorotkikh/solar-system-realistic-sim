import { trackingAngleRad, type SpacecraftModel } from './models/spacecraftModel';
import { bodyAxes, createBodyAxes, toBodyFrame, tumbleAxisFromSeed, type BodyAxes } from './physics/attitude';
import { DAY_SECONDS } from './physics/constants';
import { classicalToCartesian, type ClassicalElements } from './physics/elements';
import { eciToEcliptic } from './physics/frames';
import { sunlitFraction } from './physics/shadow';
import { sunPositionEciKm } from './physics/sunMoon';
import { cross, norm, sub, type Vec3 } from './physics/vec';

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
  /** Drive angle of each array joint, radians, in the model's joint order. */
  jointAnglesRad: number[];
  /** Sunlit fraction of the solar disc: 1 in sunlight, 0 in Earth's umbra. */
  illumination: number;
}

export function createSpacecraftPose(): SpacecraftPose {
  return {
    rKm: [0, 0, 0], vKmS: [0, 0, 0], sunKm: [0, 0, 0], axes: createBodyAxes(),
    xEcliptic: [1, 0, 0], yEcliptic: [0, 1, 0], zEcliptic: [0, 0, 1], jointAnglesRad: [], illumination: 1
  };
}

const towardSun: Vec3 = [0, 0, 0];
const towardSunBody: Vec3 = [0, 0, 0];
const flowBody: Vec3 = [0, 0, 0];
const edgeOn: Vec3 = [0, 0, 0];
const AXIS_UNIT: Record<'x' | 'y' | 'z', Vec3> = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };

/**
 * Pose of a spacecraft model on an orbit. `elements` are the orbit's elements
 * at `jd` in the equatorial frame; `seed` fixes the turning axis of a tumbling
 * body so the same object always tumbles the same way.
 *
 * Sun-tracking arrays are turned as far toward the Sun as their one drive axis
 * allows. An array that feathers in shadow is turned edge-on to the flight
 * direction while the Sun is more than half covered by the Earth.
 */
export function spacecraftPose(
  out: SpacecraftPose, model: SpacecraftModel, elements: ClassicalElements, jd: number, seed = 0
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

  sub(towardSun, out.sunKm, out.rKm);
  toBodyFrame(towardSunBody, out.axes, towardSun);
  toBodyFrame(flowBody, out.axes, out.vKmS);
  const feathered = Boolean(model.feathersInShadow) && out.illumination < 0.5;
  out.jointAnglesRad.length = model.joints.length;
  model.joints.forEach((joint, index) => {
    if (joint.tracksSun === false) {
      out.jointAnglesRad[index] = 0;
    } else if (feathered) {
      // The cells' normal goes square to both the drive axis and the flight direction.
      cross(edgeOn, AXIS_UNIT[joint.axis], flowBody);
      out.jointAnglesRad[index] = norm(edgeOn) > 1e-9 ? trackingAngleRad(joint, edgeOn) : 0;
    } else {
      out.jointAnglesRad[index] = trackingAngleRad(joint, towardSunBody);
    }
  });
  return out;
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

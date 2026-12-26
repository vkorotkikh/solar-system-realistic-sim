import { WALL_METALS, type WallMetal } from '../hull/materials';
import type { Plate, Shield, SingleWall, StuffedWhippleShield, WhippleShield } from '../hull/shields';

/**
 * Ballistic limit equations: the smallest sphere that defeats a shield at a
 * given speed and angle. These are NASA Johnson Space Center's published
 * fits to hypervelocity gun tests, the same family the station's own risk
 * assessments use.
 *
 * Units follow the papers: diameters, thicknesses and the gap in cm, speed in
 * km/s, densities in g/cm³, rear-wall yield stress in ksi. The angle is from
 * the surface normal.
 *
 * "Defeats" is the station's failure rule: the last wall is holed, or sheds
 * spall from its back face.
 *
 * Each fit comes from tests up to about 8 km/s (11 for the stuffed shield).
 * Meteoroids arrive at 11 to 72 km/s, so for them every result is the fit
 * carried past its tests. NASA's assessments do the same.
 */
export interface Impact {
  /** Diameter of the sphere, cm. */
  diameterCm: number;
  speedKmS: number;
  /** From the surface normal, rad. */
  angleRad: number;
  densityGcm3: number;
}

export type ImpactConditions = Omit<Impact, 'diameterCm'>;

/** Past this angle a Whipple shield is taken as it is at this angle (TM-2009-214789, equation 52). */
export const WHIPPLE_ANGLE_LIMIT_RAD = (65 * Math.PI) / 180;
/** The other fits are cut off here, short of grazing, where their cosine terms run away. */
const GRAZING_LIMIT_RAD = (85 * Math.PI) / 180;

const metal = (plate: Plate): WallMetal => WALL_METALS[plate.metal];

/**
 * How thick a single wall must be, in crater depths, to stay whole in each
 * sense (Cour-Palais; NASA handbook JSC-64399, equations 4-3 to 4-5).
 */
export const WALL_FACTOR = { perforation: 1.8, detachedSpall: 2.2, attachedSpall: 3.0 } as const;
export type WallFailure = keyof typeof WALL_FACTOR;

/**
 * Depth of the crater a sphere leaves in a thick aluminium plate, cm:
 * P = 5.24 d^(19/18) HB^(-1/4) (ρp/ρt)^(1/2) (V cos θ / C)^(2/3),
 * with the density ratio to the 2/3 when it is 1.5 or more
 * (Cour-Palais; TM-2009-214789 equations 1 and 2).
 */
export function craterDepthCm(target: WallMetal, impact: Impact): number {
  const ratio = impact.densityGcm3 / target.densityGcm3;
  const angle = Math.min(impact.angleRad, GRAZING_LIMIT_RAD);
  return 5.24 * impact.diameterCm ** (19 / 18) * target.brinell ** -0.25 * ratio ** (ratio < 1.5 ? 0.5 : 2 / 3)
    * ((impact.speedKmS * Math.cos(angle)) / target.soundSpeedKmS) ** (2 / 3);
}

/** The smallest sphere that fails a single wall in the sense given (the same fit, solved for the diameter). */
export function singleWallLimitCm(wall: Plate, conditions: ImpactConditions, failure: WallFailure = 'detachedSpall'): number {
  const depthOfUnitSphere = craterDepthCm(metal(wall), { ...conditions, diameterCm: 1 });
  return (wall.thicknessCm / (WALL_FACTOR[failure] * depthOfUnitSphere)) ** (18 / 19);
}

/** Between two speeds the limit is joined by a straight line (the "shatter" range). */
function between(speed: number, low: number, high: number, atLow: number, atHigh: number): number {
  return atLow + ((atHigh - atLow) * (speed - low)) / (high - low);
}

/**
 * Whipple shield (Christiansen 1993, the "new non-optimum" equation).
 *
 * Fast, V cos θ ≥ 7: the bumper turns the particle into a cloud.
 *   dc = 3.918 tw^(2/3) S^(1/3) (σ/70)^(1/3) ρp^(-1/3) ρb^(-1/9) (V cos θ)^(-2/3)
 * Slow, V cos θ ≤ 3: the particle arrives whole.
 *   dc = [ (tw (σ/40)^(1/2) + tb) / (0.6 (cos θ)^(5/3) ρp^(1/2) V^(2/3)) ]^(18/19)
 * In between: a straight line in speed.
 *
 * The fast form assumes a bumper thick enough to break the particle up
 * (about a fifth of its diameter). For a thinner one NASA applies a
 * correction that is not coded here, so the result is then optimistic.
 */
export function whippleLimitCm(shield: WhippleShield, conditions: ImpactConditions): number {
  const angle = Math.min(conditions.angleRad, WHIPPLE_ANGLE_LIMIT_RAD);
  const cos = Math.cos(angle);
  const wall = metal(shield.rearWall);
  const bumper = metal(shield.bumper);
  const tw = shield.rearWall.thicknessCm;
  const tb = shield.bumper.thicknessCm;
  const rho = conditions.densityGcm3;
  const slow = (v: number): number => (
    ((tw * Math.sqrt(wall.yieldKsi / 40) + tb) / (0.6 * cos ** (5 / 3) * Math.sqrt(rho) * v ** (2 / 3))) ** (18 / 19)
  );
  const fast = (v: number): number => (
    3.918 * tw ** (2 / 3) * shield.standoffCm ** (1 / 3) * (wall.yieldKsi / 70) ** (1 / 3)
    * rho ** (-1 / 3) * bumper.densityGcm3 ** (-1 / 9) * (v * cos) ** (-2 / 3)
  );
  const low = 3 / cos;
  const high = 7 / cos;
  const v = conditions.speedKmS;
  if (v <= low) return slow(v);
  if (v >= high) return fast(v);
  return between(v, low, high, slow(low), fast(high));
}

/**
 * Stuffed Whipple shield, Nextel and Kevlar in the gap (Christiansen, Crews,
 * Williamsen, Robinson and Nolen 1995).
 *
 * Fast, V ≥ 6.5 (cos θ)^(-1/3):
 *   dc = 0.6 (tw ρw)^(1/3) ρp^(-1/3) V^(-1/3) (cos θ)^(-1/2) S^(2/3) (σ/40)^(1/6)
 * Slow, V ≤ 2.6 (cos θ)^(-1/2):
 *   dc = 2.35 V^(-2/3) (cos θ)^(-4/3) ρp^(-1/2) [ tw (σ/40)^(1/2) + 0.37 mb ]
 * with mb the mass per area of the bumper and the stuffing together, g/cm².
 *
 * The 2010 NASA program manual prints the fast form with other constants in
 * the text we could read (0.321, and a 3/4 power on the cosine in the speed
 * limit). The 1995 constants are kept here because they reproduce the
 * published limits for the station's shield (see the tests).
 */
export function stuffedWhippleLimitCm(shield: StuffedWhippleShield, conditions: ImpactConditions): number {
  const angle = Math.min(conditions.angleRad, GRAZING_LIMIT_RAD);
  const cos = Math.cos(angle);
  const wall = metal(shield.rearWall);
  const tw = shield.rearWall.thicknessCm;
  const rho = conditions.densityGcm3;
  const bumperAndStuffing = shield.bumper.thicknessCm * metal(shield.bumper).densityGcm3 + shield.stuffingGcm2;
  const slow = (v: number): number => (
    2.35 * v ** (-2 / 3) * cos ** (-4 / 3) * rho ** -0.5 * (tw * Math.sqrt(wall.yieldKsi / 40) + 0.37 * bumperAndStuffing)
  );
  const fast = (v: number): number => (
    0.6 * (tw * wall.densityGcm3) ** (1 / 3) * rho ** (-1 / 3) * v ** (-1 / 3) * cos ** -0.5
    * shield.standoffCm ** (2 / 3) * (wall.yieldKsi / 40) ** (1 / 6)
  );
  const low = 2.6 / Math.sqrt(cos);
  const high = 6.5 / Math.cbrt(cos);
  const v = conditions.speedKmS;
  if (v <= low) return slow(v);
  if (v >= high) return fast(v);
  return between(v, low, high, slow(low), fast(high));
}

/** Square on, with the aluminium test sphere: the conditions a rating is quoted for. */
const ratingConditions = (speedKmS: number): ImpactConditions => ({ speedKmS, angleRad: 0, densityGcm3: 2.796 });

/** The smallest sphere that defeats a shield under the conditions given, cm. */
export function ballisticLimitCm(shield: Shield, conditions: ImpactConditions): number {
  switch (shield.kind) {
    case 'single-wall': return singleWallLimitCm(shield.wall, conditions);
    case 'whipple': return whippleLimitCm(shield, conditions);
    case 'stuffed-whipple': return stuffedWhippleLimitCm(shield, conditions);
    case 'rated': {
      const shape = shield.shape;
      const atRating = ballisticLimitCm(shape, ratingConditions(shield.ratedSpeedKmS));
      return (shield.ratedDiameterCm * ballisticLimitCm(shape, conditions)) / atRating;
    }
  }
}

/** Whether the equations were fitted to this shield's wall metal. */
export function wallIsInTestedFamily(shield: Shield): boolean {
  switch (shield.kind) {
    case 'single-wall': return metal((shield as SingleWall).wall).inTestedFamily;
    case 'whipple':
    case 'stuffed-whipple': return metal(shield.rearWall).inTestedFamily;
    case 'rated': return wallIsInTestedFamily(shield.shape);
  }
}

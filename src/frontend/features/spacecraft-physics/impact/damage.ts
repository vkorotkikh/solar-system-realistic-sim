import { WALL_METALS } from '../hull/materials';
import { bumperOf, lastWall, type Shield } from '../hull/shields';
import { ballisticLimitCm, craterDepthCm, singleWallLimitCm, type Impact } from './ballisticLimit';
import { sphereMassG } from './environment';

/**
 * What one hit does to a shield, layer by layer.
 *
 * Whether the last wall is beaten is the ballistic limit, a published fit.
 * The size of the hole in a thin plate is a published fit too. The size of
 * the hole in the last wall of a layered shield is not: NASA's model for it
 * (Williamsen, Schonberg and Evans 2012) has no coefficients we could read.
 * `wallHoleCm` is therefore an assumption, said so wherever it is used.
 */
export interface ShieldDamage {
  /** The smallest sphere that would beat the shield under these conditions, cm. */
  limitCm: number;
  /** The particle's diameter over that limit: above 1 the shield is beaten. */
  overLimit: number;
  /** The plate in front of the wall, when the shield has one. */
  bumper: null | {
    holed: boolean;
    /** Diameter of the hole left in it, cm, when it is holed. */
    holeCm: number | null;
  };
  /**
   * The last wall. `untouched`: nothing reached it. `cratered`: marked or
   * bulged, still whole. `holed`: through, or spall thrown off inside, which
   * the station counts the same.
   */
  wall: 'untouched' | 'cratered' | 'holed';
  /** Depth of the crater in a single wall that held, cm. Not given for a layered shield. */
  craterDepthCm: number | null;
  /** Assumed diameter of the hole through the last wall, cm, when it is holed. */
  wallHoleCm: number | null;
}

/**
 * Diameter of the hole a sphere leaves in a thin plate, cm:
 * D = d (0.45 V (t/d)^(2/3) + 0.9), V in km/s, taken as the speed square to
 * the plate (Maiden, Gehring and McMillan 1963, as tabulated by Carey,
 * McDonnell and Dixon 1985). Fitted to aluminium spheres on aluminium sheet.
 */
export function thinPlateHoleCm(thicknessCm: number, impact: Pick<Impact, 'diameterCm' | 'speedKmS' | 'angleRad'>): number {
  const d = impact.diameterCm;
  return d * (0.45 * impact.speedKmS * Math.cos(impact.angleRad) * (thicknessCm / d) ** (2 / 3) + 0.9);
}

export function shieldDamage(shield: Shield, impact: Impact): ShieldDamage {
  const limitCm = ballisticLimitCm(shield, impact);
  const overLimit = impact.diameterCm / limitCm;
  const wall = lastWall(shield);
  const front = bumperOf(shield);
  // The assumed hole: the thin-plate law on the wall, as if the particle met it whole, and no smaller than the particle.
  const assumedHole = (): number => Math.max(impact.diameterCm, thinPlateHoleCm(wall.thicknessCm, impact));

  if (!front) {
    const holed = overLimit >= 1;
    return {
      limitCm, overLimit, bumper: null,
      wall: holed ? 'holed' : 'cratered',
      craterDepthCm: holed ? null : craterDepthCm(WALL_METALS[wall.metal], impact),
      wallHoleCm: holed ? assumedHole() : null
    };
  }
  const bumperHoled = impact.diameterCm >= singleWallLimitCm(front, impact, 'perforation');
  const bumper = { holed: bumperHoled, holeCm: bumperHoled ? thinPlateHoleCm(front.thicknessCm, impact) : null };
  if (!bumperHoled && overLimit < 1) return { limitCm, overLimit, bumper, wall: 'untouched', craterDepthCm: null, wallHoleCm: null };
  if (overLimit < 1) return { limitCm, overLimit, bumper, wall: 'cratered', craterDepthCm: null, wallHoleCm: null };
  return { limitCm, overLimit, bumper: { holed: true, holeCm: thinPlateHoleCm(front.thicknessCm, impact) }, wall: 'holed', craterDepthCm: null, wallHoleCm: assumedHole() };
}

/**
 * The push of a hit, N·s, along the particle's travel.
 *
 * A particle that stops in the wall throws material back out, so the wall
 * gets more than the particle's own momentum. For aluminium on thick
 * aluminium, Walker and others (2013) fit β = 0.179 V + 0.895 for a 1.27 cm
 * sphere of density 2.78 (V in km/s, tests to 7.3 km/s), scaled as
 * (β − 1) ∝ (ρ/2.78)^(1/2) (d/1.27)^(0.4). Faster hits use the same line
 * past its tests. A particle that goes through is given β = 1: it carries
 * part of its momentum inside, where it still pushes the spacecraft, and
 * nothing is published for the difference.
 */
export function impulseNs(impact: Impact, wentThrough: boolean): number {
  const massKg = sphereMassG(impact.diameterCm, impact.densityGcm3) / 1000;
  const momentum = massKg * impact.speedKmS * 1000;
  if (wentThrough) return momentum;
  const reference = 0.179 * impact.speedKmS + 0.895;
  const beta = 1 + Math.sqrt(impact.densityGcm3 / 2.78) * (impact.diameterCm / 1.27) ** 0.4 * Math.max(0, reference - 1);
  return beta * momentum;
}

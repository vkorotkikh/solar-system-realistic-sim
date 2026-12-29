import { AU_KM } from '../../../constants';
import type { CatalogBody } from '../../../sim/catalog';

/**
 * Scale a moon and its parent by the same factor, including during Earth zoom.
 * A catalogue size estimate is only a rendering aid. The measured radius remains
 * null when unknown, and no minimum overview marker leaks into realistic mode.
 * Earth's own Moon has a separate local terrain and orbit transform.
 */
export function moonRadiusAu(moon: CatalogBody, parent: CatalogBody, parentRadiusAu: number): number {
  const realParent = parent.realRadiusAu;
  const radius = moon.realRadiusAu ?? (moon.displayRadiusEstimateKm && moon.displayRadiusEstimateKm / AU_KM);
  if (!realParent || !radius) return moon.displayRadiusAu;
  if (parentRadiusAu === realParent) return radius;
  if (parent.id === 'earth') return moon.displayRadiusAu;
  return radius * (parentRadiusAu / realParent);
}

// Keep the close moons and Saturn's ring region at the planet's magnification.
// This is an overview design choice, not a physical boundary.
const LINEAR_RADII = 2.5;

/**
 * Apply once to a raw planetocentric range, for both the body and its orbit line.
 * Only the extra enlargement is compressed. Beyond LINEAR_RADII the logarithm
 * joins the linear region with matching slope, keeping the orbits ordered without
 * stretching distant irregular moons across the solar system. The original AU
 * range is recovered exactly at true scale, with no change to the bearing.
 */
export function moonRangeAu(rawAu: number, parent: CatalogBody, parentRadiusAu: number): number {
  const realParent = parent.realRadiusAu;
  if (!realParent || parentRadiusAu <= realParent || rawAu === 0) return rawAu;
  const enlargement = parentRadiusAu - realParent;
  // Legacy Earth without terrain retains true altitude above the drawn surface.
  if (parent.id === 'earth') return rawAu + enlargement;
  const radii = rawAu / realParent;
  const offset = radii <= LINEAR_RADII ? radii : LINEAR_RADII * (1 + Math.log(radii / LINEAR_RADII));
  return rawAu + enlargement * offset;
}

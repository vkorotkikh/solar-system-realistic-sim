/** Shape of the TS05 magnetopause at 2 nPa in Earth radii, from Shue et al. (1998). It ignores the wind's magnetic field. */
export const BOUNDARY = { size: 34.586, sigma: 1.196, center: 3.4397, halfWidth: 0.005 } as const;
/** How much smaller everything is at this pressure, in nPa. The exponent was fitted with TS05. */
export const boundaryScale = (pressure: number) => (pressure / 2) ** 0.152759;
/** Distance from Earth's center to the magnetopause toward the Sun, in Earth radii. */
export const magnetopauseNose = (pressure: number) =>
  (BOUNDARY.center + BOUNDARY.size * (BOUNDARY.sigma - 1)) / boundaryScale(pressure);

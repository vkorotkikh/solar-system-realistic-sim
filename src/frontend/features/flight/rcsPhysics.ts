import { driveImpulsePerKg, type FlightVehicle } from './vehicles';

/** Ideal opposing banks. Force is the sum of magnitudes, while net thrust is zero.
 * The 10× simulation economy affects tank inventory only. The same nonrelativistic
 * directed exhaust model as the main drives sets baseline mass flow and power. */
export function steeringOutput(ship: FlightVehicle, forceN: number, impulseNs: number) {
  const kineticPerNewton = .5 * ship.exhaustMps;
  return {
    forceN,
    baselineKgS: forceN / ship.exhaustMps,
    tankKgS: forceN / driveImpulsePerKg(ship),
    powerW: forceN * kineticPerNewton,
    inputW: forceN * kineticPerNewton / ship.jetEfficiency,
    impulseNs,
    energyJ: impulseNs * kineticPerNewton,
  };
}

// The renderer and the guide use the same illustrative cone geometry.
export const jetSpread = Math.tan(8 * Math.PI / 180);
export const jetDiameters = 6;

// Display exposure for optically thin, collisionally excited gas. At fixed jet
// speed, density scales with thrust per exit area. The emission coefficient
// scales as density squared. Tone-map the near-lip column through one diameter.
// This is a relative brightness model, not calibrated CO₂ spectroscopy.
export function jetExposure(forceN: number, radiusM: number, speedMps: number) {
  const density = forceN / (Math.PI * radiusM ** 2 * speedMps ** 2);
  const relative = (density / 1.2e-10) ** 2 * (2 * radiusM);
  return .52 * Math.sqrt(relative / (1 + relative));
}

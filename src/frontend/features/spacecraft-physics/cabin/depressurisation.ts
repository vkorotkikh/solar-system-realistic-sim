/**
 * Air leaving a cabin through a hole into vacuum.
 *
 * The flow through the hole is choked (it leaves at the speed of sound for
 * as long as the cabin is above about twice the pressure outside, which in
 * space is always), so the mass flow is
 *
 *   ṁ = Cd A p sqrt(γ / (R T)) (2 / (γ + 1))^((γ + 1) / (2 (γ − 1)))
 *
 * (isentropic nozzle flow, any gas-dynamics text). With the air inside kept
 * at one temperature by the walls and equipment, the pressure then falls as
 * p(t) = p0 exp(−t / τ). The station's crews work with the same law: their
 * "reserve time" is (p / (dp/dt)) ln(p / p_min).
 */
export interface Gas {
  name: string;
  /** Ratio of specific heats. */
  gamma: number;
  /** Specific gas constant, J/(kg K). */
  specificGasConstant: number;
}

export const AIR: Gas = { name: 'air', gamma: 1.4, specificGasConstant: 287.05 };

/** The pressure below which a station crew may not stay: 490 mmHg (NASA, Tobias and McMillan 2023). */
export const MINIMUM_CABIN_PRESSURE_PA = (490 / 760) * 101_325;
/** Sea-level pressure, which the station keeps. */
export const STANDARD_CABIN_PRESSURE_PA = 101_325;
export const PA_PER_MMHG = 101_325 / 760;

export interface Leak {
  /** Diameter of a round hole of the same area, m. */
  holeDiameterM: number;
  /** Free air volume the hole empties, m³. */
  volumeM3: number;
  pressurePa?: number;
  temperatureK?: number;
  gas?: Gas;
  /**
   * Share of the hole's area the jet fills. 1 is a smooth nozzle and the
   * fastest leak; a ragged hole in a plate passes about 0.6 to 0.85 of that.
   */
  dischargeCoefficient?: number;
}

export interface LeakResult {
  /** Mass flow at the start, kg/s. */
  massFlowKgS: number;
  /** Fall of pressure at the start, Pa/s. */
  pressureFallPaS: number;
  /** Time for the pressure to fall to 1/e, s. */
  timeConstantS: number;
  /** Thrust of the jet at the start, N, pushing the spacecraft away from the hole. */
  thrustN: number;
  /** Pressure after a time, Pa. */
  pressureAtPa(timeS: number): number;
  /** Time to fall to a pressure, s. */
  timeToPressureS(pressurePa: number): number;
}

/** The dimensionless choked-flow factor of a gas. */
function chokedFactor(gamma: number): number {
  return Math.sqrt(gamma) * (2 / (gamma + 1)) ** ((gamma + 1) / (2 * (gamma - 1)));
}

export function leak(input: Leak): LeakResult {
  const pressure = input.pressurePa ?? STANDARD_CABIN_PRESSURE_PA;
  const temperature = input.temperatureK ?? 295;
  const gas = input.gas ?? AIR;
  const discharge = input.dischargeCoefficient ?? 1;
  const area = discharge * (Math.PI / 4) * input.holeDiameterM ** 2;
  const perPascal = (area * chokedFactor(gas.gamma)) / Math.sqrt(gas.specificGasConstant * temperature);
  const massFlowKgS = perPascal * pressure;
  // p V = m R T at constant T: dp/dt = −ṁ R T / V = −p / τ.
  const timeConstantS = input.volumeM3 / (perPascal * gas.specificGasConstant * temperature);
  // A sonic jet into vacuum: momentum flux plus exit pressure, F = p* A (1 + γ), p* = p (2/(γ+1))^(γ/(γ−1)).
  const thrustN = pressure * (2 / (gas.gamma + 1)) ** (gas.gamma / (gas.gamma - 1)) * area * (1 + gas.gamma);
  return {
    massFlowKgS,
    pressureFallPaS: pressure / timeConstantS,
    timeConstantS,
    thrustN,
    pressureAtPa: (timeS) => pressure * Math.exp(-timeS / timeConstantS),
    timeToPressureS: (target) => (target >= pressure ? 0 : timeConstantS * Math.log(pressure / target))
  };
}

import { ballisticCoefficientKgM2 } from './models/spacecraftModel';
import { MeanElementPropagator, type MeanElements } from './physics/averaged';
import { type SpaceWeather } from './physics/atmosphere';
import { DAY_SECONDS, EARTH_EQUATORIAL_RADIUS_KM, EARTH_MU_KM3_S2 } from './physics/constants';
import { classicalToCartesian } from './physics/elements';
import { createForceModel, type ForceBudget, type ForceModel, type SpacecraftProperties } from './physics/forceModel';
import { createNrlmsise00Atmosphere } from './physics/nrlmsise00Atmosphere';
import { norm, type Vec3 } from './physics/vec';

const TWO_PI = Math.PI * 2;
/** Above this perigee height, km, drag is left out of the mean decay rate, as the drift engine does. */
const DRAG_CEILING_PERIGEE_KM = 1_500;

/** What the panel shows about one satellite at one instant. */
export interface SatelliteTelemetry {
  /** Height above the WGS84 ellipsoid, km. */
  altitudeKm: number;
  speedKmS: number;
  periodMin: number;
  perigeeAltitudeKm: number;
  apogeeAltitudeKm: number;
  inclinationDeg: number;
  /** Acceleration by source, m/s², with the air density and sunlit fraction they were computed for. */
  budget: ForceBudget;
  /** Orbit-averaged rate of change of the semi-major axis under every modelled force, km a day. */
  axisRateKmPerDay: number;
  /** Mass over drag coefficient times drag area, kg/m²: the higher, the less the air slows the spacecraft. */
  ballisticCoefficientKgM2: number;
}

/**
 * Rate of change of the semi-major axis implied by an element set's first
 * derivative of mean motion, km a day: from n²a³ = mu, da/dt = -(2a / 3n) dn/dt.
 * The printed derivative is a fitted number, so this is what the tracking data
 * saw over the fit span, noise included.
 */
export function observedAxisRateKmPerDay(aKm: number, meanMotionRevDay: number, meanMotionDotRevDay2: number): number {
  return -(2 * aKm * meanMotionDotRevDay2) / (3 * meanMotionRevDay);
}

/** Computes panel figures for a chosen level of solar activity; keeps its force model between calls. */
export class SatelliteTelemetryModel {
  private model: ForceModel;
  private vacuum: ForceModel;
  private readonly rKm: Vec3 = [0, 0, 0];
  private readonly vKmS: Vec3 = [0, 0, 0];

  constructor(weather: SpaceWeather) {
    [this.model, this.vacuum] = SatelliteTelemetryModel.models(weather);
  }

  private static models(weather: SpaceWeather): [ForceModel, ForceModel] {
    return [
      createForceModel({ weather, atmosphere: createNrlmsise00Atmosphere(), drag: true }),
      createForceModel({ weather, drag: false })
    ];
  }

  setWeather(weather: SpaceWeather): void {
    [this.model, this.vacuum] = SatelliteTelemetryModel.models(weather);
  }

  /** `elements` are the orbit's mean elements at `elements.epochJd`, the instant reported. */
  at(elements: MeanElements, spacecraft: SpacecraftProperties): SatelliteTelemetry {
    classicalToCartesian(elements, this.rKm, this.vKmS);
    const budget = this.model.budget(elements.epochJd, this.rKm, this.vKmS, spacecraft);
    const perigeeAltitudeKm = elements.aKm * (1 - elements.e) - EARTH_EQUATORIAL_RADIUS_KM;
    const forces = perigeeAltitudeKm < DRAG_CEILING_PERIGEE_KM ? this.model : this.vacuum;
    const rates = new MeanElementPropagator(forces, spacecraft, elements).rates();
    return {
      altitudeKm: budget.altitudeKm,
      speedKmS: norm(this.vKmS),
      periodMin: (TWO_PI * Math.sqrt(elements.aKm ** 3 / EARTH_MU_KM3_S2)) / 60,
      perigeeAltitudeKm,
      apogeeAltitudeKm: elements.aKm * (1 + elements.e) - EARTH_EQUATORIAL_RADIUS_KM,
      inclinationDeg: (elements.iRad * 180) / Math.PI,
      budget,
      axisRateKmPerDay: rates.aKmS * DAY_SECONDS,
      ballisticCoefficientKgM2: ballisticCoefficientKgM2(spacecraft)
    };
  }
}

const MINUS = '\u2212';

/** An acceleration in m/s² as a figure a reader can compare: "8.69", "1.2 × 10⁻⁵" or "0". */
export function formatAcceleration(ms2: number): string {
  if (!(ms2 > 0)) return '0';
  if (ms2 >= 0.01) return ms2.toFixed(ms2 >= 1 ? 2 : 3);
  const exponent = Math.floor(Math.log10(ms2));
  let mantissa = ms2 / 10 ** exponent;
  let power = exponent;
  if (mantissa >= 9.95) {
    mantissa = 1;
    power += 1;
  }
  const digits = '⁰¹²³⁴⁵⁶⁷⁸⁹';
  const superscript = String(Math.abs(power)).split('').map((digit) => digits[Number(digit)]).join('');
  return `${mantissa.toFixed(1)} × 10${power < 0 ? '⁻' : ''}${superscript}`;
}

/** A rate of change of the semi-major axis, in the unit that keeps two or three digits: "−101 m/day". */
export function formatAxisRate(kmPerDay: number): string {
  if (!Number.isFinite(kmPerDay)) return 'not available';
  const sign = kmPerDay < 0 ? MINUS : kmPerDay > 0 ? '+' : '';
  const metres = Math.abs(kmPerDay) * 1_000;
  if (metres < 0.0005) return '0 m/day';
  if (metres < 1) return `${sign}${(metres * 1_000).toFixed(metres < 0.01 ? 1 : 0)} mm/day`;
  if (metres < 1_000) return `${sign}${metres.toFixed(metres < 10 ? 2 : metres < 100 ? 1 : 0)} m/day`;
  return `${sign}${(metres / 1_000).toFixed(2)} km/day`;
}

import { EXPONENTIAL_ATMOSPHERE, SPACE_WEATHER_MODERATE, type AtmosphereModel, type SpaceWeather } from './atmosphere';
import { EARTH_MU_KM3_S2, MOON_MU_KM3_S2, SUN_MU_KM3_S2 } from './constants';
import { dragAcceleration } from './drag';
import { earthRotationAngleRad, geodeticAltitudeKm } from './frames';
import { createGravityField, type GravityField } from './gravity';
import { sunlitFraction } from './shadow';
import { radiationPressureAcceleration } from './srp';
import { moonPositionEciKm, sunPositionEciKm } from './sunMoon';
import { thirdBodyAcceleration } from './thirdBody';
import { norm, set, type ReadonlyVec3, type Vec3 } from './vec';

/** What the forces need to know about a spacecraft. */
export interface SpacecraftProperties {
  massKg: number;
  /** Area facing the air flow, m². */
  dragAreaM2: number;
  /** Drag coefficient, about 2.2 for a compact body in free-molecular flow. */
  cd: number;
  /** Area facing the Sun, m². */
  srpAreaM2: number;
  /** Radiation pressure coefficient: 1 absorbs, 2 mirrors. */
  cr: number;
}

export interface ForceModelOptions {
  /** EGM96 degree, 2 to 4; 0 leaves the Earth a point mass. Default 4. */
  gravityDegree?: number;
  /** EGM96 order, 0 (zonal terms only) to the degree. Default: the degree. */
  gravityOrder?: number;
  sun?: boolean;
  moon?: boolean;
  radiationPressure?: boolean;
  /** Earth's shadow on radiation pressure. Default true. */
  shadow?: boolean;
  drag?: boolean;
  atmosphere?: AtmosphereModel;
  weather?: SpaceWeather;
  /** No drag is computed above this height, km. Default 2000. */
  dragCeilingKm?: number;
  /** Geocentric Sun and Moon, equatorial J2000, km. Default: the analytic series in sunMoon.ts. */
  ephemeris?: (jd: number, sunOutKm: Vec3, moonOutKm: Vec3) => void;
}

/** Acceleration magnitudes by source, m/s², and the conditions they were computed for. */
export interface ForceBudget {
  centralMS2: number;
  j2MS2: number;
  /** Every harmonic term in the model beyond J2. */
  higherHarmonicsMS2: number;
  sunMS2: number;
  moonMS2: number;
  radiationPressureMS2: number;
  dragMS2: number;
  /** Sunlit fraction of the solar disc: 1 in sunlight, 0 in the umbra. */
  illumination: number;
  densityKgM3: number;
  /** Height above the WGS84 ellipsoid. */
  altitudeKm: number;
}

export interface ForceModel {
  readonly options: Readonly<Required<Omit<ForceModelOptions, 'ephemeris'>>>;
  /** Everything except the central term, km/s², equatorial J2000 frame. */
  perturbation(out: Vec3, jd: number, rKm: ReadonlyVec3, vKmS: ReadonlyVec3, spacecraft: SpacecraftProperties): Vec3;
  /**
   * The perturbation without the tesseral and sectorial harmonics (the terms
   * that turn with the Earth): what an average over a revolution is taken of.
   */
  perturbationWithoutTesserals(
    out: Vec3, jd: number, rKm: ReadonlyVec3, vKmS: ReadonlyVec3, spacecraft: SpacecraftProperties,
    /** Where to take the air density and wind, if not at rKm (see j2RadialOffsetKm in averaged.ts). */
    dragPositionKm?: ReadonlyVec3
  ): Vec3;
  /** True when the gravity model has terms that turn with the Earth (order above zero). */
  readonly hasTesserals: boolean;
  /** Those terms alone, km/s², at a given right ascension of Greenwich. */
  tesseralAcceleration(out: Vec3, rKm: ReadonlyVec3, greenwichAngleRad: number): Vec3;
  /** The central term plus the perturbation. */
  acceleration(out: Vec3, jd: number, rKm: ReadonlyVec3, vKmS: ReadonlyVec3, spacecraft: SpacecraftProperties): Vec3;
  budget(jd: number, rKm: ReadonlyVec3, vKmS: ReadonlyVec3, spacecraft: SpacecraftProperties): ForceBudget;
  /** Geocentric Sun and Moon the model uses, km. */
  ephemeris(jd: number, sunOutKm: Vec3, moonOutKm: Vec3): void;
}

function analyticEphemeris(jd: number, sunOutKm: Vec3, moonOutKm: Vec3): void {
  sunPositionEciKm(sunOutKm, jd);
  moonPositionEciKm(moonOutKm, jd);
}

const KM_TO_M = 1_000;

/**
 * The forces on an Earth satellite: EGM96 harmonics to degree and order 4,
 * the Sun's and Moon's tides, radiation pressure with Earth's shadow, and drag
 * in an atmosphere that turns with the Earth. Not modelled: Earth's albedo and
 * infrared, solid and ocean tides, relativity, winds, lift and thrust.
 */
export function createForceModel(options: ForceModelOptions = {}): ForceModel {
  const gravityDegree = options.gravityDegree ?? 4;
  const resolved = {
    gravityDegree,
    gravityOrder: options.gravityOrder ?? gravityDegree,
    sun: options.sun ?? true,
    moon: options.moon ?? true,
    radiationPressure: options.radiationPressure ?? true,
    shadow: options.shadow ?? true,
    drag: options.drag ?? true,
    atmosphere: options.atmosphere ?? EXPONENTIAL_ATMOSPHERE,
    weather: options.weather ?? SPACE_WEATHER_MODERATE,
    dragCeilingKm: options.dragCeilingKm ?? 2_000
  };
  const sourceEphemeris = options.ephemeris ?? analyticEphemeris;
  const field: GravityField | null = resolved.gravityDegree >= 2
    ? createGravityField(resolved.gravityDegree, resolved.gravityOrder) : null;
  const hasTesserals = field !== null && resolved.gravityOrder > 0;
  const zonalField: GravityField | null = field && hasTesserals ? createGravityField(resolved.gravityDegree, 0) : field;
  const j2Field = createGravityField(2, 0);
  const needsBodies = resolved.sun || resolved.moon || resolved.radiationPressure || resolved.drag;
  const sunKm: Vec3 = [0, 0, 0];
  const moonKm: Vec3 = [0, 0, 0];
  const term: Vec3 = [0, 0, 0];
  const j2Term: Vec3 = [0, 0, 0];
  let bodiesJd = NaN;

  /** Averaging asks for the same instant at every node of a revolution: compute the bodies once. */
  function placeBodies(jd: number): void {
    if (jd === bodiesJd) return;
    sourceEphemeris(jd, sunKm, moonKm);
    bodiesJd = jd;
  }

  function ephemeris(jd: number, sunOutKm: Vec3, moonOutKm: Vec3): void {
    sourceEphemeris(jd, sunOutKm, moonOutKm);
  }

  function density(jd: number, rKm: ReadonlyVec3): number {
    if (geodeticAltitudeKm(rKm) > resolved.dragCeilingKm) return 0;
    return resolved.atmosphere.densityKgM3(jd, rKm, sunKm, resolved.weather);
  }

  /** Sun, Moon, radiation pressure and drag on top of a gravity term already in (ax, ay, az). */
  function withBodies(
    out: Vec3, ax: number, ay: number, az: number,
    jd: number, rKm: ReadonlyVec3, vKmS: ReadonlyVec3, spacecraft: SpacecraftProperties,
    dragPositionKm: ReadonlyVec3 = rKm
  ): Vec3 {
    if (needsBodies) placeBodies(jd);
    if (resolved.sun) {
      thirdBodyAcceleration(term, rKm, sunKm, SUN_MU_KM3_S2);
      ax += term[0];
      ay += term[1];
      az += term[2];
    }
    if (resolved.moon) {
      thirdBodyAcceleration(term, rKm, moonKm, MOON_MU_KM3_S2);
      ax += term[0];
      ay += term[1];
      az += term[2];
    }
    if (resolved.radiationPressure && spacecraft.srpAreaM2 > 0) {
      radiationPressureAcceleration(term, rKm, sunKm, (spacecraft.cr * spacecraft.srpAreaM2) / spacecraft.massKg, resolved.shadow);
      ax += term[0];
      ay += term[1];
      az += term[2];
    }
    if (resolved.drag && spacecraft.dragAreaM2 > 0) {
      const rho = density(jd, dragPositionKm);
      if (rho > 0) {
        dragAcceleration(term, dragPositionKm, vKmS, rho, (spacecraft.cd * spacecraft.dragAreaM2) / spacecraft.massKg);
        ax += term[0];
        ay += term[1];
        az += term[2];
      }
    }
    return set(out, ax, ay, az);
  }

  function perturbation(out: Vec3, jd: number, rKm: ReadonlyVec3, vKmS: ReadonlyVec3, spacecraft: SpacecraftProperties): Vec3 {
    if (field) field.accelerationEciAtAngle(term, rKm, earthRotationAngleRad(jd));
    else set(term, 0, 0, 0);
    return withBodies(out, term[0], term[1], term[2], jd, rKm, vKmS, spacecraft);
  }

  function perturbationWithoutTesserals(
    out: Vec3, jd: number, rKm: ReadonlyVec3, vKmS: ReadonlyVec3, spacecraft: SpacecraftProperties,
    dragPositionKm?: ReadonlyVec3
  ): Vec3 {
    // Zonal terms do not care where Greenwich is.
    if (zonalField) zonalField.accelerationEciAtAngle(term, rKm, 0);
    else set(term, 0, 0, 0);
    return withBodies(out, term[0], term[1], term[2], jd, rKm, vKmS, spacecraft, dragPositionKm);
  }

  function tesseralAcceleration(out: Vec3, rKm: ReadonlyVec3, greenwichAngleRad: number): Vec3 {
    if (!field || !zonalField || !hasTesserals) return set(out, 0, 0, 0);
    field.accelerationEciAtAngle(out, rKm, greenwichAngleRad);
    zonalField.accelerationEciAtAngle(term, rKm, 0);
    return set(out, out[0] - term[0], out[1] - term[1], out[2] - term[2]);
  }

  function acceleration(out: Vec3, jd: number, rKm: ReadonlyVec3, vKmS: ReadonlyVec3, spacecraft: SpacecraftProperties): Vec3 {
    const range = norm(rKm);
    const central = -EARTH_MU_KM3_S2 / (range * range * range);
    const cx = central * rKm[0];
    const cy = central * rKm[1];
    const cz = central * rKm[2];
    perturbation(out, jd, rKm, vKmS, spacecraft);
    return set(out, out[0] + cx, out[1] + cy, out[2] + cz);
  }

  function budget(jd: number, rKm: ReadonlyVec3, vKmS: ReadonlyVec3, spacecraft: SpacecraftProperties): ForceBudget {
    const range = norm(rKm);
    const angle = earthRotationAngleRad(jd);
    placeBodies(jd);
    j2Field.accelerationEciAtAngle(j2Term, rKm, angle);
    let higher = 0;
    if (field) {
      field.accelerationEciAtAngle(term, rKm, angle);
      higher = Math.hypot(term[0] - j2Term[0], term[1] - j2Term[1], term[2] - j2Term[2]);
    }
    const sun = norm(thirdBodyAcceleration(term, rKm, sunKm, SUN_MU_KM3_S2));
    const moon = norm(thirdBodyAcceleration(term, rKm, moonKm, MOON_MU_KM3_S2));
    const illumination = sunlitFraction(rKm, sunKm);
    radiationPressureAcceleration(term, rKm, sunKm, (spacecraft.cr * spacecraft.srpAreaM2) / spacecraft.massKg, resolved.shadow);
    const radiation = norm(term);
    const rho = density(jd, rKm);
    const drag = norm(dragAcceleration(term, rKm, vKmS, rho, (spacecraft.cd * spacecraft.dragAreaM2) / spacecraft.massKg));
    return {
      centralMS2: (EARTH_MU_KM3_S2 / (range * range)) * KM_TO_M,
      j2MS2: norm(j2Term) * KM_TO_M,
      higherHarmonicsMS2: higher * KM_TO_M,
      sunMS2: sun * KM_TO_M,
      moonMS2: moon * KM_TO_M,
      radiationPressureMS2: radiation * KM_TO_M,
      dragMS2: drag * KM_TO_M,
      illumination,
      densityKgM3: rho,
      altitudeKm: geodeticAltitudeKm(rKm)
    };
  }

  return {
    options: resolved, hasTesserals, perturbation, perturbationWithoutTesserals, tesseralAcceleration,
    acceleration, budget, ephemeris
  };
}

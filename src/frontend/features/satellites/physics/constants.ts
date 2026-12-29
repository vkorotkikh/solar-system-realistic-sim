import { AU_KM, DAY_SECONDS, J2000_JD } from '../../../../constants';

export { AU_KM, DAY_SECONDS, J2000_JD };

const DEG_TO_RAD = Math.PI / 180;
const ARCSEC_TO_RAD = DEG_TO_RAD / 3_600;

/**
 * Earth's central term, equatorial radius and J2 as the satellite layer already
 * uses them (PRIMARY_MODELS.earth in ../../planetary/satellitePropagationCore.ts).
 */
export const EARTH_MU_KM3_S2 = 398_600.4418;
export const EARTH_EQUATORIAL_RADIUS_KM = 6_378.137;
export const EARTH_J2 = 1.08262668e-3;

/** WGS84 flattening, for geodetic height above the ellipsoid. */
export const WGS84_FLATTENING = 1 / 298.257223563;

/**
 * Scale constants of the EGM96 harmonic coefficients (Lemoine et al. 1998,
 * NASA/TP-1998-206861). The harmonic terms use these, never the values above.
 */
export const EGM96_GM_KM3_S2 = 398_600.4415;
export const EGM96_RADIUS_KM = 6_378.1363;

/**
 * The sim's Earth spin: the IAU prime-meridian rate in src/data/planetaryRotation.ts,
 * with Greenwich at right ascension 280.147 deg at J2000 (src/data/planets.ts).
 * It is a fixed-pole display model on the JD(TDB) clock, not UT1 or ITRF.
 */
export const EARTH_ROTATION_DEG_PER_DAY = 360.9856235;
export const EARTH_PRIME_MERIDIAN_RA_J2000_DEG = 280.147;
export const EARTH_ROTATION_RAD_S = (EARTH_ROTATION_DEG_PER_DAY * DEG_TO_RAD) / DAY_SECONDS;

/** Sun and Moon. The Moon's GM matches PRIMARY_MODELS.moon. */
export const SUN_MU_KM3_S2 = 132_712_440_018;
export const MOON_MU_KM3_S2 = 4_902.800066;
export const SUN_RADIUS_KM = 695_700;

/** Radiation pressure on a black plate facing the Sun at 1 AU, from 1361 W/m². */
export const SOLAR_IRRADIANCE_W_M2 = 1_361;
export const SPEED_OF_LIGHT_M_S = 299_792_458;
export const SOLAR_RADIATION_PRESSURE_N_M2 = SOLAR_IRRADIANCE_W_M2 / SPEED_OF_LIGHT_M_S;

/** Mean obliquity of the J2000 ecliptic (NAIF ECLIPJ2000), as planetaryRotation.ts uses. */
export const OBLIQUITY_J2000_RAD = 84_381.448 * ARCSEC_TO_RAD;

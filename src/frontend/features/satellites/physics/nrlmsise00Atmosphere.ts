import { DAY_SECONDS, tdbJulianDateToUtc, unixMsFromJulianDate } from '../../../../constants';
import { type AtmosphereModel, type SpaceWeather } from './atmosphere';
import { eciToEcef, geodeticFromEcef, localSolarTimeHours, type Geodetic } from './frames';
import { nrlmsise00DensityKgM3 } from './nrlmsise00';
import { type ReadonlyVec3, type Vec3 } from './vec';

const RAD_TO_DEG = 180 / Math.PI;

/**
 * NRLMSISE-00 (Picone, Hedin, Drob & Aikin 2002, J. Geophys. Res. 107(A12), 1468)
 * behind the AtmosphereModel interface. Day of year and UT come from the
 * simulation clock; latitude, longitude and height from the WGS84 ellipsoid
 * turning with the sim's Earth; local time from the Sun's actual direction.
 * One daily Ap stands in for the model's 3-hour history.
 */
export function createNrlmsise00Atmosphere(): AtmosphereModel {
  const fixed: Vec3 = [0, 0, 0];
  const geodetic: Geodetic = { latitudeRad: 0, longitudeRad: 0, altitudeKm: 0 };
  let yearStartMs = NaN;
  let nextYearStartMs = NaN;

  return {
    name: 'NRLMSISE-00',
    densityKgM3(jd: number, rEciKm: ReadonlyVec3, sunEciKm: ReadonlyVec3, weather: SpaceWeather): number {
      const unixMs = unixMsFromJulianDate(tdbJulianDateToUtc(jd));
      if (!(unixMs >= yearStartMs && unixMs < nextYearStartMs)) {
        const year = new Date(unixMs).getUTCFullYear();
        yearStartMs = Date.UTC(year, 0, 1);
        nextYearStartMs = Date.UTC(year + 1, 0, 1);
      }
      const dayMs = DAY_SECONDS * 1_000;
      const sinceYearStart = unixMs - yearStartMs;
      const dayOfYear = Math.floor(sinceYearStart / dayMs) + 1;
      const secondsUt = (sinceYearStart - (dayOfYear - 1) * dayMs) / 1_000;
      geodeticFromEcef(eciToEcef(fixed, rEciKm, jd), geodetic);
      return nrlmsise00DensityKgM3(
        dayOfYear,
        secondsUt,
        geodetic.altitudeKm,
        geodetic.latitudeRad * RAD_TO_DEG,
        geodetic.longitudeRad * RAD_TO_DEG,
        localSolarTimeHours(rEciKm, sunEciKm),
        weather.f107A,
        weather.f107,
        weather.ap
      );
    }
  };
}

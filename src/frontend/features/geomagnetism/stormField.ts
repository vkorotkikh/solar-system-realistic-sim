import { IGRF_RADIUS_KM, mainField, type IgrfTable } from './igrf';
import { dipoleNorth, fromSolar, solarFrame, sunDirection, toSolar, type SolarFrame } from './solarFrame';
import { insideTs05, ts05, type ExternalField, type Ts05Drivers } from './tsyganenko05';
import { t89 } from './tsyganenko89';

/** Kp alone, on any date, or the measured solar wind of a storm. */
export type StormDrivers = { readonly kp: number } | { readonly wind: Ts05Drivers };

export interface StormField {
  readonly frame: SolarFrame;
  /** Total field in nT along GSM axes, at a GSM position in Earth radii of 6,371.2 km. */
  readonly solar: ExternalField;
  /** The same field at an Earth-fixed position in km, along the Earth-fixed axes that `MainField` uses. */
  field<T extends { [index: number]: number }>(ecefKm: ArrayLike<number>, out: T): T;
  /** False beyond the magnetopause, where the field is the solar wind's. T89c has no magnetopause. */
  inside(x: number, y: number, z: number): boolean;
}

/** Earth's own field plus the currents around it: TS05 where the wind was measured, and T89c elsewhere. */
export function stormField(table: IgrfTable, jdTdb: number, unixMs: number, drivers: StormDrivers): StormField {
  const main = mainField(table, jdTdb);
  const frame = solarFrame(sunDirection(unixMs), dipoleNorth(table, jdTdb)), { tilt } = frame;
  const [ax, ay, az] = frame.axes;
  const external = 'wind' in drivers ? ts05(drivers.wind, tilt) : t89(drivers.kp, tilt);
  const p = [0, 0, 0], b = [0, 0, 0];
  const solar: ExternalField = (x, y, z, out) => {
    for (let i = 0; i < 3; i++) p[i] = IGRF_RADIUS_KM * (ax[i] * x + ay[i] * y + az[i] * z);
    main.field(p, b);
    external(x, y, z, out);
    out[0] += ax[0] * b[0] + ax[1] * b[1] + ax[2] * b[2];
    out[1] += ay[0] * b[0] + ay[1] * b[1] + ay[2] * b[2];
    out[2] += az[0] * b[0] + az[1] * b[1] + az[2] * b[2];
  };
  const added = [0, 0, 0];
  return {
    frame, solar,
    field(ecefKm, out) {
      const [x, y, z] = toSolar(frame, ecefKm);
      external(x / IGRF_RADIUS_KM, y / IGRF_RADIUS_KM, z / IGRF_RADIUS_KM, added);
      const [ex, ey, ez] = fromSolar(frame, added);
      main.field(ecefKm, out);
      out[0] += ex; out[1] += ey; out[2] += ez;
      return out;
    },
    inside: (x, y, z) => !('wind' in drivers) || insideTs05(drivers.wind.pressure, tilt, x, y, z),
  };
}

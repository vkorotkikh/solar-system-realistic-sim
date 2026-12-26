/**
 * NRLMSISE-00 empirical model of the neutral atmosphere, from the surface to
 * the lower exosphere: temperature, number densities of He, O, N2, O2, Ar, H,
 * N and anomalous oxygen, and total mass density. Ported from the C version.
 *
 * Model by J. M. Picone, A. E. Hedin, D. P. Drob and A. C. Aikin
 * (J. Geophys. Res. 107(A12), 1468, 2002, doi:10.1029/2002JA009430).
 * C version by Dominik Brodowski, released into the public domain.
 * This port is not endorsed by, or affiliated with, the Naval Research Laboratory.
 *
 * Ported from (read as text, retrieved 2026-12-25; the C code was not compiled or run):
 *   https://raw.githubusercontent.com/magnific0/nrlmsise-00/master/nrlmsise-00.c
 *     SHA-256 29213367f4f7fd37cdd1eb37fa4b9d11d19399a5b6d794032ec69055af94f0d8
 *   https://raw.githubusercontent.com/magnific0/nrlmsise-00/master/nrlmsise-00.h
 *     SHA-256 d5b45be690bbc6cf394f69b18c0e641a1769da0a87015704fdabf0e7560794aa
 *   https://raw.githubusercontent.com/magnific0/nrlmsise-00/master/nrlmsise-00_data.c (tables, see nrlmsise00Data.ts)
 *     SHA-256 d0b3022f3c3e7ffdf703cc0e0d02339dfee01c0bf1520b29c68d5f4afd8784d5
 * Checked against the 17 reference cases published with it:
 *   https://raw.githubusercontent.com/magnific0/nrlmsise-00/master/nrlmsise-00_test.c (inputs)
 *     SHA-256 dce37c3c13f07632673695fd6b762590bc66ce34248407e0882b325640c1ef16
 *   https://raw.githubusercontent.com/magnific0/nrlmsise-00/master/DOCUMENTATION (expected output)
 *     SHA-256 ddeb6c430007af087acceaa422d4a5b15bcbfa84258383f6fd75888ccb82f920
 * The repository is an unofficial GitHub mirror of the author's package at
 * https://www.brodo.de/space/nrlmsise/ . Version: every C file header reads
 * "release 20041227"; the release notes in DOCUMENTATION end at 20151122, which
 * the mirror's README names as its base release.
 *
 * Licence note: the mirrored files carry no licence text beyond a warranty
 * disclaimer. The public-domain statement was read second-hand, in
 * COPYING.NRLMSISE-00 of https://github.com/st-bender/pynrlmsise00, which quotes
 * the C author placing the code in the public domain "contingent on the
 * original Fortran code not being subject to US copyright", and quotes the NRL
 * Fortran notice declaring that code public domain.
 *
 * Differences from the C source, none of which change a defined result:
 *  - Layout only: the spline block that densm and densu repeat is one helper,
 *    densm and densu return the temperature when the weight is 0 instead of
 *    also writing it through a pointer, and gtd7 passes the altitude to gts7
 *    instead of swapping `input.alt` in and out. The arithmetic is the same,
 *    except that pow(x, 2), pow(x, 0.5) and sqrt(x * x) are written x * x,
 *    Math.sqrt(x) and Math.abs(x).
 *  - No printf diagnostics, and the tables are never written to (the C code can
 *    overwrite p[24] and p[99]; with the shipped tables it never does).
 *  - At exactly 32.5 km the lower temperature nodes are computed. The C code
 *    skips them there (alt < 32.5) yet reads them (alt <= 32.5), so it sees
 *    whatever the previous call left behind.
 *  - The mixed N2 density starts at 0 on every call. With switches[15] = 0 the
 *    C code reuses the value of an earlier call below 72.5 km; here that
 *    combination gives NaN instead.
 *  - A missing Ap history with switches[9] = -1 throws instead of reading a null pointer.
 *  - ghp7 (lookup by pressure level) is not ported.
 */
import { PAVGM, PD, PDL, PDM, PMA, PS, PT, PTL, PTM } from './nrlmsise00Data';

/**
 * Model switches. `switches` is yours to set: 0 is off, 1 is on, 2 is main
 * effect off but cross terms on. `sw` and `swc` are filled in by the model.
 *
 *  0 output in SI (m^-3, kg/m^3) instead of the reference cgs (cm^-3, g/cm^3)
 *  1 F10.7 effect on mean         2 time independent
 *  3 symmetrical annual           4 symmetrical semiannual
 *  5 asymmetrical annual          6 asymmetrical semiannual
 *  7 diurnal                      8 semidiurnal
 *  9 daily Ap; -1 uses the 7-value history in `apArray` instead
 * 10 all UT/longitude effects    11 longitudinal
 * 12 UT and mixed UT/longitude   13 mixed Ap/UT/longitude
 * 14 terdiurnal                  15 departures from diffusive equilibrium
 * 16 all variation of the exospheric temperature (TINF)
 * 17 all variation of the temperature at 120 km (TLB)
 * 18 all variation of the lower thermosphere temperatures (TN1)
 * 19 all variation of the temperature gradient parameter (S)
 * 20 all variation of the lower mesosphere and upper stratosphere temperatures (TN2)
 * 21 all variation of the densities at 120 km (NLB)
 * 22 all variation of the lower stratosphere and troposphere temperatures (TN3)
 * 23 turbopause scale height variation
 */
export interface Nrlmsise00Flags {
  switches: number[];
  sw: number[];
  swc: number[];
}

/**
 * Where and when to evaluate the model. UT, local time and longitude are used
 * independently; for a physical result keep lst = sec / 3600 + gLong / 15.
 * Below 80 km use f107A = f107 = 150 and ap = 4.
 */
export interface Nrlmsise00Input {
  /** Ignored by the model, kept for parity with the C interface. */
  year: number;
  /** Day of year. */
  doy: number;
  /** Seconds in day, UT. */
  sec: number;
  /** Geodetic altitude, km. */
  alt: number;
  /** Geodetic latitude, degrees. */
  gLat: number;
  /** Geodetic longitude, degrees. */
  gLong: number;
  /** Local apparent solar time, hours. */
  lst: number;
  /** 81-day average of F10.7, centred on the day. F10.7 is taken as observed at Earth, not scaled to 1 AU. */
  f107A: number;
  /** Daily F10.7 for the previous day. */
  f107: number;
  /** Daily magnetic index Ap. */
  ap: number;
  /**
   * Ap history, read only when switches[9] is -1: [0] daily Ap, [1] 3-hour Ap
   * now, [2] to [4] 3-hour Ap 3, 6 and 9 hours ago, [5] mean of the eight
   * 3-hour values 12 to 33 hours ago, [6] the same for 36 to 57 hours ago.
   */
  apArray?: ArrayLike<number> | null;
}

/**
 * Model result. `d`: number densities of He, O, N2, O2, Ar, then total mass
 * density, then H, N and anomalous oxygen. `t`: exospheric temperature and
 * temperature at altitude, K. O, H and N are zero below 72.5 km.
 */
export interface Nrlmsise00Output {
  d: Float64Array;
  t: Float64Array;
}

/**
 * Makes a set of switches: all on, with cgs output, as the reference test
 * driver uses. Entries given in `switches` replace those defaults; pass [1] for SI output.
 */
export function createNrlmsise00Flags(switches?: readonly number[]): Nrlmsise00Flags {
  const values = new Array<number>(24).fill(1);
  values[0] = 0;
  if (switches) {
    for (let i = 0; i < 24 && i < switches.length; i++) values[i] = switches[i];
  }
  const flags: Nrlmsise00Flags = {
    switches: values,
    sw: new Array<number>(24).fill(0),
    swc: new Array<number>(24).fill(0),
  };
  tselec(flags);
  return flags;
}

export function createNrlmsise00Output(): Nrlmsise00Output {
  return { d: new Float64Array(9), t: new Float64Array(2) };
}

// Constants as written in the C source (deliberately not rounded any further).
const DGTR = 1.74533e-2; // degrees to radians
const DR = 1.72142e-2; // day of year to radians
const HR = 0.2618; // hours to radians
const SR = 7.2722e-5; // seconds to radians
const RGAS = 831.4;

// Node altitudes of the three temperature splines, km. ZN1[0] is replaced by pdl[1][15].
const ZN1 = new Float64Array([120.0, 110.0, 100.0, 90.0, 72.5]);
const ZN2 = new Float64Array([72.5, 55.0, 45.0, 32.5]);
const ZN3 = new Float64Array([32.5, 20.0, 15.0, 10.0, 0.0]);
const MN1 = 5;
const MN2 = 4;
const MN3 = 5;
const ZMIX = 62.5;
/** Thermal diffusion coefficients, in the order of `Nrlmsise00Output.d`. */
const ALPHA: readonly number[] = [-0.38, 0.0, 0.0, 0.0, 0.17, 0.0, -0.38, 0.0, 0.0];
/** Altitudes below which each species is corrected for mixing, km. */
const ALTL: readonly number[] = [200.0, 300.0, 160.0, 250.0, 240.0, 450.0, 320.0, 450.0];

// State shared between the routines, as in the C source. gtd7 sets all of it
// before reading it, so no call depends on the one before. The scalars sit in
// one typed array because storing a number there never allocates.
const shared = new Float64Array(13);
const GSURF = 0; // surface gravity at the latitude, cm/s^2
const RE = 1; // effective Earth radius at the latitude, km
const DFA = 2; // f107A - 150
const APDF = 3; // daily Ap term
const APT0 = 4; // 3-hour Ap term
const CTLOC = 5; // cos and sin of 1, 2 and 3 times the local time angle
const STLOC = 6;
const C2TLOC = 7;
const S2TLOC = 8;
const C3TLOC = 9;
const S3TLOC = 10;
const SPLINE_X = 11; // where the last layer spline was evaluated
const SPLINE_ZGDIF = 12; // geopotential thickness of that layer
// Associated Legendre functions by order: plg0[degree] to plg3[degree].
const plg0 = new Float64Array(9);
const plg1 = new Float64Array(9);
const plg2 = new Float64Array(9);
const plg3 = new Float64Array(9);
const mesoTn1 = new Float64Array(5);
const mesoTn2 = new Float64Array(4);
const mesoTn3 = new Float64Array(5);
const mesoTgn1 = new Float64Array(2);
const mesoTgn2 = new Float64Array(2);
const mesoTgn3 = new Float64Array(2);

// Scratch space, so that a call creates no arrays or objects.
const TERMS = new Float64Array(14);
const XS = new Float64Array(10);
const YS = new Float64Array(10);
const Y2 = new Float64Array(10);
const SPLINE_U = new Float64Array(10);
const THERMOSPHERE = createNrlmsise00Output();

/** Turns the switches into the main-effect (sw) and cross-term (swc) factors. */
function tselec(flags: Nrlmsise00Flags): void {
  const { switches, sw, swc } = flags;
  for (let i = 0; i < 24; i++) {
    if (i !== 9) {
      sw[i] = switches[i] === 1 ? 1 : 0;
      swc[i] = switches[i] > 0 ? 1 : 0;
    } else {
      sw[i] = switches[i];
      swc[i] = switches[i];
    }
  }
}

/** Sets surface gravity and effective radius for a latitude. */
function glatf(lat: number): void {
  const c2 = Math.cos(2.0 * DGTR * lat);
  const gsurf = 980.616 * (1.0 - 0.0026373 * c2);
  shared[GSURF] = gsurf;
  shared[RE] = 2.0 * gsurf / (3.085462e-6 + 2.27e-9 * c2) * 1.0e-5;
}

/** Chemistry/dissociation correction: target ratio r, scale length h1, altitude zh of half r. */
function ccor(alt: number, r: number, h1: number, zh: number): number {
  const e = (alt - zh) / h1;
  if (e > 70) return 1;
  if (e < -70) return Math.exp(r);
  return Math.exp(r / (1.0 + Math.exp(e)));
}

/** As ccor, with a second scale length h2. */
function ccor2(alt: number, r: number, h1: number, zh: number, h2: number): number {
  const e1 = (alt - zh) / h1;
  const e2 = (alt - zh) / h2;
  if (e1 > 70 || e2 > 70) return 1;
  if (e1 < -70 && e2 < -70) return Math.exp(r);
  return Math.exp(r / (1.0 + 0.5 * (Math.exp(e1) + Math.exp(e2))));
}

/** Scale height, km, of a gas of molecular weight xm at temperature temp. */
function scalh(alt: number, xm: number, temp: number): number {
  const r = 1.0 + alt / shared[RE];
  const g = shared[GSURF] / (r * r);
  return RGAS * temp / (g * xm);
}

/**
 * Turbopause correction: joins the diffusive density dd and the fully mixed
 * density dm. zhm is the transition scale length, xmm the mixed molecular
 * weight and xm the weight of the species.
 */
function dnet(dd: number, dm: number, zhm: number, xmm: number, xm: number): number {
  const a = zhm / (xmm - xm);
  if (!(dm > 0 && dd > 0)) {
    if (dd === 0 && dm === 0) dd = 1;
    if (dm === 0) return dd;
    if (dd === 0) return dm;
  }
  const ylog = a * Math.log(dm / dd);
  if (ylog < -10) return dd;
  if (ylog > 10) return dm;
  return dd * Math.pow(1.0 + Math.exp(ylog), 1.0 / a);
}

/** Integral of the cubic spline (xa, ya, second derivatives y2a; n nodes) from xa[0] to x. */
function splini(xa: Float64Array, ya: Float64Array, y2a: Float64Array, n: number, x: number): number {
  let yi = 0;
  let klo = 0;
  let khi = 1;
  while (x > xa[klo] && khi < n) {
    let xx = x;
    if (khi < n - 1) xx = x < xa[khi] ? x : xa[khi];
    const h = xa[khi] - xa[klo];
    const a = (xa[khi] - xx) / h;
    const b = (xx - xa[klo]) / h;
    const a2 = a * a;
    const b2 = b * b;
    yi += ((1.0 - a2) * ya[klo] / 2.0 + b2 * ya[khi] / 2.0 +
      ((-(1.0 + a2 * a2) / 4.0 + a2 / 2.0) * y2a[klo] + (b2 * b2 / 4.0 - b2 / 2.0) * y2a[khi]) * h * h / 6.0) * h;
    klo++;
    khi++;
  }
  return yi;
}

/** Value of the cubic spline at x. */
function splint(xa: Float64Array, ya: Float64Array, y2a: Float64Array, n: number, x: number): number {
  let klo = 0;
  let khi = n - 1;
  while (khi - klo > 1) {
    const k = (khi + klo) >> 1;
    if (xa[k] > x) khi = k;
    else klo = k;
  }
  const h = xa[khi] - xa[klo];
  const a = (xa[khi] - x) / h;
  const b = (x - xa[klo]) / h;
  return a * ya[klo] + b * ya[khi] + ((a * a * a - a) * y2a[klo] + (b * b * b - b) * y2a[khi]) * h * h / 6.0;
}

/**
 * Second derivatives y2 of the cubic spline through (x, y), n nodes, with end
 * slopes yp1 and ypn. A slope of 1e30 or more asks for zero curvature at that end.
 */
function spline(x: Float64Array, y: Float64Array, n: number, yp1: number, ypn: number, y2: Float64Array): void {
  const u = SPLINE_U;
  if (yp1 > 0.99e30) {
    y2[0] = 0;
    u[0] = 0;
  } else {
    y2[0] = -0.5;
    u[0] = (3.0 / (x[1] - x[0])) * ((y[1] - y[0]) / (x[1] - x[0]) - yp1);
  }
  for (let i = 1; i < n - 1; i++) {
    const sig = (x[i] - x[i - 1]) / (x[i + 1] - x[i - 1]);
    const p = sig * y2[i - 1] + 2.0;
    y2[i] = (sig - 1.0) / p;
    u[i] = (6.0 * ((y[i + 1] - y[i]) / (x[i + 1] - x[i]) - (y[i] - y[i - 1]) / (x[i] - x[i - 1])) /
      (x[i + 1] - x[i - 1]) - sig * u[i - 1]) / p;
  }
  let qn: number;
  let un: number;
  if (ypn > 0.99e30) {
    qn = 0;
    un = 0;
  } else {
    qn = 0.5;
    un = (3.0 / (x[n - 1] - x[n - 2])) * (ypn - (y[n - 1] - y[n - 2]) / (x[n - 1] - x[n - 2]));
  }
  y2[n - 1] = (un - qn * u[n - 2]) / (qn * y2[n - 2] + 1.0);
  for (let k = n - 2; k >= 0; k--) y2[k] = y2[k] * y2[k + 1] + u[k];
}

/** Geopotential altitude difference of zz from zl. */
function zeta(zz: number, zl: number): number {
  const re = shared[RE];
  return (zz - zl) * (re + zl) / (re + zz);
}

/**
 * Temperature at z inside one spline layer: nodes at altitudes zn with
 * temperatures tn and end gradients tgn. Inverse temperature is splined
 * against geopotential height. The spline stays in the scratch arrays for
 * layerExponent. (The C source repeats this block in densm and densu.)
 */
function layerTemperature(z: number, mn: number, zn: Float64Array, tn: Float64Array, tgn: Float64Array): number {
  const re = shared[RE];
  const z1 = zn[0];
  const z2 = zn[mn - 1];
  const t1 = tn[0];
  const t2 = tn[mn - 1];
  const zg = zeta(z, z1);
  const zgdif = zeta(z2, z1);
  for (let k = 0; k < mn; k++) {
    XS[k] = zeta(zn[k], z1) / zgdif;
    YS[k] = 1.0 / tn[k];
  }
  // end node derivatives
  const yd1 = -tgn[0] / (t1 * t1) * zgdif;
  const r = (re + z2) / (re + z1);
  const yd2 = -tgn[1] / (t2 * t2) * zgdif * (r * r);
  spline(XS, YS, mn, yd1, yd2, Y2);
  const x = zg / zgdif;
  shared[SPLINE_X] = x;
  shared[SPLINE_ZGDIF] = zgdif;
  return 1.0 / splint(XS, YS, Y2, mn, x);
}

/** Hydrostatic exponent for a gas of weight xm, from the layer top z1 down to the last layerTemperature point. */
function layerExponent(xm: number, mn: number, z1: number): number {
  const r = 1.0 + z1 / shared[RE];
  const glb = shared[GSURF] / (r * r);
  const gamm = xm * glb * shared[SPLINE_ZGDIF] / RGAS;
  const expl = gamm * splini(XS, YS, Y2, mn, shared[SPLINE_X]);
  return expl > 50.0 ? 50.0 : expl;
}

/**
 * Temperature and density below 72.5 km. Returns the density of a gas of
 * weight xm that has density d0 at 72.5 km, or the temperature when xm is 0.
 */
function densm(alt: number, d0: number, xm: number): number {
  // Not reached from gtd7, which only comes here below ZN2[0]. The C source
  // hands back the caller's own temperature in this case.
  if (alt > ZN2[0]) return xm === 0.0 ? NaN : d0;
  let dens = d0;

  // stratosphere / mesosphere
  const z = alt > ZN2[MN2 - 1] ? alt : ZN2[MN2 - 1];
  let tz = layerTemperature(z, MN2, ZN2, mesoTn2, mesoTgn2);
  if (xm !== 0.0) dens = dens * (mesoTn2[0] / tz) * Math.exp(-layerExponent(xm, MN2, ZN2[0]));
  if (alt > ZN3[0]) return xm === 0.0 ? tz : dens;

  // troposphere / stratosphere
  tz = layerTemperature(alt, MN3, ZN3, mesoTn3, mesoTgn3);
  if (xm !== 0.0) dens = dens * (mesoTn3[0] / tz) * Math.exp(-layerExponent(xm, MN3, ZN3[0]));
  return xm === 0.0 ? tz : dens;
}

/**
 * Temperature and density above 72.5 km: a Bates profile above ZN1[0] and a
 * spline below. Returns the density of a gas of weight xm that has density dlb
 * at zlb, or the temperature when xm is 0.
 */
function densu(
  alt: number, dlb: number, tinf: number, tlb: number, xm: number, alpha: number, zlb: number, s2: number
): number {
  const re = shared[RE];
  // joining altitude of Bates and spline
  const za = ZN1[0];
  const z = alt > za ? alt : za;

  // geopotential altitude difference from zlb
  const zg2 = zeta(z, zlb);

  // Bates temperature
  const tt = tinf - (tinf - tlb) * Math.exp(-s2 * zg2);
  const ta = tt;
  let tz = tt;

  if (alt < za) {
    // temperature below za, with the gradient at za taken from the Bates profile
    const r = (re + zlb) / (re + za);
    mesoTgn1[0] = (tinf - ta) * s2 * (r * r);
    mesoTn1[0] = ta;
    const zs = alt > ZN1[MN1 - 1] ? alt : ZN1[MN1 - 1];
    tz = layerTemperature(zs, MN1, ZN1, mesoTn1, mesoTgn1);
  }
  if (xm === 0) return tz;

  // density above za
  const rlb = 1.0 + zlb / re;
  const glb = shared[GSURF] / (rlb * rlb);
  const gamma = xm * glb / (s2 * RGAS * tinf);
  let expl = Math.exp(-s2 * gamma * zg2);
  if (expl > 50.0) expl = 50.0;
  if (tt <= 0) expl = 50.0;
  const densa = dlb * Math.pow(tlb / tt, 1.0 + alpha + gamma) * expl;
  if (alt >= za) return densa;

  // density below za, integrating the spline temperatures
  expl = layerExponent(xm, MN1, ZN1[0]);
  if (tz <= 0) expl = 50.0;
  return densa * Math.pow(mesoTn1[0] / tz, 1.0 + alpha) * Math.exp(-expl);
}

/** 3-hour magnetic activity function, eq. A24d. */
function g0(a: number, absP24: number, p25: number): number {
  return a - 4.0 + (p25 - 1.0) * (a - 4.0 + (Math.exp(-absP24 * (a - 4.0)) - 1.0) / absP24);
}

/** Eq. A24c. */
function sumex(ex: number): number {
  return 1.0 + (1.0 - Math.pow(ex, 19.0)) / (1.0 - ex) * Math.sqrt(ex);
}

/** Eq. A24a. */
function sg0(ex: number, absP24: number, p25: number, ap: ArrayLike<number>): number {
  return (g0(ap[1], absP24, p25) + (g0(ap[2], absP24, p25) * ex + g0(ap[3], absP24, p25) * ex * ex +
    g0(ap[4], absP24, p25) * Math.pow(ex, 3.0) + (g0(ap[5], absP24, p25) * Math.pow(ex, 4.0) +
    g0(ap[6], absP24, p25) * Math.pow(ex, 12.0)) * (1.0 - Math.pow(ex, 8.0)) / (1.0 - ex))) / sumex(ex);
}

/**
 * G(L) for the upper thermosphere: the sum of the F10.7, seasonal, local-time,
 * magnetic and longitude/UT terms for one coefficient set p. Also leaves the
 * Legendre functions, local-time harmonics and Ap terms behind for glob7s.
 */
function globe7(p: readonly number[], input: Nrlmsise00Input, flags: Nrlmsise00Flags): number {
  const { sw, swc } = flags;
  const t = TERMS;
  const tloc = input.lst;
  const doy = input.doy;
  const sec = input.sec;
  const glat = input.gLat;
  const glong = input.gLong;
  t.fill(0);

  // Legendre polynomials
  const c = Math.sin(glat * DGTR);
  const s = Math.cos(glat * DGTR);
  const c2 = c * c;
  const c4 = c2 * c2;
  const s2 = s * s;

  plg0[1] = c;
  plg0[2] = 0.5 * (3.0 * c2 - 1.0);
  plg0[3] = 0.5 * (5.0 * c * c2 - 3.0 * c);
  plg0[4] = (35.0 * c4 - 30.0 * c2 + 3.0) / 8.0;
  plg0[5] = (63.0 * c2 * c2 * c - 70.0 * c2 * c + 15.0 * c) / 8.0;
  plg0[6] = (11.0 * c * plg0[5] - 5.0 * plg0[4]) / 6.0;
  plg1[1] = s;
  plg1[2] = 3.0 * c * s;
  plg1[3] = 1.5 * (5.0 * c2 - 1.0) * s;
  plg1[4] = 2.5 * (7.0 * c2 * c - 3.0 * c) * s;
  plg1[5] = 1.875 * (21.0 * c4 - 14.0 * c2 + 1.0) * s;
  plg1[6] = (11.0 * c * plg1[5] - 6.0 * plg1[4]) / 5.0;
  plg2[2] = 3.0 * s2;
  plg2[3] = 15.0 * s2 * c;
  plg2[4] = 7.5 * (7.0 * c2 - 1.0) * s2;
  plg2[5] = 3.0 * c * plg2[4] - 2.0 * plg2[3];
  plg2[6] = (11.0 * c * plg2[5] - 7.0 * plg2[4]) / 4.0;
  plg2[7] = (13.0 * c * plg2[6] - 8.0 * plg2[5]) / 5.0;
  plg3[3] = 15.0 * s2 * s;
  plg3[4] = 105.0 * s2 * s * c;
  plg3[5] = (9.0 * c * plg3[4] - 7.0 * plg3[3]) / 2.0;
  plg3[6] = (11.0 * c * plg3[5] - 8.0 * plg3[4]) / 3.0;

  if (!(sw[7] === 0 && sw[8] === 0 && sw[14] === 0)) {
    shared[STLOC] = Math.sin(HR * tloc);
    shared[CTLOC] = Math.cos(HR * tloc);
    shared[S2TLOC] = Math.sin(2.0 * HR * tloc);
    shared[C2TLOC] = Math.cos(2.0 * HR * tloc);
    shared[S3TLOC] = Math.sin(3.0 * HR * tloc);
    shared[C3TLOC] = Math.cos(3.0 * HR * tloc);
  }
  const stloc = shared[STLOC];
  const ctloc = shared[CTLOC];
  const s2tloc = shared[S2TLOC];
  const c2tloc = shared[C2TLOC];
  const s3tloc = shared[S3TLOC];
  const c3tloc = shared[C3TLOC];

  const cd32 = Math.cos(DR * (doy - p[31]));
  const cd18 = Math.cos(2.0 * DR * (doy - p[17]));
  const cd14 = Math.cos(DR * (doy - p[13]));
  const cd39 = Math.cos(2.0 * DR * (doy - p[38]));

  // F10.7 effect
  const df = input.f107 - input.f107A;
  const dfa = input.f107A - 150.0;
  shared[DFA] = dfa;
  t[0] = p[19] * df * (1.0 + p[59] * dfa) + p[20] * df * df + p[21] * dfa + p[29] * (dfa * dfa);
  const f1 = 1.0 + (p[47] * dfa + p[19] * df + p[20] * df * df) * swc[1];
  const f2 = 1.0 + (p[49] * dfa + p[19] * df + p[20] * df * df) * swc[1];

  // time independent
  t[1] = (p[1] * plg0[2] + p[2] * plg0[4] + p[22] * plg0[6]) + (p[14] * plg0[2]) * dfa * swc[1] + p[26] * plg0[1];

  // symmetrical annual
  t[2] = p[18] * cd32;

  // symmetrical semiannual
  t[3] = (p[15] + p[16] * plg0[2]) * cd18;

  // asymmetrical annual
  t[4] = f1 * (p[9] * plg0[1] + p[10] * plg0[3]) * cd14;

  // asymmetrical semiannual
  t[5] = p[37] * plg0[1] * cd39;

  // diurnal
  if (sw[7] !== 0) {
    const t71 = (p[11] * plg1[2]) * cd14 * swc[5];
    const t72 = (p[12] * plg1[2]) * cd14 * swc[5];
    t[6] = f2 * ((p[3] * plg1[1] + p[4] * plg1[3] + p[27] * plg1[5] + t71) * ctloc +
      (p[6] * plg1[1] + p[7] * plg1[3] + p[28] * plg1[5] + t72) * stloc);
  }

  // semidiurnal
  if (sw[8] !== 0) {
    const t81 = (p[23] * plg2[3] + p[35] * plg2[5]) * cd14 * swc[5];
    const t82 = (p[33] * plg2[3] + p[36] * plg2[5]) * cd14 * swc[5];
    t[7] = f2 * ((p[5] * plg2[2] + p[41] * plg2[4] + t81) * c2tloc + (p[8] * plg2[2] + p[42] * plg2[4] + t82) * s2tloc);
  }

  // terdiurnal
  if (sw[14] !== 0) {
    t[13] = f2 * ((p[39] * plg3[3] + (p[93] * plg3[4] + p[46] * plg3[6]) * cd14 * swc[5]) * s3tloc +
      (p[40] * plg3[3] + (p[94] * plg3[4] + p[48] * plg3[6]) * cd14 * swc[5]) * c3tloc);
  }

  // magnetic activity, from the Ap history or from daily Ap
  if (sw[9] === -1) {
    const ap = input.apArray;
    if (ap && p[51] !== 0) {
      let exp1 = Math.exp(-10800.0 * Math.abs(p[51]) / (1.0 + p[138] * (45.0 - Math.abs(glat))));
      if (exp1 > 0.99999) exp1 = 0.99999;
      const p24 = p[24] < 1.0e-4 ? 1.0e-4 : p[24];
      const apt0 = sg0(exp1, Math.abs(p24), p[25], ap);
      shared[APT0] = apt0;
      t[8] = apt0 * (p[50] + p[96] * plg0[2] + p[54] * plg0[4] +
        (p[125] * plg0[1] + p[126] * plg0[3] + p[127] * plg0[5]) * cd14 * swc[5] +
        (p[128] * plg1[1] + p[129] * plg1[3] + p[130] * plg1[5]) * swc[7] * Math.cos(HR * (tloc - p[131])));
    }
  } else {
    const apd = input.ap - 4.0;
    let p44 = p[43];
    const p45 = p[44];
    if (p44 < 0) p44 = 1.0e-5;
    const apdf = apd + (p45 - 1.0) * (apd + (Math.exp(-p44 * apd) - 1.0) / p44);
    shared[APDF] = apdf;
    if (sw[9] !== 0) {
      t[8] = apdf * (p[32] + p[45] * plg0[2] + p[34] * plg0[4] +
        (p[100] * plg0[1] + p[101] * plg0[3] + p[102] * plg0[5]) * cd14 * swc[5] +
        (p[121] * plg1[1] + p[122] * plg1[3] + p[123] * plg1[5]) * swc[7] * Math.cos(HR * (tloc - p[124])));
    }
  }

  if (sw[10] !== 0 && glong > -1000.0) {
    // longitudinal
    if (sw[11] !== 0) {
      t[10] = (1.0 + p[80] * dfa * swc[1]) *
        ((p[64] * plg1[2] + p[65] * plg1[4] + p[66] * plg1[6] +
          p[103] * plg1[1] + p[104] * plg1[3] + p[105] * plg1[5] +
          swc[5] * (p[109] * plg1[1] + p[110] * plg1[3] + p[111] * plg1[5]) * cd14) * Math.cos(DGTR * glong) +
        (p[90] * plg1[2] + p[91] * plg1[4] + p[92] * plg1[6] +
          p[106] * plg1[1] + p[107] * plg1[3] + p[108] * plg1[5] +
          swc[5] * (p[112] * plg1[1] + p[113] * plg1[3] + p[114] * plg1[5]) * cd14) * Math.sin(DGTR * glong));
    }

    // UT and mixed UT, longitude
    if (sw[12] !== 0) {
      t[11] = (1.0 + p[95] * plg0[1]) * (1.0 + p[81] * dfa * swc[1]) *
        (1.0 + p[119] * plg0[1] * swc[5] * cd14) *
        ((p[68] * plg0[1] + p[69] * plg0[3] + p[70] * plg0[5]) * Math.cos(SR * (sec - p[71])));
      t[11] += swc[11] * (p[76] * plg2[3] + p[77] * plg2[5] + p[78] * plg2[7]) *
        Math.cos(SR * (sec - p[79]) + 2.0 * DGTR * glong) * (1.0 + p[137] * dfa * swc[1]);
    }

    // UT, longitude magnetic activity
    if (sw[13] !== 0) {
      if (sw[9] === -1) {
        if (p[51] !== 0) {
          const apt0 = shared[APT0];
          t[12] = apt0 * swc[11] * (1.0 + p[132] * plg0[1]) *
            ((p[52] * plg1[2] + p[98] * plg1[4] + p[67] * plg1[6]) * Math.cos(DGTR * (glong - p[97]))) +
            apt0 * swc[11] * swc[5] * (p[133] * plg1[1] + p[134] * plg1[3] + p[135] * plg1[5]) *
            cd14 * Math.cos(DGTR * (glong - p[136])) +
            apt0 * swc[12] * (p[55] * plg0[1] + p[56] * plg0[3] + p[57] * plg0[5]) * Math.cos(SR * (sec - p[58]));
        }
      } else {
        const apdf = shared[APDF];
        t[12] = apdf * swc[11] * (1.0 + p[120] * plg0[1]) *
          ((p[60] * plg1[2] + p[61] * plg1[4] + p[62] * plg1[6]) * Math.cos(DGTR * (glong - p[63]))) +
          apdf * swc[11] * swc[5] * (p[115] * plg1[1] + p[116] * plg1[3] + p[117] * plg1[5]) *
          cd14 * Math.cos(DGTR * (glong - p[118])) +
          apdf * swc[12] * (p[83] * plg0[1] + p[84] * plg0[3] + p[85] * plg0[5]) * Math.cos(SR * (sec - p[75]));
      }
    }
  }

  // parameters not used: 82, 89, 99, 139-149
  let tinf = p[30];
  for (let i = 0; i < 14; i++) tinf += Math.abs(sw[i + 1]) * t[i];
  return tinf;
}

/**
 * G(L) for the lower atmosphere, for one coefficient set p. Uses the Legendre
 * functions, local-time harmonics and Ap terms left by the last globe7 call.
 */
function glob7s(p: readonly number[], input: Nrlmsise00Input, flags: Nrlmsise00Flags): number {
  const { sw, swc } = flags;
  const t = TERMS;
  const doy = input.doy;
  const glong = input.gLong;
  // confirm the parameter set: p[99] must be 2 (or 0, which the C source rewrites to 2)
  if (p[99] !== 0 && p[99] !== 2.0) return -1;
  t.fill(0);
  const dfa = shared[DFA];
  const apdf = shared[APDF];
  const apt0 = shared[APT0];
  const ctloc = shared[CTLOC];
  const stloc = shared[STLOC];
  const c2tloc = shared[C2TLOC];
  const s2tloc = shared[S2TLOC];
  const c3tloc = shared[C3TLOC];
  const s3tloc = shared[S3TLOC];
  const cd32 = Math.cos(DR * (doy - p[31]));
  const cd18 = Math.cos(2.0 * DR * (doy - p[17]));
  const cd14 = Math.cos(DR * (doy - p[13]));
  const cd39 = Math.cos(2.0 * DR * (doy - p[38]));

  // F10.7
  t[0] = p[21] * dfa;

  // time independent
  t[1] = p[1] * plg0[2] + p[2] * plg0[4] + p[22] * plg0[6] + p[26] * plg0[1] + p[14] * plg0[3] + p[59] * plg0[5];

  // symmetrical annual
  t[2] = (p[18] + p[47] * plg0[2] + p[29] * plg0[4]) * cd32;

  // symmetrical semiannual
  t[3] = (p[15] + p[16] * plg0[2] + p[30] * plg0[4]) * cd18;

  // asymmetrical annual
  t[4] = (p[9] * plg0[1] + p[10] * plg0[3] + p[20] * plg0[5]) * cd14;

  // asymmetrical semiannual
  t[5] = (p[37] * plg0[1]) * cd39;

  // diurnal
  if (sw[7] !== 0) {
    const t71 = p[11] * plg1[2] * cd14 * swc[5];
    const t72 = p[12] * plg1[2] * cd14 * swc[5];
    t[6] = (p[3] * plg1[1] + p[4] * plg1[3] + t71) * ctloc + (p[6] * plg1[1] + p[7] * plg1[3] + t72) * stloc;
  }

  // semidiurnal
  if (sw[8] !== 0) {
    const t81 = (p[23] * plg2[3] + p[35] * plg2[5]) * cd14 * swc[5];
    const t82 = (p[33] * plg2[3] + p[36] * plg2[5]) * cd14 * swc[5];
    t[7] = (p[5] * plg2[2] + p[41] * plg2[4] + t81) * c2tloc + (p[8] * plg2[2] + p[42] * plg2[4] + t82) * s2tloc;
  }

  // terdiurnal
  if (sw[14] !== 0) t[13] = p[39] * plg3[3] * s3tloc + p[40] * plg3[3] * c3tloc;

  // magnetic activity
  if (sw[9] !== 0) {
    if (sw[9] === 1) t[8] = apdf * (p[32] + p[45] * plg0[2] * swc[2]);
    if (sw[9] === -1) t[8] = p[50] * apt0 + p[96] * plg0[2] * apt0 * swc[2];
  }

  // longitudinal
  if (!(sw[10] === 0 || sw[11] === 0 || glong <= -1000.0)) {
    t[10] = (1.0 + plg0[1] * (p[80] * swc[5] * Math.cos(DR * (doy - p[81])) +
        p[85] * swc[6] * Math.cos(2.0 * DR * (doy - p[86]))) +
      p[83] * swc[3] * Math.cos(DR * (doy - p[84])) +
      p[87] * swc[4] * Math.cos(2.0 * DR * (doy - p[88]))) *
      ((p[64] * plg1[2] + p[65] * plg1[4] + p[66] * plg1[6] +
        p[74] * plg1[1] + p[75] * plg1[3] + p[76] * plg1[5]) * Math.cos(DGTR * glong) +
      (p[90] * plg1[2] + p[91] * plg1[4] + p[92] * plg1[6] +
        p[77] * plg1[1] + p[78] * plg1[3] + p[79] * plg1[5]) * Math.sin(DGTR * glong));
  }

  let tt = 0;
  for (let i = 0; i < 14; i++) tt += Math.abs(sw[i + 1]) * t[i];
  return tt;
}

/**
 * Thermospheric part of the model, for alt of 72.5 km or more. Needs gravity
 * and radius set (gtd7 does that). Also fills the lower-thermosphere nodes
 * that gtd7 uses below 72.5 km. Returns the mixed N2 density at altitude (dm28
 * in the C source), or 0 when it was not computed.
 */
function gts7(input: Nrlmsise00Input, alt: number, flags: Nrlmsise00Flags, output: Nrlmsise00Output): number {
  const { sw } = flags;
  const d = output.d;
  const zlb = PTM[5];
  const f107A = input.f107A;
  ZN1[0] = PDL[1][15];
  d.fill(0);

  // exospheric temperature; its variations do not matter below ZN1[0]
  let tinf = PTM[0] * PT[0];
  if (alt > ZN1[0]) tinf = PTM[0] * PT[0] * (1.0 + sw[16] * globe7(PT, input, flags));
  output.t[0] = tinf;

  // temperature gradient; its variations do not matter below ZN1[4]
  let g0v = PTM[3] * PS[0];
  if (alt > ZN1[4]) g0v = PTM[3] * PS[0] * (1.0 + sw[19] * globe7(PS, input, flags));
  const tlb = PTM[1] * (1.0 + sw[17] * globe7(PD[3], input, flags)) * PD[3][0];
  const s = g0v / (tinf - tlb);

  // lower thermosphere temperature variations do not matter for density above 300 km
  const tn15 = PTM[4] * PTL[3][0];
  if (alt < 300.0) {
    mesoTn1[1] = PTM[6] * PTL[0][0] / (1.0 - sw[18] * glob7s(PTL[0], input, flags));
    mesoTn1[2] = PTM[2] * PTL[1][0] / (1.0 - sw[18] * glob7s(PTL[1], input, flags));
    mesoTn1[3] = PTM[7] * PTL[2][0] / (1.0 - sw[18] * glob7s(PTL[2], input, flags));
    mesoTn1[4] = PTM[4] * PTL[3][0] / (1.0 - sw[18] * sw[20] * glob7s(PTL[3], input, flags));
    mesoTgn1[1] = PTM[8] * PMA[8][0] * (1.0 + sw[18] * sw[20] * glob7s(PMA[8], input, flags)) *
      mesoTn1[4] * mesoTn1[4] / (tn15 * tn15);
  } else {
    mesoTn1[1] = PTM[6] * PTL[0][0];
    mesoTn1[2] = PTM[2] * PTL[1][0];
    mesoTn1[3] = PTM[7] * PTL[2][0];
    mesoTn1[4] = PTM[4] * PTL[3][0];
    mesoTgn1[1] = PTM[8] * PMA[8][0] * mesoTn1[4] * mesoTn1[4] / (tn15 * tn15);
  }

  // N2 variation factor at zlb
  const g28 = sw[21] * globe7(PD[2], input, flags);

  // variation of turbopause height
  const zhf = PDL[1][24] * (1.0 + sw[5] * PDL[0][24] * Math.sin(DGTR * input.gLat) * Math.cos(DR * (input.doy - PT[13])));
  const xmm = PDM[2][4];
  const z = alt;

  // ---- N2 ----
  // diffusive density at zlb, then at altitude
  const db28 = PDM[2][0] * Math.exp(g28) * PD[2][0];
  d[2] = densu(z, db28, tinf, tlb, 28.0, ALPHA[2], zlb, s);
  // turbopause
  const zh28 = PDM[2][2] * zhf;
  const zhm28 = PDM[2][3] * PDL[1][5];
  const xmd = 28.0 - xmm;
  // mixed density at zlb
  const b28 = densu(zh28, db28, tinf, tlb, xmd, ALPHA[2] - 1.0, zlb, s);
  let dm28 = 0;
  if (sw[15] !== 0 && z <= ALTL[2]) {
    // mixed density at altitude, then net density
    dm28 = densu(z, b28, tinf, tlb, xmm, ALPHA[2], zlb, s);
    d[2] = dnet(d[2], dm28, zhm28, xmm, 28.0);
  }

  // ---- He ----
  // density variation factor at zlb, diffusive density at zlb, then at altitude
  const g4 = sw[21] * globe7(PD[0], input, flags);
  const db04 = PDM[0][0] * Math.exp(g4) * PD[0][0];
  d[0] = densu(z, db04, tinf, tlb, 4.0, ALPHA[0], zlb, s);
  if (sw[15] !== 0 && z < ALTL[0]) {
    // turbopause, mixed density at zlb and at altitude, net density
    const zh04 = PDM[0][2];
    const b04 = densu(zh04, db04, tinf, tlb, 4.0 - xmm, ALPHA[0] - 1.0, zlb, s);
    const dm04 = densu(z, b04, tinf, tlb, xmm, 0.0, zlb, s);
    d[0] = dnet(d[0], dm04, zhm28, xmm, 4.0);
    // correction to the specified mixing ratio at ground
    const rl = Math.log(b28 * PDM[0][1] / b04);
    const zc04 = PDM[0][4] * PDL[1][0];
    const hc04 = PDM[0][5] * PDL[1][1];
    d[0] = d[0] * ccor(z, rl, hc04, zc04);
  }

  // ---- O ----
  const g16 = sw[21] * globe7(PD[1], input, flags);
  const db16 = PDM[1][0] * Math.exp(g16) * PD[1][0];
  d[1] = densu(z, db16, tinf, tlb, 16.0, ALPHA[1], zlb, s);
  if (sw[15] !== 0 && z <= ALTL[1]) {
    const zh16 = PDM[1][2];
    const b16 = densu(zh16, db16, tinf, tlb, 16.0 - xmm, ALPHA[1] - 1.0, zlb, s);
    const dm16 = densu(z, b16, tinf, tlb, xmm, 0.0, zlb, s);
    d[1] = dnet(d[1], dm16, zhm28, xmm, 16.0);
    const rl = PDM[1][1] * PDL[1][16] * (1.0 + sw[1] * PDL[0][23] * (f107A - 150.0));
    const hc16 = PDM[1][5] * PDL[1][3];
    const zc16 = PDM[1][4] * PDL[1][2];
    const hc216 = PDM[1][5] * PDL[1][4];
    d[1] = d[1] * ccor2(z, rl, hc16, zc16, hc216);
    // chemistry correction
    const hcc16 = PDM[1][7] * PDL[1][13];
    const zcc16 = PDM[1][6] * PDL[1][12];
    const rc16 = PDM[1][3] * PDL[1][14];
    d[1] = d[1] * ccor(z, rc16, hcc16, zcc16);
  }

  // ---- O2 ----
  const g32 = sw[21] * globe7(PD[4], input, flags);
  const db32 = PDM[3][0] * Math.exp(g32) * PD[4][0];
  d[3] = densu(z, db32, tinf, tlb, 32.0, ALPHA[3], zlb, s);
  if (sw[15] !== 0) {
    if (z <= ALTL[3]) {
      const zh32 = PDM[3][2];
      const b32 = densu(zh32, db32, tinf, tlb, 32.0 - xmm, ALPHA[3] - 1.0, zlb, s);
      const dm32 = densu(z, b32, tinf, tlb, xmm, 0.0, zlb, s);
      d[3] = dnet(d[3], dm32, zhm28, xmm, 32.0);
      // correction to the specified mixing ratio at ground
      const rl = Math.log(b28 * PDM[3][1] / b32);
      const hc32 = PDM[3][5] * PDL[1][7];
      const zc32 = PDM[3][4] * PDL[1][6];
      d[3] = d[3] * ccor(z, rl, hc32, zc32);
    }
    // correction for general departure from diffusive equilibrium above zlb
    const hcc32 = PDM[3][7] * PDL[1][22];
    const hcc232 = PDM[3][7] * PDL[0][22];
    const zcc32 = PDM[3][6] * PDL[1][21];
    const rc32 = PDM[3][3] * PDL[1][23] * (1.0 + sw[1] * PDL[0][23] * (f107A - 150.0));
    d[3] = d[3] * ccor2(z, rc32, hcc32, zcc32, hcc232);
  }

  // ---- Ar ----
  const g40 = sw[21] * globe7(PD[5], input, flags);
  const db40 = PDM[4][0] * Math.exp(g40) * PD[5][0];
  d[4] = densu(z, db40, tinf, tlb, 40.0, ALPHA[4], zlb, s);
  if (sw[15] !== 0 && z <= ALTL[4]) {
    const zh40 = PDM[4][2];
    const b40 = densu(zh40, db40, tinf, tlb, 40.0 - xmm, ALPHA[4] - 1.0, zlb, s);
    const dm40 = densu(z, b40, tinf, tlb, xmm, 0.0, zlb, s);
    d[4] = dnet(d[4], dm40, zhm28, xmm, 40.0);
    // correction to the specified mixing ratio at ground
    const rl = Math.log(b28 * PDM[4][1] / b40);
    const hc40 = PDM[4][5] * PDL[1][9];
    const zc40 = PDM[4][4] * PDL[1][8];
    d[4] = d[4] * ccor(z, rl, hc40, zc40);
  }

  // ---- H ----
  const g1 = sw[21] * globe7(PD[6], input, flags);
  const db01 = PDM[5][0] * Math.exp(g1) * PD[6][0];
  d[6] = densu(z, db01, tinf, tlb, 1.0, ALPHA[6], zlb, s);
  if (sw[15] !== 0 && z <= ALTL[6]) {
    const zh01 = PDM[5][2];
    const b01 = densu(zh01, db01, tinf, tlb, 1.0 - xmm, ALPHA[6] - 1.0, zlb, s);
    const dm01 = densu(z, b01, tinf, tlb, xmm, 0.0, zlb, s);
    d[6] = dnet(d[6], dm01, zhm28, xmm, 1.0);
    // correction to the specified mixing ratio at ground
    const rl = Math.log(b28 * PDM[5][1] * Math.abs(PDL[1][17]) / b01);
    const hc01 = PDM[5][5] * PDL[1][11];
    const zc01 = PDM[5][4] * PDL[1][10];
    d[6] = d[6] * ccor(z, rl, hc01, zc01);
    // chemistry correction
    const hcc01 = PDM[5][7] * PDL[1][19];
    const zcc01 = PDM[5][6] * PDL[1][18];
    const rc01 = PDM[5][3] * PDL[1][20];
    d[6] = d[6] * ccor(z, rc01, hcc01, zcc01);
  }

  // ---- N ----
  const g14 = sw[21] * globe7(PD[7], input, flags);
  const db14 = PDM[6][0] * Math.exp(g14) * PD[7][0];
  d[7] = densu(z, db14, tinf, tlb, 14.0, ALPHA[7], zlb, s);
  if (sw[15] !== 0 && z <= ALTL[7]) {
    const zh14 = PDM[6][2];
    const b14 = densu(zh14, db14, tinf, tlb, 14.0 - xmm, ALPHA[7] - 1.0, zlb, s);
    const dm14 = densu(z, b14, tinf, tlb, xmm, 0.0, zlb, s);
    d[7] = dnet(d[7], dm14, zhm28, xmm, 14.0);
    // correction to the specified mixing ratio at ground
    const rl = Math.log(b28 * PDM[6][1] * Math.abs(PDL[0][2]) / b14);
    const hc14 = PDM[6][5] * PDL[0][1];
    const zc14 = PDM[6][4] * PDL[0][0];
    d[7] = d[7] * ccor(z, rl, hc14, zc14);
    // chemistry correction
    const hcc14 = PDM[6][7] * PDL[0][4];
    const zcc14 = PDM[6][6] * PDL[0][3];
    const rc14 = PDM[6][3] * PDL[0][5];
    d[7] = d[7] * ccor(z, rc14, hcc14, zcc14);
  }

  // ---- anomalous (hot) oxygen ----
  const g16h = sw[21] * globe7(PD[8], input, flags);
  const db16h = PDM[7][0] * Math.exp(g16h) * PD[8][0];
  const tho = PDM[7][9] * PDL[0][6];
  const dd = densu(z, db16h, tho, tho, 16.0, ALPHA[8], zlb, s);
  const zsht = PDM[7][5];
  const zmho = PDM[7][4];
  const zsho = scalh(zmho, 16.0, tho);
  d[8] = dd * Math.exp(-zsht / zsho * (Math.exp(-(z - zmho) / zsht) - 1.0));

  // total mass density
  d[5] = 1.66e-24 * (4.0 * d[0] + 16.0 * d[1] + 28.0 * d[2] + 32.0 * d[3] + 40.0 * d[4] + d[6] + 14.0 * d[7]);

  // temperature at altitude
  output.t[1] = densu(Math.abs(alt), 1.0, tinf, tlb, 0.0, 0.0, zlb, s);

  if (sw[0] !== 0) {
    for (let i = 0; i < 9; i++) d[i] = d[i] * 1.0e6;
    d[5] = d[5] / 1000;
  }
  return dm28;
}

/**
 * The model from the surface to the lower exosphere. `output.d[5]` is the mass
 * density of He, O, N2, O2, Ar, H and N, without anomalous oxygen.
 * Refreshes `flags.sw` and `flags.swc` from `flags.switches` on every call.
 */
export function gtd7(input: Nrlmsise00Input, flags: Nrlmsise00Flags, output: Nrlmsise00Output): void {
  tselec(flags);
  const { sw } = flags;
  const d = output.d;
  const alt = input.alt;
  if (sw[9] === -1 && !(input.apArray && input.apArray.length >= 7)) {
    throw new RangeError('NRLMSISE-00: switches[9] = -1 needs the 7-value Ap history in apArray');
  }

  // latitude variation of gravity (none for sw[2] = 0)
  glatf(sw[2] === 0 ? 45.0 : input.gLat);

  const xmm = PDM[2][4];

  // thermosphere / mesosphere (above ZN2[0])
  const thermo = THERMOSPHERE;
  const dm28 = gts7(input, alt > ZN2[0] ? alt : ZN2[0], flags, thermo);
  const dm28m = sw[0] !== 0 ? dm28 * 1.0e6 : dm28; // metric adjustment
  output.t[0] = thermo.t[0];
  output.t[1] = thermo.t[1];
  if (alt >= ZN2[0]) {
    for (let i = 0; i < 9; i++) d[i] = thermo.d[i];
    return;
  }

  // Lower mesosphere / upper stratosphere (between ZN3[0] and ZN2[0]):
  // temperature at nodes and gradients at end nodes. Inverse temperature is a
  // linear function of spherical harmonics.
  mesoTgn2[0] = mesoTgn1[1];
  mesoTn2[0] = mesoTn1[4];
  mesoTn2[1] = PMA[0][0] * PAVGM[0] / (1.0 - sw[20] * glob7s(PMA[0], input, flags));
  mesoTn2[2] = PMA[1][0] * PAVGM[1] / (1.0 - sw[20] * glob7s(PMA[1], input, flags));
  mesoTn2[3] = PMA[2][0] * PAVGM[2] / (1.0 - sw[20] * sw[22] * glob7s(PMA[2], input, flags));
  const tn24 = PMA[2][0] * PAVGM[2];
  mesoTgn2[1] = PAVGM[8] * PMA[9][0] * (1.0 + sw[20] * sw[22] * glob7s(PMA[9], input, flags)) *
    mesoTn2[3] * mesoTn2[3] / (tn24 * tn24);
  mesoTn3[0] = mesoTn2[3];

  // Lower stratosphere and troposphere (ZN3[0] and below). The C source tests alt < ZN3[0].
  if (alt <= ZN3[0]) {
    mesoTgn3[0] = mesoTgn2[1];
    mesoTn3[1] = PMA[3][0] * PAVGM[3] / (1.0 - sw[22] * glob7s(PMA[3], input, flags));
    mesoTn3[2] = PMA[4][0] * PAVGM[4] / (1.0 - sw[22] * glob7s(PMA[4], input, flags));
    mesoTn3[3] = PMA[5][0] * PAVGM[5] / (1.0 - sw[22] * glob7s(PMA[5], input, flags));
    mesoTn3[4] = PMA[6][0] * PAVGM[6] / (1.0 - sw[22] * glob7s(PMA[6], input, flags));
    const tn35 = PMA[6][0] * PAVGM[6];
    mesoTgn3[1] = PMA[7][0] * PAVGM[7] * (1.0 + sw[22] * glob7s(PMA[7], input, flags)) *
      mesoTn3[4] * mesoTn3[4] / (tn35 * tn35);
  }

  // linear transition to full mixing below ZN2[0]
  let dmc = 0;
  if (alt > ZMIX) dmc = 1.0 - (ZN2[0] - alt) / (ZN2[0] - ZMIX);
  const dz28 = thermo.d[2];

  // N2
  let dmr = thermo.d[2] / dm28m - 1.0;
  d[2] = densm(alt, dm28m, xmm);
  d[2] = d[2] * (1.0 + dmr * dmc);

  // He
  dmr = thermo.d[0] / (dz28 * PDM[0][1]) - 1.0;
  d[0] = d[2] * PDM[0][1] * (1.0 + dmr * dmc);

  // O and anomalous O
  d[1] = 0;
  d[8] = 0;

  // O2
  dmr = thermo.d[3] / (dz28 * PDM[3][1]) - 1.0;
  d[3] = d[2] * PDM[3][1] * (1.0 + dmr * dmc);

  // Ar
  dmr = thermo.d[4] / (dz28 * PDM[4][1]) - 1.0;
  d[4] = d[2] * PDM[4][1] * (1.0 + dmr * dmc);

  // H and N
  d[6] = 0;
  d[7] = 0;

  // total mass density
  d[5] = 1.66e-24 * (4.0 * d[0] + 16.0 * d[1] + 28.0 * d[2] + 32.0 * d[3] + 40.0 * d[4] + d[6] + 14.0 * d[7]);
  if (sw[0] !== 0) d[5] = d[5] / 1000;

  // temperature at altitude
  output.t[1] = densm(alt, 1.0, 0);
}

/**
 * As gtd7, but `output.d[5]` is the effective total mass density for drag: it
 * also counts anomalous oxygen, which matters above about 500 km.
 */
export function gtd7d(input: Nrlmsise00Input, flags: Nrlmsise00Flags, output: Nrlmsise00Output): void {
  gtd7(input, flags, output);
  const d = output.d;
  d[5] = 1.66e-24 * (4.0 * d[0] + 16.0 * d[1] + 28.0 * d[2] + 32.0 * d[3] + 40.0 * d[4] + d[6] + 14.0 * d[7] + 16.0 * d[8]);
  if (flags.sw[0] !== 0) d[5] = d[5] / 1000;
}

const DRAG_FLAGS = createNrlmsise00Flags([1]);
const DRAG_OUTPUT = createNrlmsise00Output();
const DRAG_INPUT: Nrlmsise00Input = {
  year: 0, doy: 1, sec: 0, alt: 0, gLat: 0, gLong: 0, lst: 0, f107A: 150, f107: 150, ap: 4, apArray: null,
};

/**
 * Total mass density for drag, kg/m^3: gtd7d with all effects on, daily Ap and
 * SI output. Creates no objects or arrays. The model covers the surface to the
 * lower exosphere (its reference cases stop at 1000 km). Far above that it
 * only extrapolates, to a few 1e-19 kg/m^3 of hydrogen at geostationary
 * height, so the caller decides where drag stops mattering.
 */
export function nrlmsise00DensityKgM3(
  doy: number, secUt: number, altKm: number, latDeg: number, lonDeg: number,
  lstHours: number, f107A: number, f107: number, ap: number
): number {
  DRAG_INPUT.doy = doy;
  DRAG_INPUT.sec = secUt;
  DRAG_INPUT.alt = altKm;
  DRAG_INPUT.gLat = latDeg;
  DRAG_INPUT.gLong = lonDeg;
  DRAG_INPUT.lst = lstHours;
  DRAG_INPUT.f107A = f107A;
  DRAG_INPUT.f107 = f107;
  DRAG_INPUT.ap = ap;
  gtd7d(DRAG_INPUT, DRAG_FLAGS, DRAG_OUTPUT);
  return DRAG_OUTPUT.d[5];
}

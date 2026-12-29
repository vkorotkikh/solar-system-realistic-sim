import { describe, expect, it } from 'vitest';
import { axisGainKm } from './control/maneuver';
import { spacecraftModelById } from './models/spacecraftCatalog';
import { spacecraftProperties } from './models/spacecraftModel';
import { type MeanElements } from './physics/averaged';
import { SPACE_WEATHER_HIGH, SPACE_WEATHER_LOW, SPACE_WEATHER_MODERATE } from './physics/atmosphere';
import { classicalToCartesian } from './physics/elements';
import { SatelliteDriftEngine, type DriftSatellite } from './satelliteDrift';

const DEG = Math.PI / 180;
const START_JD = 2_461_400.5; // 2026-12-28

function elements(aKm: number, e: number, iDeg: number): MeanElements {
  return { epochJd: START_JD, aKm, e, iRad: iDeg * DEG, raanRad: 1, argPeriapsisRad: 0.5, meanAnomalyRad: 2 };
}

const station: DriftSatellite = {
  elements: elements(6_793, 0.0005, 51.64), spacecraft: spacecraftProperties(spacecraftModelById('iss'))
};
const geostationary: DriftSatellite = {
  elements: elements(42_164.2, 0.0002, 0.02), spacecraft: spacecraftProperties(spacecraftModelById('geo-comsat'))
};
const lowFragment: DriftSatellite = {
  elements: elements(6_378.137 + 200, 0.0005, 65), spacecraft: spacecraftProperties(spacecraftModelById('debris-fragment'))
};

/** A clock the test moves by hand, so budgets do not depend on the machine. */
function manualClock() {
  let ms = 0;
  return { now: () => ms, tick: (by: number) => { ms += by; } };
}

function run(engine: SatelliteDriftEngine, jd: number) {
  for (let guard = 0; guard < 100_000 && engine.worstLagDays(jd) > 0; guard += 1) engine.advance(jd, Infinity);
  expect(engine.worstLagDays(jd)).toBe(0);
}

describe('SatelliteDriftEngine', () => {
  it('lowers the station by a few kilometres a month and leaves the geostationary height alone', () => {
    const engine = new SatelliteDriftEngine(START_JD, [station, geostationary], { weather: SPACE_WEATHER_MODERATE });
    run(engine, START_JD + 30);
    const low = engine.status(0, START_JD + 30);
    // Without reboosts the ISS loses roughly 2 km a month; the published
    // range over a solar cycle is about 1 to 4 km a month or more.
    const lossKm = station.elements.aKm - low.elements.aKm;
    expect(lossKm).toBeGreaterThan(0.5);
    expect(lossKm).toBeLessThan(12);
    expect(engine.feelsDrag(0)).toBe(true);
    expect(engine.axisRateKmPerDay(0)).toBeLessThan(-0.01);
    expect(engine.feelsDrag(1)).toBe(false);
    // The Moon and Sun tilt a geostationary orbit by about 0.07 to 0.08 degrees a month.
    const high = engine.status(1, START_JD + 30).elements;
    expect((high.iRad - geostationary.elements.iRad) / DEG).toBeGreaterThan(0.04);
    expect((high.iRad - geostationary.elements.iRad) / DEG).toBeLessThan(0.12);
  });

  it('decays faster under an active Sun than a quiet one', () => {
    const loss = (weather: typeof SPACE_WEATHER_LOW) => {
      const engine = new SatelliteDriftEngine(START_JD, [station], { weather });
      run(engine, START_JD + 10);
      return station.elements.aKm - engine.status(0, START_JD + 10).elements.aKm;
    };
    const quiet = loss(SPACE_WEATHER_LOW);
    const active = loss(SPACE_WEATHER_HIGH);
    expect(quiet).toBeGreaterThan(0);
    // Density near 400 km rises roughly tenfold from solar minimum to maximum.
    expect(active / quiet).toBeGreaterThan(4);
    expect(active / quiet).toBeLessThan(40);
  });

  it('brings a fragment at 200 km down within days and restores it when the clock goes back', () => {
    const engine = new SatelliteDriftEngine(START_JD, [lowFragment], { weather: SPACE_WEATHER_MODERATE });
    for (let guard = 0; guard < 10_000 && !engine.status(0, START_JD + 30).decayed; guard += 1) engine.advance(START_JD + 30, Infinity);
    const down = engine.status(0, START_JD + 30);
    expect(down.decayed).toBe(true);
    expect(down.lagDays).toBe(0);
    expect(down.elements.epochJd - START_JD).toBeGreaterThan(0.05);
    expect(down.elements.epochJd - START_JD).toBeLessThan(10);
    run(engine, START_JD + 0.01);
    const back = engine.status(0, START_JD + 0.01);
    expect(back.decayed).toBe(false);
    expect(back.elements.aKm).toBeGreaterThan(lowFragment.elements.aKm - 5);
  });

  it('holds every satellite at its start elements before the start time', () => {
    const engine = new SatelliteDriftEngine(START_JD, [station], { weather: SPACE_WEATHER_MODERATE });
    expect(engine.advance(START_JD - 50, Infinity)).toEqual([]);
    expect(engine.worstLagDays(START_JD - 50)).toBe(0);
    expect(engine.status(0, START_JD - 50).elements.aKm).toBe(station.elements.aKm);
  });

  it('takes one step on a zero budget, serves the named satellite first, and reports lag', () => {
    const clock = manualClock();
    const engine = new SatelliteDriftEngine(START_JD, [station, geostationary], {
      weather: SPACE_WEATHER_MODERATE, now: clock.now, reportEveryMs: 250
    });
    const target = START_JD + 20;
    expect(engine.worstLagDays(target)).toBe(20);
    // The clock never moves inside this call, so the budget is spent after the first step.
    expect(engine.advance(target, 0, 1)).toEqual([1]);
    expect(engine.status(1, target).lagDays).toBeLessThan(20);
    expect(engine.status(0, target).lagDays).toBe(20);
    // Within the reporting interval a satellite that is still behind is not reported again.
    expect(engine.advance(target, 0, 1)).toEqual([]);
    clock.tick(300);
    expect(engine.advance(target, 0, 1)).toEqual([1]);
  });

  it('carries each orbit on from where it is when the activity changes', () => {
    const engine = new SatelliteDriftEngine(START_JD, [station], { weather: SPACE_WEATHER_LOW });
    run(engine, START_JD + 5);
    const before = engine.status(0, START_JD + 5).elements;
    const quietRate = engine.axisRateKmPerDay(0);
    engine.setWeather(SPACE_WEATHER_HIGH);
    expect(engine.status(0, START_JD + 5).elements.aKm).toBeCloseTo(before.aKm, 9);
    expect(engine.axisRateKmPerDay(0) / quietRate).toBeGreaterThan(4);
    expect(engine.weather).toBe(SPACE_WEATHER_HIGH);
  });

  it('takes a push from a satellite\'s thrusters and carries the raised orbit on', () => {
    const engine = new SatelliteDriftEngine(START_JD, [station, geostationary], { weather: SPACE_WEATHER_MODERATE });
    run(engine, START_JD + 1);
    const before = engine.status(0, START_JD + 1).elements;
    const rKm: [number, number, number] = [0, 0, 0];
    const vKmS: [number, number, number] = [0, 0, 0];
    classicalToCartesian(before, rKm, vKmS);
    const speed = Math.hypot(...vKmS);
    // 1.35 m/s along the flight direction: the published 2.36 km.
    engine.applyDeltaV(0, [(vKmS[0] / speed) * 1.35, (vKmS[1] / speed) * 1.35, (vKmS[2] / speed) * 1.35]);
    const after = engine.status(0, START_JD + 1).elements;
    expect(after.epochJd).toBe(before.epochJd);
    expect(after.aKm - before.aKm).toBeCloseTo(axisGainKm(before.aKm, 1.35), 2);
    expect(after.iRad).toBeCloseTo(before.iRad, 10);
    // The other satellite is untouched, and the engine tells of the new orbit on its next turn.
    expect(engine.status(1, START_JD + 1).elements.aKm).toBeCloseTo(42_164.2, 0);
    expect(engine.advance(START_JD + 1 + 1e-4, Infinity)).toContain(0);
    run(engine, START_JD + 2);
    const later = engine.status(0, START_JD + 2).elements;
    expect(later.aKm).toBeLessThan(after.aKm);
    expect(later.aKm).toBeGreaterThan(before.aKm + 2);
    // A satellite that has come down takes no push.
    const down = new SatelliteDriftEngine(START_JD, [lowFragment], { weather: SPACE_WEATHER_MODERATE });
    for (let guard = 0; guard < 10_000 && !down.status(0, START_JD + 30).decayed; guard += 1) down.advance(START_JD + 30, Infinity);
    down.applyDeltaV(0, [1, 0, 0]);
    expect(down.status(0, START_JD + 30).decayed).toBe(true);
  });
});

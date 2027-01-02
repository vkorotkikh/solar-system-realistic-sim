import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
import { Box3, Group, Vector3 } from 'three';
import { nacelleTanks } from './nacelleTanks.mjs';
import { hullScale } from './scale.mjs';
import { tankage } from './tankPlant.mjs';

// Exercise the calculator and the flight vehicle together, without a generated page.
const { outputFiles } = await build({
  stdin: {
    contents: `
      export { calculateBurn, maxRcsFlow } from './physicsBurn.ts';
      export { driveImpulsePerKg, scirocco } from '../../../../src/frontend/features/flight/vehicles.ts';`,
    resolveDir: import.meta.dirname,
  },
  bundle: true, platform: 'node', format: 'esm', write: false,
});
const { calculateBurn, maxRcsFlow, driveImpulsePerKg, scirocco } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
);

const round = (n, digits = 2) => Number(n.toFixed(digits));
const burn = (gravity, fuelPercent = 100, hours = 0) => calculateBurn({
  gravity, hours, fuelPercent, released: [false, false, false],
});

test('the eight cutaway liners account for the loaded CO₂ mass at 1,000 kg/m³', () => {
  const plant = new Group();
  tankage(plant);
  nacelleTanks(plant);
  plant.scale.setScalar(hullScale);
  plant.updateMatrixWorld(true);

  const volumes = [];
  plant.traverse(mesh => {
    if (mesh.material?.name !== 'CO₂ liner') return;
    const tank = scirocco.tanks[volumes.length];
    const box = new Box3().setFromObject(mesh, true);
    const { x, y } = box.getCenter(new Vector3());
    const size = box.getSize(new Vector3());
    const radius = size.x / 2, length = size.z;
    const volume = Math.PI * radius ** 2 * length;
    assert.equal(round(size.y / 2, 6), round(radius, 6));
    assert.equal(round(radius, 6), tank.radiusM);
    assert.equal(round(length), round(tank.lengthM));
    assert.deepEqual([x, y, box.min.z].map(n => round(n, 6)), tank.aftEndM.map(n => round(n, 6)));
    assert.deepEqual([round(box.min.z, 3), round(box.max.z, 3)],
      volumes.length < 4 ? [72.875, 104.675] : [21.2, 42.4]);
    assert.equal(round(tank.capacityKg), round(1_000 * volume));
    volumes.push(volume);
  });
  assert.equal(volumes.length, 8);
  assert.equal(scirocco.tanks.length, 8);
  assert.deepEqual(volumes.map(v => round(v, 3)), [...Array(4).fill(6851.234), ...Array(4).fill(1141.872)]);
  assert.equal(round(volumes.reduce((a, b) => a + b), 3), 31972.424);
  assert.equal(round(scirocco.propellantKg), 31972424.09);
});

test('the illustrative two-phase inventory uses both specific volumes from table D1 at −40 °C', () => {
  const liquid = 1 / .000896, vapor = 1 / .038284;
  const fraction = (1_000 - vapor) / (liquid - vapor);
  const volume = scirocco.propellantKg / 1_000;
  assert.equal(round(fraction * 100), 89.35);
  assert.equal(round(volume * vapor / 1_000), 835.14);
  assert.equal(round(scirocco.propellantKg / vapor, 0), 1224032);
});

test('full departure draw, first-day use and powered days agree with the calculator', () => {
  assert.equal(round(burn(1).start.mass / 1_000, 3), 120027.424);
  assert.equal(driveImpulsePerKg(scirocco), 320e6);
  assert.equal(maxRcsFlow, .00625);
  for (const [g, flow, tonnes, days, usable] of [
    [.38, 1.398, 120.71, 307.86, 272.41],
    [1, 3.678, 317.39, 116.99, 103.52],
    [4, 14.713, 1264.52, 29.25, 25.88],
    [8, 29.427, 2515.73, 14.62, 12.94],
  ]) {
    const start = burn(g), day = burn(g, 100, 24);
    assert.equal(round(start.flow, 3), flow);
    assert.equal(round((day.initialFuel - day.fuel) / 1_000), tonnes);
    assert.equal(round(start.remainingHours / 24), days);
    assert.equal(round((start.remainingHours - burn(g, 10).remainingHours) / 24), usable);
  }
});

test('shortening all four mains costs 861.79 t per metre and reduces endurance', () => {
  const mains = scirocco.tanks.slice(0, 4);
  const kgPerMetre = mains.reduce((sum, tank) => sum + tank.capacityKg / tank.lengthM, 0);
  assert.equal(round(kgPerMetre / 1_000), 861.79);
  for (const [length, tonnes, days, usable, sprint] of [
    [23.85, 25121.19, 94.79, 84.17, 11.85],
    [15.90, 18269.96, 71.21, 63.45, 8.90],
    [7.95, 11418.72, 46.05, 41.18, 5.76],
  ]) {
    const load = scirocco.propellantKg - (mains[0].lengthM - length) * kgPerMetre;
    const percent = 100 * load / scirocco.propellantKg;
    assert.equal(round(load / 1_000), tonnes);
    const hours = burn(1, percent).remainingHours;
    assert.equal(round(hours / 24), days);
    assert.equal(round((hours - burn(1, percent / 10).remainingHours) / 24), usable);
    assert.equal(round(burn(8, percent).remainingHours / 24), sprint);
  }
});

test('the 60- and 90-day example loads leave 10% of the starting CO₂ at 1 g', () => {
  const fixedKg = burn(1, 0).start.mass;
  assert.equal(fixedKg, 88_055_000);
  for (const [days, tonnes, percent] of [[60, 17174.76, 53.8], [90, 27139.09, 84.9]]) {
    // (fixed + load) / (fixed + 0.1 × load) = exp(a × time / I).
    const ratio = Math.exp(scirocco.standardGravity * days * 86400 / driveImpulsePerKg(scirocco));
    const load = fixedKg * (ratio - 1) / (1 - .1 * ratio);
    const fill = 100 * load / scirocco.propellantKg;
    assert.equal(round(load / 1_000), tonnes);
    assert.equal(Math.ceil(fill * 10) / 10, percent);
    assert.equal(round((burn(1, fill).remainingHours - burn(1, fill / 10).remainingHours) / 24), days);
  }
});

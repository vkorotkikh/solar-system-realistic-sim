// Regression found during gstack QA; consolidated audit 2026-10-24.
// FE-OPEN-ORBIT / FE095 / raw P081: visual path closure, not physical recurrence.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import * as ts from 'typescript';
import { afterEach, expect, it, vi } from 'vitest';
import { createSolarSystemCatalog, type CatalogBody } from './sim/catalog';
import { loadMoonEphemerides } from './sim/loadMoonEphemerides';
import { moonEphemerisCoverageAt } from './sim/moonEphemeris';
import { sampleOrbitLoop } from './sim/orbitMath';
import { SolarSystemModel } from './sim/solarSystemModel';
import { updateSceneBodiesFromModel } from './frontend/app/bodyManager';
import { createRuntimeLifetime } from './frontend/app/runtimeLifetime';

const mainPath = new URL('./main.ts', import.meta.url);
type OrbitLine = THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial>;
type Runtime = {
  createOrbitLine(body: CatalogBody): OrbitLine | null;
  writeMoonOrbitLine(line: OrbitLine, body: CatalogBody): void;
  applyModelSceneAndStateFallback(): void;
  applyMoonOrbitLineDisplay(): void;
  refreshMoonOrbitLines(): void;
};
const source = readFileSync(mainPath, 'utf8');
const sourceFile = ts.createSourceFile('main.ts', source, ts.ScriptTarget.ESNext, true, ts.ScriptKind.TS);
const declarations: ts.FunctionDeclaration[] = [];
const wanted = new Set(['ownDisposable', 'createOrbitLine', 'writeMoonOrbitLine', 'refreshMoonOrbitLines',
  'applyModelSceneAndStateFallback', 'applyMoonOrbitLineDisplay']);
function visit(node: ts.Node): void {
  if (ts.isFunctionDeclaration(node) && node.name && wanted.has(node.name.text)) declarations.push(node);
  ts.forEachChild(node, visit);
}
visit(sourceFile);
if (declarations.length !== wanted.size) throw new Error('Missing actual production orbit declarations');
declarations.sort((a, b) => a.getStart(sourceFile) - b.getStart(sourceFile));
const javascript = ts.transpileModule(declarations.map(node => source.slice(node.getStart(sourceFile), node.getEnd())).join('\n'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
}).outputText;
// Supply only constructors actually imported by main, so a missing LineLoop
// import cannot be masked by this extraction harness.
const constructors = new Set(['BufferGeometry', 'Float32BufferAttribute', 'Color', 'Vector3', 'Line', 'LineLoop', 'LineBasicMaterial']);
const threeBindings: Record<string, unknown> = {};
for (const node of sourceFile.statements) {
  if (!ts.isImportDeclaration(node) || !ts.isStringLiteral(node.moduleSpecifier) || node.moduleSpecifier.text !== 'three') continue;
  const named = node.importClause?.namedBindings;
  if (!named || !ts.isNamedImports(named)) continue;
  for (const item of named.elements) {
    if (!item.isTypeOnly && constructors.has(item.name.text)) {
      threeBindings[item.name.text] = (THREE as unknown as Record<string, unknown>)[item.propertyName?.text ?? item.name.text];
    }
  }
}

const catalog = createSolarSystemCatalog();
const earth = catalog.bodies.find(body => body.id === 'earth')!;
function bodyOf(type: 'planet' | 'dwarf' | 'moon'): CatalogBody {
  return { ...earth, id: `owned-${type}`, name: `Owned ${type}`, type,
    parentId: type === 'moon' ? 'earth' : 'sun',
    orbit: { aAu: 1.25, e: 0.2, iDeg: 17, ascendingNodeDeg: 31, argPeriapsisDeg: 43,
      meanAnomalyDeg: 11, periodDays: 321.5, epochJd: 2451545 },
  };
}
function harness(sceneCatalog = catalog) {
  const startup = createRuntimeLifetime();
  const deferred = vi.spyOn(startup, 'defer');
  const sample = vi.fn(sampleOrbitLoop);
  const solarSystemGroup = new THREE.Group();
  solarSystemGroup.position.set(3, -4, 2);
  const parentNode = new THREE.Group();
  parentNode.position.set(0.5, 0.75, -0.25);
  solarSystemGroup.add(parentNode);
  const sunNode = new THREE.Group();
  sunNode.position.set(99, 99, 99);
  solarSystemGroup.add(sunNode);
  const bodyNodes = new Map([['earth', parentNode], ['sun', sunNode]]);
  const orbitLineByBodyId = new Map<string, OrbitLine>();
  const orbitLines: OrbitLine[] = [];
  const bodyById = new Map<string, CatalogBody>();
  // At the orbits' epoch, so a moon's date-aware sampling matches the plain sampler below.
  const bindings = { ...threeBindings, startup, sampleOrbitLoop: sample, simState: { julianDate: 2451545 },
    bodyById, moonEphemerisCoverageAt, showMoons: true, dom: { toggleOrbits: { checked: true } },
    moonOrbitLines: orbitLines, moonOrbitRefreshCursor: 0, moonOrbitScratch: new Float32Array(0),
    sceneCatalog, catalog: sceneCatalog, model: new SolarSystemModel(sceneCatalog), updateSceneBodiesFromModel,
    surfaceOffsetAu: vi.fn(() => 0),
    MOON_ORBIT_REFRESHES_PER_FRAME: 6, MOON_ORBIT_MIN_REFRESH_DAYS: 30,
    solarSystemGroup, bodyNodes, orbitLineByBodyId, orbitLines };
  const runtime = Function(...Object.keys(bindings),
    `${javascript}\nreturn { createOrbitLine, writeMoonOrbitLine, refreshMoonOrbitLines,
      applyModelSceneAndStateFallback, applyMoonOrbitLineDisplay };`
  )(...Object.values(bindings)) as Runtime;
  const result = { startup, deferred, sample, solarSystemGroup, parentNode, sunNode,
    model: bindings.model, surfaceOffsetAu: bindings.surfaceOffsetAu, dom: bindings.dom,
    bodyById, simState: bindings.simState, bodyNodes, orbitLineByBodyId, orbitLines, runtime };
  active.push(result);
  return result;
}
const active: Array<{ startup: ReturnType<typeof createRuntimeLifetime> }> = [];
afterEach(() => { for (const h of active.splice(0)) h.startup.dispose(); vi.restoreAllMocks(); });

function assertClosed(line: OrbitLine, samples: number): void {
  expect(line).toBeInstanceOf(THREE.Line);
  expect((line as unknown as THREE.LineSegments).isLineSegments).not.toBe(true);
  const positions = line.geometry.getAttribute('position');
  expect(line.geometry.getIndex()).toBeNull();
  expect(line.geometry.drawRange).toEqual({ start: 0, count: Infinity });
  const loop = (line as unknown as THREE.LineLoop).isLineLoop === true && positions.count === samples;
  const repeatedFirst = positions.count === samples + 1
    && new THREE.Vector3().fromBufferAttribute(positions, samples).equals(new THREE.Vector3().fromBufferAttribute(positions, 0));
  expect(loop || repeatedFirst, 'Actual render primitive must include the last-to-first segment').toBe(true);
}

for (const type of ['planet', 'dwarf', 'moon'] as const) {
  const samples = type === 'moon' ? 256 : 512;
  it(`closes the existing ${type} visual path without requiring orbit recurrence`, () => {
    const h = harness();
    assertClosed(h.runtime.createOrbitLine(bodyOf(type))!, samples);
  });
  it(`draws the ${type} loop sampler's Float32 samples and display metadata`, () => {
    const h = harness(), body = bodyOf(type), line = h.runtime.createOrbitLine(body)!;
    const positions = line.geometry.getAttribute('position');
    expect([samples, samples + 1]).toContain(positions.count);
    // Sampler equivalence only; orbitMath.test.ts checks the loop against the analytic ellipse.
    const expected = new Float32Array(samples * 3);
    expect(sampleOrbitLoop(body.orbit!, samples, expected)).toBe(true);
    expect(Array.from(positions.array).slice(0, expected.length)).toEqual(Array.from(expected));
    expect(line.userData).toEqual({ bodyId: body.id, bodyType: type, stateAvailable: true });
    expect(line.material.opacity).toBe(0.35);
    expect(line.material.transparent).toBe(true);
    expect(line.material.color.getHex()).toBe(new THREE.Color(type === 'moon' ? '#556' : '#4477aa').getHex());
    expect(h.orbitLines).toEqual([line]);
    expect(h.orbitLineByBodyId.get(body.id)).toBe(line);
    expect(h.deferred).toHaveBeenCalledTimes(2);
    if (type !== 'moon') expect(line.parent).toBe(h.solarSystemGroup);
  });
}

it('closes the actual shipped Earth path', () => {
  const h = harness();
  assertClosed(h.runtime.createOrbitLine(earth)!, 512);
});

it.each(['before', 'after'])('restores Titan’s line when starting %s fit coverage and returning', async edge => {
  const scene = createSolarSystemCatalog({ moonEphemerides: await loadMoonEphemerides() });
  const body = scene.bodies.find(b => b.name === 'Titan')!;
  const { coverageStartJd, coverageEndJd } = body.orbit!.ephemeris!;
  const outside = edge === 'before' ? coverageStartJd - 1 : coverageEndJd + 1;
  const h = harness(scene);
  h.bodyById.set(body.id, body);
  h.bodyNodes.set(body.parentId!, h.parentNode);
  h.simState.julianDate = outside;
  h.runtime.createOrbitLine(body);
  expect(h.orbitLines.some(line => line.visible || line.userData.stateAvailable)).toBe(false);
  h.runtime.applyMoonOrbitLineDisplay();
  function frame(jd: number) {
    h.simState.julianDate = jd;
    h.model.update(jd);
    h.runtime.applyModelSceneAndStateFallback();
    h.runtime.refreshMoonOrbitLines();
  }
  frame(outside);
  expect(h.orbitLines.some(line => line.visible)).toBe(false);
  const inside = (coverageStartJd + coverageEndJd) / 2;
  frame(inside);
  const line = h.orbitLineByBodyId.get(body.id)!;
  expect(line?.visible).toBe(true);
  expect(line.parent).toBe(h.parentNode);
  const expected = new Float32Array(256 * 3);
  expect(sampleOrbitLoop(body.orbit!, 256, expected, inside - body.orbit!.epochJd)).toBe(true);
  h.surfaceOffsetAu.mockReturnValue(0.001);
  h.runtime.applyMoonOrbitLineDisplay();
  const positions = line.geometry.getAttribute('position');
  expect(new THREE.Vector3().fromBufferAttribute(positions, 0).length())
    .toBeCloseTo(new THREE.Vector3().fromArray(expected).length() + 0.001, 7);
  h.surfaceOffsetAu.mockReturnValue(0);
  h.runtime.applyMoonOrbitLineDisplay();
  expect(positions.array).toEqual(expected);
  frame(outside);
  expect(line.visible).toBe(false);
  h.dom.toggleOrbits.checked = false;
  frame(inside);
  expect(line.visible).toBe(false);
});

it('refreshes a cached moon line on crossing either fit edge in either direction', async () => {
  const moonEphemerides = await loadMoonEphemerides();
  const body = createSolarSystemCatalog({ moonEphemerides }).bodies.find(b => b.name === 'Dione')!;
  const { coverageStartJd, coverageEndJd } = body.orbit!.ephemeris!;
  const h = harness();
  h.bodyById.set(body.id, body);
  const line = h.runtime.createOrbitLine(body)!;
  h.runtime.writeMoonOrbitLine(line, body);
  const expected = new Float32Array(256 * 3);
  for (const jd of [coverageStartJd, coverageStartJd - 1, coverageStartJd,
    coverageEndJd, coverageEndJd + 1, coverageEndJd]) {
    h.simState.julianDate = jd;
    h.runtime.refreshMoonOrbitLines();
    expect(sampleOrbitLoop(body.orbit!, 256, expected, jd - body.orbit!.epochJd)).toBe(true);
    expect(line.geometry.getAttribute('position').array, `JD ${jd}`).toEqual(expected);
  }
});

it('keeps the last complete loop through a failed refresh without retrying every frame', () => {
  const body = bodyOf('moon');
  // The first loop is valid. Starting at day 30, e reaches 1 mid-loop.
  body.orbit = { ...body.orbit!, meanAnomalyDeg: 0, periodDays: 10, secularRates: { ePerCentury: 800 } };
  const h = harness();
  h.bodyById.set(body.id, body);
  const line = h.runtime.createOrbitLine(body)!;
  h.runtime.writeMoonOrbitLine(line, body);
  const original = line.geometry.getAttribute('position').array.slice();
  h.simState.julianDate += 30;
  h.runtime.refreshMoonOrbitLines();
  h.runtime.refreshMoonOrbitLines();
  expect(h.sample).toHaveBeenCalledTimes(2);
  expect(h.sample).toHaveLastReturnedWith(false);
  // Scale changes redraw from trueLoop. Partial writes must not leak through.
  h.runtime.writeMoonOrbitLine(line, body);
  expect(line.geometry.getAttribute('position').array).toEqual(original);
});

it('keeps moon samples parent-relative beneath an offset parent and solar group', () => {
  const h = harness(), line = h.runtime.createOrbitLine(bodyOf('moon'))!;
  expect(line.parent).toBe(h.parentNode);
  expect(line.position.toArray()).toEqual([0, 0, 0]);
  h.solarSystemGroup.updateMatrixWorld(true);
  const local = new THREE.Vector3().fromBufferAttribute(line.geometry.getAttribute('position'), 0);
  const expected = local.clone().add(h.parentNode.position).add(h.solarSystemGroup.position);
  expect(line.localToWorld(local.clone()).toArray()).toEqual(expected.toArray());
});

it('preserves the existing root attachment fallback when a moon parent node is absent', () => {
  const h = harness();
  h.bodyNodes.delete('earth');
  expect(h.runtime.createOrbitLine(bodyOf('moon'))!.parent).toBe(h.solarSystemGroup);
});

for (const reason of ['absent-orbit', 'star', 'required-ephemeris-missing', 'required-moon-fit-missing'] as const) {
  it(`does not publish or acquire line resources for ${reason}`, () => {
    const h = harness(), body = bodyOf(reason === 'required-moon-fit-missing' ? 'moon' : 'planet');
    if (reason === 'absent-orbit') body.orbit = null;
    if (reason === 'star') body.type = 'star';
    if (reason.startsWith('required-')) body.orbit = { ...body.orbit!, ephemerisRequired: true };
    expect(h.runtime.createOrbitLine(body)).toBeNull();
    expect(h.orbitLines).toEqual([]);
    expect(h.orbitLineByBodyId.size).toBe(0);
    expect(h.deferred).not.toHaveBeenCalled();
    expect(h.sample).toHaveBeenCalledTimes(reason.startsWith('required-') ? 1 : 0);
  });
}

it('keeps partial sampling failure atomic before geometry/material acquisition', () => {
  const h = harness(), body = bodyOf('planet');
  // The perihelion sample at t = 0 succeeds; e passes 1 at 40% of the revolution.
  body.orbit = { ...body.orbit!, meanAnomalyDeg: 0, periodDays: 36525, secularRates: { ePerCentury: 2 } };
  expect(h.runtime.createOrbitLine(body)).toBeNull();
  expect(h.sample).toHaveReturnedWith(false);
  expect(h.orbitLines).toEqual([]);
  expect(h.orbitLineByBodyId.size).toBe(0);
  expect(h.deferred).not.toHaveBeenCalled();
});

it('retains once-only startup ownership of returned geometry and material', () => {
  const h = harness(), line = h.runtime.createOrbitLine(bodyOf('planet'))!;
  let geometryDisposals = 0, materialDisposals = 0;
  line.geometry.addEventListener('dispose', () => { geometryDisposals++; });
  line.material.addEventListener('dispose', () => { materialDisposals++; });
  h.startup.dispose(); h.startup.dispose();
  expect(h.startup.signal.aborted).toBe(true);
  expect([geometryDisposals, materialDisposals]).toEqual([1, 1]);
});

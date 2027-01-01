/// <reference types="node" />

// Scene rules that live only in src/main.ts and that no other test could fail:
//   1. moons and their orbit lines share a planet-relative scale and retain the true bearing,
//   2. a delayed worker snapshot is dropped in either time direction,
//   3. a double-click never picks a body whose scene node is hidden.
// Each test runs the production declaration sliced out of main.ts (the pattern of main.bodyInfo.test.ts).

import { readFileSync } from 'node:fs';
import {
  BufferAttribute, BufferGeometry, Line, Mesh, MeshBasicMaterial, Object3D, PerspectiveCamera,
  Raycaster, SphereGeometry, Vector2, Vector3,
} from 'three';
import * as ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { J2000_JD } from './constants';
import { moonRadiusAu, moonRangeAu } from './frontend/features/planetary/moonScale';
import { currentEarthWorkerState } from './frontend/app/currentEarthWorkerState';
import { createSolarSystemCatalog } from './sim/catalog';
import { SolarSystemModel } from './sim/solarSystemModel';
import {
  buildCatalogIndexContract, buildModelWorkerCatalog, isValidModelWorkerAvailabilityArray,
  MODEL_WORKER_RECORD_SIZE,
} from './workers/modelWorkerContract';

const mainSource = readFileSync(new URL('./main.ts', import.meta.url), 'utf8');
const mainFile = ts.createSourceFile('main.ts', mainSource, ts.ScriptTarget.ESNext, true, ts.ScriptKind.TS);

/** Source text of the named function declarations of main.ts (the app body is one async function), in file order. */
function functionSource(names: string[]): string {
  const found: ts.FunctionDeclaration[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isFunctionDeclaration(node) && node.name && names.includes(node.name.text)) found.push(node);
    ts.forEachChild(node, visit);
  };
  visit(mainFile);
  if (found.length !== names.length) throw new Error(`main.ts is missing one of: ${names.join(', ')}`);
  return found.map((node) => mainSource.slice(node.getStart(mainFile), node.getEnd())).join('\n');
}

/** Source text of the single `<target>.addEventListener('<type>', ...)` statement in main.ts. */
function listenerSource(target: string, type: string): string {
  const found: ts.Node[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isExpressionStatement(node) && ts.isCallExpression(node.expression)) {
      const [first] = node.expression.arguments;
      if (node.expression.expression.getText(mainFile) === `${target}.addEventListener`
        && first && ts.isStringLiteral(first) && first.text === type) found.push(node);
    }
    ts.forEachChild(node, visit);
  };
  visit(mainFile);
  if (found.length !== 1) throw new Error(`expected one ${target} '${type}' listener, found ${found.length}`);
  return mainSource.slice(found[0].getStart(mainFile), found[0].getEnd());
}

function instantiate<T>(source: string, tail: string, bindings: Record<string, unknown>): T {
  const javascript = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  }).outputText;
  const names = Object.keys(bindings);
  return Function(...names, `${javascript}\n${tail}`)(...names.map((name) => bindings[name])) as T;
}

it('keeps the full moon orbit overlay for map view and respects unavailable states and the orbit switch', () => {
  const minor = new Line(), missing = new Line(), major = new Line();
  missing.userData.stateAvailable = false;
  const flight = { following: true, piloting: false };
  const dom = { toggleOrbits: { checked: true }, toggleAsteroids: { checked: true }, toggleKuiper: { checked: true } };
  const asteroidDensityBand = { group: new Object3D() };
  const kuiperDensityBand = { group: new Object3D() };
  const refresh = instantiate<() => void>(
    functionSource(['updateDensityBands', 'refreshMoonOrbitLines']), 'return refreshMoonOrbitLines;',
    { asteroidDensityBand, kuiperDensityBand, simState: { useRealisticScale: true },
      orbitLines: [major, minor, missing], minorMoonOrbits: [minor, missing], moonOrbitLines: [major, minor, missing],
      flight, dom, showMoons: true, MOON_ORBIT_REFRESHES_PER_FRAME: 0 },
  );
  refresh();
  expect([major.visible, minor.visible, missing.visible]).toEqual([true, false, false]);
  flight.following = false;
  refresh();
  expect([minor.visible, missing.visible]).toEqual([true, false]);
  dom.toggleOrbits.checked = false;
  refresh();
  expect(minor.visible).toBe(false);
  dom.toggleOrbits.checked = true;
  flight.piloting = true;
  refresh();
  expect([major.visible, minor.visible, missing.visible]).toEqual([false, false, false]);
  expect([asteroidDensityBand.group.visible, kuiperDensityBand.group.visible]).toEqual([false, false]);
  flight.piloting = false;
  dom.toggleAsteroids.checked = false;
  refresh();
  expect([asteroidDensityBand.group.visible, kuiperDensityBand.group.visible]).toEqual([false, true]);
});

describe('planet-relative moon scale in the legacy renderer', () => {
  const catalog = createSolarSystemCatalog();
  const bodyById = new Map(catalog.bodies.map((body) => [body.id, body]));
  const moonBodies = catalog.bodies.filter((body) => body.type === 'moon');
  const model = new SolarSystemModel(catalog);
  model.update(J2000_JD);

  function harness(useRealisticScale: boolean) {
    const bodyNodes = new Map(moonBodies.map((moon) => [moon.id, new Object3D()]));
    const trueRelative = new Map<string, Vector3>();
    for (const moon of moonBodies) {
      const state = model.getState(moon.id);
      if (!state?.available) continue;
      trueRelative.set(moon.id, state.relativePosition.clone());
      bodyNodes.get(moon.id)!.position.copy(state.relativePosition);
    }
    const runtime = instantiate<{
      applyMoonAltitudeDisplay: () => void;
      writeMoonOrbitLine: (line: Line, body: unknown) => void;
    }>(
      functionSource(['bodyBaseRadiusAu', 'surfaceOffsetAu', 'applyMoonAltitudeDisplay', 'writeMoonOrbitLine']),
      'return { applyMoonAltitudeDisplay, writeMoonOrbitLine };',
      { bodyById, moonBodies, bodyNodes, simState: { useRealisticScale }, moonRadiusAu, moonRangeAu },
    );
    return { bodyNodes, trueRelative, runtime };
  }

  /** Enlarged planets: the drawn radius exceeds the true one. */
  const enlargedMoons = moonBodies.filter((moon) => {
    const parent = bodyById.get(moon.parentId ?? '');
    return parent && parent.displayRadiusAu > (parent.realRadiusAu ?? Infinity);
  });

  it('has moons of enlarged planets to check', () => {
    expect(enlargedMoons.some((moon) => moon.parentId === 'earth')).toBe(true);
    expect(enlargedMoons.some((moon) => moon.parentId === 'jupiter')).toBe(true);
  });

  it('applies the planet-relative range on the true bearing and preserves Earth’s lunar altitude', () => {
    const { bodyNodes, trueRelative, runtime } = harness(false);
    runtime.applyMoonAltitudeDisplay();
    let checked = 0;
    for (const moon of enlargedMoons) {
      const truth = trueRelative.get(moon.id);
      if (!truth) continue;
      const parent = bodyById.get(moon.parentId!)!;
      const drawn = bodyNodes.get(moon.id)!.position;
      const expected = parent.id === 'earth'
        ? truth.length() + parent.displayRadiusAu - parent.realRadiusAu!
        : moonRangeAu(truth.length(), parent, parent.displayRadiusAu);
      expect(drawn.length(), moon.id).toBeCloseTo(expected, 9);
      expect(drawn.clone().normalize().distanceTo(truth.clone().normalize()), moon.id).toBeLessThan(1e-9);
      checked += 1;
    }
    expect(checked).toBeGreaterThan(100);
  });

  it.each(['moon-earth-moon', 'moon-jupiter-io', 'moon-pluto-charon'])(
    'keeps the orbit line on %s after multiple scale updates', (id) => {
      const { runtime, trueRelative, bodyNodes } = harness(false);
      const moon = bodyById.get(id)!;
      const point = trueRelative.get(id)!;
      const points = [point, point.clone().negate()];
      const line = new Line(new BufferGeometry().setAttribute(
        'position', new BufferAttribute(Float32Array.from(points.flatMap((p) => p.toArray())), 3),
      ));
      runtime.applyMoonAltitudeDisplay();
      runtime.writeMoonOrbitLine(line, moon);
      runtime.writeMoonOrbitLine(line, moon);
      const drawn = line.geometry.getAttribute('position');
      const position = bodyNodes.get(id)!.position;
      expect(new Vector3().fromBufferAttribute(drawn, 0).distanceTo(position)).toBeLessThan(1e-7);
      expect(new Vector3().fromBufferAttribute(drawn, 1).add(position).length()).toBeLessThan(1e-7);
    },
  );

  it('leaves moons where they truly are at realistic scale', () => {
    const { bodyNodes, trueRelative, runtime } = harness(true);
    runtime.applyMoonAltitudeDisplay();
    for (const [id, truth] of trueRelative) {
      expect(bodyNodes.get(id)!.position.distanceTo(truth), id).toBe(0);
    }
  });
});

describe('a delayed worker snapshot is dropped whichever way time runs (applyLatestWorkerSnapshot)', () => {
  const FRAME_SECONDS = 1 / 60;

  function harness(timeScaleDaysPerSec: number, tickOffsetFrames: number) {
    const catalog = createSolarSystemCatalog();
    const workerCatalog = buildModelWorkerCatalog(catalog.bodies, { includeMoons: false });
    const index = buildCatalogIndexContract(workerCatalog);
    const count = index.idByIndex.length;
    const bodies = new Float64Array(count * MODEL_WORKER_RECORD_SIZE);
    for (let i = 0; i < count; i++) bodies[i * MODEL_WORKER_RECORD_SIZE] = 1 + i; // distinct x per body
    const simState = { julianDate: J2000_JD, timeScaleDaysPerSec };
    const tickJd = J2000_JD + tickOffsetFrames * FRAME_SECONDS * timeScaleDaysPerSec;
    const message = { sequence: 7, tickJd, bodies, availability: new Uint8Array(count).fill(1) };
    const bodyNodes = new Map(catalog.bodies.map((body) => [body.id, new Object3D()]));
    const model = new SolarSystemModel({ bodies: workerCatalog.bodies.map((body) => catalog.bodies[body.sourceIndex]) });
    const runtime = instantiate<{ apply: () => boolean; applied: () => number }>(
      `let lastModelWorkerAppliedSequence = -1;\n${functionSource(['applyLatestWorkerSnapshot'])}`,
      'return { apply: applyLatestWorkerSnapshot, applied: () => lastModelWorkerAppliedSequence };',
      {
        modelWorkerController: { ready: true, latestState: message },
        currentEarthWorkerState, modelWorkerIndexContract: index,
        earthMoon: catalog.bodies.find((body) => body.parentId === 'earth'),
        simState, MODEL_WORKER_RECORD_SIZE, isValidModelWorkerAvailabilityArray,
        modelWorkerBodyCount: count,
        modelWorkerPositionsDirty: new Uint8Array(count),
        modelWorkerWorldX: new Float64Array(count), modelWorkerWorldY: new Float64Array(count),
        modelWorkerWorldZ: new Float64Array(count), modelWorkerWorldVx: new Float64Array(count),
        modelWorkerWorldVy: new Float64Array(count), modelWorkerWorldVz: new Float64Array(count),
        modelWorkerSourceIndexByIndex: index.sourceIndexByIndex,
        modelWorkerParentIndexByIndex: index.parentIndexByIndex,
        catalog, model, bodyNodes, orbitLineByBodyId: new Map(),
        dom: { toggleOrbits: { checked: false } }, showMoons: true,
      },
    );
    return { runtime, bodyNodes, index, model };
  }

  // The contract in main.ts: "at most three animation frames of simulation-time skew are accepted".
  // A snapshot one frame stale is current enough; one ten frames stale must not move the scene.
  for (const [direction, rate] of [['forward', 120], ['reverse', -120]] as const) {
    it(`applies a snapshot one frame behind the clock, running ${direction}`, () => {
      const { runtime, bodyNodes, index, model } = harness(rate, -1);
      expect(runtime.apply()).toBe(true);
      expect(runtime.applied()).toBe(7);
      expect(bodyNodes.get('earth')!.position).toEqual(model.sampleBodyStateAt('earth', J2000_JD)!.position);
      expect(bodyNodes.get('jupiter')!.position.x).toBe(1 + index.idToIndex.get('jupiter')!);
    });

    it(`drops a snapshot ten frames behind the clock, running ${direction}`, () => {
      const { runtime, bodyNodes } = harness(rate, -10);
      expect(runtime.apply()).toBe(false);
      expect(runtime.applied()).toBe(7); // consumed, so it is not retried
      expect(bodyNodes.get('earth')!.position.lengthSq()).toBe(0);
    });
  }
});

describe('double-click picking ignores bodies whose scene node is hidden (the Moons switch off)', () => {
  function harness(moonNodeVisible: boolean, piloting = false) {
    const camera = new PerspectiveCamera(50, 800 / 600, 0.1, 100);
    camera.position.set(0, 0, 10);
    camera.updateMatrixWorld(true);
    const planet = new Mesh(new SphereGeometry(1, 24, 16), new MeshBasicMaterial());
    planet.userData.bodyId = 'jupiter';
    const moon = new Mesh(new SphereGeometry(0.2, 24, 16), new MeshBasicMaterial());
    moon.userData.bodyId = 'io';
    moon.position.set(0, 0, 5); // between the camera and the planet, on the view axis
    planet.updateMatrixWorld(true);
    moon.updateMatrixWorld(true);

    const listeners: Record<string, (event: unknown) => void> = {};
    const picked = { preferred: [] as string[], followed: [] as string[] };
    const simState: { followBodyId?: string } = {};
    instantiate<void>(
      `${functionSource(['selectBody'])}\n${listenerSource('dom.canvas', 'dblclick')}`, '',
      {
        dom: {
          canvas: {
            getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
            addEventListener: (type: string, listener: (event: unknown) => void) => { listeners[type] = listener; },
          },
          bodyList: { options: [], value: '' },
        },
        Raycaster, Vector2, camera, simState, earthView: undefined, flight: { piloting }, startup: { signal: undefined },
        bodyMeshes: new Map([['jupiter', planet], ['io', moon]]),
        bodyNodes: new Map([['jupiter', { visible: true }], ['io', { visible: moonNodeVisible }]]),
        explorer: { setPreferredBody: (id: string) => picked.preferred.push(id) },
        focusBody: () => undefined, updateBodyInfoPanel: () => undefined,
        updateCameraMode: (_mode: string, id: string) => picked.followed.push(id),
      },
    );
    return { picked, simState, doubleClickCentre: () => listeners.dblclick({ clientX: 400, clientY: 300 }) };
  }

  it('keeps the pilot camera when double-clicking a visible body', () => {
    const { picked, doubleClickCentre } = harness(true, true);
    doubleClickCentre();
    expect(picked.preferred).toEqual([]);
    expect(picked.followed).toEqual([]);
  });

  it('picks the nearest body under the cursor when its node is shown', () => {
    const { picked, simState, doubleClickCentre } = harness(true);
    doubleClickCentre();
    expect(picked.preferred).toEqual(['io']);
    expect(simState.followBodyId).toBe('io');
  });

  it('skips a hidden moon and picks the planet behind it instead', () => {
    const { picked, simState, doubleClickCentre } = harness(false);
    doubleClickCentre();
    expect(picked.preferred).toEqual(['jupiter']);
    expect(picked.followed).toEqual(['jupiter']);
    expect(simState.followBodyId).toBe('jupiter');
  });
});

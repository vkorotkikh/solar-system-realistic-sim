import { frameStages, instantiate, mainSource } from './main.testSupport';
import { Vector3 } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AU_KM, J2000_JD } from './constants';
import { createSolarSystemCatalog } from './sim/catalog';
import { SolarSystemModel } from './sim/solarSystemModel';

type FrameContext = { timestamp: number; deltaSeconds: number };
type MainBodyInfoRuntime = {
  updateBodyInfoPanel: (bodyId: string) => void;
  frameStages: Array<{ name: string; run: (frame: FrameContext) => void }>;
};

function productionBodyInfoRuntime(bindings: Record<string, unknown>): MainBodyInfoRuntime {
  const source = mainSource(
    'BODY_INFO_DISTANCE_REFRESH_INTERVAL_MS', 'lastBodyInfoDistanceRefreshTimestamp',
    'updateBodyInfoDistance', 'refreshBodyInfoDistance', 'updateBodyInfoPanel',
  );
  return instantiate<MainBodyInfoRuntime>(
    `${source}\nconst stages = ${frameStages().getText()};`,
    'return { updateBodyInfoPanel, frameStages: stages };', bindings,
  );
}

class CountingText {
  private value = '';

  writes = 0;

  get textContent(): string {
    return this.value;
  }

  set textContent(value: string | null) {
    this.value = value ?? '';
    this.writes += 1;
  }

  resetWrites(): void {
    this.writes = 0;
  }
}

function makeHarness() {
  const catalog = createSolarSystemCatalog();
  const bodyById = new Map(catalog.bodies.map(body => [body.id, body]));
  const model = new SolarSystemModel(catalog);
  model.update(J2000_JD);
  const mercuryState = model.getState('mercury')!;
  mercuryState.available = true;
  mercuryState.worldPosition.set(1, 0, 0);
  const getState = vi.spyOn(model, 'getState');
  const distance = new CountingText();
  const dom = {
    bodyInfo: { dataset: {} as Record<string, string>, hidden: false },
    bodyInfoName: new CountingText(),
    bodyInfoType: new CountingText(),
    bodyInfoRadius: new CountingText(),
    bodyInfoDistance: distance,
    bodyInfoPeriod: new CountingText(),
    statusZoom: null,
  };
  const simState = {
    julianDate: J2000_JD,
    paused: true,
    timeScaleDaysPerSec: -4,
    focusedBodyId: 'sun',
    followBodyId: 'earth',
  };
  let queuedModelMutation: (() => void) | null = null;
  const camera = { position: new Vector3(0, -10, 6) };
  const controls = { target: new Vector3(), update: () => undefined };
  const runtime = productionBodyInfoRuntime({
    bodyById,
    model,
    dom,
    timeController: { advanceLocalTime: () => undefined, updateHud: () => undefined },
    updateModelState: () => {
      const mutation = queuedModelMutation;
      queuedModelMutation = null;
      mutation?.();
    },
    updateBodyRotations: () => undefined,
    simState,
    syncAsteroidBeltInputs: () => undefined,
    kuiperBeltUpdater: { update: () => undefined },
    sunCtrl: {
      update: () => undefined,
      getWarpState: () => null,
      maybeRefreshPhysics: () => undefined,
    },
    applyMetricDisplayOffsets: () => undefined,
    applyMoonAltitudeDisplay: () => undefined,
    faceMoonTowardEarth: () => undefined,
    updateEarthSatellites: () => undefined,
    refreshMoonOrbitLines: () => undefined,
    updateObservedField: () => undefined,
    bodyNodes: new Map(),
    updateFollowTarget: () => undefined,
    flight: { advance: () => undefined, renderInterior: () => false },
    shipyard: undefined, terrainSession: undefined, earthNavigation: undefined,
    earthApproach: undefined, earthDepth: undefined,
    viewportCamera: { applyPendingActions: () => undefined },
    bodyMeshes: new Map(),
    Vector3,
    backgroundStars: { position: new Vector3() },
    updateLabels: () => undefined,
    camera,
    controls,
    updateCameraClipPlanes: () => undefined, updateEarthSurface: () => undefined, applyEarthDepth: () => undefined,
    renderer: { render: () => undefined },
    scene: {},
    AU_KM,
    updateZoomStatus: () => undefined,
    refreshMoonStatus: () => undefined,
  });

  return {
    distance,
    dom,
    getState,
    mercuryState,
    runtime,
    simState,
    queueModelMutation(mutation: () => void) {
      queuedModelMutation = mutation;
    },
    runFrame(timestamp: number) {
      for (const stage of runtime.frameStages) {
        stage.run({ timestamp, deltaSeconds: 0 });
      }
    },
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('production body-info distance refresh (B022)', () => {
  it('keeps the inspected identity and refreshes at exact wall-clock cadence without duplicate writes', () => {
    const harness = makeHarness();

    harness.runtime.updateBodyInfoPanel('mercury');
    expect(harness.dom.bodyInfo.dataset.bodyId).toBe('mercury');
    expect(harness.distance.textContent).toBe('1.0000 AU');
    expect(harness.simState).toMatchObject({ focusedBodyId: 'sun', followBodyId: 'earth' });

    harness.getState.mockClear();
    harness.distance.resetWrites();
    harness.runFrame(0);
    expect(harness.getState).toHaveBeenCalledTimes(1);
    expect(harness.getState).toHaveBeenLastCalledWith('mercury');
    expect(harness.distance.writes).toBe(0);

    harness.runFrame(249);
    expect(harness.getState).toHaveBeenCalledTimes(1);
    harness.runFrame(250);
    expect(harness.getState).toHaveBeenCalledTimes(2);
    expect(harness.distance.writes).toBe(0);

    const stageNames = harness.runtime.frameStages.map(stage => stage.name);
    expect(stageNames).toContain('body-info');
    expect(stageNames.indexOf('body-info')).toBeGreaterThan(stageNames.indexOf('model'));
  });

  it('observes an earlier same-frame model update while paused, reversed, and reduced-motion', () => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })));
    const harness = makeHarness();
    harness.runtime.updateBodyInfoPanel('mercury');
    harness.distance.resetWrites();
    harness.queueModelMutation(() => {
      harness.mercuryState.worldPosition.set(3, 4, 0);
    });

    harness.runFrame(0);

    expect(harness.distance.textContent).toBe('5.0000 AU');
    expect(harness.distance.writes).toBe(1);
    expect(harness.dom.bodyInfo.dataset.bodyId).toBe('mercury');
    expect(harness.simState).toMatchObject({
      paused: true,
      timeScaleDaysPerSec: -4,
      focusedBodyId: 'sun',
      followBodyId: 'earth',
    });
  });

  it('reports unavailable state, recovers, and skips hidden or unidentified panels', () => {
    const harness = makeHarness();
    harness.runtime.updateBodyInfoPanel('mercury');
    harness.distance.resetWrites();
    harness.getState.mockClear();

    harness.mercuryState.available = false;
    harness.runFrame(0);
    expect(harness.distance.textContent).toBe('State unavailable');
    expect(harness.distance.writes).toBe(1);

    harness.mercuryState.available = true;
    harness.mercuryState.worldPosition.set(6, 0, 0);
    harness.runFrame(250);
    expect(harness.distance.textContent).toBe('6.0000 AU');
    expect(harness.distance.writes).toBe(2);

    harness.runFrame(500);
    expect(harness.distance.writes).toBe(2);

    harness.getState.mockClear();
    harness.mercuryState.worldPosition.set(7, 0, 0);
    harness.dom.bodyInfo.hidden = true;
    harness.runFrame(750);
    expect(harness.getState).not.toHaveBeenCalled();
    expect(harness.distance.writes).toBe(2);

    harness.dom.bodyInfo.hidden = false;
    delete harness.dom.bodyInfo.dataset.bodyId;
    harness.runFrame(1_000);
    expect(harness.getState).not.toHaveBeenCalled();
    expect(harness.distance.writes).toBe(2);

    harness.dom.bodyInfo.dataset.bodyId = 'mercury';
    harness.runFrame(1_000);
    expect(harness.getState).toHaveBeenCalledOnce();
    expect(harness.distance.textContent).toBe('7.0000 AU');
    expect(harness.distance.writes).toBe(3);
  });
});

import './style.css';
import { createFlightController } from './frontend/features/flight/flightController';
import { createSolarRadiationController } from './frontend/features/solar/solarRadiationController';
import { createPanelController } from './frontend/app/panelController';
import { createExplorerController } from './frontend/app/explorerController';
import { createPlannerController } from './frontend/app/plannerController';
import { clearRouteVisualization, plotRoute } from './frontend/app/routeRenderer';
import { buildTransferCurvePoints, createTrajectoryClient, describeRoute } from './frontend/features/trajectory';
import type { AgentLayer } from './frontend/features/planner/agentActions';
import { createAgentClient, createAgentConversation } from './frontend/features/planner/agentClient';
import { createPromptBox } from './frontend/features/planner/promptBox';
import { routeFor } from './frontend/features/planner/tripPresentation';
import { createBodyPickerPresentation } from './frontend/app/bodyPickerPresentation';
import { createViewportCameraController } from './frontend/app/viewportCameraController';
import * as agnEngine from './frontend/features/superluminal-modeling/agnShockwaveEngine';
import { createExperimentController, engineSelectionResolver } from './frontend/app/experimentController';
import { createRendererRecoverySurface } from './frontend/app/rendererRecovery';
import { createRuntimeLifetime } from './frontend/app/runtimeLifetime';
import { currentEarthWorkerState } from './frontend/app/currentEarthWorkerState';
import { createModelWorkerController } from './frontend/app/modelWorkerController';
import {
  createBackgroundStars, declutterLabels, labelScreenRect, updateBodyLabel, type ProjectedLabel,
} from './frontend/app/sceneAnnotations';
import { createFrameLifecycle } from './frontend/app/frameLifecycle';
import { applyViewportSizeOverride } from './frontend/app/sceneSetup';
import { bindGraphicsResolution, savedRenderScale } from './frontend/app/graphicsResolution';
import { renderPixelRatio } from './frontend/app/runtimeConfig';
import {
  BufferGeometry,
  CanvasTexture,
  Color,
  Float32BufferAttribute,
  Group,
  Line,
  LineBasicMaterial,
  LineLoop,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Raycaster,
  RepeatWrapping,
  SphereGeometry,
  Quaternion,
  type ShaderMaterial,
  Sprite,
  SpriteMaterial,
  Vector2,
  Vector3
} from 'three';
import {
  AU_KM,
  AU_M,
  DEFAULT_TIME_SCALE_DAYS_PER_SEC,
  DAY_SECONDS,
  J2000_JD,
  MIN_TIME_SCALE_DAYS_PER_SEC,
  MAX_TIME_SCALE_DAYS_PER_SEC,
  G_SI,
  currentJulianDate,
  formatJulianAsDate,
  parseDateInputToJulian
} from './constants';
import { createSolarSystemCatalog } from './sim/catalog';
import { sampleOrbitLoop } from './sim/orbitMath';
import { SolarSystemModel } from './sim/solarSystemModel';
import { applyMetricDisplayOffsets } from './frontend/features/superluminal-modeling/metricDisplay';
import { resolveAgnSelection, type AgnEventOptions } from './frontend/features/superluminal-modeling/agnShockwaveEngine';
import { createOuterWorlds } from './frontend/features/planetary/outerWorlds';
import { moonRangeAu, moonRadiusAu } from './frontend/features/planetary/moonScale';
import { generatePlanetTexture } from './textures';
import { updateSceneBodiesFromModel } from './frontend/app/bodyManager';
import { createBodyIdResolver, createSimulationState } from './frontend/app/stateStore';
import { MoonTexturePipeline } from './frontend/features/planetary/moonTexturePipeline';
import { moonPositionStatusText } from './frontend/features/planetary/moonPositionStatus';
import { OrbitalSatelliteSystem } from './frontend/features/planetary/satelliteSystem';
import { browserOrbitDataStore } from './frontend/features/planetary/orbitDataCache';
import { createSatelliteController } from './frontend/features/satellites/satelliteController';
import { createPlanetSurfaceMaps } from './frontend/features/planetary/planetSurfaceMaps';
import { createEarthView } from './frontend/features/earth/earthView';
import { createEarthLighting } from './frontend/features/earth/earthLighting';
import { createEarthNavigation } from './frontend/features/earth/earthNavigation';
import { createEarthPicker } from './frontend/features/earth/earthPick';
import { createEarthApproach } from './frontend/features/earth/earthApproach';
import { createEarthDepth } from './frontend/features/earth/earthDepth';
import { EARTH_RADIUS_KM, earthLocalKm, earthWorldAu, earthScaleAtKm, earthOccludes } from './frontend/features/earth/earthScale';
import { startFineTerrain } from './frontend/features/earth/fineTerrain';
import { startEarthTerrain } from './frontend/features/earth/terrainSession';
import { earthProfile } from './frontend/features/earth/profile';
import { PlanetQuadtree as EarthQuadtree } from './frontend/features/earth/quadtreeLOD';
import { cloudOpacity } from './frontend/features/earth/cloudShell';
import { colourSwitchKm, rimGlowShare } from './frontend/features/earth/planetShaders';
import { geodetic } from './frontend/features/earth/terrain/shape';
import { PlanetQuadtree } from './frontend/features/planetary/quadtreeLOD';
import { applyBodySpin } from './frontend/features/planetary/bodySpin';
import { outerViewDirection, planetViewDistances } from './frontend/features/planetary/planetView';
import {
  buildCatalogIndexContract,
  buildModelWorkerCatalog,
  type CatalogIndexContract,
  isValidModelWorkerAvailabilityArray,
  MODEL_WORKER_RECORD_SIZE,
  type ModelWorkerCatalog
} from './workers/modelWorkerContract';
import {
  createRuntimeUiConfig,
  createSceneSetup,
  addDefaultLighting
} from './frontend/app/sceneSetup';
import { createTextureManager } from './frontend/app/textureManager';
import { warmupRenderer } from './frontend/app/rendererWarmup';
import { createTimeController } from './frontend/app/timeController';
import { createSolarCamera } from './frontend/app/solarCamera';
import { createWorkspace } from './frontend/app/workspace';
import { createShipyard } from './frontend/features/starship/shipyard';
import { workspaceUrl } from './frontend/app/workspaceNavigation';
import { createSunController } from './sunController';
import { generateKuiperBelt } from './sim/kuiperBelt';
import { createKuiperBeltUpdater } from './frontend/features/asteroids/kuiperBeltUpdater';
import type { CatalogBody } from './sim/catalog';
import {
  loadPhase1AsteroidCatalog,
  PHASE1_CATALOG_URL,
  PHASE1_CATALOG_META_URL,
  PHASE1_LOAD_LATENCY_BUDGET_MS,
  PHASE1_PAGE_LOAD_TIMEOUT_MS
} from './sim/phase1AsteroidCatalog';
import { createKuiperBeltRenderer } from './frontend/features/asteroids/beltRenderer';
import { KUIPER_BAND_STYLE, beltSurfaceDensity, createBeltDensityBand } from './frontend/features/asteroids/beltDensityBand';
import { createStartupAsteroidBelt } from './frontend/features/asteroids/startupBelt';
import {
  failedAsteroidCatalogStatus,
  lateAsteroidCatalogStatus,
  rejectedAsteroidCatalogStatus,
  renderAsteroidCatalogSourceStatus,
  verifiedAsteroidCatalogStatus,
} from './frontend/features/asteroids/catalogSourceStatus';
import { SolarDataAnnouncer, renderSolarDataStatus, type SolarDataSourceStatus } from './frontend/features/solar/solarDataStatus';
import { createObservedFieldLayer } from './frontend/features/solar/observedFieldLayer';
import { createObservedPfssClient } from './frontend/features/solar/observedPfssClient';
import {
  createObservedLabelRenderer,
  deriveObservedLabel,
  withObservedChipPhrase
} from './frontend/features/solar/observedPfssStatus';

// ── DOM ──────────────────────────────────────────────────────────────────────

function elementById<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing required UI element: #${id}`);
  return element as T;
}

const dom = {
  app: elementById<HTMLElement>('app'),
  emptyState: elementById<HTMLElement>('body-empty-state'),
  cameraTools: elementById<HTMLDetailsElement>('camera-tools'),
  rendererUnavailable: elementById<HTMLElement>('renderer-unavailable'),
  rendererRetry: elementById<HTMLButtonElement>('renderer-retry'),
  controlPanel: elementById<HTMLElement>('control-panel'),
  panelToggle: elementById<HTMLButtonElement>('panel-toggle'),
  panelClose: elementById<HTMLButtonElement>('panel-close'),
  panelBackdrop: elementById<HTMLElement>('panel-backdrop'),
  canvas: elementById<HTMLCanvasElement>('space-canvas'),
  resolution: elementById<HTMLSelectElement>('graphics-resolution'),
  resolutionSize: elementById<HTMLElement>('resolution-size'),
  togglePlay: elementById<HTMLButtonElement>('toggle-play'),
  nowTime: elementById<HTMLButtonElement>('now-time'),
  timeScale: elementById<HTMLInputElement>('time-scale'),
  timeScaleValue: elementById<HTMLOutputElement>('time-scale-value'),
  timeScaleUnit: elementById<HTMLInputElement>('time-scale-hours'),
  timeScaleContext: elementById<HTMLElement>('time-scale-context'),
  timeDate: elementById<HTMLTimeElement>('time-date'),
  sessionLabel: elementById<HTMLElement>('session-label'),
  toggleOrbits: elementById<HTMLInputElement>('toggle-orbits'),
  toggleMagneticField: elementById<HTMLInputElement>('toggle-magnetic-field'),
  toggleSolarWind: elementById<HTMLInputElement>('toggle-solar-wind'),
  solarWindCount: elementById<HTMLElement>('solar-wind-count'),
  toggleLabels: elementById<HTMLInputElement>('toggle-labels'),
  toggleMoons: elementById<HTMLInputElement>('toggle-moons'),
  toggleMinorMoonOrbits: elementById<HTMLInputElement>('toggle-minor-moon-orbits'),
  toggleAsteroids: elementById<HTMLInputElement>('toggle-asteroids'),
  toggleKuiper: elementById<HTMLInputElement>('toggle-kuiper'),
  toggleEarthSatellites: elementById<HTMLInputElement>('toggle-earth-satellites'),
  toggleRealisticScale: elementById<HTMLInputElement>('toggle-realistic-scale'),
  aiaChannel: elementById<HTMLSelectElement>('aia-channel'),
  bodySearch: elementById<HTMLInputElement>('body-search'),
  bodyMatchCount: elementById<HTMLOutputElement>('body-match-count'),
  bodyList: elementById<HTMLSelectElement>('body-list'),
  focusBody: elementById<HTMLButtonElement>('focus-body'),
  followBody: elementById<HTMLButtonElement>('follow-body'),
  clearFollow: elementById<HTMLButtonElement>('clear-follow'),
  bodyInfo: elementById<HTMLElement>('body-info'),
  bodyInfoName: elementById<HTMLElement>('body-info-name'),
  bodyInfoType: elementById<HTMLElement>('body-info-type'),
  bodyInfoRadius: elementById<HTMLElement>('body-info-radius'),
  bodyInfoDistance: elementById<HTMLElement>('body-info-distance'),
  bodyInfoPeriod: elementById<HTMLElement>('body-info-period'),
  bodyInfoSurface: elementById<HTMLElement>('body-info-surface'),
  statusFocus: elementById<HTMLElement>('status-focus'),
  statusBodies: elementById<HTMLElement>('status-bodies'),
  statusZoom: elementById<HTMLElement>('status-zoom'),
  statusRoute: elementById<HTMLElement>('status-route'),
  plannerFrom: elementById<HTMLSelectElement>('planner-from'),
  plannerTo: elementById<HTMLSelectElement>('planner-to'),
  plannerDate: elementById<HTMLInputElement>('planner-date'),
  plannerArrivalDate: elementById<HTMLInputElement>('planner-arrival-date'),
  plannerObjective: elementById<HTMLSelectElement>('planner-objective'),
  plannerAssists: elementById<HTMLSelectElement>('planner-assists'),
  plannerEphemeris: elementById<HTMLSelectElement>('planner-ephemeris'),
  plannerPrograde: elementById<HTMLInputElement>('planner-prograde'),
  plannerPayloadMass: elementById<HTMLInputElement>('planner-payload-mass'),
  plannerVehicle: elementById<HTMLSelectElement>('planner-vehicle'),
  planDirect: elementById<HTMLButtonElement>('plan-direct'),
  planOptimal: elementById<HTMLButtonElement>('plan-optimal'),
  planLambert: elementById<HTMLButtonElement>('plan-lambert'),
  planPorkchop: elementById<HTMLButtonElement>('plan-porkchop'),
  planMission: elementById<HTMLButtonElement>('plan-mission'),
  clearRoute: elementById<HTMLButtonElement>('clear-route'),
  plannerOutput: elementById<HTMLElement>('planner-output'),
  statusMoons: elementById<HTMLElement>('status-moons'),
  statusCatalog: elementById<HTMLElement>('status-catalog'),
  statusSolar: elementById<HTMLElement>('status-solar'),
  statusSolarAnnouncer: elementById<HTMLElement>('status-solar-announcer'),
  observedFieldControl: elementById<HTMLElement>('observed-field-control'),
  toggleObservedField: elementById<HTMLInputElement>('toggle-observed-field'),
  observedFieldLabel: elementById<HTMLElement>('observed-field-label'),
  observedFieldAnnouncer: elementById<HTMLElement>('observed-field-announcer'),
  statusSatellites: elementById<HTMLElement>('status-satellites'),
  zoomSensitivity: elementById<HTMLInputElement>('zoom-sensitivity'),
  zoomSensitivityValue: elementById<HTMLOutputElement>('zoom-sensitivity-value'),
  focusMoonSkim: elementById<HTMLButtonElement>('focus-moon-skim'),
  focusMoonLlo: elementById<HTMLButtonElement>('focus-moon-llo'),
  focusMoonNrho: elementById<HTMLButtonElement>('focus-moon-nrho'),
  viewportShell: elementById<HTMLElement>('viewport-shell'),
  agnSource: elementById<HTMLSelectElement>('agn-source'),
  agnPreset: elementById<HTMLSelectElement>('agn-preset'),
  agnHypothesis: elementById<HTMLSelectElement>('agn-hypothesis'),
  agnStochastic: elementById<HTMLInputElement>('agn-stochastic'),
  experimentStatus: elementById<HTMLElement>('experiment-status'),
  triggerAgnShockwave: elementById<HTMLButtonElement>('trigger-agn-shockwave')
};

renderAsteroidCatalogSourceStatus(dom.statusCatalog, {
  state: 'loading', text: 'Asteroids: catalog verification pending',
});

let refreshPanelLayout = () => {};
const panelController = createPanelController({
  app: dom.app, panel: dom.controlPanel, viewport: dom.viewportShell,
  toggle: dom.panelToggle, close: dom.panelClose, backdrop: dom.panelBackdrop,
  breakpoint: window.matchMedia('(max-width: 1100px)'), isMobileLayout: () => window.innerWidth <= 1100, onLayoutChange: () => refreshPanelLayout()
});
for (const disclosure of document.querySelectorAll<HTMLDetailsElement>('.panel-disclosure')) {
  const summary = disclosure.querySelector('summary');
  const sync = () => summary?.setAttribute('aria-expanded', String(disclosure.open));
  disclosure.addEventListener('toggle', sync); sync();
}

const startup = createRuntimeLifetime();
function stopVisualization() {
  refreshPanelLayout = () => {};
  startup.dispose();
}
const recovery = createRendererRecoverySurface({
  canvas: dom.canvas, surface: dom.rendererUnavailable, retry: dom.rendererRetry,
  onUnavailable: () => {
    stopVisualization();
    if (dom.controlPanel.contains(document.activeElement)) dom.panelClose.focus();
    for (const control of dom.controlPanel.querySelectorAll<HTMLInputElement | HTMLButtonElement | HTMLSelectElement>('.panel-scroll input, .panel-scroll button, .panel-scroll select')) control.disabled = true;
    dom.cameraTools.hidden = true;
    elementById<HTMLElement>('session-label').textContent = 'Visualization unavailable';
    dom.statusFocus.textContent = 'Simulation stopped';
    dom.statusSolar.textContent = 'Sun data unavailable while visualization is stopped';
  }
});
window.addEventListener('beforeunload', () => {
  stopVisualization();
  recovery.dispose();
  panelController.dispose();
});

async function startSimulation() {
const earthFeatures = earthProfile(window.location.search);
function ownDisposable<T extends { dispose(): void }>(value: T): T {
  startup.defer(() => value.dispose());
  return value;
}
// ── Data & State ─────────────────────────────────────────────────────────────

// Moons stay propagated while switched off, so the switch can reveal them at once.
let showMoons: boolean = true;
const { loadAllMoonEphemerides } = await import('./sim/loadMoonEphemerides');
if (startup.signal.aborted || !recovery.available) return;
const moonEphemerides = await loadAllMoonEphemerides().catch((error: unknown) => {
  console.warn('[moons] fitted ephemerides unavailable; using mean elements:', error);
  return undefined;
});
if (startup.signal.aborted || !recovery.available) return;
// Planets keep their enlarged sizes with moons on: moons move out to clear them instead.
const catalog = createSolarSystemCatalog({ moonEphemerides });
const { isEarthMoonBody } = createBodyIdResolver(catalog);
const modelWorkerCatalog: ModelWorkerCatalog = buildModelWorkerCatalog(catalog.bodies, {
  includeMoons: true
});
const propagatedBodies = modelWorkerCatalog.bodies.map((body) => catalog.bodies[body.sourceIndex]);
const model = new SolarSystemModel({ bodies: propagatedBodies });
// The scene updater consumes identity and hierarchy, not orbital parameters.
const sceneCatalog = { bodies: catalog.bodies.map(({ id, parentId, type }) => ({ id, parentId, type })) };
const modelWorkerIndexContract: CatalogIndexContract = buildCatalogIndexContract(modelWorkerCatalog);
const modelWorkerParentIndexByIndex = modelWorkerIndexContract.parentIndexByIndex;
const modelWorkerSourceIndexByIndex = modelWorkerIndexContract.sourceIndexByIndex;
const modelWorkerBodyCount = modelWorkerIndexContract.idByIndex.length;
const bodyById = new Map(catalog.bodies.map((b) => [b.id, b]));
const simState = createSimulationState({
  currentJulianDate,
  defaultTimeScaleDaysPerSec: DEFAULT_TIME_SCALE_DAYS_PER_SEC
});
const modelWorkerWorldX = new Float64Array(modelWorkerBodyCount);
const modelWorkerWorldY = new Float64Array(modelWorkerBodyCount);
const modelWorkerWorldZ = new Float64Array(modelWorkerBodyCount);
const modelWorkerWorldVx = new Float64Array(modelWorkerBodyCount);
const modelWorkerWorldVy = new Float64Array(modelWorkerBodyCount);
const modelWorkerWorldVz = new Float64Array(modelWorkerBodyCount);
const modelWorkerPositionsDirty = new Uint8Array(modelWorkerBodyCount);
const modelWorkerController = ownDisposable(createModelWorkerController({
  catalog: modelWorkerCatalog,
  createWorker: () => new Worker(new URL('./workers/modelWorker.ts', import.meta.url), { type: 'module' }),
  getJulianDate: () => simState.julianDate,
  onStatus: (status, reason) => {
    dom.canvas.dataset.orbitalWorker = status;
    if (reason) console.warn('[modelWorker] local propagation active:', reason);
  },
}));
let lastModelWorkerAppliedSequence = -1;
const ASTEROID_BELT_TARGET_COUNT = 50_000;
/** After this the page starts with the procedural belt and swaps in the catalog when it arrives. */
const ASTEROID_STARTUP_DEADLINE_MS = 10_000;
const ASTEROID_BELT_PHASE1_SOURCE_LIMIT = 100_000;

const TWO_PI = Math.PI * 2;
const BODY_LOCAL_SPIN_AXIS = new Vector3(0, 1, 0);
function bodyBaseRadiusAu(body: CatalogBody): number {
  const parent = body.type === 'moon' && body.parentId && bodyById.get(body.parentId);
  if (parent) return moonRadiusAu(body, parent, bodyBaseRadiusAu(parent));
  return simState.useRealisticScale ? (body.realRadiusAu ?? body.estimatedRadiusAu ?? body.displayRadiusAu) : body.displayRadiusAu;
}

function computePlanetMuAu3Day2(massKg: number | null | undefined): number {
  if (typeof massKg !== 'number' || !Number.isFinite(massKg) || massKg <= 0) return 0;
  return (G_SI * massKg * DAY_SECONDS * DAY_SECONDS) / (AU_M * AU_M * AU_M);
}

// ── Renderer, Scene, Camera, Controls ────────────────────────────────────────

const sceneSetup = recovery.initialize(() => {
  const runtimeUiConfig = createRuntimeUiConfig({ defaultRenderScale: savedRenderScale() });
  applyViewportSizeOverride({ viewportShell: dom.viewportShell, runtimeUiConfig });
  return { runtimeUiConfig, ...createSceneSetup({
    canvas: dom.canvas, runtimeUiConfig, initialZoomSensitivity: simState.zoomSensitivity, solarSystemMaxDistanceAu: 200
  }) };
});
if (!sceneSetup) return;
const { renderer, scene, camera, controls, runtimeUiConfig } = sceneSetup;
ownDisposable(renderer);
startup.defer(() => { controls.enabled = false; controls.dispose(); });
if (startup.signal.aborted || !recovery.available) return;
const backendBaseUrl = () => runtimeUiConfig.backendOrigin;
ownDisposable(createSolarRadiationController(
  elementById<HTMLDetailsElement>('solar-radiation'), elementById('solar-radiation-content'),
  dom.controlPanel, backendBaseUrl(), () => simState.julianDate,
));
const viewportCamera = ownDisposable(createViewportCameraController({ canvas: dom.canvas, actionRoot: dom.cameraTools, camera, controls, onActionApplied: updateZoomStatus }));
addDefaultLighting(scene);

// Dispatch transfer/integrity work before synchronous textures and scene assembly.
// The loader owns its shared bounded transport; startup owns only its adoption.
// The download may run its full bound; startup waits ASTEROID_STARTUP_DEADLINE_MS of it.
const asteroidCatalogPromise = loadPhase1AsteroidCatalog({
  maxRecords: ASTEROID_BELT_PHASE1_SOURCE_LIMIT,
  loadLatencyBudgetMs: PHASE1_LOAD_LATENCY_BUDGET_MS,
  metaUrl: PHASE1_CATALOG_META_URL,
  timeoutMs: PHASE1_PAGE_LOAD_TIMEOUT_MS,
});
// Setup may fail before reaching the await. Observe rejection immediately.
void asteroidCatalogPromise.catch(() => {});

const solarSystemGroup = new Group();
scene.add(solarSystemGroup);

// ── Textures & Materials ─────────────────────────────────────────────────────

const maxAnisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
const {
  textureLoader,
  solarObservationTextureLoader,
  configureLoadedTexture
} = createTextureManager({ maxAnisotropy });

const geometryCache = {
  sun: ownDisposable(new SphereGeometry(1, 128, 96)),
  planet: ownDisposable(new SphereGeometry(1, 96, 64)),
  moon: ownDisposable(new SphereGeometry(1, 8, 6)),
  majorMoon: ownDisposable(new SphereGeometry(1, 128, 72))
};

const PLANET_COLORS: Record<string, string> = {
  mercury: '#a0917c', venus: '#d4b980', earth: '#4a7abf',
  mars: '#b5653a', jupiter: '#c4a87c', saturn: '#d4c894',
  uranus: '#8cc8d4', neptune: '#4466b0', pluto: '#c8b89a'
};

const sunTextureCanvas = generatePlanetTexture('sun');
let sunTexture: CanvasTexture | null = null;
if (sunTextureCanvas) {
  sunTexture = ownDisposable(new CanvasTexture(sunTextureCanvas));
  configureLoadedTexture(sunTexture);
  sunTexture.wrapS = RepeatWrapping;
  sunTexture.wrapT = RepeatWrapping;
  sunTexture.needsUpdate = true;
}

// ── Sun Controller ───────────────────────────────────────────────────────────

let earthApproach: ReturnType<typeof createEarthApproach> | undefined;
const sunBody = bodyById.get('sun');

const solarDataAnnouncer = new SolarDataAnnouncer(dom.statusSolarAnnouncer);
// Real GONG field lines (ADR 0009): built only when the build sets VITE_SOLAR_OBSERVED_PFSS=1.
const observedFieldLayer = runtimeUiConfig.observedPfss
  ? createObservedFieldLayer(sunBody ? bodyBaseRadiusAu(sunBody) : 0.01)
  : null;
let lastSolarStatus: SolarDataSourceStatus | null = null;
let observedLinesDrawn = false;

const sunCtrl = createSunController({
  camera,
  simState: {
    get julianDate() { return simState.julianDate; },
    get paused() { return simState.paused; },
    get timeScaleDaysPerSec() { return simState.timeScaleDaysPerSec; },
    get sunTimeScaleDaysPerSec() { return simState.sunTimeScaleDaysPerSec; },
    get showSolarWind() { return dom.toggleSolarWind.checked; },
    get pilotView() { return flight?.pilotViewRequested; },
    get useRealisticScale() { return simState.useRealisticScale; }
  },
  backendBaseUrl,
  configureLoadedTexture,
  observationTextureLoader: solarObservationTextureLoader,
  getSunRadiusAu: () => sunBody ? earthApproach?.radiusAu(sunBody) ?? bodyBaseRadiusAu(sunBody) : 0.01,
  isMagneticFieldEnabled: () => Boolean(dom.toggleMagneticField?.checked),
  observedFieldLayer,
  onSolarWindCount: (count) => {
    dom.solarWindCount.textContent = count === null ? '' : count === 0
      ? 'No wind data for this view. Check the Sun status.'
      : `${count.toLocaleString('en-US')} active tracers across all directions`;
  },
  onSolarDataStatus: (status) => {
    lastSolarStatus = status;
    // The chip says so while real lines are drawn (G2); its announcer never hears the phrase.
    renderSolarDataStatus(dom.statusSolar, withObservedChipPhrase(status, observedLinesDrawn));
    if (solarDataAnnouncer.observe(status) && status.state !== 'backend') {
      console.warn(`[solar] ${status.text}${status.remedy ? `\n${status.remedy}` : ''}`);
    }
  }
});

startup.defer(() => sunCtrl.disposeSolarDelivery());

// ── Body Nodes ───────────────────────────────────────────────────────────────

const bodyNodes = new Map();
const bodyMeshes = new Map();
const bodySpinGroups = new Map();
const orbitLines: Line[] = [];
const orbitLineByBodyId = new Map<string, Line>();
const labels: { bodyId: string; sprite: Sprite }[] = [];

const LABEL_CANVAS_WIDTH = 256, LABEL_CANVAS_HEIGHT = 64, LABEL_FONT_PX = 28;

function createLabelCanvas(text: string) {
  const canvas = document.createElement('canvas');
  canvas.width = LABEL_CANVAS_WIDTH;
  canvas.height = LABEL_CANVAS_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { canvas, inkFraction: undefined };
  ctx.font = `bold ${LABEL_FONT_PX}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.globalAlpha = 0.85;
  ctx.fillText(text, LABEL_CANVAS_WIDTH / 2, 32);
  // Text extent as fractions of the sprite, for the declutter box (labelScreenRect).
  return { canvas, inkFraction: [ctx.measureText(text).width / LABEL_CANVAS_WIDTH, LABEL_FONT_PX / LABEL_CANVAS_HEIGHT] };
}

function createLabelSprite(text: string) {
  const { canvas, inkFraction } = createLabelCanvas(text);
  const tex = ownDisposable(new CanvasTexture(canvas));
  const mat = ownDisposable(new SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  const sprite = new Sprite(mat);
  if (inkFraction) sprite.userData.inkFraction = inkFraction;
  return sprite;
}

function createBodyNode(body: CatalogBody) {
  const node = new Group();
  node.name = body.name;

  const spinGroup = new Group();
  const axialTiltRad = ((body.axialTiltDeg ?? 0) * Math.PI) / 180;
  const spinAxisLongitudeRad = ((body.spinAxisLongitudeDeg ?? 0) * Math.PI) / 180;
  const spinAxisWorld = new Vector3(
    Math.sin(axialTiltRad) * Math.cos(spinAxisLongitudeRad),
    Math.sin(axialTiltRad) * Math.sin(spinAxisLongitudeRad),
    Math.cos(axialTiltRad)
  ).normalize();
  // SunController owns the Sun's complete NAIF/IAU orientation and prime meridian.
  if (body.id !== 'sun') {
    spinGroup.quaternion.setFromUnitVectors(BODY_LOCAL_SPIN_AXIS, spinAxisWorld);
  }
  node.add(spinGroup);
  bodySpinGroups.set(body.id, spinGroup);

  let material: MeshBasicMaterial | MeshStandardMaterial | ShaderMaterial;
  let geometry: SphereGeometry;
  let mesh;

  const visualId = isEarthMoonBody(body) ? 'moon' : body.id;
  if (['earth', 'moon', 'mars'].includes(visualId)) {
    const radius = bodyBaseRadiusAu(body);
    const Tree = visualId === 'earth' && earthFeatures.globe ? EarthQuadtree : PlanetQuadtree;
    const quadtree = ownDisposable(new Tree(body.id, radius, camera, visualId));
    mesh = quadtree.group;
    mesh.userData.isQuadtree = true;
    mesh.userData.quadtree = quadtree;
  } else if (body.id === 'sun') {
    geometry = geometryCache.sun;
    material = ownDisposable(sunCtrl.createSunMaterial(sunTexture) ?? new MeshBasicMaterial({ color: new Color(body.color) }));
    mesh = new Mesh(geometry, material);
    mesh.scale.setScalar(bodyBaseRadiusAu(body));
  } else if (body.type === 'star') {
    geometry = geometryCache.planet;
    material = ownDisposable(new MeshBasicMaterial({ color: new Color(body.color) }));
    mesh = new Mesh(geometry, material);
    mesh.scale.setScalar(bodyBaseRadiusAu(body));
  } else if (body.type === 'moon') {
    geometry = geometryCache.moon;
    material = ownDisposable(new MeshStandardMaterial({ color: new Color(body.color ?? '#aaa'), roughness: 0.9 }));
    mesh = new Mesh(geometry, material);
    mesh.scale.setScalar(bodyBaseRadiusAu(body));
  } else {
    geometry = geometryCache.planet;
    const col = PLANET_COLORS[body.id] ?? body.color ?? '#888';
    material = ownDisposable(new MeshStandardMaterial({ color: new Color(col), roughness: 0.8 }));
    mesh = new Mesh(geometry, material);
    mesh.scale.setScalar(bodyBaseRadiusAu(body));
  }

  const radius = bodyBaseRadiusAu(body);
  mesh.userData.bodyId = body.id;
  mesh.userData.rotationPeriodHours = body.rotationPeriodHours ?? null;
  mesh.userData.rotationOffsetRad = ((body.rotationPhaseDeg ?? 0) * Math.PI) / 180;
  spinGroup.add(mesh);

  if (body.id === 'sun') {
    sunCtrl.initSunVisuals({
      spinGroup,
      node,
      sunBody: body,
      sunGeometry: geometryCache.sun,
      meshRotationOffsetRad: mesh.userData.rotationOffsetRad
    });
  }

  const isMajor = body.isMajor || body.type === 'planet' || body.type === 'dwarf' || body.type === 'star';
  if (isMajor) {
    const label = createLabelSprite(body.name);
    node.add(label);
    labels.push({ bodyId: body.id, sprite: label });
  }

  bodyNodes.set(body.id, node);
  bodyMeshes.set(body.id, mesh);
  return node;
}

// ── Orbit Lines ──────────────────────────────────────────────────────────────

function createOrbitLine(body: CatalogBody) {
  if (!body.orbit || body.type === 'star') return null;
  // 512 keeps the largest chord error of every planetary loop below 3e-3 AU.
  const segments = body.type === 'moon' ? 256 : 512;
  const positions = new Float32Array(segments * 3);
  // Planets barely change between the epoch and now; the Moon's orbit visibly precesses.
  const aroundElapsedDays = body.type === 'moon' ? simState.julianDate - body.orbit.epochJd : 0;
  if (!sampleOrbitLoop(body.orbit, segments, positions, aroundElapsedDays)) return null;

  const geo = ownDisposable(new BufferGeometry());
  geo.setAttribute('position', new Float32BufferAttribute(positions, 3));
  const col = body.type === 'moon' ? '#556' : '#4477aa';
  const line = new LineLoop(geo, ownDisposable(new LineBasicMaterial({ color: new Color(col), transparent: true, opacity: 0.35 })));
  line.userData.bodyId = body.id;
  line.userData.bodyType = body.type;
  line.userData.stateAvailable = true;
  orbitLineByBodyId.set(body.id, line);

  if (body.parentId && body.parentId !== 'sun') {
    const parentNode = bodyNodes.get(body.parentId);
    if (parentNode) {
      parentNode.add(line);
      orbitLines.push(line);
      return line;
    }
  }

  solarSystemGroup.add(line);
  orbitLines.push(line);
  return line;
}

const labelWorldPosition = new Vector3();
function updateLabels() {
  camera.updateMatrixWorld();
  const viewportHeight = renderer.domElement.clientHeight;
  const placed: ProjectedLabel[] = [];
  const local = earthApproach?.scale;
  const centre = local && earthTree?.group.getWorldPosition(new Vector3());
  const north = centre && earthTree && new Vector3(0, 1, 0).transformDirection(earthTree.group.matrixWorld);
  for (const { bodyId, sprite } of labels) {
    const body = bodyById.get(bodyId);
    const node = bodyNodes.get(bodyId);
    if (!body || !node) continue;
    if (node.visible === false) { sprite.visible = false; continue; }
    node.getWorldPosition(labelWorldPosition);
    if (bodyId !== 'earth' && centre && local &&
        earthOccludes(camera.position, labelWorldPosition, centre, local.radiusAu, north)) {
      sprite.visible = false;
      continue;
    }
    // Last frame's final visibility drives the declutter hysteresis.
    const wasShown = sprite.visible;
    sprite.visible = !flight?.piloting && dom.toggleLabels.checked && updateBodyLabel(sprite, labelWorldPosition,
      earthApproach?.radiusAu(body) ?? bodyBaseRadiusAu(body), camera, viewportHeight);
    // Declutter ranks by physical size, so the order survives the scale toggle.
    if (sprite.visible) {
      const rect = labelScreenRect(sprite, camera, viewportHeight);
      if (bodyId === flight?.mappedBodyId) {
        // Reserve the central planet's disk so satellite labels stay clear.
        const halfSize = viewportHeight / 2 - rect.y1;
        const center = viewportHeight * camera.aspect / 2;
        rect.x0 = Math.min(rect.x0, center - halfSize);
        rect.x1 = Math.max(rect.x1, center + halfSize);
        rect.y1 = viewportHeight / 2 + halfSize;
      }
      placed.push({ id: bodyId, rect, radiusAu: body.realRadiusAu ?? body.estimatedRadiusAu ?? body.displayRadiusAu, wasShown });
    }
  }
  const shown = declutterLabels(placed, flight?.mappedBodyId ?? simState.focusedBodyId);
  for (const { bodyId, sprite } of labels) if (sprite.visible && !shown.has(bodyId)) sprite.visible = false;
}

// ── Background Stars ─────────────────────────────────────────────────────────

const backgroundStars = createBackgroundStars();
ownDisposable(backgroundStars.geometry);
ownDisposable(backgroundStars.material);
scene.add(backgroundStars);
const surveyMilkySphere = { position: new Vector3() };

// ── Scene Assembly ───────────────────────────────────────────────────────────

for (const body of catalog.bodies) {
  if (body.type === 'moon' && !showMoons) continue;
  createBodyNode(body);
  solarSystemGroup.add(bodyNodes.get(body.id));
}

for (const body of catalog.bodies) {
  if (body.type === 'moon' && !showMoons) continue;
  if (body.type === 'moon' && body.parentId) {
    const node = bodyNodes.get(body.id);
    const parentNode = bodyNodes.get(body.parentId);
    if (node && parentNode) parentNode.add(node);
  }
  createOrbitLine(body);
}

const earthTree: EarthQuadtree | undefined = earthFeatures.globe
  ? bodyMeshes.get('earth')?.userData.quadtree : undefined;
dom.canvas.dataset.earthModel = earthTree ? 'wgs84' : 'legacy';

const earthBody = bodyById.get('earth')!;
let workspace: ReturnType<typeof createWorkspace> | undefined;
let earthView: ReturnType<typeof createEarthView> | undefined;
let flight: ReturnType<typeof createFlightController> | undefined;
let shipyard: ReturnType<typeof createShipyard> | undefined;
/** The gallery stands in for the scene in the Starship view until a ship flies. */
const showShips = () => {
  shipyard?.setActive(workspace?.active === 'starship' && !flight?.active);
  // A launch or tab switch may change the resolution without changing the CSS size.
  queueRendererResize();
};
let satelliteView: ReturnType<typeof createSatelliteController> | undefined;
const flightOwnsCamera = () => !!(flight?.following || flight?.mapping);
const earthBaseRadius = () => earthView?.active ? EARTH_RADIUS_KM / AU_KM : bodyBaseRadiusAu(earthBody);
const earthDepth = earthTree
  ? ownDisposable(createEarthDepth(renderer, scene, camera, backgroundStars, bodyNodes.get('sun'))) : undefined;
if (earthTree) {
  earthApproach = createEarthApproach({
    camera, controls, tree: earthTree, bodyNodes, bodyMeshes, catalog,
    bodyBaseRadiusAu: body => body === earthBody ? earthBaseRadius() : bodyBaseRadiusAu(body),
    orbitLineByBodyId, simState, terrainNavigation: true, cameraOwned: flightOwnsCamera,
    onScaleChange: () => sunCtrl.onScaleChange(),
  });
}

let earthFollowCentre: Vector3 | undefined;
const earthPicker = earthTree ? ownDisposable(createEarthPicker(renderer, camera, earthTree, earthDepth)) : undefined;
const earthNavigation = earthTree && earthApproach && earthDepth
  ? ownDisposable(createEarthNavigation({
    camera, controls, canvas: dom.canvas, earth: earthTree.group,
    heightSource: () => earthTree.heightSource,
    baseRadiusAu: earthBaseRadius,
    // A satellite close-up orbits the satellite, not the ground below it.
    available: () => recovery.available && !flightOwnsCamera() && !!bodyNodes.get('earth')?.visible && !!model.getState('earth')?.available
      && !satelliteView?.following,
    focused: () => simState.focusedBodyId === 'earth',
    following: () => simState.followBodyId === 'earth',
    depthSafe: () => earthDepth.safe,
    blockers: scale => earthView?.active ? [] : earthApproach!.blockers(scale),
    pick: (x, y) => {
      const point = earthPicker?.pick(x, y);
      const scale = earthApproach?.scale;
      if (!point || !scale) return null;
      if (earthView?.active) return point;
      for (const body of earthApproach!.blockers(scale)) {
        if (earthOccludes(camera.position, point, body.centreAu, body.radiusAu)) return null;
      }
      return point;
    },
  })) : undefined;

function startWorkspace() {
  if (!flight) return;
  const bodyPosition = (id: string) => {
    const node = bodyNodes.get(id);
    return node?.visible && model.getState(id)?.available
      ? node.getWorldPosition(new Vector3()) : undefined;
  };
  const solar = ownDisposable(createSolarCamera({
    camera, controls, canvas: dom.canvas, navigation: earthNavigation, simState, bodyPosition,
    updateCameraMode: (mode, id) => {
      earthFollowCentre = id === 'earth' ? earthTree?.group.getWorldPosition(new Vector3()) : undefined;
      updateCameraMode(mode, id);
    },
    releaseCamera: () => satelliteView?.release(),
  }));
  if (earthTree && earthNavigation && earthFeatures.workspace) {
    earthView = ownDisposable(createEarthView({
      camera, controls, canvas: dom.canvas, tree: earthTree, solar, simState, bodyPosition,
      baseRadiusAu: () => bodyBaseRadiusAu(earthBody),
    }));
  }
  workspace = ownDisposable(createWorkspace({
    canvas: dom.canvas, views: { solar, starship: flight, earth: earthView }, change: showShips,
  }));
  // A flight link opens the Starship view, whichever tab it names. An unknown ship finds the gallery there.
  if (new URLSearchParams(location.search).has('flight')) {
    history.replaceState(history.state, '', workspaceUrl(location.href, 'starship'));
  }
  workspace.start();
}

function applyEarthDepth() {
  if (!earthDepth || !earthApproach) return;
  const scale = earthApproach.scale;
  const near = !earthView?.active && scale && scale.distanceKm <= 24 * EARTH_RADIUS_KM
    ? earthApproach.nearestForegroundAu() : Infinity;
  const satellites = !earthView?.active && earthSatellites?.group.visible
    ? Math.min(earthSatellites.nearestForegroundAu, satelliteView?.nearestForegroundAu ?? Infinity) : Infinity;
  // A finite near limit asks for the log depth buffer. The flight near plane keeps the hull visible even with Earth
  // thousands of km away; a followed satellite is metres from the camera with the Earth behind it.
  earthDepth.update(scale, earthNavigation?.telemetry?.clearanceKm, Math.min(near, satellites), Math.min(
    flight?.following ? camera.near : Infinity,
    satelliteView?.following ? satelliteView.nearestForegroundAu * 0.5 : Infinity
  ));
}

let earthLighting: ReturnType<typeof createEarthLighting> | undefined;
let terrainSession: ReturnType<typeof startEarthTerrain> | undefined;

function updateEarthSurface() {
  if (!earthTree) return;
  const { material, cameraLocalPosition, selection } = earthTree;
  const { heightKm } = geodetic(cameraLocalPosition.toArray());
  const focalPixels = dom.canvas.height * camera.zoom / (2 * Math.tan(camera.fov * Math.PI / 360));
  material.uniforms.uColourSwitchKm.value = colourSwitchKm(focalPixels);
  material.uniforms.uRimGlow.value = rimGlowShare(heightKm);
  earthTree.clouds?.setOpacity(cloudOpacity(heightKm));
  earthLighting?.update();
  // Async uploads can replace patch meshes and the sky after entering this view.
  earthView?.update();
  const data = dom.canvas.dataset;
  if (data.earthPatches !== String(selection.count)) data.earthPatches = String(selection.count);
  if (data.earthLevel !== String(selection.deepest)) data.earthLevel = String(selection.deepest);
  if (data.earthCap !== String(selection.capHit)) data.earthCap = String(selection.capHit);
}

const moonBodies = catalog.bodies.filter((b) => b.type === 'moon')
  .sort((a, b) => Number(Boolean(b.isMajor)) - Number(Boolean(a.isMajor)) || a.name.localeCompare(b.name));

const outerWorlds = ownDisposable(createOuterWorlds(bodyById, bodyMeshes, textureLoader, configureLoadedTexture));
void outerWorlds.ready.then(() => {
  if (!startup.signal.aborted) dom.canvas.dataset.outerMaps = 'ready';
});

const curatedMoonTextures = ownDisposable(new MoonTexturePipeline({ textureLoader, configureTexture: configureLoadedTexture }));
function prepareMoon(body: CatalogBody) {
  const mesh = bodyMeshes.get(body.id);
  if (!(mesh?.material instanceof MeshStandardMaterial)) return; // Earth's Moon owns its own terrain.
  mesh.geometry = geometryCache.majorMoon;
  curatedMoonTextures.applyToMaterial(body, mesh.material, startup.signal);
}
for (const body of moonBodies) {
  if (body.isMajor || curatedMoonTextures.hasCuratedSource(body)) prepareMoon(body);
}

// Preloaded at startup whatever the camera distance, and uploaded to the GPU on arrival.
const surfaceMaps = ownDisposable(createPlanetSurfaceMaps({
  targets: ([['moon', catalog.bodies.find(isEarthMoonBody)?.id], ['mars', 'mars'], ['earth', 'earth']] as const).flatMap(([visualId, id]) => {
    const tree: PlanetQuadtree | EarthQuadtree | undefined = id ? bodyMeshes.get(id)?.userData.quadtree : undefined;
    return tree ? [{ visualId, tree }] : [];
  }),
  textureLoader,
  maxAnisotropy,
  highResolutionMars: renderer.capabilities.maxTextureSize >= 8192
    && ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) > 4
    && !(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData,
  upload: (texture) => renderer.initTexture(texture),
}));
// Marks the canvas once every map is applied or has fallen back, so browser tests can wait for
// the cloud shell, which exists only then and compiles on the next frame.
void surfaceMaps.ready.then(() => { dom.canvas.dataset.surfaceMaps = 'ready'; });

// ── Asteroid & Kuiper Belts ──────────────────────────────────────────────────

const asteroidStartup = await createStartupAsteroidBelt(asteroidCatalogPromise, {
  targetCount: ASTEROID_BELT_TARGET_COUNT, seed: 42, deadlineMs: ASTEROID_STARTUP_DEADLINE_MS,
  signal: startup.signal, getScaleMode: () => dom.toggleRealisticScale.checked,
});
let asteroidBeltRenderer = ownDisposable(asteroidStartup.renderer);
if (startup.signal.aborted || !recovery.available) return;
let asteroidPop = asteroidStartup.population;
simState.useRealisticScale = dom.toggleRealisticScale.checked;
const kuiperPop = generateKuiperBelt(5_000);

const jupiterPerturbationMu = computePlanetMuAu3Day2(bodyById.get('jupiter')?.massKg);
const saturnPerturbationMu = computePlanetMuAu3Day2(bodyById.get('saturn')?.massKg);
const asteroidJupiterPositionAu = new Vector3();
const asteroidSaturnPositionAu = new Vector3();

const kuiperBeltRenderer = ownDisposable(createKuiperBeltRenderer(kuiperPop.kbos));
const kuiperBeltUpdater = createKuiperBeltUpdater(kuiperPop, kuiperBeltRenderer);
asteroidBeltRenderer.setPerturberMasses(jupiterPerturbationMu, saturnPerturbationMu);

solarSystemGroup.add(asteroidBeltRenderer.mesh);
solarSystemGroup.add(kuiperBeltRenderer.mesh);
if (kuiperBeltRenderer.companionMesh) {
  solarSystemGroup.add(kuiperBeltRenderer.companionMesh);
}

function syncAsteroidBeltInputs() {
  const jupiterState = model.getState('jupiter');
  const saturnState = model.getState('saturn');

  if (jupiterState) {
    asteroidJupiterPositionAu.copy(jupiterState.worldPosition);
  } else {
    asteroidJupiterPositionAu.set(0, 0, 0);
  }

  if (saturnState) {
    asteroidSaturnPositionAu.copy(saturnState.worldPosition);
  } else {
    asteroidSaturnPositionAu.set(0, 0, 0);
  }

  asteroidBeltRenderer.setJulianDate(simState.julianDate);
  asteroidBeltRenderer.setPerturberPositions(asteroidJupiterPositionAu, asteroidSaturnPositionAu);
}

// Only the verified catalog may draw a band that claims to show measured density.
let asteroidDensityBand: ReturnType<typeof createBeltDensityBand> | null = null;
function addAsteroidDensityBand(catalog: NonNullable<typeof asteroidStartup.catalog>) {
  asteroidDensityBand = ownDisposable(createBeltDensityBand(beltSurfaceDensity(catalog.asteroids.map(({ orbit }) => orbit))));
  solarSystemGroup.add(asteroidDensityBand.group);
}
if (asteroidStartup.source === 'catalog' && asteroidStartup.catalog) addAsteroidDensityBand(asteroidStartup.catalog);

// A model band, not a measurement: it shades where the generated Kuiper population spends its time.
// It shows only in Realistic scale, where nearly every object is too small to draw.
const kuiperDensityBand = ownDisposable(createBeltDensityBand(
  beltSurfaceDensity(kuiperPop.kbos.map(({ orbit }) => orbit), KUIPER_BAND_STYLE.samplesPerOrbit, KUIPER_BAND_STYLE.grid),
  KUIPER_BAND_STYLE));
solarSystemGroup.add(kuiperDensityBand.group);

function applyBeltVisibility() {
  asteroidBeltRenderer.setVisible(dom.toggleAsteroids.checked);
  kuiperBeltRenderer.setVisible(dom.toggleKuiper.checked);
  updateDensityBands();
}

// The shaded population estimates are map overlays. Keep the actual bodies visible.
function updateDensityBands() {
  const show = !flight?.piloting;
  if (asteroidDensityBand) asteroidDensityBand.group.visible = show && dom.toggleAsteroids.checked;
  kuiperDensityBand.group.visible = show && dom.toggleKuiper.checked && simState.useRealisticScale;
}
applyBeltVisibility();
function reportAsteroidCatalog(
  source: typeof asteroidStartup.source,
  phaseOneCatalog: typeof asteroidStartup.catalog,
  error: unknown,
) {
  if (source === 'loading') {
    renderAsteroidCatalogSourceStatus(dom.statusCatalog, lateAsteroidCatalogStatus(ASTEROID_STARTUP_DEADLINE_MS));
    return;
  }
  if (source === 'catalog' && phaseOneCatalog) {
    const gate = phaseOneCatalog.acceptance;
    if (!gate.latency.passed && gate.latency.reason) {
      console.warn('[phase-1] Catalog load exceeded its performance budget:', gate.latency.reason);
    }
    renderAsteroidCatalogSourceStatus(dom.statusCatalog, verifiedAsteroidCatalogStatus(phaseOneCatalog.sourceCount));
    console.info(
      `[phase-1] Loaded deterministic catalog from ${PHASE1_CATALOG_URL} (` +
      `${phaseOneCatalog.sourceCount.toLocaleString()} source rows, ` +
      `${phaseOneCatalog.asteroids.length.toLocaleString()} parsed records, ` +
      `version=${phaseOneCatalog.catalogVersion}, ` +
      `checksum=${phaseOneCatalog.checksumActual}, ` +
      `load=${phaseOneCatalog.loadMs.toFixed(1)}ms (budget ${phaseOneCatalog.loadLatencyBudgetMs}ms), ` +
      `taxonomyC=${phaseOneCatalog.taxonomyCheck.counts.C}, ` +
      `taxonomyS=${phaseOneCatalog.taxonomyCheck.counts.S}, ` +
      `taxonomyM=${phaseOneCatalog.taxonomyCheck.counts.M}, ` +
      `target=${ASTEROID_BELT_TARGET_COUNT.toLocaleString()}).`
    );
  } else if (source === 'rejected' && phaseOneCatalog) {
    const rejections = phaseOneCatalog.acceptance.rejections;
    renderAsteroidCatalogSourceStatus(dom.statusCatalog, rejectedAsteroidCatalogStatus(rejections));
    console.warn('[phase-1] Acceptance gates failed; using procedural fallback:',
      rejections.map(({ code, message }) => `[${code}] ${message}`).join(' | '));
  } else {
    renderAsteroidCatalogSourceStatus(dom.statusCatalog, failedAsteroidCatalogStatus());
    console.warn('[phase-1] Using procedural fallback for asteroid belt:',
      error ?? 'accepted catalog contained no usable asteroid records');
  }
}
reportAsteroidCatalog(asteroidStartup.source, asteroidStartup.catalog, asteroidStartup.error);

// A catalog that missed the startup deadline replaces the procedural belt when it arrives.
// The callback runs after startup's synchronous setup: the next await is warmupRenderer.
void asteroidStartup.late?.then((late) => {
  if (startup.signal.aborted) { late.belt?.renderer.dispose(); return; }
  if (late.belt && late.catalog) {
    solarSystemGroup.remove(asteroidBeltRenderer.mesh);
    asteroidBeltRenderer.dispose();
    asteroidBeltRenderer = ownDisposable(late.belt.renderer);
    asteroidPop = late.belt.population;
    asteroidBeltRenderer.setPerturberMasses(jupiterPerturbationMu, saturnPerturbationMu);
    asteroidBeltRenderer.setScaleMode(simState.useRealisticScale);
    solarSystemGroup.add(asteroidBeltRenderer.mesh);
    addAsteroidDensityBand(late.catalog);
    applyBeltVisibility();
    syncAsteroidBeltInputs();
    refillBodyList();
  }
  reportAsteroidCatalog(late.source, late.catalog, late.error);
}, () => {});

kuiperBeltUpdater.update(simState.julianDate);
syncAsteroidBeltInputs();

// ── Moons ────────────────────────────────────────────────────────────────────

/** Enlarged planets would swallow what orbits them, so satellites keep their true altitude above the drawn surface. */
function surfaceOffsetAu(parentId: string | null | undefined): number {
  const parent = parentId ? bodyById.get(parentId) : undefined;
  if (!parent) return 0;
  return Math.max(0, bodyBaseRadiusAu(parent) - (parent.realRadiusAu ?? bodyBaseRadiusAu(parent)));
}

/** Reads the true parent-relative position written earlier in the same frame stage. */
function applyMoonAltitudeDisplay() {
  if (simState.useRealisticScale) return;
  for (const body of moonBodies) {
    const node = bodyNodes.get(body.id);
    const distanceAu = node?.position.length();
    const parent = body.parentId && bodyById.get(body.parentId);
    if (distanceAu && parent) node.position.multiplyScalar(moonRangeAu(distanceAu, parent, bodyBaseRadiusAu(parent)) / distanceAu);
  }
}

function writeMoonOrbitLine(line: Line, body: CatalogBody) {
  const attribute = line.geometry.getAttribute('position');
  const trueLoop: Float32Array = line.userData.trueLoop ??= Float32Array.from(attribute.array);
  const parent = body.parentId && bodyById.get(body.parentId);
  if (!parent) return;
  const radius = bodyBaseRadiusAu(parent);
  for (let i = 0; i < attribute.count; i++) {
    const x = trueLoop[i * 3], y = trueLoop[i * 3 + 1], z = trueLoop[i * 3 + 2];
    const range = Math.hypot(x, y, z);
    const scale = range ? moonRangeAu(range, parent, radius) / range : 1;
    attribute.setXYZ(i, x * scale, y * scale, z * scale);
  }
  attribute.needsUpdate = true;
  line.geometry.computeBoundingSphere();
}

function applyMoonOrbitLineDisplay() {
  for (const line of orbitLines) {
    const body = line.userData.bodyType === 'moon' ? bodyById.get(line.userData.bodyId) : undefined;
    if (body) writeMoonOrbitLine(line, body);
  }
}
applyMoonOrbitLineDisplay();

const moonOrbitLines = orbitLines.filter((line) => line.userData.bodyType === 'moon');
const minorMoonOrbits = moonOrbitLines.filter(line => !bodyById.get(line.userData.bodyId)?.isMajor);
const MOON_ORBIT_REFRESHES_PER_FRAME = 6;
const MOON_ORBIT_MIN_REFRESH_DAYS = 30;
let moonOrbitRefreshCursor = 0;
/** Keeps drawn orbits on the moons as they precess, with a fixed cost per frame. */
function refreshMoonOrbitLines() {
  updateDensityBands();
  // Planet paths would cross the visor. Respect the display setting again on exit.
  if (flight?.piloting) {
    for (const line of orbitLines) line.visible = false;
    return;
  }
  // Hundreds of small-moon paths can obscure a ship on approach to the outer planets.
  // Reapply after worker snapshots and on paused camera switches. Keep all bodies in motion.
  const showMinor = showMoons && dom.toggleOrbits.checked && !flight?.following;
  for (const line of minorMoonOrbits) {
    line.visible = showMinor && line.userData.stateAvailable !== false;
  }
  if (!showMoons || !dom.toggleOrbits.checked) return;
  let refreshed = 0;
  for (let visited = 0; visited < moonOrbitLines.length && refreshed < MOON_ORBIT_REFRESHES_PER_FRAME; visited++) {
    moonOrbitRefreshCursor = (moonOrbitRefreshCursor + 1) % moonOrbitLines.length;
    const line = moonOrbitLines[moonOrbitRefreshCursor];
    const body = bodyById.get(line.userData.bodyId);
    if (!body?.orbit) continue;
    const staleAfterDays = Math.max(body.orbit.periodDays, MOON_ORBIT_MIN_REFRESH_DAYS);
    if (Math.abs(simState.julianDate - (line.userData.sampledJd ?? Number.NEGATIVE_INFINITY)) < staleAfterDays) continue;
    if (sampleOrbitLoop(body.orbit, line.userData.trueLoop.length / 3, line.userData.trueLoop, simState.julianDate - body.orbit.epochJd)) {
      writeMoonOrbitLine(line, body);
    }
    line.userData.sampledJd = simState.julianDate;
    refreshed++;
  }
}

const earthMoon = catalog.bodies.find(isEarthMoonBody);
const earthDirectionLocal = new Vector3();
const inverseSpin = new Quaternion();
/** The prime meridian is defined by the mean Earth direction; librations are not modelled. */
function faceMoonTowardEarth() {
  const state = earthMoon && model.getState(earthMoon.id);
  const spin = earthMoon && bodySpinGroups.get(earthMoon.id);
  const mesh = earthMoon && bodyMeshes.get(earthMoon.id);
  if (!state?.available || !spin || !mesh) return;
  earthDirectionLocal.copy(state.relativePosition).negate().applyQuaternion(inverseSpin.copy(spin.quaternion).invert());
  mesh.rotation.y = Math.atan2(earthDirectionLocal.x, earthDirectionLocal.z);
}

// The worker owns line.visible (availability and master switches). Filtering the
// material keeps that state intact, including when a delayed snapshot arrives.
function updateMinorMoonOrbits() {
  dom.toggleMinorMoonOrbits.disabled = !showMoons || !dom.toggleOrbits.checked;
  for (const moon of moonBodies) {
    if (moon.isMajor) continue;
    const line = orbitLineByBodyId.get(moon.id);
    if (line?.material instanceof LineBasicMaterial) {
      line.material.visible = dom.toggleMinorMoonOrbits.checked || moon.id === simState.focusedBodyId;
    }
  }
}

function applyMoonVisibility() {
  showMoons = dom.toggleMoons.checked;
  explorerBodies.length = 0;
  explorerBodies.push(...namedBodies, ...(showMoons ? moonBodies : []));
  refillBodyList();
  updateSceneBodies();
}

// ── Focus & Follow ───────────────────────────────────────────────────────────

const tempVec = new Vector3();

function focusBody(bodyId: string, hardSnap = false) {
  const body = bodyById.get(bodyId);
  const node = bodyNodes.get(bodyId);
  if (!body || !node || node.visible === false || model.getState(bodyId)?.available === false) return;

  earthNavigation?.release();
  node.getWorldPosition(tempVec);
  if (earthNavigation) earthFollowCentre = bodyId === 'earth' ? tempVec.clone() : undefined;
  const offset = camera.position.clone().sub(controls.target);
  const radius = bodyBaseRadiusAu(body);
  if (body.type === 'moon') prepareMoon(body);
  const distances = planetViewDistances(radius, body, camera.aspect);
  const preferredDistance = body.type === 'star'
    ? (simState.useRealisticScale ? 0.14 : 2.6)
    : distances.focus;
  controls.minDistance = distances.minimum;

  if (distances.outer && bodyId !== simState.focusedBodyId) {
    const sunlight = bodyNodes.get('sun').getWorldPosition(new Vector3()).sub(tempVec);
    offset.copy(outerViewDirection(body, sunlight));
  }
  if (offset.lengthSq() < 1e-24) offset.set(0, -preferredDistance, preferredDistance * 0.6);

  if (hardSnap) {
    controls.target.copy(tempVec);
    camera.position.copy(tempVec).add(offset.setLength(preferredDistance));
    controls.update();
  } else {
    controls.target.lerp(tempVec, 0.25);
    const desired = new Vector3().copy(tempVec).add(offset.setLength(preferredDistance));
    camera.position.lerp(desired, 0.18);
  }

  simState.focusedBodyId = bodyId;
  earthApproach?.apply();
  if (hardSnap && body.type === 'moon' && body.parentId !== 'earth') {
    // Leaving Earth terrain restores the enlarged parent system under the camera.
    node.getWorldPosition(tempVec);
    camera.position.add(tempVec.sub(controls.target));
    controls.target.add(tempVec);
  }
}

function updateZoomStatus() {
  if (!dom.statusZoom) return;
  if (flight?.piloting) {
    if (dom.statusZoom.textContent !== 'Pilot view') dom.statusZoom.textContent = 'Pilot view';
    return;
  }
  const local = earthNavigation?.telemetry;
  if (local && earthApproach?.scale) {
    const scale = earthApproach.scale;
    const measure = local.clearanceKm < 1 ? Math.round(local.clearanceKm * 1000) + ' m' :
      local.clearanceKm.toFixed(1) + ' km';
    const precise = scale.kmPerAu === AU_KM ? ' · Local true scale' : '';
    const fast = !simState.paused && Math.abs(simState.timeScaleDaysPerSec) > 0.01 ? ' · Fast motion, pause to inspect' : '';
    const status = 'Earth clearance · ' + measure + precise + fast;
    if (dom.statusZoom.textContent !== status) dom.statusZoom.textContent = status;
    return;
  }
  const dist = camera.position.distanceTo(controls.target);
  const text = `Range · ${dist < 1 ? (dist * AU_KM).toFixed(0) + ' km' : dist.toFixed(2) + ' AU'}`;
  if (dom.statusZoom.textContent !== text) dom.statusZoom.textContent = text;
}

type CameraMode = 'focus' | 'follow' | 'free';

function updateCameraMode(mode: CameraMode, bodyId = simState.focusedBodyId || 'sun') {
  flight?.release();
  satelliteView?.release();
  updateMinorMoonOrbits();
  const bodyName = bodyById.get(bodyId)?.name ?? 'Sun';
  const statusText = mode === 'follow'
    ? `Following · ${bodyName}`
    : mode === 'free'
      ? `Free camera · ${bodyName} reference`
      : `Focused · ${bodyName}`;

  dom.statusFocus.textContent = statusText;
  dom.statusFocus.dataset.cameraMode = mode;
  dom.focusBody.setAttribute('aria-pressed', String(mode === 'focus'));
  dom.followBody.setAttribute('aria-pressed', String(mode === 'follow'));
  dom.clearFollow.setAttribute('aria-pressed', String(mode === 'free'));
}

function updateFollowTarget() {
  // Ahead of the controls stage: the Earth approach may have restored a planet-sized camera limit.
  satelliteView?.holdCameraLimits();
  flight?.update();
  if (earthView?.active) {
    earthView.follow();
    return;
  }
  if (!simState.followBodyId) return;
  const node = bodyNodes.get(simState.followBodyId);
  if (!node || node.visible === false || model.getState(simState.followBodyId)?.available === false) {
    simState.followBodyId = null;
    updateCameraMode('free');
    return;
  }
  node.getWorldPosition(tempVec);
  if (earthNavigation && simState.followBodyId === 'earth') {
    // Translate the entire orbit pose to preserve a panned target. Ground and
    // flight own rotating body-fixed poses and must not receive a second delta.
    if (earthNavigation.mode === 'orbit') {
      const motion = tempVec.clone().sub(earthFollowCentre ?? controls.target);
      controls.target.add(motion);
      camera.position.add(motion);
    }
    (earthFollowCentre ??= new Vector3()).copy(tempVec);
    return;
  }
  const offset = camera.position.clone().sub(controls.target);
  controls.target.copy(tempVec);
  camera.position.copy(tempVec).add(offset);
}

const BODY_INFO_DISTANCE_REFRESH_INTERVAL_MS = 250;
let lastBodyInfoDistanceRefreshTimestamp: number | null = null;

function updateBodyInfoDistance(bodyId = dom.bodyInfo.dataset.bodyId) {
  if (!bodyId) return;
  const state = model.getState(bodyId);
  const distanceText = !state || state.available === false
    ? 'State unavailable'
    : `${state.worldPosition.length().toFixed(4)} AU`;
  if (dom.bodyInfoDistance.textContent !== distanceText) {
    dom.bodyInfoDistance.textContent = distanceText;
  }
}

function refreshBodyInfoDistance(timestamp: number) {
  const bodyId = dom.bodyInfo.dataset.bodyId;
  if (dom.bodyInfo.hidden || !bodyId) return;
  if (lastBodyInfoDistanceRefreshTimestamp !== null
    && timestamp - lastBodyInfoDistanceRefreshTimestamp
      < BODY_INFO_DISTANCE_REFRESH_INTERVAL_MS) return;
  lastBodyInfoDistanceRefreshTimestamp = timestamp;
  updateBodyInfoDistance(bodyId);
}

const moonOrbits = moonBodies.flatMap((body) => (body.orbit ? [body.orbit] : []));
let lastMoonStatusTimestamp: number | null = null;

/** Outside the fitted years, or with fits missing, the status bar says how many moons are affected. */
function refreshMoonStatus(timestamp: number) {
  if (lastMoonStatusTimestamp !== null
    && timestamp - lastMoonStatusTimestamp < BODY_INFO_DISTANCE_REFRESH_INTERVAL_MS) return;
  lastMoonStatusTimestamp = timestamp;
  const text = showMoons ? moonPositionStatusText(moonOrbits, simState.julianDate) : null;
  dom.statusMoons.hidden = text === null;
  if (text !== null && dom.statusMoons.textContent !== text) dom.statusMoons.textContent = text;
}

function updateBodyInfoPanel(bodyId: string) {
  const body = bodyById.get(bodyId);
  if (!body) return;
  const typeLabel = body.type.charAt(0).toUpperCase() + body.type.slice(1);

  dom.bodyInfo.dataset.bodyId = body.id;
  dom.bodyInfoName.textContent = body.name;
  dom.bodyInfoType.textContent = typeLabel;
  if (dom.bodyInfoSurface) {
    const note = body.parentId === 'uranus' && body.isMajor
      ? 'The northern map has gaps. Simulated terrain fills blank areas.'
      : body.id === 'uranus' ? 'Cloud bands and polar haze are illustrative.'
      : body.id === 'pluto' || body.id === 'moon-pluto-charon' ? 'Image detail varies with New Horizons coverage.'
      : body.type === 'moon' && !body.isMajor ? 'The surface is simulated.' : '';
    dom.bodyInfoSurface.textContent = note;
    dom.bodyInfoSurface.hidden = !note;
  }
  dom.bodyInfoRadius.textContent = body.radiusKm === null ? 'Unknown' : `${body.radiusKm.toLocaleString(undefined, {
    minimumFractionDigits: body.radiusKm < 100 ? 1 : 0,
    maximumFractionDigits: 1
  })} km`;
  updateBodyInfoDistance(body.id);
  dom.bodyInfoPeriod.textContent = body.orbit
    ? `${body.orbit.periodDays.toLocaleString(undefined, { maximumFractionDigits: 1 })} days`
    : '—';
}

// ── Body List ────────────────────────────────────────────────────────────────

const namedBodies = catalog.bodies.filter((b) => b.type !== 'moon');
showMoons = dom.toggleMoons.checked; // Browsers may restore the switch on reload.
const explorerBodies = [...namedBodies, ...(showMoons ? moonBodies : [])];
const explorer = ownDisposable(createExplorerController({
  dom, bodies: explorerBodies, onInspect: updateBodyInfoPanel,
  onFocus: (bodyId) => { simState.followBodyId = null; focusBody(bodyId, true); updateCameraMode('focus', bodyId); },
  onFollow: (bodyId) => { simState.followBodyId = bodyId; focusBody(bodyId, true); updateCameraMode('follow', bodyId); },
  onFree: () => { earthNavigation?.release(); simState.followBodyId = null; updateCameraMode('free'); }
}));
const bodyPicker = ownDisposable(createBodyPickerPresentation({ select: dom.bodyList, narrow: window.matchMedia('(max-width: 600px)'), coarse: window.matchMedia('(any-pointer: coarse)') }));
function refillBodyList() {
  explorer.refresh(); bodyPicker.refresh();
  const totalBodies = explorerBodies.length + (dom.toggleAsteroids.checked ? asteroidPop?.count ?? 0 : 0)
    + (dom.toggleKuiper.checked ? kuiperPop?.count ?? 0 : 0);
  dom.statusBodies.textContent = `Bodies · ${totalBodies.toLocaleString()}`;
}

// ── Earth Satellites ─────────────────────────────────────────────────────────

let earthSatellites: OrbitalSatelliteSystem | null = null;

function applySatelliteScale() {
  earthSatellites?.applyScaleMode(simState.useRealisticScale);
  if (!earthTree) earthSatellites?.setRadialOffsetAu(surfaceOffsetAu('earth'));
}

/** Built on first use: it downloads current orbits from CelesTrak. */
async function applySatelliteVisibility() {
  if (dom.toggleEarthSatellites.checked && !earthSatellites) {
    const system = new OrbitalSatelliteSystem({
      primaryId: 'earth', useInstancing: Boolean(earthTree), markerPixelSize: { preferred: 3, min: 2, max: 5 },
      // The stations and the geostationary sample keep their orbit lines; the picked satellite adds its own.
      maxOrbitLines: 30,
      // CelesTrak allows one download per update, about every two hours: a reload reuses the last one.
      orbitDataStore: browserOrbitDataStore(),
    });
    earthSatellites = system;
    startup.defer(() => system.dispose());
    system.attachTo(bodyNodes.get('earth'));
    await system.initialize();
    if (startup.signal.aborted) return;
    if (system.dataNote) console.warn('[satellites]', system.dataNote);
    applySatelliteScale();
  }
  earthSatellites?.setVisible(dom.toggleEarthSatellites.checked);
  earthSatellites?.setOrbitVisibility(dom.toggleOrbits.checked);
  updateSatelliteStatus();
}

function updateSatelliteStatus() {
  const note = dom.toggleEarthSatellites.checked ? earthSatellites?.dataNote : null;
  const enlarged = dom.toggleEarthSatellites.checked && earthSatellites?.altitudeExaggerated;
  const detail = [note, enlarged && 'Low orbit altitude enlarged for visibility'].filter(Boolean).join(' · ');
  dom.statusSatellites.hidden = !detail;
  const text = detail ? 'Earth satellites · ' + detail : '';
  if (dom.statusSatellites.textContent !== text) dom.statusSatellites.textContent = text;
}

void applySatelliteVisibility(); // Browsers may restore the switch on reload.

function updateEarthSatellites() {
  if (earthView?.active) {
    // The Earth view owns the camera, the clock and Earth navigation.
    satelliteView?.release();
    return;
  }
  if (earthSatellites?.group.visible) {
    earthSatellites.update(simState.julianDate, {
      camera, viewportHeight: renderer.domElement.clientHeight, earthScale: earthApproach?.scale,
    });
    updateSatelliteStatus();
  }
  // After the markers are placed: the 3D models and the follow camera take their positions from them.
  satelliteView?.update(renderer.domElement.clientHeight);
}

// ── Moon Quick Views ─────────────────────────────────────────────────────────

/** Keeps the camera above the Moon's highest terrain, 10.8 km over the reference sphere. */
const MOON_MIN_CAMERA_ALTITUDE_KM = 11;

function viewMoonAtAltitude(altitudeKm: number) {
  const node = earthMoon && bodyNodes.get(earthMoon.id);
  if (!earthMoon?.radiusKm || !node) return;
  // A close-up holds the scale switch at true scale. Hand it back before this view reads it.
  satelliteView?.release();
  earthNavigation?.release();
  if (!dom.toggleMoons.checked) {
    dom.toggleMoons.checked = true;
    applyMoonVisibility();
  }
  if (!simState.useRealisticScale) {
    dom.toggleRealisticScale.checked = true;
    simState.useRealisticScale = true;
    applyScaleMode();
    applySatelliteScale();
  }
  explorer.setPreferredBody(earthMoon.id);
  simState.focusedBodyId = simState.followBodyId = earthMoon.id;
  node.getWorldPosition(tempVec);
  const towardSun = tempVec.clone().negate().normalize();
  const offset = camera.position.clone().sub(controls.target).normalize();
  // Arriving over the night side would show nothing.
  if (offset.dot(towardSun) < 0.3) offset.copy(towardSun).add(new Vector3(0, 0, 0.35)).normalize();
  controls.minDistance = (earthMoon.radiusKm + MOON_MIN_CAMERA_ALTITUDE_KM) / AU_KM;
  controls.target.copy(tempVec);
  camera.position.copy(tempVec).addScaledVector(offset, (earthMoon.radiusKm + altitudeKm) / AU_KM);
  controls.update();
  updateCameraMode('follow', earthMoon.id);
}

// ── Scale Mode ───────────────────────────────────────────────────────────────

function applyScaleMode() {
  // The checkbox has changed the base radius, but the last displayed pose still
  // describes the old conversion. Preserve both endpoints, including any pan.
  const prior = earthApproach?.scale;
  const preserve = prior && earthTree && (simState.focusedBodyId === 'earth' ||
    prior.distanceKm < 12 * EARTH_RADIUS_KM);
  if (preserve) {
    const centre = earthTree.group.getWorldPosition(new Vector3());
    const eye = earthLocalKm(camera.position, centre, prior);
    const target = earthLocalKm(controls.target, centre, prior);
    const next = earthScaleAtKm(eye.length(), bodyBaseRadiusAu(earthBody));
    earthWorldAu(eye, centre, next, camera.position);
    earthWorldAu(target, centre, next, controls.target);
    controls.minDistance = planetViewDistances(next.radiusAu).minimum;
    camera.updateMatrixWorld();
  }
  if (!earthApproach) for (const body of catalog.bodies) {
    const mesh = bodyMeshes.get(body.id);
    if (!mesh) continue;
    if (mesh.userData.isQuadtree) {
      mesh.userData.quadtree.setRadius(bodyBaseRadiusAu(body));
    } else {
      mesh.scale.setScalar(bodyBaseRadiusAu(body));
    }
  }
  if (!earthApproach) sunCtrl.onScaleChange();
  // Notify belt renderers so asteroids use physical sizes in realistic mode
  asteroidBeltRenderer.setScaleMode(simState.useRealisticScale);
  kuiperBeltRenderer.setScaleMode(simState.useRealisticScale);
  applyBeltVisibility();
  applyMoonOrbitLineDisplay();
  if (earthApproach) earthApproach.apply();
  else applyMoonAltitudeDisplay();
  if (!preserve && simState.focusedBodyId) focusBody(simState.focusedBodyId, true);
}

// ── Body Rotations ───────────────────────────────────────────────────────────

function updateBodyRotations(julianDate: number) {
  const elapsedSeconds = (julianDate - J2000_JD) * 86_400;
  for (const body of catalog.bodies) {
    const spinGroup = bodySpinGroups.get(body.id);
    if (!spinGroup) continue;
    // Do not superimpose the catalog's scalar spin on already-oriented solar layers.
    if (body.id === 'sun') {
      sunCtrl.updateSurfaceFrame(julianDate);
      continue;
    }
    for (const child of spinGroup.children) {
      if (child.userData.lockBodySpin) continue;
      const rotH = child.userData.rotationPeriodHours ?? body.rotationPeriodHours;
      if (!Number.isFinite(rotH) || Math.abs(rotH) < 0.01) continue;
      const offset = Number.isFinite(child.userData.rotationOffsetRad)
        ? child.userData.rotationOffsetRad
        : ((body.rotationPhaseDeg ?? 0) * Math.PI) / 180;
      applyBodySpin(child, elapsedSeconds, rotH, offset);
    }
  }
}

// ── Scene Body Positions ─────────────────────────────────────────────────────

function updateModelLocally(deltaSeconds: number) {
  model.update(simState.julianDate);
}

function applyLatestWorkerSnapshot() {
  const message = modelWorkerController.latestState;
  if (!message || !modelWorkerController.ready) return false;
  if (message.sequence <= lastModelWorkerAppliedSequence) return false;

  // Never let a delayed worker response freeze or rewind the scene. At most
  // three animation frames of simulation-time skew are accepted; otherwise the
  // main-thread fallback computes the current state and the worker catches up.
  const maxSnapshotAgeDays = Math.max(1e-6, Math.abs(simState.timeScaleDaysPerSec) * 0.05);
  if (Math.abs(simState.julianDate - message.tickJd) > maxSnapshotAgeDays) {
    lastModelWorkerAppliedSequence = message.sequence;
    return false;
  }

  const { bodies, availability } = currentEarthWorkerState(message, simState.julianDate, model, modelWorkerIndexContract, earthMoon?.id);
  const expectedCount = modelWorkerBodyCount;
  if (bodies.length !== expectedCount * MODEL_WORKER_RECORD_SIZE) return false;
  if (!isValidModelWorkerAvailabilityArray(availability, expectedCount)) return false;

  modelWorkerPositionsDirty.fill(0);

  for (let i = 0; i < expectedCount; i += 1) {
    if (availability[i] !== 1) continue;
    const record = i * MODEL_WORKER_RECORD_SIZE;
    modelWorkerWorldX[i] = bodies[record];
    modelWorkerWorldY[i] = bodies[record + 1];
    modelWorkerWorldZ[i] = bodies[record + 2];
    modelWorkerWorldVx[i] = bodies[record + 3];
    modelWorkerWorldVy[i] = bodies[record + 4];
    modelWorkerWorldVz[i] = bodies[record + 5];
    modelWorkerPositionsDirty[i] = 1;
  }

  for (let workerIndex = 0; workerIndex < expectedCount; workerIndex += 1) {
    const sourceIndex = modelWorkerSourceIndexByIndex[workerIndex];
    const body = catalog.bodies[sourceIndex];
    if (!body) continue;

    const stateAvailable = modelWorkerPositionsDirty[workerIndex] === 1;
    const state = model.getState(body.id);
    if (state) state.available = stateAvailable;

    const node = bodyNodes.get(body.id);
    const orbitLine = orbitLineByBodyId.get(body.id);
    if (orbitLine) {
      orbitLine.userData.stateAvailable = stateAvailable;
      orbitLine.visible = stateAvailable && dom.toggleOrbits.checked && (showMoons || body.type !== 'moon');
    }
    if (!stateAvailable) {
      if (node) node.visible = false;
      continue;
    }

    const wx = modelWorkerWorldX[workerIndex];
    const wy = modelWorkerWorldY[workerIndex];
    const wz = modelWorkerWorldZ[workerIndex];
    const vx = modelWorkerWorldVx[workerIndex];
    const vy = modelWorkerWorldVy[workerIndex];
    const vz = modelWorkerWorldVz[workerIndex];

    // Update the model independently of rendering reachability. A missing
    // scene node must never turn a valid propagated state into a frozen one.
    if (state) {
      state.worldPosition.set(wx, wy, wz);
      state.worldVelocity.set(vx, vy, vz);

      const parentIndex = modelWorkerParentIndexByIndex[workerIndex];
      if (parentIndex >= 0 && modelWorkerPositionsDirty[parentIndex]) {
        state.relativePosition.set(
          wx - modelWorkerWorldX[parentIndex],
          wy - modelWorkerWorldY[parentIndex],
          wz - modelWorkerWorldZ[parentIndex]
        );
        state.relativeVelocity.set(
          vx - modelWorkerWorldVx[parentIndex],
          vy - modelWorkerWorldVy[parentIndex],
          vz - modelWorkerWorldVz[parentIndex]
        );
      } else {
        state.relativePosition.set(wx, wy, wz);
        state.relativeVelocity.set(vx, vy, vz);
      }
    }

    if (!node) continue;

    if (body.parentId) {
      if (body.parentId === 'sun') {
        node.position.set(wx, wy, wz);
      } else {
        const parentIndex = modelWorkerParentIndexByIndex[workerIndex];
        if (parentIndex >= 0 && modelWorkerPositionsDirty[parentIndex]) {
          node.position.set(
            wx - modelWorkerWorldX[parentIndex],
            wy - modelWorkerWorldY[parentIndex],
            wz - modelWorkerWorldZ[parentIndex]
          );
        } else {
          node.position.set(wx, wy, wz);
        }
      }
    } else {
      node.position.set(wx, wy, wz);
    }

    node.visible = body.type === 'moon' ? showMoons : true;

  }

  lastModelWorkerAppliedSequence = message.sequence;
  return true;
}

function updateModelState(deltaSeconds: number) {
  let snapshotApplied = false;

  // Even an accepted sub-frame of ephemeris lag is many ship lengths in a close chase view.
  if (modelWorkerController.ready && !flight?.active) {
    try {
      modelWorkerController.tick(deltaSeconds);
      if (modelWorkerController.latestState) {
        snapshotApplied = applyLatestWorkerSnapshot();
      }
    } catch (error) {
      console.warn('[modelWorker] falling back after snapshot failure:', error);
      modelWorkerController.fail('snapshot application failed');
    }
  }

  if (snapshotApplied) {
    return true;
  }

  updateModelLocally(deltaSeconds);
  applyModelSceneAndStateFallback();
  return true;
}

function updateSceneBodiesFromWorkerSnapshot() {
  if (!modelWorkerController.ready || !modelWorkerController.latestState) return false;
  return applyLatestWorkerSnapshot();
}

function applyModelSceneAndStateFallback() {
  updateSceneBodiesFromModel({
    catalog: sceneCatalog,
    model,
    bodyNodes,
    showMoons
  });
  for (const body of catalog.bodies) {
    const orbitLine = orbitLineByBodyId.get(body.id);
    if (!orbitLine) continue;
    const stateAvailable = model.getState(body.id)?.available !== false;
    orbitLine.userData.stateAvailable = stateAvailable;
    orbitLine.visible = stateAvailable && dom.toggleOrbits.checked && (showMoons || body.type !== 'moon');
  }
}

function updateSceneBodies() {
  if (modelWorkerController.ready && modelWorkerController.latestState) {
    updateSceneBodiesFromWorkerSnapshot();
  } else {
    applyModelSceneAndStateFallback();
  }
}

// ── Resize & Clip Planes ─────────────────────────────────────────────────────

function updateCameraClipPlanes() {
  const rangeAu = Math.max(1e-9, camera.position.distanceTo(controls.target));
  // Overview maps must fade independently of physical belt bodies and layer switches.
  asteroidDensityBand?.updateView(camera.position, rangeAu);
  kuiperDensityBand.updateView(camera.position, rangeAu);
  let near = 0.0001;
  let far = 20_000;
  if (flight?.following) {
    near = Math.min(5e-5, rangeAu * .08);
  } else if (satelliteView?.following) {
    near = Math.min(5e-5, satelliteView.nearestForegroundAu * 0.5, rangeAu * 0.5);
  } else if (simState.useRealisticScale && rangeAu < 0.08) {
    near = Math.max(5e-9, Math.min(5e-5, rangeAu * 0.00035));
    far = Math.max(0.45, Math.min(120, rangeAu * 4_200));
  }
  // The former fixed floors could clip the entire visible disk of small moons.
  if (!flight?.following) near = Math.max(1e-12, Math.min(near, rangeAu * 0.01));
  if (camera.near !== near || camera.far !== far) {
    camera.near = near;
    camera.far = far;
    camera.updateProjectionMatrix();
  }
}

const resolution = bindGraphicsResolution(
  dom.resolution, dom.resolutionSize, runtimeUiConfig, renderer.getContext(), resizeRenderer, startup.signal
);
function resizeRenderer(openingInterior = false) {
  if (startup.signal.aborted || !recovery.available) return;
  const w = dom.canvas.clientWidth;
  const h = dom.canvas.clientHeight;
  if (w <= 0 || h <= 0) return;
  const requested = renderPixelRatio(runtimeUiConfig, window.devicePixelRatio);
  // Flights keep running in the background while Solar System or Earth owns the camera.
  const inFlight = workspace?.active === 'starship' && !!flight?.active;
  // The interior draws on a separate canvas. Avoid two supersampled buffers while aboard.
  const pixelRatio = inFlight && (openingInterior || flight?.aboard)
    ? Math.min(1, requested)
    : resolution.ratio(requested, w, h, inFlight, !!flight?.piloting);
  const ratioChanged = renderer.getPixelRatio() !== pixelRatio;
  const aspectChanged = camera.aspect !== w / h;
  if (ratioChanged && (inFlight || runtimeUiConfig.renderScale === 2)) {
    // A smaller viewport can lift a limit. Never apply its higher ratio to the old size.
    renderer.setDrawingBufferSize(w, h, pixelRatio);
  } else {
    if (ratioChanged) renderer.setPixelRatio(pixelRatio);
    if (dom.canvas.width !== Math.floor(w * pixelRatio) || dom.canvas.height !== Math.floor(h * pixelRatio) || aspectChanged) {
      renderer.setSize(w, h, false);
    }
  }
  if (aspectChanged) {
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resolution.report(pixelRatio < requested);
}
let rendererResizeFrame = 0;
const onWindowResize = () => resizeRenderer();
window.addEventListener('resize', onWindowResize);
startup.defer(() => window.removeEventListener('resize', onWindowResize));
startup.defer(() => {
  if (rendererResizeFrame) window.cancelAnimationFrame(rendererResizeFrame);
  rendererResizeFrame = 0;
});
resizeRenderer();
function queueRendererResize() {
  if (startup.signal.aborted || !recovery.available || rendererResizeFrame) return;
  rendererResizeFrame = window.requestAnimationFrame(() => {
    rendererResizeFrame = 0;
    resizeRenderer();
  });
}

const viewportResizeObserver = typeof ResizeObserver === 'undefined'
  ? null
  : new ResizeObserver(queueRendererResize);
if (viewportResizeObserver) startup.defer(() => viewportResizeObserver.disconnect());
viewportResizeObserver?.observe(dom.viewportShell);
viewportResizeObserver?.observe(dom.canvas);

refreshPanelLayout = () => { resizeRenderer(); queueRendererResize(); bodyPicker.refresh(); };

// ── UI Events ────────────────────────────────────────────────────────────────

const timeController = createTimeController({
  dom,
  simState,
  minTimeScale: MIN_TIME_SCALE_DAYS_PER_SEC,
  maxTimeScale: MAX_TIME_SCALE_DAYS_PER_SEC,
  currentJulianDate,
  formatJulianAsDate,
  onTimeJump: () => {
    flight?.onTimeJump();
    earthNavigation?.cancelPending();
    modelWorkerController.invalidateSnapshot();
    sunCtrl.maybeRefreshPhysics(Date.now(), true);
  },
  signal: startup.signal
});
timeController.bindUi();

function updatePlayButton() {
  const label = dom.togglePlay.querySelector('span');
  if (label) label.textContent = simState.paused ? 'Resume' : 'Pause';
  dom.togglePlay.dataset.paused = String(Boolean(simState.paused));
  dom.togglePlay.setAttribute('aria-pressed', String(Boolean(simState.paused)));
  dom.togglePlay.setAttribute(
    'aria-label',
    simState.paused ? 'Resume simulation' : 'Pause simulation'
  );
}

/** Idempotent: the observed label's jump button pauses and never resumes. */
function setPaused(paused: boolean) {
  simState.paused = paused;
  updatePlayButton();
}

dom.togglePlay.addEventListener('click', () => {
  setPaused(!simState.paused);
}, { signal: startup.signal });

const observedPfssClient = observedFieldLayer ? createObservedPfssClient({ baseUrl: backendBaseUrl }) : null;
const observedLabelRenderer = observedFieldLayer
  ? createObservedLabelRenderer(dom.observedFieldLabel, dom.observedFieldAnnouncer, () => {
    // Checked again on click: if the real time has left the window, nothing changes.
    const map = observedPfssClient?.state.accepted;
    const now = currentJulianDate();
    if (!map || now < map.valid_from_jd_tdb || now > map.valid_until_jd_tdb) return;
    timeController.jumpToNow();
    setPaused(true);
  })
  : null;
if (observedPfssClient) {
  dom.observedFieldControl.hidden = false;
  dom.toggleObservedField.addEventListener('change', () => {
    observedPfssClient.setEnabled(dom.toggleObservedField.checked);
  }, { signal: startup.signal });
  startup.defer(() => observedPfssClient.dispose());
}

function updateObservedField() {
  if (!observedPfssClient || !observedFieldLayer || !observedLabelRenderer) return;
  observedPfssClient.tick();
  const label = deriveObservedLabel({
    client: observedPfssClient.state,
    syntheticShown: dom.toggleMagneticField.checked,
    clockJdTdb: simState.julianDate,
    realJdTdb: currentJulianDate(),
    paused: Boolean(simState.paused),
    timeScaleDaysPerSec: simState.timeScaleDaysPerSec,
    speedText: dom.timeScaleValue.textContent ?? '',
  });
  observedFieldLayer.setSidecar(observedPfssClient.state.accepted);
  observedFieldLayer.setDrawn(label.drawLines);
  observedLabelRenderer.render(label);
  if (label.drawLines !== observedLinesDrawn) {
    observedLinesDrawn = label.drawLines;
    if (lastSolarStatus) renderSolarDataStatus(dom.statusSolar, withObservedChipPhrase(lastSolarStatus, observedLinesDrawn));
  }
}

dom.toggleOrbits.addEventListener('change', () => {
  const vis = dom.toggleOrbits.checked;
  for (const line of orbitLines) {
    line.visible = vis && line.userData.stateAvailable !== false;
  }
}, { signal: startup.signal });

dom.toggleLabels.addEventListener('change', () => {
  const vis = dom.toggleLabels.checked;
  for (const entry of labels) entry.sprite.visible = vis;
}, { signal: startup.signal });

dom.toggleMoons.addEventListener('change', applyMoonVisibility, { signal: startup.signal });
for (const toggle of [dom.toggleMinorMoonOrbits, dom.toggleMoons, dom.toggleOrbits]) {
  toggle.addEventListener('change', updateMinorMoonOrbits, { signal: startup.signal });
}
dom.toggleEarthSatellites.addEventListener('change', () => void applySatelliteVisibility(), { signal: startup.signal });
dom.toggleOrbits.addEventListener('change', () => void applySatelliteVisibility(), { signal: startup.signal });
for (const [button, altitudeKm] of [[dom.focusMoonSkim, 15], [dom.focusMoonLlo, 100], [dom.focusMoonNrho, 30_000]] as const) {
  button.addEventListener('click', () => viewMoonAtAltitude(altitudeKm), { signal: startup.signal });
}
for (const toggle of [dom.toggleAsteroids, dom.toggleKuiper]) {
  toggle.addEventListener('change', () => { applyBeltVisibility(); refillBodyList(); }, { signal: startup.signal });
}

dom.toggleRealisticScale.addEventListener('change', () => {
  simState.useRealisticScale = dom.toggleRealisticScale.checked;
  applyScaleMode();
}, { signal: startup.signal });

dom.toggleRealisticScale.addEventListener('change', applySatelliteScale, { signal: startup.signal });

dom.aiaChannel.addEventListener('change', () => {
  sunCtrl.setAiaChannelOverride(dom.aiaChannel.value);
}, { signal: startup.signal });

dom.zoomSensitivity.addEventListener('input', () => {
  const v = Number(dom.zoomSensitivity.value);
  if (Number.isFinite(v)) {
    controls.zoomSpeed = v;
    dom.zoomSensitivityValue.textContent = `${v.toFixed(2)}×`;
  }
}, { signal: startup.signal });

/** Points the camera, the body card and the body list at one body. */
function selectBody(bodyId: string, follow: boolean) {
  explorer.setPreferredBody(bodyId);
  simState.followBodyId = follow ? bodyId : null;
  focusBody(bodyId, true);
  updateBodyInfoPanel(bodyId);
  if ([...dom.bodyList.options].some((option) => option.value === bodyId)) {
    dom.bodyList.value = bodyId;
  }
  updateCameraMode(follow ? 'follow' : 'focus', bodyId);
}

dom.canvas.addEventListener('dblclick', (e) => {
  if (earthView?.active || flight?.piloting) return;
  const rect = dom.canvas.getBoundingClientRect();
  const ndcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  const ndcY = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  const raycaster = new Raycaster();
  raycaster.setFromCamera(new Vector2(ndcX, ndcY), camera);
  const targets = [...bodyMeshes].filter(([id, m]) => m.visible && bodyNodes.get(id)?.visible !== false).map(([, m]) => m);
  // Quadtree groups supply mean-sphere pick proxies; their GPU-displaced plane
  // children are deliberately excluded from CPU triangle raycasting.
  const hits = raycaster.intersectObjects(targets, false);
  if (hits.length > 0) {
    const bodyId = hits[0].object?.userData?.bodyId;
    if (bodyId) selectBody(bodyId, true);
  }
}, { signal: startup.signal });

flight = ownDisposable(createFlightController({
  state: simState, model, bodies: bodyById, parent: solarSystemGroup,
  mars: bodyNodes.get('mars'), camera, controls, canvas: dom.canvas,
  time: timeController, scale: dom.toggleRealisticScale, signal: startup.signal,
  setPaused, focusMars: () => selectBody('mars', true), focusSun: () => selectBody('sun', true),
  openView: view => workspace?.select(view),
  resizeInterior(interior) {
    // Release the boost before allocating the second buffer. Recheck even if boarding fails.
    resizeRenderer(true);
    queueRendererResize();
    return resolution.resizeInterior(interior);
  },
  setPilotPanel: panelController.setPilot,
  resizeViewport: resizeRenderer,
  setMobilePanel: open => { if (window.innerWidth <= 1100) panelController.setOpen(open); },
  onFlightChange: showShips,
  onLoading: (message, failed) => shipyard?.setBusy(message, failed),
}));
shipyard = createShipyard({
  shell: dom.viewportShell, backendOrigin: runtimeUiConfig.backendOrigin, signal: startup.signal,
  resolution: resolution.inspector,
  fly: ship => flight?.launch(ship),
});

satelliteView = ownDisposable(createSatelliteController({
  state: simState, camera, controls, time: timeController,
  scale: dom.toggleRealisticScale, signal: startup.signal,
  system: () => earthSatellites,
  // A launch opens the Starship view first, and leaving the Solar view releases the satellite.
  blocked: () => flight?.active ? 'End the flight before following a satellite.'
    : earthView?.active ? 'Leave the Earth view before following a satellite.' : null,
  flightOwnsClock: () => !!flight?.active,
  onRelease: () => updateCameraMode('free'),
  onFollow: (name) => {
    earthNavigation?.release();
    dom.statusFocus.textContent = `Following · ${name}`;
    dom.statusFocus.dataset.cameraMode = 'follow';
    for (const button of [dom.focusBody, dom.followBody, dom.clearFollow]) button.setAttribute('aria-pressed', 'false');
  },
  focusEarth: () => selectBody('earth', false),
}));

// ── Mission Planner ──────────────────────────────────────────────────────────

const routeGroup = new Group();
solarSystemGroup.add(routeGroup);
const routeTarget = { routeGroup, simState, statusRouteElement: dom.statusRoute };
function clearPlottedRoute() {
  clearRouteVisualization(routeTarget);
  dom.statusRoute.hidden = true;
}
startup.defer(clearPlottedRoute);
const planner = createPlannerController({
  dom, simState, model, plannerBodyIds: catalog.plannerBodyIds, bodyById,
  planners: {
    describeRoute: (route, bodies) => describeRoute(route as Parameters<typeof describeRoute>[0], bodies),
    ...createTrajectoryClient({ backendBaseUrl }),
  },
  routeApi: {
    // The arc stays at its computed endpoints; the bodies move on along their orbits.
    plotRoute: (route) => {
      if (startup.signal.aborted) return; // A reply that lands after shutdown has nothing to draw into.
      plotRoute({
        ...routeTarget, route, bodyById,
        buildTransferCurvePoints,
      });
      dom.statusRoute.hidden = false;
    },
    clearRouteVisualization: clearPlottedRoute,
  },
  dateUtils: { formatJulianAsDate, parseDateInputToJulian },
});
planner.fillPlannerSelects();
planner.bindPlannerUi(startup.signal);
dom.plannerOutput.textContent = 'No plotted route.';

// ── Trip Assistant ───────────────────────────────────────────────────────────

const agentLayerToggles: Record<AgentLayer, HTMLInputElement> = {
  orbits: dom.toggleOrbits, labels: dom.toggleLabels, magnetic_field: dom.toggleMagneticField,
  realistic_scale: dom.toggleRealisticScale, moons: dom.toggleMoons, asteroid_belt: dom.toggleAsteroids,
  kuiper_belt: dom.toggleKuiper, earth_satellites: dom.toggleEarthSatellites,
};
function setLayer(layer: AgentLayer, on: boolean) {
  if (earthView?.active) return;
  const toggle = agentLayerToggles[layer];
  if (toggle.disabled || toggle.checked === on) return;
  toggle.checked = on;
  toggle.dispatchEvent(new Event('change', { bubbles: true })); // the switch's own listeners do the work
}
const agentClient = createAgentClient({ backendBaseUrl });
// The box's controls stay disabled until the backend reports a configured model.
createPromptBox({
  dom: {
    section: elementById('trip-assistant'), status: elementById('assistant-status'), log: elementById('assistant-log'),
    card: elementById('assistant-card'), form: elementById('assistant-form'), input: elementById('assistant-prompt'),
    send: elementById('assistant-send'), clear: elementById('assistant-clear'),
  },
  enabled: agentClient.enabled,
  conversation: createAgentConversation(agentClient),
  app: {
    focus: (bodyId, follow) => {
      if (workspace && workspace.active !== 'solar') return null;
      const body = bodyById.get(bodyId);
      if (body?.type === 'moon') setLayer('moons', true);
      if (!body || bodyNodes.get(bodyId)?.visible !== true || model.getState(bodyId)?.available === false) return null;
      selectBody(bodyId, follow);
      return body.name;
    },
    // A running clock would leave the date at once, so the jump pauses it.
    setDate: (isoDate) => {
      const julianDate = parseDateInputToJulian(isoDate);
      if (julianDate === null) return;
      timeController.jumpTo(julianDate);
      simState.paused = true;
      updatePlayButton();
    },
    setLayer,
  },
  appState: () => {
    const date = formatJulianAsDate(simState.julianDate);
    return {
      // A clock run far past the calendar gives no date the backend accepts.
      date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null,
      focused: simState.focusedBodyId ?? null,
      layers: Object.fromEntries(
        Object.entries(agentLayerToggles).map(([layer, toggle]) => [layer, toggle.checked]),
      ) as Record<AgentLayer, boolean>,
    };
  },
  drawRoute: (shown) => {
    const { route, label, undrawn } = routeFor(shown, (bodyId, julianDate) => model.sampleBodyStateAt(bodyId, julianDate)?.position ?? null);
    clearPlottedRoute();
    if (route.legs.length) {
      const suffix = plotRoute({ ...routeTarget, route, bodyById, buildTransferCurvePoints });
      if (label) dom.statusRoute.textContent = label + suffix;
      dom.statusRoute.hidden = false;
    }
    return undrawn;
  },
  clearRoute: clearPlottedRoute,
  signal: startup.signal,
});

const experiment = ownDisposable(createExperimentController({ dom, sun: sunCtrl, resolveSelection: engineSelectionResolver(agnEngine) }));

// ── Initialize ───────────────────────────────────────────────────────────────

refillBodyList();
model.update(simState.julianDate);
if ('Worker' in window) modelWorkerController.start();
updateSceneBodies();
earthApproach?.apply(true);
// The checkbox may have changed while the startup catalog was loading.
applyScaleMode();
focusBody('sun', true);
updateCameraMode('focus', 'sun');
controls.update();
camera.lookAt(controls.target);
updateCameraClipPlanes();
updateBodyInfoPanel('sun');
updatePlayButton();

for (const line of orbitLines) {
  line.visible = Boolean((dom.toggleOrbits as HTMLInputElement | null)?.checked)
    && line.userData.stateAvailable !== false;
}
for (const entry of labels) entry.sprite.visible = Boolean((dom.toggleLabels as HTMLInputElement | null)?.checked);

sunCtrl.maybeRefreshPhysics(Date.now(), true);

resizeRenderer();

// ── Animation Loop ───────────────────────────────────────────────────────────

const frameLifecycle = createFrameLifecycle({
  stages: [
    { name: 'time', run: ({ deltaSeconds, foregroundSeconds }) => timeController.advanceLocalTime(deltaSeconds, foregroundSeconds) },
    { name: 'model', run: ({ deltaSeconds }) => updateModelState(deltaSeconds) },
    { name: 'flight', run: () => flight?.advance(simState.julianDate) },
    { name: 'rotations', run: () => { updateBodyRotations(simState.julianDate); faceMoonTowardEarth(); } },
    { name: 'asteroids', run: syncAsteroidBeltInputs },
    { name: 'kuiper', run: () => { kuiperBeltUpdater.update(simState.julianDate); } },
    // Solar rotation and wind follow the same date as the flight.
    { name: 'sun', run: ({ timestamp }) => sunCtrl.update(simState.julianDate, timestamp * 0.001) },
    // Ahead of render: picks the label's row and whether the real GONG lines are drawn.
    { name: 'observed-field', run: updateObservedField },
    // Together: the moon offset scales the positions this stage has just rewritten.
    { name: 'metric-display', run: () => {
      applyMetricDisplayOffsets(model, bodyNodes, sunCtrl.getWarpState());
      if (earthApproach) earthApproach.apply(true);
      else applyMoonAltitudeDisplay();
    } },
    { name: 'solar-refresh', run: () => sunCtrl.maybeRefreshPhysics() },
    { name: 'earth-terrain', run: ({ timestamp }) => terrainSession?.update(timestamp) },
    { name: 'follow', run: updateFollowTarget },
    { name: 'camera-actions', run: () => viewportCamera.applyPendingActions() },
    { name: 'controls', run: ({ deltaSeconds }) => {
      // OrbitControls.update() levels the camera even with input disabled.
      if (flight?.piloting) return;
      if (earthNavigation) earthNavigation.update(deltaSeconds);
      else controls.update();
    } },
    { name: 'moon-orbits', run: refreshMoonOrbitLines },
    { name: 'earth-scale', run: () => { earthApproach?.apply(); } },
    { name: 'satellites', run: updateEarthSatellites },
    { name: 'clip-planes', run: updateCameraClipPlanes },
    { name: 'earth-depth', run: applyEarthDepth },
    ...[...bodyMeshes.entries()].filter(([, mesh]) => mesh.userData.isQuadtree).map(([bodyId, mesh]) => {
      const sunWorldPos = new Vector3(0, 0, 0);
      const planetWorldPos = new Vector3();
      const meshInverse = new Matrix4();
      return {
        name: `quadtree:${bodyId}`,
        run: () => {
          mesh.userData.quadtree.update();
          sunWorldPos.set(0, 0, 0);
          bodyMeshes.get('sun')?.getWorldPosition(sunWorldPos);
          mesh.getWorldPosition(planetWorldPos);
          const sunDirWorld = sunWorldPos.sub(planetWorldPos).normalize();
          meshInverse.copy(mesh.matrixWorld).invert();
          const sunLocalDir = sunDirWorld.transformDirection(meshInverse).normalize();
          mesh.userData.quadtree.setLightDirection(sunLocalDir);
        }
      };
    }),
    { name: 'earth-surface', run: updateEarthSurface },
    { name: 'background', run: () => { backgroundStars.position.copy(camera.position); } },
    { name: 'labels', run: updateLabels },
    { name: 'render', run: () => {
      if (shipyard?.inspecting) return;
      if (!flight?.renderInterior()) {
        if (earthDepth) earthDepth.render();
        else renderer.render(scene, camera);
      }
    } },
    { name: 'pilot-hud', run: () => flight?.renderPilotHud() },
    { name: 'hud', run: () => timeController.updateHud() },
    { name: 'body-info', run: ({ timestamp }) => refreshBodyInfoDistance(timestamp) },
    { name: 'moon-status', run: ({ timestamp }) => refreshMoonStatus(timestamp) },
    { name: 'zoom-status', run: updateZoomStatus }
  ]
});

startup.defer(() => frameLifecycle.dispose());

try {
  // The source-selected complete scene is final before shader compilation.
  if (startup.signal.aborted || !recovery.available) return;
  syncAsteroidBeltInputs();
  earthApproach?.apply();
  earthTree?.update();
  updateEarthSurface();
  await warmupRenderer(renderer, scene, camera, { signal: startup.signal });
  if (startup.signal.aborted || !recovery.available) return;
  updateLabels();
  renderer.render(scene, camera);
  // Network and GPU staging must never hold up the first solar frame.
  if (earthTree && earthFeatures.lighting) {
    earthLighting = ownDisposable(createEarthLighting(renderer, earthTree, startup.signal));
  }
  if (earthTree && earthFeatures.terrain) {
    terrainSession = ownDisposable(startEarthTerrain(renderer, earthTree, dom.canvas, startup.signal,
      earthFeatures.tiles ? startFineTerrain : undefined));
  }
  startWorkspace();
  frameLifecycle.start();
  flight?.startFromUrl(new URLSearchParams(location.search));
} catch (error) {
  if (startup.signal.aborted || !recovery.available) return;
  console.error('[visualization] shader initialization failed:', error);
  recovery.reportFailure('The visualization could not finish preparing its graphics. Reload the visualization to try again.');
}

}

void startSimulation().catch((error) => {
  if (startup.signal.aborted || !recovery.available) return;
  console.error('[visualization] initialization failed:', error);
  recovery.reportFailure('The visualization could not start. WebGL may be unavailable or the application configuration may be invalid. Enable graphics acceleration or try another supported browser, then reload.');
});

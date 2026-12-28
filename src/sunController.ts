import { Group } from 'three';
import {
  applySolarGeometryFrame, solarFrameToEclipticMatrix, solarSurfaceToEclipticMatrix, type SolarFrameContext
} from './frontend/features/solar/solarFrame';
import {
  validatedSolarLayerFrames, solarFeaturesInBodyFrame, solarFeaturesInSurfaceFrame, solarFlareParamsInSurfaceFrame,
  solarHolesInSurfaceFrame, type SolarLayerFrames, type SolarGeometryLayer
} from './frontend/features/solar/solarGeometryContract';
import type {
  BufferGeometry,
  Camera,
  Mesh,
  Object3D,
  Points,
  PointsMaterial,
  ShaderMaterial,
  Sprite,
  Texture,
  TextureLoader
} from 'three';
import { J2000_JD } from './constants';
import {
  HEALTH_PROBE_TIMEOUT_MS,
  SOLAR_PHYSICS_ERROR_BACKOFF_MS,
  SOLAR_PHYSICS_POLL_INTERVAL_MS,
  SolarPhysicsClient,
  type SolarPhysicsStatePayload
} from './frontend/features/solar/solarPhysicsClient';
import {
  SolarRealtimeClient,
  observationStateFromSolarRealtime
} from './frontend/features/solar/solarRealtimeClient';
import {
  createSunSurfaceMaterial,
  createSunGlow,
  createSunCoronaShell,
  createSunEruptionLayer,
  setSunGlowScale as setSunGlowScaleImpl,
  setSunEruptionBaseRadius as setSunEruptionBaseRadiusImpl,
  clearSunCoronalLoops as clearSunCoronalLoopsImpl,
  updateSunCoronalLoopsFromBlendView as updateSunCoronalLoopsFromBlendViewImpl,
  clearSunParkerSpiralLines as clearSunParkerSpiralLinesImpl,
  updateSunParkerSpiralFromPhysicsState as updateSunParkerSpiralFromPhysicsStateImpl,
  createSolarWindLayer,
  discardSolarWindFlights,
  updateSolarWindLayer,
  updateSunEruptionLayerFromBlendView,
  setSunObservationTexture,
  updateSunMaterialUniforms,
  updateSunspotUniforms,
  readSunspotSeeds,
  blendSunspotUniforms,
  readCoronalHoles,
  blendCoronalHoleUniforms,
  updateSunFlaresUniforms,
  createChromosphereLayer,
  updateChromosphereLayer,
  createTransitionRegionShell,
  updateTransitionRegionShell
} from './frontend/features/solar/sunVisuals';
import { SolarFlareManager } from './frontend/features/solar/solarFlares';
import { CORONAL_LINE_COUNT } from './frontend/features/solar/solarFeatureSlots';
import { createSolarMagneticTransition } from './frontend/features/solar/solarMagneticTransition';
import {
  clampUnit,
  finiteOrNull,
  normalizeSolarFeatureSetFromState as normalizeSolarFeatureSetFromStateImpl,
  buildSolarFeatureBlendView as buildSolarFeatureBlendViewImpl,
  materializeSolarFeatureSetFromBlendView as materializeSolarFeatureSetFromBlendViewImpl,
  SolarEase,
  solarBlendProgress,
  type SolarFeatureBlendView,
  type SolarFeatureSet
} from './frontend/features/solar/solarFeatureBlending';
import { createGWVisualization } from './frontend/features/solar/gravitationalWaves';
import { createWarpSlipstreamVisualization } from './frontend/features/superluminal-modeling/warpSlipstreamVisuals';
import { createAgnShockwaveEngine, type AgnEventOptions } from './frontend/features/superluminal-modeling/agnShockwaveEngine';
import {
  buildAiaProxyTextureUrl,
  deriveSunObservationControls,
  inspectAiaObservationChannel,
  pickAiaObservationChannel,
  type SolarObservationPhysicsStateLike
} from './frontend/features/solar/solarObservationTexture';
import type { ObservedFieldLayer } from './frontend/features/solar/observedFieldLayer';
import {
  describeSolarDataStatus,
  solarStateLagLabelDays,
  type SolarDataSourceStatus
} from './frontend/features/solar/solarDataStatus';

type GwDisplayer = ReturnType<typeof createGWVisualization>;
type WarpDisplayer = ReturnType<typeof createWarpSlipstreamVisualization>;
type AgnEngine = ReturnType<typeof createAgnShockwaveEngine>;

export interface CreateSunControllerOptions {
  camera: Camera;
  simState: { julianDate: number; showSolarWind?: boolean; sunTimeScaleDaysPerSec?: number; [key: string]: unknown };
  backendBaseUrl: () => string;
  configureLoadedTexture: (texture: Texture) => void;
  observationTextureLoader: TextureLoader;
  getSunRadiusAu: () => number;
  isMagneticFieldEnabled: () => boolean;
  onSolarDataStatus?: (status: SolarDataSourceStatus) => void;
  /** Active samples before projection. Null is off, zero means no admitted wind. */
  onSolarWindCount?: (count: number | null) => void;
  /** The real GONG field lines (ADR 0009); absent unless VITE_SOLAR_OBSERVED_PFSS=1. */
  observedFieldLayer?: ObservedFieldLayer | null;
}

const TWO_PI = Math.PI * 2;
/** Every backend snapshot change eases in over this long, independent of the poll interval (H2.9). */
const SOLAR_BLEND_MS = 1_500;
// Leave room for both snapshots, including departing paths, on every redraw and restart.
const SOLAR_FEATURE_LIMIT = 480;

/**
 * No global bypass: independently admitted synthetic layers use explicit frame contracts.
 * Untagged and observed-native geometry remains disabled, including legacy callers.
 */
export const BACKEND_GEOMETRY_VALIDATED = false;
const CYCLE_25_START_JD = 2_458_849.5;
const CYCLE_LENGTH_MONTHS = 132.0;
const MEAN_MONTH_DAYS = 30.44;
const HATHAWAY_B = 54.0;
const HATHAWAY_C = 0.71;

function hathawayRaw(tMonths: number, b = HATHAWAY_B, c = HATHAWAY_C): number {
  if (!Number.isFinite(tMonths) || tMonths <= 0) return 0;
  const ratio = tMonths / Math.max(1e-6, b);
  const ratio2 = ratio * ratio;
  const ratio3 = ratio2 * ratio;
  const denom = Math.exp(ratio2) - c;
  if (denom <= 1e-12) return 0;
  return ratio3 / denom;
}

function hathawayPeakMonths(b: number, c: number): number {
  // For s=(t/b)^2 the stationary point satisfies exp(s)*(3-2*s)=3*c.
  // The textbook b*sqrt(1.5) is valid only for c=0, not our c=0.71.
  let lo = 0.5;
  let hi = 1.5;
  for (let iteration = 0; iteration < 60; iteration += 1) {
    const mid = (lo + hi) / 2;
    if (Math.exp(mid) * (3 - 2 * mid) > 3 * c) lo = mid;
    else hi = mid;
  }
  return b * Math.sqrt((lo + hi) / 2);
}

const HATHAWAY_PEAK_MONTHS = hathawayPeakMonths(HATHAWAY_B, HATHAWAY_C);

export function hathawayNormalized(tMonths: number, b = HATHAWAY_B, c = HATHAWAY_C): number {
  const tPeak = b === HATHAWAY_B && c === HATHAWAY_C ? HATHAWAY_PEAK_MONTHS : hathawayPeakMonths(b, c);
  const peak = hathawayRaw(tPeak, b, c);
  if (peak <= 1e-12) return 0;
  return Math.max(0, Math.min(1, hathawayRaw(tMonths, b, c) / peak));
}

export function fallbackSolarActivityFromJulianDate(julianDate: number): number {
  const cycleDays = CYCLE_LENGTH_MONTHS * MEAN_MONTH_DAYS;
  const cycleOffsetDays = ((julianDate - CYCLE_25_START_JD) % cycleDays + cycleDays) % cycleDays;
  const tMonths = cycleOffsetDays / MEAN_MONTH_DAYS;
  // Preserve the dying tail of the preceding cycle across the modulo boundary.
  const hathaway = hathawayNormalized(tMonths) + hathawayNormalized(tMonths + CYCLE_LENGTH_MONTHS);
  const rotationMod = 0.5 + 0.5 * Math.sin(((julianDate - J2000_JD) / 27.2753) * TWO_PI + 0.17);
  const activity = 0.06 + hathaway * 0.82 + rotationMod * 0.1;
  return Math.max(0.02, Math.min(0.98, activity));
}

export function resolveMagneticFieldActivity(
  activityOverride: unknown,
  stateActivity: unknown,
): number {
  return clampUnit(
    finiteOrNull(activityOverride)
      ?? finiteOrNull(stateActivity)
      ?? 0.5,
  );
}

/**
 * Factory that encapsulates all sun-model state, rendering, and backend polling.
 *
 * Dependencies are injected so main.js stays lean:
 *   camera                     – THREE.Camera (Parker spiral fade)
 *   simState                   – { julianDate, useRealisticScale, showSolarWind, … }
 *   backendBaseUrl             – () => string
 *   configureLoadedTexture     – (texture) => void
 *   observationTextureLoader   – THREE.TextureLoader instance
 *   getSunRadiusAu             – () => number (current sun render radius)
 *   isMagneticFieldEnabled     – () => boolean
 *   onSolarDataStatus          – (status) => void, called after every refresh attempt and image load,
 *                                and at most twice a second while the drawn state's lag label changes
 */
export function createSunController({
  camera,
  simState,
  backendBaseUrl,
  configureLoadedTexture,
  observationTextureLoader,
  getSunRadiusAu,
  isMagneticFieldEnabled,
  onSolarDataStatus,
  onSolarWindCount,
  observedFieldLayer = null
}: CreateSunControllerOptions) {
  let sunSurfaceMaterial: ShaderMaterial | null = null;
  let sunCoronaMaterial: ShaderMaterial | null = null;
  let sunSpinGroup: Group | null = null;
  let solarLayerFrames: SolarLayerFrames = {};
  let sunGlowSprite: Sprite | null = null;
  let sunEruptionLayer: Points | null = null;
  let sunChromosphereLayer: Points | null = null;
  let sunCoronaMesh: Mesh<BufferGeometry, ShaderMaterial> | null = null;
  let sunFlareGroup: Group | null = null;
  let solarFlareManager: SolarFlareManager | null = null;
  let magneticField: ReturnType<typeof createSolarMagneticTransition> | null = null;
  let sunCoronalLoopGroup: Group | null = null;
  let sunParkerSpiralGroup: Group | null = null;
  let sunSolarWindLayer: Points | null = null;
  let windFrame: SolarFrameContext | undefined;
  let windJulianDate: number | undefined;
  let publishedWindCount: number | null = null;
  let sunTransitionRegionMesh: Mesh<BufferGeometry, ShaderMaterial> | null = null;

  let gwDisplayer: GwDisplayer | null = null;
  let warpDisplayer: WarpDisplayer | null = null;
  let agnEngine: AgnEngine | null = null;

  let solarPhysicsState: SolarPhysicsStatePayload | null = null;
  /** Epoch of the backend state the stale-state policy removed, for the chip (H2.7). */
  let clearedSolarEpochJdTdb: number | null = null;
  /** Layer frames of a removed state whose loops and eruptions are still fading out. */
  let fadingSolarLayerFrames: SolarLayerFrames = {};
  let publishedLagLabelDays: number | null = null;
  let lastStatusPublishMs = Number.NEGATIVE_INFINITY;
  let lagLimitRateDaysPerSec = 0;
  /** A state was dropped for lagging the clock: the next refresh tick asks for the current epoch. */
  let currentSolarStateWanted = false;
  let solarPhysicsFeatureSetCurrent: SolarFeatureSet | null = null;
  let solarPhysicsFeatureSetTarget: SolarFeatureSet | null = null;
  let queuedFeatureSet: SolarFeatureSet | null = null;
  let solarPhysicsBlendStartMs = 0;
  let solarPhysicsRefreshInFlight = false;
  let solarPhysicsRefreshGeneration = 0;
  let solarPhysicsNextRefreshMs = 0;
  let solarDeliveryDisposed = false;

  let solarObservationTexture: Texture | null = null;
  let solarObservationTextureImageId: string | null = null;
  let solarObservationTextureChannel: string | null = null;
  let solarObservationTextureLoadInFlight = false;
  let solarObservationTextureLastLoadMs = 0;
  let userAiaChannelOverride: string | null = null;
  let solarObservationFailedChannel: string | null = null;
  let lastTimeSec: number | null = null;
  let lastJulianDate: number | null = null;
  let decorativeTimeSec = 0;
  /** Days the drawn Sun is ahead of the simulation date. Zero except during a flight. */
  let sunLapseDays = 0;
  // Restarted when a snapshot is applied or an image is bound or revoked (H2.9).
  const activityEase = new SolarEase();
  const observationBlendEase = new SolarEase();
  const observationEmissionEase = new SolarEase();
  const proceduralHoleEase = new SolarEase();
  // Spot seeds and holes drawn when the snapshot last changed, blended from for SOLAR_BLEND_MS.
  let spotSeedsBefore: ReturnType<typeof readSunspotSeeds> = null;
  let coronalHolesBefore: ReturnType<typeof readCoronalHoles> = null;
  let surfaceBlendStartMs = 0;

  const solarPhysicsClient = new SolarPhysicsClient({
    baseUrl: backendBaseUrl,
    maxFeatures: 180,
    fidelity: 'high',
    forcing: 'hybrid',
    liveData: true
  });
  const solarRealtimeClient = new SolarRealtimeClient({
    baseUrl: backendBaseUrl
  });
  // The longest a running clock waits for its next snapshot through one failed poll: a poll, the
  // failed request itself (its timeout and up to two /health probes), the error backoff (at least a
  // poll) and the replacement's own latency (up to a timeout). 104 s with the defaults.
  const solarReplacementGapSec = (({ pollIntervalMs, timeoutMs }) => (
    pollIntervalMs + timeoutMs + 2 * HEALTH_PROBE_TIMEOUT_MS
      + Math.max(pollIntervalMs, SOLAR_PHYSICS_ERROR_BACKOFF_MS) + timeoutMs
  ) / 1000)(solarPhysicsClient.status());

  function publishSolarDataStatus() {
    const clientStatus = solarPhysicsClient.status();
    const stateLagDays = solarStateLagDays();
    publishedLagLabelDays = solarStateLagLabelDays(stateLagDays);
    lastStatusPublishMs = performance.now();
    const status = describeSolarDataStatus({
      lastSuccessMs: clientStatus.lastSuccessMs,
      lastFailure: clientStatus.lastFailure,
      epochRangeBlocked: clientStatus.epochRangeBlocked,
      timeoutMs: clientStatus.timeoutMs,
      backendBaseUrl: backendBaseUrl(),
      pageOrigin: globalThis.location?.origin ?? '',
      payload: solarPhysicsState,
      geometryFromBackend: Object.keys(solarLayerFrames).length > 0,
      displayedImageChannel: solarObservationTexture ? solarObservationTextureChannel : null,
      failedImageChannel: solarObservationFailedChannel,
      stateLagDays,
      clearedEpochJdTdb: clearedSolarEpochJdTdb
    });
    onSolarDataStatus?.(status);
  }

  publishSolarDataStatus();

  // ── internal helpers ─────────────────────────────────────────────────────

  function geometryStateFor(layer: SolarGeometryLayer) {
    return solarLayerFrames[layer] ? solarPhysicsState : null;
  }

  function prefersReducedMotion() {
    return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  }

  function decorativeMotionSuppressed() {
    return simState.paused === true
      || Number(simState.timeScaleDaysPerSec ?? 1) <= 0
      || prefersReducedMotion();
  }

  /**
   * A flight slows the shared clock to between 1x and 3,600x real time, where the wind and the
   * Sun's rotation look frozen. The drawn Sun then keeps the slider's speed as an illustrative
   * time-lapse on the decorative clock, so pause and reduced motion hold it too. Everything it
   * turns moves together. Snapshot requests, their lag and all other bodies stay on the simulation
   * date, and so does the Sun while real GONG lines are drawn on it.
   */
  function sunLapses() {
    return simState.sunTimeScaleDaysPerSec !== undefined && !observedFieldLayer?.group.visible;
  }

  /** Days per second the drawn Sun gains on the simulation date. */
  function sunLapseGain() {
    return sunLapses() ? Math.max(0, simState.sunTimeScaleDaysPerSec! - Number(simState.timeScaleDaysPerSec)) : 0;
  }

  /** The date the Sun's rotation, field, loops and wind are drawn for. */
  function drawnSunJd(jdTdb = simState.julianDate) {
    return jdTdb + sunLapseDays;
  }

  /** A feature may flare once per snapshot. In a time-lapse, that is once per poll at the Sun's speed. */
  function flareLaunchEpoch(jdTdb: number) {
    if (sunLapseGain() === 0) return solarPhysicsState?.epoch_jd_tdb;
    const pollDays = simState.sunTimeScaleDaysPerSec! * SOLAR_PHYSICS_POLL_INTERVAL_MS / 1000;
    return Math.floor(drawnSunJd(jdTdb) / pollDays) * pollDays;
  }

  function publishWindCount(count: number | null) {
    if (publishedWindCount === count) return;
    publishedWindCount = count;
    onSolarWindCount?.(count);
  }

  function updateSolarWind(sunRadiusAu: number, scaleChanged = false) {
    if (!sunSolarWindLayer) return;
    const enabled = simState.showSolarWind === true;
    if (!enabled) sunSolarWindLayer.visible = false;
    // Hidden layers skip wind updates and uploads. Resume their flights
    // only if the same admitted snapshot survived the entire hidden interval.
    if (!sunSolarWindLayer.visible && windFrame && windFrame !== solarLayerFrames.parker) {
      discardSolarWindFlights(sunSolarWindLayer);
      windFrame = undefined;
    }
    if (!enabled) return publishWindCount(null);
    // Skip particle uploads at a fixed JD or with reduced motion. Each admitted
    // snapshot has a new Parker frame, so a replacement or withdrawal still draws.
    if (!scaleChanged && sunSolarWindLayer.visible && windFrame === solarLayerFrames.parker
        && (windJulianDate === drawnSunJd() || prefersReducedMotion())) return;
    windFrame = solarLayerFrames.parker;
    windJulianDate = drawnSunJd();
    updateSolarWindLayer(sunSolarWindLayer, geometryStateFor('parker'), sunRadiusAu, decorativeTimeSec, camera, windJulianDate);
    publishWindCount(sunSolarWindLayer.visible ? sunSolarWindLayer.geometry.drawRange.count : 0);
  }

  function updateSurfaceFrame(jdTdb: number) {
    if (!sunSpinGroup) return;
    sunSpinGroup.quaternion.setFromRotationMatrix(solarSurfaceToEclipticMatrix(drawnSunJd(jdTdb)));
    sunSpinGroup.userData.solarFrameOwner = 'sunController';
    for (const child of sunSpinGroup.children) {
      if (child.userData.lockBodySpin) continue;
      child.userData.lockBodySpin = true;
      child.quaternion.identity();
    }
  }

  function buildSolarFeatureBlendView() {
    if (solarPhysicsFeatureSetTarget && decorativeMotionSuppressed()) {
      solarPhysicsFeatureSetCurrent = queuedFeatureSet ?? solarPhysicsFeatureSetTarget;
      queuedFeatureSet = null;
      solarPhysicsFeatureSetTarget = null;
      solarPhysicsBlendStartMs = decorativeTimeSec * 1000;
    } else if (queuedFeatureSet && decorativeTimeSec * 1000 >= solarPhysicsBlendStartMs + SOLAR_BLEND_MS) {
      // Advance on the shared endpoint, keeping any elapsed fraction of the next blend.
      solarPhysicsFeatureSetCurrent = solarPhysicsFeatureSetTarget;
      solarPhysicsFeatureSetTarget = queuedFeatureSet;
      queuedFeatureSet = null;
      solarPhysicsBlendStartMs += SOLAR_BLEND_MS;
    }
    const bv = buildSolarFeatureBlendViewImpl({
      currentFeatureSet: solarPhysicsFeatureSetCurrent,
      targetFeatureSet: solarPhysicsFeatureSetTarget,
      blendStartMs: solarPhysicsBlendStartMs,
      blendDurationMs: SOLAR_BLEND_MS,
      // Snapshot interpolation is decorative, not transport/freshness time.
      nowMs: decorativeTimeSec * 1000,
      featureLimit: SOLAR_FEATURE_LIMIT
    });
    solarPhysicsFeatureSetCurrent = bv.nextCurrentFeatureSet;
    solarPhysicsFeatureSetTarget = bv.nextTargetFeatureSet;
    solarPhysicsBlendStartMs = bv.nextBlendStartMs;
    return bv;
  }

  function normalizeSolarFeatureSetFromState(physicsState: SolarPhysicsStatePayload | null) {
    // Loops and eruptions are kept in the Sun's body frame, so they turn with it between snapshots
    // and a blend never sweeps a region across the rotation between two snapshot epochs.
    return normalizeSolarFeatureSetFromStateImpl(
      solarFeaturesInBodyFrame(physicsState, solarLayerFrames.loops ?? solarLayerFrames.cme),
      simState.julianDate, SOLAR_FEATURE_LIMIT
    );
  }

  function materializeSolarFeatureSetFromBlendView(blendView: SolarFeatureBlendView) {
    return materializeSolarFeatureSetFromBlendViewImpl(blendView, simState.julianDate);
  }

  /** The snapshot behind the Sun changed: ease activity, spots and holes from what is drawn now. */
  function blendSnapshotFromShown() {
    activityEase.restart(decorativeTimeSec * 1000);
    proceduralHoleEase.restart(decorativeTimeSec * 1000);
    spotSeedsBefore = readSunspotSeeds(sunSurfaceMaterial);
    coronalHolesBefore = readCoronalHoles(sunCoronaMaterial);
    surfaceBlendStartMs = decorativeTimeSec * 1000;
  }

  function applySunObservationTextureToMaterials() {
    setSunObservationTexture({ sunSurfaceMaterial, observationTexture: solarObservationTexture });
    observationBlendEase.restart(decorativeTimeSec * 1000);
    observationEmissionEase.restart(decorativeTimeSec * 1000);
  }

  function revokeSolarObservationTexture() {
    const revokedTexture = solarObservationTexture;
    const hadObservationBinding = revokedTexture !== null
      || solarObservationTextureImageId !== null
      || solarObservationTextureChannel !== null;
    solarObservationTexture = null;
    solarObservationTextureImageId = null;
    solarObservationTextureChannel = null;
    if (hadObservationBinding) applySunObservationTextureToMaterials();
    if (revokedTexture && typeof revokedTexture.dispose === 'function') {
      revokedTexture.dispose();
    }
    if (hadObservationBinding) publishSolarDataStatus();
  }

  function loadedObservationMatches(
    selection: ReturnType<typeof pickAiaObservationChannel>
  ): boolean {
    return !!selection
      && !!solarObservationTexture
      && selection.imageId === solarObservationTextureImageId
      && selection.channel === solarObservationTextureChannel;
  }

  function getObservationState(): SolarObservationPhysicsStateLike | null {
    return observationStateFromSolarRealtime(solarRealtimeClient.latestState())
      ?? solarPhysicsState;
  }

  function getRenderableObservationState(
    nowMs = Date.now()
  ): SolarObservationPhysicsStateLike | null {
    return solarRealtimeClient.renderableObservationState(
      nowMs,
      userAiaChannelOverride
    );
  }

  // In Auto the image still loads, but the EUV tint applies only to a chosen wavelength (D4).
  function getActiveObservationChannel(textureUsable?: boolean) {
    if (!userAiaChannelOverride) return null;
    const usable = textureUsable ?? loadedObservationMatches(
      pickAiaObservationChannel(getRenderableObservationState(), undefined, userAiaChannelOverride)
    );
    return usable ? solarObservationTextureChannel : null;
  }

  function drawCoronalLoops(view: SolarFeatureBlendView, radius: number, channel = getActiveObservationChannel()) {
    // A cleared state's loops keep drawing while they fade out (H2.7).
    const loops = (solarLayerFrames.loops ?? fadingSolarLayerFrames.loops) ? view : null;
    updateSunCoronalLoopsFromBlendViewImpl(sunCoronalLoopGroup, loops, radius, CORONAL_LINE_COUNT, decorativeTimeSec, channel);
  }

  function drawEruptionMarkers(view: SolarFeatureBlendView, radius: number, activity: number) {
    updateSunEruptionLayerFromBlendView({
      sunEruptionLayer,
      blendView: (solarLayerFrames.cme ?? fadingSolarLayerFrames.cme) ? view : null,
      sunRadiusAu: radius,
      timeSec: decorativeTimeSec,
      activity
    });
  }

  function drawMagneticField(jd = drawnSunJd(), skipBlend = decorativeMotionSuppressed()) {
    magneticField?.update(jd, decorativeTimeSec, finiteOrNull(activityEase.shown) ?? 0.5, isMagneticFieldEnabled(), skipBlend);
  }

  function targetMagneticField(activityOverride?: number) {
    const activity = resolveMagneticFieldActivity(activityOverride, solarPhysicsState?.activity_index);
    magneticField?.setTarget(activity, solarLayerFrames.pfss, solarPhysicsState?.pfss_field_lines, decorativeTimeSec * 1000);
    drawMagneticField();
  }

  function maybeRefreshObservationTexture(nowMs = Date.now(), force = false) {
    if (solarDeliveryDisposed) return;

    const observationState = getRenderableObservationState(nowMs);
    const selection = pickAiaObservationChannel(
      observationState,
      undefined,
      userAiaChannelOverride
    );
    if (!selection) {
      revokeSolarObservationTexture();
      return;
    }

    const nextImageId = `${selection.imageId ?? ''}`;
    const nextChannel = `${selection.channel ?? ''}`.toLowerCase();
    if (!nextImageId || !nextChannel) return;
    if (
      solarObservationTexture
      && (
        nextImageId !== solarObservationTextureImageId
        || nextChannel !== solarObservationTextureChannel
      )
    ) {
      revokeSolarObservationTexture();
    }
    if (solarObservationTextureLoadInFlight) return;
    if (!force && nextImageId === solarObservationTextureImageId && nextChannel === solarObservationTextureChannel) return;
    if (!force && nowMs - solarObservationTextureLastLoadMs < 12_000) return;

    const proxyUrl = buildAiaProxyTextureUrl(backendBaseUrl(), nextChannel, nextImageId);
    if (!proxyUrl) return;

    solarObservationTextureLoadInFlight = true;
    solarObservationTextureLastLoadMs = nowMs;
    observationTextureLoader.load(
      proxyUrl,
      (loaded: Texture) => {
        const currentSelection = pickAiaObservationChannel(
          getRenderableObservationState(Date.now()),
          undefined,
          userAiaChannelOverride
        );
        if (
          solarDeliveryDisposed
          || currentSelection?.imageId !== nextImageId
          || currentSelection?.channel !== nextChannel
        ) {
          if (typeof loaded.dispose === 'function') loaded.dispose();
          solarObservationTextureLoadInFlight = false;
          if (!solarDeliveryDisposed) {
            maybeRefreshObservationTexture(Date.now(), true);
          }
          return;
        }
        configureLoadedTexture(loaded);
        loaded.needsUpdate = true;
        if (solarObservationTexture && solarObservationTexture !== loaded && typeof solarObservationTexture.dispose === 'function') {
          solarObservationTexture.dispose();
        }
        solarObservationTexture = loaded;
        solarObservationTextureImageId = nextImageId;
        solarObservationTextureChannel = nextChannel;
        applySunObservationTextureToMaterials();
        solarObservationTextureLoadInFlight = false;
        solarObservationFailedChannel = null;
        publishSolarDataStatus();
      },
      undefined,
      () => {
        if (solarDeliveryDisposed) return;
        solarObservationTextureLoadInFlight = false;
        solarObservationFailedChannel = nextChannel;
        publishSolarDataStatus();
      }
    );
  }

  // ── public API ───────────────────────────────────────────────────────────

  function createSunMaterial(sunTexture: Texture | null) {
    if (!sunTexture) return null;
    sunSurfaceMaterial = createSunSurfaceMaterial(sunTexture);
    applySunObservationTextureToMaterials();
    return sunSurfaceMaterial;
  }

  function initSunVisuals({
    spinGroup,
    node,
    sunBody,
    sunGeometry,
    meshRotationOffsetRad = 0
  }: {
    spinGroup: Group;
    node: Object3D;
    sunBody: { rotationPeriodHours?: number | null };
    sunGeometry: BufferGeometry;
    meshRotationOffsetRad?: number;
  }) {
    sunSpinGroup = spinGroup;
    const sunRadiusAu = getSunRadiusAu();

    sunGlowSprite = createSunGlow(sunRadiusAu);
    node.add(sunGlowSprite);
    if (observedFieldLayer) {
      observedFieldLayer.setScale(sunRadiusAu);
      node.add(observedFieldLayer.group);
    }

    const coronaMesh = createSunCoronaShell(sunGeometry);
    coronaMesh.scale.setScalar(sunRadiusAu * (coronaMesh.userData.surfaceScale ?? 1.15));
    spinGroup.add(coronaMesh);
    sunCoronaMaterial = coronaMesh.material;
    sunCoronaMesh = coronaMesh;

    sunEruptionLayer = createSunEruptionLayer(sunRadiusAu);
    sunEruptionLayer.userData.rotationPeriodHours = sunBody.rotationPeriodHours ?? null;
    sunEruptionLayer.userData.rotationOffsetRad = meshRotationOffsetRad;
    node.add(sunEruptionLayer);
    applySolarGeometryFrame(sunEruptionLayer, { inputFrame: 'IAU_SUN', jdTdb: simState.julianDate });
    setSunEruptionBaseRadiusImpl(sunEruptionLayer, sunRadiusAu);

    sunChromosphereLayer = createChromosphereLayer(sunRadiusAu, 8000);
    sunChromosphereLayer.userData.rotationPeriodHours = sunBody.rotationPeriodHours ?? null;
    spinGroup.add(sunChromosphereLayer);

    // Transition Region shell — thin emissive layer between chromosphere and corona
    sunTransitionRegionMesh = createTransitionRegionShell(sunGeometry, sunRadiusAu);
    spinGroup.add(sunTransitionRegionMesh);

    sunFlareGroup = new Group();
    sunFlareGroup.userData.bodyId = 'sun-flares';
    node.add(sunFlareGroup);
    sunFlareGroup.quaternion.setFromRotationMatrix(solarSurfaceToEclipticMatrix(J2000_JD));
    sunFlareGroup.userData.lockBodySpin = true;
    solarFlareManager = new SolarFlareManager(sunFlareGroup, spinGroup);

    magneticField?.dispose();
    magneticField = createSolarMagneticTransition(node, getSunRadiusAu, SOLAR_BLEND_MS);
    targetMagneticField();

    if (sunCoronalLoopGroup?.parent) {
      clearSunCoronalLoopsImpl(sunCoronalLoopGroup);
      sunCoronalLoopGroup.parent.remove(sunCoronalLoopGroup);
    }
    if (sunParkerSpiralGroup?.parent) {
      clearSunParkerSpiralLinesImpl(sunParkerSpiralGroup);
      sunParkerSpiralGroup.parent.remove(sunParkerSpiralGroup);
    }

    sunCoronalLoopGroup = new Group();
    sunCoronalLoopGroup.userData.bodyId = 'sun-coronal-loops';
    node.add(sunCoronalLoopGroup);
    applySolarGeometryFrame(sunCoronalLoopGroup, { inputFrame: 'IAU_SUN', jdTdb: simState.julianDate });
    drawCoronalLoops(buildSolarFeatureBlendView(), sunRadiusAu);

    sunParkerSpiralGroup = new Group();
    sunParkerSpiralGroup.userData.bodyId = 'sun-parker-spiral';
    node.add(sunParkerSpiralGroup);
    applySolarGeometryFrame(sunParkerSpiralGroup, { inputFrame: 'SOLAR_EQUATORIAL_J2000', jdTdb: simState.julianDate });
    updateSunParkerSpiralFromPhysicsStateImpl(
      sunParkerSpiralGroup, geometryStateFor('parker'), sunRadiusAu, 6, 120, decorativeTimeSec, camera, !decorativeMotionSuppressed()
    );

    // Radial wind shares the Parker data and frozen frame, with independent visibility.
    sunSolarWindLayer ??= createSolarWindLayer();
    sunSolarWindLayer.visible = false;
    node.add(sunSolarWindLayer);
    applySolarGeometryFrame(sunSolarWindLayer, { inputFrame: 'SOLAR_EQUATORIAL_J2000', jdTdb: simState.julianDate });
    updateSurfaceFrame(simState.julianDate);

    // Agn Shockwave Engine
    gwDisplayer = createGWVisualization(400); // Massive grid
    node.add(gwDisplayer.mesh);

    warpDisplayer = createWarpSlipstreamVisualization(400);
    node.add(warpDisplayer.mesh);

    // Inject flare callbacks used by the multi-messenger AGN engine.
    agnEngine = createAgnShockwaveEngine(gwDisplayer, {
      triggerFlareBurst: (intensity = 0.5, count = 1) => {
        if (!solarFlareManager) return;
        const flareCount = Math.max(1, Math.min(8, Math.round(Number(count) || 1)));
        const flareIntensity = Math.max(0.1, Math.min(2.5, Number(intensity) || 0.5));
        const currentSunRadiusAu = getSunRadiusAu();
        for (let i = 0; i < flareCount; i++) {
          solarFlareManager.spawnRandomFlare(flareIntensity, currentSunRadiusAu);
        }
      },
      triggerMassiveAgnFlare: (intensity: number) => {
        if (solarFlareManager) {
          const currentSunRadiusAu = getSunRadiusAu();
          // Spawn 3 massive CMEs wrapping the sun
          solarFlareManager.spawnRandomFlare(intensity * 1.5, currentSunRadiusAu);
          solarFlareManager.spawnRandomFlare(intensity * 1.5, currentSunRadiusAu);
          solarFlareManager.spawnRandomFlare(intensity * 2.0, currentSunRadiusAu);
        }
      }
    }, { onReset: () => warpDisplayer?.reset() });
  }

  function syncAgnVisuals() {
    const warp = agnEngine?.getWarpState() ?? null;
    if (warp) {
      warpDisplayer?.setWarpState(warp);
      warpDisplayer?.toggle(true);
    } else {
      warpDisplayer?.reset();
    }
  }

  function update(julianDate: number, realtimeSeconds: number) {
    if (solarDeliveryDisposed) return;
    const wallSec = Number.isFinite(realtimeSeconds) ? realtimeSeconds : performance.now() * 0.001;
    const rawDt = Math.max(0, wallSec - (lastTimeSec ?? wallSec));
    const forward = lastJulianDate !== null && julianDate > lastJulianDate;
    const motionEnabled = forward && !decorativeMotionSuppressed();
    // SCN-038: physical inputs use JD; these procedural visuals and compressed
    // AGN timelines are decorative. Freeze during pause/reverse/reduced motion,
    // discard wall-clock catch-up, and keep shader time near zero for precision.
    const dtSec = motionEnabled ? Math.min(0.1, rawDt) : 0;
    lastTimeSec = wallSec;
    lastJulianDate = julianDate;
    decorativeTimeSec += dtSec;
    sunLapseDays = sunLapses() ? sunLapseDays + sunLapseGain() * dtSec : 0;
    const drawnJd = drawnSunJd(julianDate);
    updateSurfaceFrame(julianDate);
    const timeSec = decorativeTimeSec;
    if (solarPhysicsState && solarStateTooOld()) {
      clearSolarPhysicsState();
      currentSolarStateWanted = true;
    } else if (solarPhysicsState && (solarStateLagDays() ?? 0) > 1 && solarStateUnrefreshed()) {
      // Within a day of the clock the state is still right for the displayed date: while
      // refreshes fail it stays, and the 'stale' chip says they are failing.
      clearSolarPhysicsState();
    } else if (simState.sunTimeScaleDaysPerSec !== undefined && solarPhysicsState
        && (solarStateLagDays() ?? 0) > solarLagLimitDaysAt(Number(simState.timeScaleDaysPerSec))) {
      // The flight's clock is too slow for this state, which stays drawn until its replacement arrives.
      currentSolarStateWanted = true;
    }
    // The lag label is the one part of the chip that moves with the clock: republish it at most twice a second.
    if (solarStateLagLabelDays(solarStateLagDays()) !== publishedLagLabelDays && performance.now() - lastStatusPublishMs >= 500) {
      publishSolarDataStatus();
    }
    const fallbackActivity = fallbackSolarActivityFromJulianDate(julianDate);
    const solarBlendView = buildSolarFeatureBlendView();
    // Snapshot and image changes ease in on the same decorative clock as the feature blend.
    const blendNowMs = decorativeTimeSec * 1000;
    const skipBlend = decorativeMotionSuppressed();
    // The feature blend's activity only stands in while a state is drawn; a cleared state's
    // fading features must not hold the old value against the ease to the cycle model.
    const activity = activityEase.step(clampUnit(
      finiteOrNull(solarPhysicsState?.activity_index)
        ?? (solarPhysicsState ? finiteOrNull(solarBlendView?.activityIndex) : null)
        ?? fallbackActivity
    ), blendNowMs, SOLAR_BLEND_MS, skipBlend);
    const observationState = getRenderableObservationState(Date.now());
    const observationSelection = pickAiaObservationChannel(
      observationState,
      undefined,
      userAiaChannelOverride
    );
    if (!loadedObservationMatches(observationSelection)) {
      revokeSolarObservationTexture();
    }
    const observationTextureUsable = loadedObservationMatches(observationSelection);
    const activeObservationChannel = getActiveObservationChannel(observationTextureUsable);
    const observationControls = deriveSunObservationControls(
      observationState,
      activity,
      activeObservationChannel,
      {
        selectedChannel: userAiaChannelOverride ? observationSelection?.channel ?? activeObservationChannel : null,
        selectedImageDate: observationSelection?.imageDate ?? null,
        hasObservationTexture: observationTextureUsable,
        spatialUseEligible: observationTextureUsable
      }
    );
    // Revocation must close the spatial-control gate immediately, even while decorative time is frozen.
    const skipObservationBlend = skipBlend || !observationTextureUsable;
    const observationBlend = observationBlendEase.step(observationControls.observationBlend, blendNowMs, SOLAR_BLEND_MS, skipObservationBlend);
    const observationEmission = observationEmissionEase.step(observationControls.observationEmission, blendNowMs, SOLAR_BLEND_MS, skipObservationBlend);
    const effectiveActivity = clampUnit(activity);
    const sunRadiusAu = getSunRadiusAu();
    const spotState = solarFeaturesInSurfaceFrame(geometryStateFor('spots'), solarLayerFrames.spots);
    const cmeState = solarFeaturesInSurfaceFrame(geometryStateFor('cme'), solarLayerFrames.cme);

    const coronalHoleData = solarHolesInSurfaceFrame(geometryStateFor('coronal_holes'), solarLayerFrames.coronal_holes);
    updateSunMaterialUniforms({
      sunSurfaceMaterial,
      sunCoronaMaterial,
      timeSec,
      activity: effectiveActivity,
      observationBlend,
      observationEmission,
      coronaHue: observationControls.coronaHue ?? undefined,
      sunDisplayRadius: sunRadiusAu,
      activeChannel: activeObservationChannel ?? undefined,
      coronalHoleData
    });
    updateSunspotUniforms(sunSurfaceMaterial, effectiveActivity, timeSec, spotState ?? undefined);
    const surfaceBlend = skipBlend ? 1 : solarBlendProgress(surfaceBlendStartMs, blendNowMs, SOLAR_BLEND_MS);
    blendSunspotUniforms(sunSurfaceMaterial, spotSeedsBefore, surfaceBlend);
    blendCoronalHoleUniforms(sunCoronaMaterial, coronalHolesBefore, surfaceBlend);
    if (surfaceBlend >= 1) spotSeedsBefore = coronalHolesBefore = null;
    // The procedural polar holes fade out under backend holes and back in after a clear.
    if (sunCoronaMaterial?.uniforms.proceduralHoleWeight) {
      sunCoronaMaterial.uniforms.proceduralHoleWeight.value = proceduralHoleEase.step(
        coronalHoleData?.holes?.length ? 0 : 1, blendNowMs, SOLAR_BLEND_MS, skipBlend
      );
    }

    if (solarFlareManager) {
      solarFlareManager.update(Math.min(0.1, dtSec), effectiveActivity, sunRadiusAu, cmeState, timeSec, flareLaunchEpoch(julianDate));
      updateSunFlaresUniforms(sunSurfaceMaterial, solarFlareParamsInSurfaceFrame(solarFlareManager.getActiveFlaresParams()));
    }

    observedFieldLayer?.update(julianDate);
    drawMagneticField(drawnJd, skipBlend);

    // Loops and eruption particles are drawn in the body frame: turn them with the Sun. One
    // orientation serves both; their frame bookkeeping was set once in initSunVisuals.
    if (sunCoronalLoopGroup || sunEruptionLayer) {
      const bodyToEcliptic = solarFrameToEclipticMatrix('IAU_SUN', drawnJd);
      sunCoronalLoopGroup?.quaternion.setFromRotationMatrix(bodyToEcliptic);
      sunEruptionLayer?.quaternion.setFromRotationMatrix(bodyToEcliptic);
    }
    drawCoronalLoops(solarBlendView, sunRadiusAu, activeObservationChannel);
    updateSunParkerSpiralFromPhysicsStateImpl(
      sunParkerSpiralGroup, geometryStateFor('parker'), sunRadiusAu, 6, 120, timeSec, camera, !skipBlend
    );
    updateSolarWind(sunRadiusAu);

    const glowPulse = 1 + Math.sin(timeSec * 1.7) * 0.035 + effectiveActivity * 0.045;
    setSunGlowScaleImpl(sunGlowSprite, sunRadiusAu, glowPulse);
    if (sunGlowSprite?.material) {
      const baseOpacity = sunGlowSprite.userData.baseOpacity ?? 0.42;
      sunGlowSprite.material.opacity = Math.max(0.18, Math.min(0.64, baseOpacity * (0.9 + effectiveActivity * 0.16)));
    }

    drawEruptionMarkers(solarBlendView, sunRadiusAu, effectiveActivity);

    updateChromosphereLayer(sunChromosphereLayer, timeSec, effectiveActivity, {
      activeChannel: activeObservationChannel ?? undefined,
      observationBlend,
      observationEmission,
      observedConfidence: observationControls.observedConfidence,
      observedFreshness: observationControls.observedFreshness
    });

    // Transition Region update — responds to AIA channel selection
    updateTransitionRegionShell(sunTransitionRegionMesh, timeSec, effectiveActivity, {
      activeChannel: activeObservationChannel ?? undefined
    });

    // The background schedule must advance even with no foreground event.
    agnEngine?.update(dtSec);
    syncAgnVisuals();
    if (gwDisplayer && gwDisplayer.mesh.visible) {
      gwDisplayer.update(dtSec);
    }
    if (warpDisplayer && warpDisplayer.mesh.visible) {
      warpDisplayer.update(dtSec);
    }
  }

  function emptySolarFeatureSet(): SolarFeatureSet {
    return { features: [], featureById: new Map(), activityIndex: null, epochJd: simState.julianDate };
  }

  /** Blend loops and eruptions from what is drawn now to `next` (H2.9). */
  function blendFeatureSetsTo(next: SolarFeatureSet) {
    queuedFeatureSet = null;
    const target = solarPhysicsFeatureSetTarget;
    if (target && next.features.length && !decorativeMotionSuppressed()) {
      // Forced refreshes can deliver the exact same snapshot before its fade finishes.
      // Compare normalized display fields only, including rank and region birth IDs.
      if (target.epochJd === next.epochJd && target.features.length === next.features.length
          && JSON.stringify(target.features) === JSON.stringify(next.features)) {
        solarPhysicsFeatureSetTarget = next;
        return;
      }
      // Allow an immediate interruption, then let that captured display finish its
      // handover. Repeated early restarts otherwise dim the old slots indefinitely
      // without any new line crossing its handover point. Only the newest set waits.
      if (solarPhysicsFeatureSetCurrent?.displaySlots && target.features.length) {
        queuedFeatureSet = next;
        return;
      }
    }
    if (solarPhysicsFeatureSetTarget) {
      const inFlightBlend = buildSolarFeatureBlendView();
      const blendedSnapshot = materializeSolarFeatureSetFromBlendView(inFlightBlend);
      // An interrupted first arrival can still be entirely invisible.
      solarPhysicsFeatureSetCurrent = blendedSnapshot ?? emptySolarFeatureSet();
      solarPhysicsFeatureSetTarget = null;
    }
    // The first arrival fades in from nothing, like later ones cross-fade.
    solarPhysicsFeatureSetCurrent ??= emptySolarFeatureSet();
    solarPhysicsFeatureSetTarget = next;
    solarPhysicsBlendStartMs = decorativeTimeSec * 1000;
  }

  function applySolarPhysicsState(next: SolarPhysicsStatePayload) {
    // A cleared state's CME frame still counts: its flares may still be finishing.
    const previousCmeFrame = solarLayerFrames.cme ?? fadingSolarLayerFrames.cme;
    solarPhysicsState = next;
    clearedSolarEpochJdTdb = null;
    currentSolarStateWanted = false;
    fadingSolarLayerFrames = {};
    blendSnapshotFromShown();
    solarLayerFrames = validatedSolarLayerFrames(solarPhysicsState);
    if (previousCmeFrame && !solarLayerFrames.cme) solarFlareManager?.dispose();
    const normalized = normalizeSolarFeatureSetFromState(solarPhysicsState);
    if (normalized) {
      blendFeatureSetsTo(normalized);
    } else {
      solarPhysicsFeatureSetCurrent = null;
      solarPhysicsFeatureSetTarget = null;
      queuedFeatureSet = null;
    }
    targetMagneticField();
  }

  /**
   * Simulated days a backend state may lag the clock before it is cleared (H2.7): the replacement
   * gap at the running rate, so a running clock never loses the state between polls or through one
   * failed poll, and at least 30 days. Pausing or stopping the clock at 0 d/s freezes the lag, so
   * the last running rate still applies. In flight, so does the slider's.
   */
  function solarStateLagLimitDays() {
    const rate = Math.abs(Number(simState.timeScaleDaysPerSec) || 0);
    const slider = simState.sunTimeScaleDaysPerSec;
    if (slider !== undefined) lagLimitRateDaysPerSec = Math.max(lagLimitRateDaysPerSec, rate, Math.abs(slider));
    else if (rate > 0) lagLimitRateDaysPerSec = rate;
    return solarLagLimitDaysAt(lagLimitRateDaysPerSec);
  }

  function solarLagLimitDaysAt(rateDaysPerSec: number) {
    return Math.max(30, rateDaysPerSec * solarReplacementGapSec);
  }

  function solarStateLagDays(state = solarPhysicsState) {
    return state ? Math.abs(simState.julianDate - state.epoch_jd_tdb) : null;
  }

  function solarStateTooOld(state = solarPhysicsState) {
    return (solarStateLagDays(state) ?? 0) > solarStateLagLimitDays();
  }

  /**
   * No longer refreshed: five failures in a row, or a run of failures that has been retrying for five
   * minutes. Only time spent retrying counts: the failed attempts themselves and the waits between
   * them, each up to the retry the client scheduled. A longer gap with no attempts (a hidden tab runs
   * no frames, so no polls) does not count. With the default 30 s backoff five failures come first,
   * even with slow attempts; the five-minute limit matters when the server's Retry-After is long.
   */
  function solarStateUnrefreshed() {
    // Read the counters directly: status() builds a fresh object and this runs every frame.
    const { consecutiveFailures, failingForMs } = solarPhysicsClient;
    return consecutiveFailures >= 5 || failingForMs > 300_000;
  }

  /** Fade the backend state out and draw the procedural Sun until a usable snapshot arrives (H2.7). */
  function clearSolarPhysicsState() {
    if (!solarPhysicsState) return;
    clearedSolarEpochJdTdb = solarPhysicsState.epoch_jd_tdb;
    blendSnapshotFromShown();
    if (solarPhysicsFeatureSetCurrent) blendFeatureSetsTo(emptySolarFeatureSet());
    // Active flares came from an admitted snapshot and live a few seconds: let them finish. They
    // only age while decorative time runs, so with it stopped they would hang: remove them now.
    if (solarLayerFrames.cme && decorativeMotionSuppressed()) solarFlareManager?.dispose();
    fadingSolarLayerFrames = solarLayerFrames;
    solarPhysicsState = null;
    solarLayerFrames = {};
    targetMagneticField(fallbackSolarActivityFromJulianDate(simState.julianDate));
    publishSolarDataStatus();
  }

  function maybeRefreshPhysics(nowMs = Date.now(), force = false) {
    if (solarDeliveryDisposed) return;
    const entryGeneration = solarPhysicsRefreshGeneration;
    // Realtime observation delivery has its own cadence, deadline, one-flight,
    // and LKG. Run it before the physics gates so imagery does not depend on a
    // successful or even idle `/solar/physics` request.
    maybeRefreshRealtime(nowMs, force);
    maybeRefreshObservationTexture(nowMs, force);

    // Observation revocation can synchronously notify a caller that forces a
    // replacement or disposes delivery before this outer call resumes.
    if (solarDeliveryDisposed || entryGeneration !== solarPhysicsRefreshGeneration) return;
    if (!solarPhysicsClient || (solarPhysicsRefreshInFlight && !force)) return;
    const requestJd = simState.julianDate;
    const rangeReadiness = solarPhysicsClient.epochRangeReadiness(requestJd);
    if (solarDeliveryDisposed || entryGeneration !== solarPhysicsRefreshGeneration) return;
    if (!force && rangeReadiness?.blocked && !rangeReadiness.bypassCadence) return;
    // A state dropped for lagging the clock asks for the current epoch now, not at the next poll,
    // unless the client is backing off a failure (its error backoff or the server's Retry-After).
    const forcePhysics = force
      || (currentSolarStateWanted && !rangeReadiness?.blocked && solarPhysicsClient.lastFailure === null);
    if (!forcePhysics && !rangeReadiness?.bypassCadence && nowMs < solarPhysicsNextRefreshMs) return;
    currentSolarStateWanted = false;

    solarPhysicsRefreshInFlight = true;
    const generation = ++solarPhysicsRefreshGeneration;
    const ownsRefresh = () => !solarDeliveryDisposed && generation === solarPhysicsRefreshGeneration;

    void solarPhysicsClient.maybeRefresh(requestJd, forcePhysics, rangeReadiness)
      .then((updated) => {
        if (!ownsRefresh()) return;
        const status = solarPhysicsClient.status();
        if (updated) {
          const arriving = solarPhysicsClient.latestState();
          // A snapshot already too old for the clock when it arrives is not drawn (H2.7).
          if (arriving && !solarStateTooOld(arriving)) {
            applySolarPhysicsState(arriving);
          } else {
            clearSolarPhysicsState();
            clearedSolarEpochJdTdb = arriving?.epoch_jd_tdb ?? clearedSolarEpochJdTdb;
            currentSolarStateWanted = true;
          }
        }
        const clientNextRefreshMs = Number(status['nextRefreshMs']);
        solarPhysicsNextRefreshMs = Number.isFinite(clientNextRefreshMs)
          ? clientNextRefreshMs
          : Date.now() + SOLAR_PHYSICS_POLL_INTERVAL_MS;
        // Finish applying the owned snapshot before a synchronous observation
        // notification can retire it. No owner state may change afterward.
        if (updated) maybeRefreshObservationTexture(nowMs, force);
      })
      .finally(() => {
        if (!ownsRefresh()) return;
        solarPhysicsRefreshInFlight = false;
        publishSolarDataStatus();
      });
  }

  function maybeRefreshRealtime(nowMs = Date.now(), force = false) {
    if (solarDeliveryDisposed) return;
    const status = solarRealtimeClient.status(nowMs);
    if (status.disposed || status.inFlight) return;
    if (!force && nowMs < status.nextRefreshMs) return;

    void solarRealtimeClient.maybeRefresh(force).then(() => {
      maybeRefreshObservationTexture(Date.now(), force);
    });
  }

  function onScaleChange() {
    const r = getSunRadiusAu();
    setSunGlowScaleImpl(sunGlowSprite, r);
    // Rescale the corona shell to match the new sun radius
    if (sunCoronaMesh) {
      sunCoronaMesh.scale.setScalar(r * (sunCoronaMesh.userData.surfaceScale ?? 1.15));
    }
    // Rescale the chromosphere layer
    if (sunChromosphereLayer) {
      const baseRadius = Number(sunChromosphereLayer.userData?.baseRadiusAu) || r;
      const radiusScale = baseRadius > 0 ? (r / baseRadius) : 1;
      const activityScale = Number(sunChromosphereLayer.userData?.activityScale) || 1;
      sunChromosphereLayer.userData.radiusScale = radiusScale;
      sunChromosphereLayer.scale.setScalar(radiusScale * activityScale);
    }
    // Rescale the transition region shell
    if (sunTransitionRegionMesh) {
      const trScale = sunTransitionRegionMesh.userData.surfaceScale ?? 1.006;
      sunTransitionRegionMesh.scale.setScalar(r * trScale);
    }
    // A scale change redraws the same field and loops: keep the field's activity (the cycle
    // model's after a clear) and the loops a cleared state is still fading out.
    magneticField?.rescale();
    drawMagneticField();
    observedFieldLayer?.setScale(r);
    const view = buildSolarFeatureBlendView();
    drawCoronalLoops(view, r);
    // Enlarged mode compresses heights above the disc. Reproject the current
    // paths at the same time instead of resetting markers to their origins.
    drawEruptionMarkers(view, r, finiteOrNull(activityEase.shown) ?? fallbackSolarActivityFromJulianDate(simState.julianDate));
    updateSunParkerSpiralFromPhysicsStateImpl(
      sunParkerSpiralGroup, geometryStateFor('parker'), r, 6, 120, decorativeTimeSec, camera, !decorativeMotionSuppressed()
    );
    updateSolarWind(r, true);
  }

  function setAiaChannelOverride(channel: string) {
    userAiaChannelOverride = channel === 'auto' ? null : channel;
    maybeRefreshObservationTexture(Date.now(), true);
  }

  function getSolarDeliveryStatus() {
    const observationState = getObservationState();
    const nowMs = Date.now();
    const realtimeStatus = solarRealtimeClient.status(nowMs);
    const observationRenderStatus = solarRealtimeClient.observationRenderStatus(
      nowMs,
      userAiaChannelOverride
    );
    const renderableObservationState = getRenderableObservationState(nowMs);
    const selection = inspectAiaObservationChannel(
      observationState,
      undefined,
      userAiaChannelOverride
    );
    const eligibleSelection = pickAiaObservationChannel(
      renderableObservationState,
      undefined,
      userAiaChannelOverride
    );
    return {
      disposed: solarDeliveryDisposed,
      physics: solarPhysicsClient.status(),
      geometry: {
        layers: { ...solarLayerFrames },
        source: 'synthetic_visualization',
        calibrated: false,
        snapshotEpochJdTdb: solarPhysicsState?.epoch_jd_tdb ?? null
      },
      realtime: realtimeStatus,
      observation: {
        channel: selection?.channel ?? null,
        imageId: selection?.imageId ?? null,
        imageDate: selection?.imageDate ?? null,
        spatialUse: selection?.spatialUse ?? 'unavailable',
        reason: selection?.reason ?? 'no_aia_artifact_available',
        renderEligible: observationRenderStatus.eligible,
        renderReason: observationRenderStatus.reason,
        activeRenderChannel: loadedObservationMatches(eligibleSelection)
          ? eligibleSelection?.channel ?? null
          : null,
        textureLoaded: solarObservationTexture !== null,
        textureChannel: solarObservationTextureChannel,
        textureImageId: solarObservationTextureImageId,
        loadInFlight: solarObservationTextureLoadInFlight
      }
    };
  }

  function disposeSolarDelivery() {
    if (solarDeliveryDisposed) return;
    solarDeliveryDisposed = true;
    solarPhysicsRefreshGeneration += 1;
    solarPhysicsRefreshInFlight = false;
    solarPhysicsClient.dispose();
    solarRealtimeClient.dispose();
    revokeSolarObservationTexture();
    solarObservationTextureLoadInFlight = false;

    // Dispose only controller-owned resources: shell geometry, the surface
    // material/base map, and Sprite/flare shared assets belong to other owners.
    if (sunGlowSprite) {
      sunGlowSprite.material.map?.dispose();
      sunGlowSprite.material.dispose();
      sunGlowSprite.removeFromParent();
      sunGlowSprite = null;
    }
    sunCoronaMaterial?.dispose(); // Alias of sunCoronaMesh.material; retire once.
    sunCoronaMesh?.removeFromParent();
    sunCoronaMaterial = null;
    sunCoronaMesh = null;
    if (sunTransitionRegionMesh) {
      sunTransitionRegionMesh.material.dispose();
      sunTransitionRegionMesh.removeFromParent();
      sunTransitionRegionMesh = null;
    }
    // Generated per particle layer, so owned here; material disposal leaves maps alone.
    for (const layer of [sunEruptionLayer, sunSolarWindLayer]) {
      (layer?.material as PointsMaterial | undefined)?.alphaMap?.dispose();
    }
    for (const layer of [sunEruptionLayer, sunSolarWindLayer, sunChromosphereLayer]) {
      if (!layer) continue;
      layer.geometry.dispose();
      const materials = Array.isArray(layer.material) ? layer.material : [layer.material];
      for (const material of materials) material.dispose();
      layer.removeFromParent();
    }
    sunEruptionLayer = null;
    sunSolarWindLayer = null;
    publishWindCount(null);
    sunChromosphereLayer = null;

    magneticField?.dispose();
    magneticField = null;
    observedFieldLayer?.dispose();
    clearSunCoronalLoopsImpl(sunCoronalLoopGroup);
    sunCoronalLoopGroup?.removeFromParent();
    sunCoronalLoopGroup = null;
    clearSunParkerSpiralLinesImpl(sunParkerSpiralGroup);
    sunParkerSpiralGroup?.removeFromParent();
    sunParkerSpiralGroup = null;
    solarFlareManager?.dispose();
    solarFlareManager = null;
    sunFlareGroup?.removeFromParent();
    sunFlareGroup = null;

    agnEngine?.dispose();
    gwDisplayer?.dispose();
    warpDisplayer?.dispose();
    agnEngine = null;
    gwDisplayer = null;
    warpDisplayer = null;
    sunSpinGroup = null;
  }

  return {
    createSunMaterial,
    initSunVisuals,
    update,
    updateSurfaceFrame,
    maybeRefreshPhysics,
    maybeRefreshRealtime,
    onScaleChange,
    setAiaChannelOverride,
    getSolarDeliveryStatus,
    disposeSolarDelivery,
    triggerAgnShockwave: (
      source: string,
      impactTimeSec: number,
      intensity: number,
      options: AgnEventOptions
    ) => {
      if (solarDeliveryDisposed) return;
      if (agnEngine) agnEngine.triggerEvent(source, impactTimeSec, intensity, options);
      syncAgnVisuals();
    },
    setAgnStochasticFlaring: (enabled: boolean) => {
      if (solarDeliveryDisposed) return;
      if (agnEngine?.setStochasticFlaring) agnEngine.setStochasticFlaring(enabled);
    },
    getAgnPhysics: () => agnEngine?.getPhysics?.() ?? null,
    getAgnTimeline: () => agnEngine?.getTimeline?.() ?? null,
    getAgnEventPresets: () => agnEngine?.getEventPresets?.() ?? {},
    getAgnSourceCatalog: () => agnEngine?.getSourceCatalog?.() ?? {},
    /** The drawn Sun's speed when it runs faster than the clock, or null when they agree. */
    get lapseRateDaysPerSec() {
      return sunLapseGain() > 0 && !decorativeMotionSuppressed() ? simState.sunTimeScaleDaysPerSec! : null;
    },
    get magneticFieldGroup() { return magneticField?.group ?? null; },
    get surfaceMaterial() { return sunSurfaceMaterial; },

    resetAgnEvent: () => { agnEngine?.reset(); syncAgnVisuals(); },
    // Expose display-only warp state; never an orbital perturbation.
    getWarpState: () => agnEngine?.getWarpState?.() ?? null,
    getWarpInfoText: () => warpDisplayer?.getInfoText?.() ?? null
  };
}

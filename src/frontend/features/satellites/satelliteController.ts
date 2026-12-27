import './satellites.css';
import { Vector3, type PerspectiveCamera } from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { formatJulianAsDate } from '../../../constants';
import type { SimulationState } from '../../app/stateStore';
import type { TimeController } from '../../app/timeController';
import type { NormalizedSatellite, OrbitalSatelliteSystem } from '../planetary/satelliteSystem';
import { controlHardwareFor } from './control/controlHardware';
import { elementsAfterDeltaV } from './control/maneuver';
import { governmentProgramFor, ownerLine } from './fleet/governmentPrograms';
import { MIR_ID, mirOrbitAt } from './mirOrbit';
import { everyPart } from './models/assembly';
import { LookChoices } from './models/spacecraftLooks';
import { envelopeM, spacecraftProperties, type SpacecraftModel } from './models/spacecraftModel';
import { SPACE_WEATHER_HIGH, SPACE_WEATHER_LOW, SPACE_WEATHER_MODERATE, type SpaceWeather } from './physics/atmosphere';
import type { Vec3 } from './physics/vec';
import { canDeploy, controlReadout } from './satelliteControlReadout';
import { SatelliteDriftEngine } from './satelliteDrift';
import { createSatelliteModelLayer, type DrawnDetail, type LookShown, type SatelliteModelLayer } from './satelliteModelLayer';
import {
  formatAcceleration, formatAxisRate, observedAxisRateKmPerDay, SatelliteTelemetryModel
} from './satelliteTelemetry';
import { savedLooks, saveLooks } from './savedLooks';

type Options = {
  state: SimulationState;
  time: TimeController;
  camera: PerspectiveCamera;
  controls: OrbitControls;
  /** The realistic-scale switch: a close-up needs the Earth and its orbits at true scale. */
  scale: HTMLInputElement;
  signal: AbortSignal;
  /** The Earth satellite system once it exists, whether or not it is switched on. */
  system: () => OrbitalSatelliteSystem | null;
  /** Why a close-up cannot start now (another view owns the camera or the clock), or null. */
  blocked: () => string | null;
  /** True once the flight has taken the clock and the scale switch for itself: a release then leaves both alone. */
  flightOwnsClock: () => boolean;
  /** Called when the camera starts following a satellite: the host lets go of whatever it followed. */
  onFollow: (name: string) => void;
  /** Called whenever a close-up ends, before any refocus: the host's camera status is free again. */
  onRelease: () => void;
  /** Called when the Release button ends a close-up: the host returns the camera to the Earth. */
  focusEarth: () => void;
};

const WEATHER: Record<string, SpaceWeather> = {
  low: SPACE_WEATHER_LOW, moderate: SPACE_WEATHER_MODERATE, high: SPACE_WEATHER_HIGH
};
const GROUPS: ReadonlyArray<readonly [category: string, label: string]> = [
  ['leo', 'Low orbit'], ['meo', 'Medium orbit'], ['geo', 'Geosynchronous orbit'], ['heo', 'Eccentric orbit']
];
/** Milliseconds of each frame spent carrying free-drift orbits forward. */
const DRIFT_BUDGET_MS = 3;
const READOUT_EVERY_MS = 250;
/** The turn the Turn button asks for, about the axis that points at the Earth, and the push of one reboost. */
const TURN_RAD = (30 * Math.PI) / 180;
const REBOOST_MS = 0.25;
/** Simulated time a deployment takes, seconds. */
const DEPLOYMENT_S = 600;
const whole = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const tenth = new Intl.NumberFormat('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function kilometres(km: number): string {
  return (Math.abs(km) < 1_000 ? tenth.format(km) : whole.format(km)) + ' km';
}

function density(kgM3: number): string {
  return kgM3 > 0 ? formatAcceleration(kgM3) + ' kg/m³' : 'none modelled';
}

/**
 * The satellite panel: pick a satellite, follow its 3D model, read the forces
 * on it, and choose whether orbits hold to the catalogue or drift freely.
 */
export function createSatelliteController(options: Options) {
  const { state, time, camera, controls, scale, signal } = options;
  const element = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
  const message = element('satellite-message');
  const select = element<HTMLSelectElement>('satellite-select');
  const followButton = element<HTMLButtonElement>('satellite-follow');
  const releaseButton = element<HTMLButtonElement>('satellite-release');
  const rate = element<HTMLSelectElement>('satellite-rate');
  const orbitModel = element<HTMLSelectElement>('satellite-orbit-model');
  const activity = element<HTMLSelectElement>('satellite-activity');
  const size = element<HTMLSelectElement>('satellite-model-size');
  const look = element<HTMLSelectElement>('satellite-look');
  const showMir = element<HTMLInputElement>('satellite-show-mir');
  const showAll = element<HTMLInputElement>('satellite-show-all');
  const openHull = element<HTMLInputElement>('satellite-open-hull');
  const knockButton = element<HTMLButtonElement>('satellite-knock');
  const turnButton = element<HTMLButtonElement>('satellite-turn');
  const unloadButton = element<HTMLButtonElement>('satellite-unload');
  const reboostButton = element<HTMLButtonElement>('satellite-reboost');
  const controlOn = element<HTMLInputElement>('satellite-control-on');
  const deployment = element<HTMLInputElement>('satellite-deployment');
  const deployButton = element<HTMLButtonElement>('satellite-deploy');
  const readout = element('satellite-readout');
  const welcome = message.textContent ?? '';

  /** What each model is drawn from. The files behind the looks outlive a layer. */
  const looks = new LookChoices(savedLooks());
  let system: OrbitalSatelliteSystem | null = null;
  let layer: SatelliteModelLayer | null = null;
  let engine: SatelliteDriftEngine | null = null;
  /** The catalogue's own records, kept while free drift has replaced them. */
  let catalogue: NormalizedSatellite[] | null = null;
  const decayed = new Set<number>();
  /** Records left out of the picture because they are not government satellites and the rest has not been asked for. */
  const outOfFleet = new Set<number>();
  /** The catalogue and switch position `outOfFleet` was worked out for. */
  let fleetOf = '';
  /** Where Mir's record is, and whether it is in the picture at this date. */
  let mirIndex = -1;
  let mirShown = false;
  /** The published size and shape last given to Mir's record. A reboost since then is left alone. */
  let mirGiven: { aKm: number; e: number } | null = null;
  let listed = '';
  let selected = -1;
  let followed = -1;
  let framePending = false;
  let priorScale = false;
  /** The host's closest camera distance while this view has lowered it, and the value put in its place. */
  let priorMinimum: number | null = null;
  let appliedMinimum = Number.NaN;
  let lastReadoutMs = Number.NEGATIVE_INFINITY;
  let notice = '';
  const telemetry = new SatelliteTelemetryModel(WEATHER[activity.value] ?? SPACE_WEATHER_MODERATE);
  const thrustPush: Vec3 = [0, 0, 0];
  const place = new Vector3();
  const lastPlace = new Vector3();
  const centre = new Vector3();
  const offset = new Vector3();
  const side = new Vector3();

  function text(id: string, value: string) {
    const node = element(id);
    if (node.textContent !== value) node.textContent = value;
  }

  function say(value: string) {
    if (message.textContent !== value) message.textContent = value;
  }

  function weather(): SpaceWeather {
    return WEATHER[activity.value] ?? SPACE_WEATHER_MODERATE;
  }

  function setScale(real: boolean) {
    if (scale.checked === real) return;
    scale.checked = real;
    scale.dispatchEvent(new Event('change', { bubbles: true }));
  }

  // ── The list ───────────────────────────────────────────────────────────────

  function fillList(current: OrbitalSatelliteSystem) {
    // The catalogue is loaded once; free drift swaps records but never their order or identity.
    const count = current.satellites.length;
    const signature = `${count}:${current.satellites[0]?.id}:${current.satellites[count - 1]?.id}:${mirShown}:${fleetOf}`;
    if (signature === listed) return;
    listed = signature;
    const keep = current.satellites[selected]?.id ?? select.value;
    select.replaceChildren();
    // Mir is listed only while it is in the picture, and the rest only if it is in the fleet being shown.
    const shown = current.satellites.filter((_, index) => (index !== mirIndex || mirShown) && !outOfFleet.has(index));
    const byCategory = new Map<string, NormalizedSatellite[]>();
    for (const satellite of shown) {
      const members = byCategory.get(satellite.category) ?? [];
      members.push(satellite);
      byCategory.set(satellite.category, members);
    }
    const known = new Set(GROUPS.map(([category]) => category));
    const groups = [...GROUPS, ...[...byCategory.keys()].filter((category) => !known.has(category))
      .map((category) => [category, 'Other'] as const)];
    for (const [category, label] of groups) {
      const members = byCategory.get(category);
      if (!members?.length) continue;
      const group = document.createElement('optgroup');
      group.label = `${label} · ${members.length}`;
      for (const satellite of [...members].sort((a, b) => a.name.localeCompare(b.name))) {
        group.append(new Option(satellite.name, satellite.id));
      }
      select.append(group);
    }
    const preferred = shown.find((satellite) => satellite.id === keep)
      ?? shown.find((satellite) => /^ISS\b/.test(satellite.name)) ?? shown[0];
    if (preferred) select.value = preferred.id;
    selected = preferred ? current.satellites.indexOf(preferred) : -1;
    current.highlightOrbit(selected);
    lastReadoutMs = Number.NEGATIVE_INFINITY;
  }

  // ── Which records are in the picture ───────────────────────────────────────

  /** A record is drawn unless it has re-entered, is outside the fleet being shown, or is Mir outside its years. */
  function draw(current: OrbitalSatelliteSystem, index: number) {
    const out = decayed.has(index) || outOfFleet.has(index) || (index === mirIndex && !mirShown);
    if (current.isRetired(index) !== out) current.setRetired(index, out);
  }

  /**
   * Government satellites are the picture by default. The switch adds the
   * rest: commercial satellites, rocket bodies, debris, anything unlisted.
   */
  function tendFleet(current: OrbitalSatelliteSystem) {
    const count = current.satellites.length;
    const signature = `${count}:${current.satellites[0]?.id}:${current.satellites[count - 1]?.id}:${showAll.checked}`;
    if (signature === fleetOf) return;
    fleetOf = signature;
    outOfFleet.clear();
    if (!showAll.checked) {
      current.satellites.forEach((satellite, index) => {
        if (!governmentProgramFor(satellite.name)) outOfFleet.add(index);
      });
    }
    if (followed >= 0 && outOfFleet.has(followed)) release(true);
    for (let index = 0; index < count; index += 1) draw(current, index);
  }

  // ── Mir ────────────────────────────────────────────────────────────────────

  /**
   * Mir is in the picture while the clock is inside its years, or at any date
   * when its switch is on. Its record follows the published heights for the
   * date, keeping its place along the orbit.
   */
  function tendMir(current: OrbitalSatelliteSystem, jd: number) {
    if (current.satellites[mirIndex]?.id !== MIR_ID) {
      mirIndex = current.satellites.findIndex((satellite) => satellite.id === MIR_ID);
    }
    if (mirIndex < 0) {
      mirShown = false;
      return;
    }
    const orbit = mirOrbitAt(jd);
    mirShown = orbit.flown || showMir.checked;
    // A Mir that free drift has brought down stays down until drift ends.
    draw(current, mirIndex);
    if (!mirShown) {
      if (followed === mirIndex) {
        release(true, 'Mir was in orbit from 19 February 1986 to 23 March 2001. Switch on “Show Mir at any date” to see it at this date.');
      }
      return;
    }
    // Free drift owns every orbit once it has begun.
    if (engine) return;
    const given = mirGiven ?? current.satellites[mirIndex];
    if (Math.abs(given.aKm - orbit.aKm) > 0.2 || Math.abs(given.e - orbit.e) > 2e-5) {
      current.replaceElements(mirIndex, { ...current.meanElementsAt(mirIndex, jd), aKm: orbit.aKm, e: orbit.e });
    }
    mirGiven = { aKm: orbit.aKm, e: orbit.e };
  }

  // ── Attitude control ───────────────────────────────────────────────────────

  /** The selected satellite's id and the simulation flying it, if it is drawn as a model. */
  function steered() {
    const id = system?.satellites[selected]?.id;
    return { id, simulation: id && layer ? layer.steering.simulationOf(id) : null };
  }

  /**
   * Hand the orbit what the thrusters of the flown craft have given: a reboost,
   * or the small push left over when thrusters unload a momentum store.
   */
  function applyThrust(current: OrbitalSatelliteSystem, models: SatelliteModelLayer, jd: number) {
    for (const id of models.steering.flownIds()) {
      const push = models.steering.takeDeltaV(id, thrustPush);
      if (!push) continue;
      const index = current.satellites.findIndex((satellite) => satellite.id === id);
      if (index < 0 || decayed.has(index)) continue;
      if (engine) engine.applyDeltaV(index, push);
      else current.replaceElements(index, { ...elementsAfterDeltaV(current.meanElementsAt(index, jd), push), epochJd: jd });
      lastReadoutMs = Number.NEGATIVE_INFINITY;
    }
  }

  function writeControl(models: SatelliteModelLayer, model: SpacecraftModel, id: string, jd: number) {
    const simulation = models.steering.simulationOf(id);
    const figures = controlReadout(controlHardwareFor(model), simulation, simulation?.coarse);
    text('satellite-control-hardware', figures.hardware);
    text('satellite-control-mode', figures.mode);
    text('satellite-pointing', figures.pointing);
    text('satellite-store', figures.store);
    text('satellite-propellant', figures.propellant);
    text('satellite-thrusters', figures.thrusters);
    text('satellite-control-basis', figures.basis);
    knockButton.disabled = !figures.flown;
    turnButton.disabled = !figures.steering;
    unloadButton.disabled = !figures.canUnload;
    reboostButton.disabled = !figures.canReboost;
    controlOn.disabled = !figures.flown || !controlHardwareFor(model);
    if (controlOn.checked !== figures.controlOn) controlOn.checked = figures.controlOn;
    turnButton.setAttribute('aria-pressed', String(figures.turned));
    const turnLabel = figures.turned ? 'Turn back' : 'Turn 30°';
    if (turnButton.textContent !== turnLabel) turnButton.textContent = turnLabel;

    const folds = canDeploy(model);
    deployment.disabled = deployButton.disabled = !folds;
    const out = Math.round(models.steering.deployment(id, jd) * 100);
    // While the slider is being dragged it is left alone.
    if (document.activeElement !== deployment && deployment.value !== String(out)) deployment.value = String(out);
    text('satellite-deployment-value', `${out} %`);
    text('satellite-deployment-help', folds
      ? 'Folds the model as it was launched. Running the deployment takes ten minutes of the simulation’s clock.'
      : 'This model has no arrays or masts that fold.');
  }

  // ── Free drift ─────────────────────────────────────────────────────────────

  function startDrift(current: OrbitalSatelliteSystem, models: SatelliteModelLayer) {
    const jd = state.julianDate;
    catalogue = current.satellites.slice();
    engine = new SatelliteDriftEngine(jd, current.satellites.map((_, index) => ({
      elements: current.meanElementsAt(index, jd),
      spacecraft: spacecraftProperties(models.modelOf(index))
    })), { weather: weather() });
    notice = `Free drift began on ${formatJulianAsDate(jd)}.`;
  }

  function stopDrift() {
    if (system && catalogue && catalogue.length === system.satellites.length) {
      const down = [...decayed];
      decayed.clear();
      catalogue.forEach((record, index) => system!.restoreRecord(index, record));
      for (const index of down) draw(system, index);
    }
    engine = null;
    catalogue = null;
    decayed.clear();
    notice = '';
  }

  function stepDrift(current: OrbitalSatelliteSystem, jd: number) {
    if (!engine) return;
    for (const index of engine.advance(jd, DRIFT_BUDGET_MS, followed >= 0 ? followed : selected)) {
      const status = engine.status(index, jd);
      if (status.decayed) {
        decayed.add(index);
        draw(current, index);
        if (index === followed) release(true, `${current.satellites[index].name} re-entered on ${formatJulianAsDate(status.elements.epochJd)}.`);
      } else {
        if (decayed.delete(index)) draw(current, index);
        current.replaceElements(index, status.elements);
      }
    }
  }

  // ── The follow camera ──────────────────────────────────────────────────────

  function worldPlace(current: OrbitalSatelliteSystem, index: number, out: Vector3): Vector3 {
    return current.group.localToWorld(out.fromArray(current.currentPositionsAu, index * 3));
  }

  function follow() {
    const current = system;
    if (!current || selected < 0 || !current.group.visible) return;
    const reason = options.blocked() ?? (decayed.has(selected)
      ? `${current.satellites[selected].name} has re-entered. Pick another satellite or go back to catalogue orbits.` : null);
    if (reason) {
      notice = reason;
      lastReadoutMs = Number.NEGATIVE_INFINITY;
      return;
    }
    if (followed < 0) {
      priorScale = scale.checked;
      setScale(true);
      scale.disabled = true;
      time.setFlightRate(Number(rate.value));
    }
    followed = selected;
    framePending = true;
    notice = engine ? notice : '';
    state.followBodyId = null;
    options.onFollow(current.satellites[followed].name);
    sync();
  }

  /** Let go of the camera and the clock. `refocus` returns the view to the Earth. */
  function release(refocus = false, because = '') {
    if (followed < 0) return;
    followed = -1;
    framePending = false;
    if (priorMinimum !== null && controls.minDistance === appliedMinimum) controls.minDistance = priorMinimum;
    priorMinimum = null;
    // A flight that began meanwhile set the clock and the scale switch for itself.
    if (!options.flightOwnsClock()) {
      time.setFlightRate(null);
      scale.disabled = false;
      setScale(priorScale);
    }
    if (because) notice = because;
    lastReadoutMs = Number.NEGATIVE_INFINITY;
    sync();
    options.onRelease();
    if (refocus) options.focusEarth();
  }

  /** Closest the eye may come to the followed satellite: just clear of its bounding sphere. */
  function closestRangeAu(): number {
    return layer && followed >= 0 ? layer.displayRadiusAu(followed) * 1.15 : 0;
  }

  /**
   * The host's limits are set for planets; a close-up needs to come within
   * metres. Called ahead of the camera controls each frame, because the host
   * may restore its own limit at any time.
   */
  function holdCameraLimits() {
    const minimum = closestRangeAu();
    if (!(minimum > 0) || controls.minDistance <= minimum) return;
    priorMinimum ??= controls.minDistance;
    controls.minDistance = appliedMinimum = minimum;
  }

  function trackCamera(current: OrbitalSatelliteSystem, models: SatelliteModelLayer) {
    worldPlace(current, followed, place);
    const radiusAu = models.displayRadiusAu(followed);
    const minimum = closestRangeAu();
    if (framePending) {
      // Look down on the sunward side, so the lit spacecraft has the Earth behind it.
      current.group.getWorldPosition(centre);
      offset.copy(place).sub(centre).normalize();
      side.copy(place).negate().normalize(); // Toward the Sun, at the scene's origin.
      offset.multiplyScalar(0.5).addScaledVector(side, 0.7);
      if (offset.lengthSq() < 1e-6) offset.set(0, 0, 1);
      camera.position.copy(place).addScaledVector(offset.normalize(), (radiusAu * 2.8) / Math.min(1, camera.aspect));
      controls.target.copy(place);
      // The controls have already run this frame: aim the camera here.
      camera.lookAt(place);
      framePending = false;
    } else {
      // Carry the whole view along with the satellite; the pilot's own orbiting and zoom are kept.
      offset.copy(place).sub(lastPlace);
      camera.position.add(offset);
      controls.target.copy(place);
      offset.copy(camera.position).sub(place);
      const range = offset.length();
      if (range < minimum) {
        if (range > 0) offset.multiplyScalar(1 / range);
        else offset.set(0, 0, 1);
        camera.position.copy(place).addScaledVector(offset, minimum);
      }
    }
    lastPlace.copy(place);
    holdCameraLimits();
    camera.updateMatrixWorld();
  }

  // ── Readouts ───────────────────────────────────────────────────────────────

  function describeModel(model: SpacecraftModel, record: NormalizedSatellite, jd: number) {
    const properties = spacecraftProperties(model);
    const orbitNote = record.id !== MIR_ID ? ''
      : ` Its orbit here is representative: ${mirOrbitAt(jd).flown
        ? 'the height follows the published perigee and apogee for this date'
        : 'Mir was not in orbit on this date and is shown at its height of early 1996'}, at its 51.6° inclination. `
        + 'Where it is along that orbit is not real.';
    text('satellite-owner', `Owner: ${ownerLine(record.name)}`);
    text('satellite-model-name', model.name);
    text('satellite-mass', whole.format(model.massKg) + ' kg');
    text('satellite-drag-area', tenth.format(properties.dragAreaM2) + ' m² · Cd ' + model.cd.toFixed(1));
    text('satellite-assumptions', `${record.name} is drawn and weighed as: ${model.name}. ${model.massBasis}. ${model.assumptions}${orbitNote}`);
  }

  /** Models that have an outer skin to leave off: the hull of the rest cannot be opened. */
  const hasSkin = new WeakMap<SpacecraftModel, boolean>();

  const DRAWN_AS: Record<DrawnDetail, string> = {
    'stand-in': 'A plain stand-in, while it is small on screen',
    model: 'The full model',
    fine: 'The full model with its fine detail'
  };

  /** What the panel says under the look, by what is on screen. */
  const LOOK_HELP: Record<LookShown, (name: string) => string> = {
    'as-chosen': () => 'Changes only what is drawn. The physics always takes the model built from parts.',
    loading: (name) => `${name} is loading. Until it is ready the model built from parts is drawn.`,
    failed: (name) => `${name} could not be loaded, so the model built from parts is drawn. To try again, choose Built from parts and then ${name}.`,
    'part-deployed': (name) => `${name} cannot show arrays part way out, so the model built from parts is drawn until they are fully out.`
  };
  /** The model whose looks the list holds. */
  let looksListed = '';

  /** The looks the selected model can be drawn in, and why the chosen one is not on screen if it is not. */
  function describeLook(models: SatelliteModelLayer, model: SpacecraftModel) {
    const all = looks.looks(model.id);
    if (looksListed !== model.id) {
      looksListed = model.id;
      look.replaceChildren(...all.map(({ id, name }) => new Option(name, id)));
    }
    const chosen = looks.lookOf(model.id);
    if (look.value !== chosen.id) look.value = chosen.id;
    look.disabled = all.length < 2;
    text('satellite-look-help', all.length < 2 ? 'This spacecraft has one look: the model built from parts.'
      : LOOK_HELP[models.lookShownOf(selected) ?? 'as-chosen'](chosen.name));
  }

  /** The look on screen, named only for a model that has more than one. */
  function lookOnScreen(models: SatelliteModelLayer, model: SpacecraftModel): string {
    const [parts, ...others] = looks.looks(model.id);
    const shown = models.lookShownOf(selected);
    if (!others.length || !shown) return '';
    return ` · ${shown === 'as-chosen' ? looks.lookOf(model.id).name : parts.name}`;
  }

  /** The size of the model as its drives stand now, how it is being drawn, and whether its hull can be opened. */
  function describeDrawing(models: SatelliteModelLayer, model: SpacecraftModel) {
    const states = models.driveStatesOf(selected);
    const [x, y, z] = envelopeM(model, states ?? []);
    const metres = (value: number) => (value >= 10 ? whole.format(value) : tenth.format(value));
    text('satellite-size', `${metres(x)} × ${metres(y)} × ${metres(z)} m along its own x, y and z`
      + (states?.length ? ', as its arrays stand now' : ''));
    const detail = models.detailOf(selected);
    text('satellite-detail', detail ? DRAWN_AS[detail] + lookOnScreen(models, model) : 'A dot: too small on screen for its model');
    let skinned = hasSkin.get(model);
    if (skinned === undefined) {
      skinned = everyPart(model).some((part) => part.skin);
      hasSkin.set(model, skinned);
    }
    openHull.disabled = !skinned;
    if (!skinned && openHull.checked) openHull.checked = false;
    text('satellite-open-hull-note', skinned
      ? 'Leaves off the outer panels and blankets to show the tanks, wheels and equipment inside.'
      : 'This model is not built down to what is inside its hull.');
    models.openIndex = openHull.checked ? selected : -1;
  }

  function writeReadout(current: OrbitalSatelliteSystem, models: SatelliteModelLayer, jd: number) {
    const record = current.satellites[selected];
    if (!record) {
      readout.hidden = true;
      models.openIndex = -1;
      return;
    }
    readout.hidden = false;
    const model = models.modelOf(selected);
    describeModel(model, record, jd);
    describeDrawing(models, model);
    describeLook(models, model);
    if (decayed.has(selected)) {
      for (const id of ['altitude', 'speed', 'period', 'apsides', 'inclination', 'light', 'density', 'decay']) text('satellite-' + id, 'Re-entered');
      return;
    }
    const figures = telemetry.at(current.meanElementsAt(selected, jd), spacecraftProperties(model));
    const { budget } = figures;
    text('satellite-altitude', kilometres(figures.altitudeKm));
    text('satellite-speed', figures.speedKmS.toFixed(3) + ' km/s');
    text('satellite-period', figures.periodMin < 600 ? tenth.format(figures.periodMin) + ' min' : (figures.periodMin / 60).toFixed(2) + ' h');
    text('satellite-apsides', `${whole.format(figures.perigeeAltitudeKm)} × ${whole.format(figures.apogeeAltitudeKm)} km`);
    text('satellite-inclination', figures.inclinationDeg.toFixed(2) + '°');
    text('satellite-light', budget.illumination >= 0.999 ? 'Sunlit' : budget.illumination <= 0.001 ? 'In Earth’s shadow' : 'Partial shadow');
    text('satellite-density', density(budget.densityKgM3));
    text('satellite-ballistic', tenth.format(figures.ballisticCoefficientKgM2) + ' kg/m²');
    text('satellite-decay', formatAxisRate(figures.axisRateKmPerDay));
    const source = catalogue?.[selected] ?? record;
    text('satellite-decay-observed', source.meanMotionDotRevDay2 === undefined ? 'Not in this record'
      : formatAxisRate(observedAxisRateKmPerDay(source.aKm, source.meanMotionRevDay, source.meanMotionDotRevDay2)));
    text('satellite-force-central', formatAcceleration(budget.centralMS2));
    text('satellite-force-j2', formatAcceleration(budget.j2MS2));
    text('satellite-force-harmonics', formatAcceleration(budget.higherHarmonicsMS2));
    text('satellite-force-moon', formatAcceleration(budget.moonMS2));
    text('satellite-force-sun', formatAcceleration(budget.sunMS2));
    text('satellite-force-srp', formatAcceleration(budget.radiationPressureMS2));
    text('satellite-force-drag', formatAcceleration(budget.dragMS2));
    writeControl(models, model, record.id, jd);
  }

  function writeStatus(current: OrbitalSatelliteSystem, models: SatelliteModelLayer, jd: number) {
    const inPicture = current.satellites.length - outOfFleet.size - (mirIndex >= 0 && !mirShown ? 1 : 0);
    const parts = [`${whole.format(inPicture)} satellites · ${models.shownCount} drawn as 3D models.`];
    if (outOfFleet.size) parts.push(`${whole.format(outOfFleet.size)} commercial or unlisted objects are hidden.`);
    if (engine) {
      const lagDays = engine.worstLagDays(jd);
      if (lagDays > 0.02) parts.push(`Drift is up to ${lagDays < 2 ? tenth.format(lagDays * 24) + ' hours' : tenth.format(lagDays) + ' days'} behind the clock.`);
      if (decayed.size) parts.push(`${decayed.size} re-entered.`);
    }
    if (notice) parts.push(notice);
    say(parts.join(' '));
  }

  function sync() {
    const ready = !!system?.initialized && system.group.visible && system.satellites.length > 0;
    select.disabled = orbitModel.disabled = showMir.disabled = showAll.disabled = !ready;
    followButton.disabled = !ready || selected < 0;
    releaseButton.disabled = followed < 0;
    followButton.setAttribute('aria-pressed', String(followed >= 0));
    if (!ready) {
      look.disabled = true;
      readout.hidden = true;
      say(welcome);
    }
  }

  // ── Wiring ─────────────────────────────────────────────────────────────────

  function bind(next: OrbitalSatelliteSystem | null) {
    if (next === system) return;
    release();
    layer?.dispose();
    layer = next ? createSatelliteModelLayer(next, looks) : null;
    if (layer) layer.sizeFactor = Number(size.value) || 1;
    engine = null;
    catalogue = null;
    decayed.clear();
    mirIndex = -1;
    mirShown = false;
    mirGiven = null;
    outOfFleet.clear();
    fleetOf = '';
    listed = '';
    selected = -1;
    system = next;
    orbitModel.value = 'catalogue';
  }

  select.addEventListener('change', () => {
    if (!system) return;
    selected = system.satellites.findIndex((satellite) => satellite.id === select.value);
    system.highlightOrbit(selected);
    if (!engine) notice = '';
    lastReadoutMs = Number.NEGATIVE_INFINITY;
    if (followed >= 0 && selected >= 0) follow();
  }, { signal });
  followButton.addEventListener('click', follow, { signal });
  releaseButton.addEventListener('click', () => release(true), { signal });
  rate.addEventListener('change', () => { if (followed >= 0) time.setFlightRate(Number(rate.value)); }, { signal });
  orbitModel.addEventListener('change', () => {
    if (!system || !layer) return;
    if (orbitModel.value === 'drift') startDrift(system, layer);
    else stopDrift();
    lastReadoutMs = Number.NEGATIVE_INFINITY;
  }, { signal });
  activity.addEventListener('change', () => {
    telemetry.setWeather(weather());
    engine?.setWeather(weather());
    lastReadoutMs = Number.NEGATIVE_INFINITY;
  }, { signal });
  showMir.addEventListener('change', () => { lastReadoutMs = Number.NEGATIVE_INFINITY; }, { signal });
  showAll.addEventListener('change', () => { lastReadoutMs = Number.NEGATIVE_INFINITY; }, { signal });
  openHull.addEventListener('change', () => { lastReadoutMs = Number.NEGATIVE_INFINITY; }, { signal });
  knockButton.addEventListener('click', () => {
    const { id } = steered();
    if (id) layer?.steering.knock(id);
    lastReadoutMs = Number.NEGATIVE_INFINITY;
  }, { signal });
  turnButton.addEventListener('click', () => {
    const { simulation } = steered();
    // About the axis that points at the Earth, so the instruments keep their view.
    simulation?.slew([0, 0, 1], simulation.slewed ? 0 : TURN_RAD);
    lastReadoutMs = Number.NEGATIVE_INFINITY;
  }, { signal });
  unloadButton.addEventListener('click', () => {
    steered().simulation?.unloadNow();
    lastReadoutMs = Number.NEGATIVE_INFINITY;
  }, { signal });
  reboostButton.addEventListener('click', () => {
    steered().simulation?.reboost(REBOOST_MS);
    lastReadoutMs = Number.NEGATIVE_INFINITY;
  }, { signal });
  controlOn.addEventListener('change', () => {
    steered().simulation?.setControl(controlOn.checked);
    lastReadoutMs = Number.NEGATIVE_INFINITY;
  }, { signal });
  deployment.addEventListener('input', () => {
    const { id } = steered();
    if (id) layer?.steering.setDeployment(id, Number(deployment.value) / 100);
    lastReadoutMs = Number.NEGATIVE_INFINITY;
  }, { signal });
  deployButton.addEventListener('click', () => {
    const { id } = steered();
    if (!id || !layer) return;
    // From fully out there is nothing to run: fold it first.
    if (layer.steering.deployment(id, state.julianDate) >= 1) layer.steering.setDeployment(id, 0);
    layer.steering.deploy(id, state.julianDate, DEPLOYMENT_S);
    lastReadoutMs = Number.NEGATIVE_INFINITY;
  }, { signal });
  size.addEventListener('change', () => {
    if (layer) layer.sizeFactor = Number(size.value) || 1;
    if (followed >= 0) framePending = true;
  }, { signal });
  look.addEventListener('change', () => {
    const model = layer && selected >= 0 ? layer.modelOf(selected) : null;
    if (!model) return;
    looks.choose(model.id, look.value);
    saveLooks(looks.choices());
    lastReadoutMs = Number.NEGATIVE_INFINITY;
  }, { signal });
  sync();

  return {
    /** True while the camera is held on a satellite. */
    get following() { return followed >= 0; },
    /** Distance from the eye to the nearest drawn model's surface, AU. */
    get nearestForegroundAu() { return layer?.group.visible ? layer.nearestForegroundAu : Infinity; },
    /** Once a frame, after the satellite system has placed its markers. */
    update(viewportHeight: number, timestampMs = performance.now()) {
      bind(options.system());
      const current = system;
      const models = layer;
      if (!current?.initialized || !models) {
        sync();
        return;
      }
      if (!current.group.visible) {
        release();
        models.update(state.julianDate, camera, viewportHeight, -1);
        sync();
        return;
      }
      const jd = state.julianDate;
      tendFleet(current);
      tendMir(current, jd);
      fillList(current);
      stepDrift(current, jd);
      if (followed >= current.satellites.length) release();
      // The eye moves with the satellite first, so the models are placed and the
      // foreground is measured from where this frame is drawn.
      if (followed >= 0) trackCamera(current, models);
      models.update(jd, camera, viewportHeight, followed);
      applyThrust(current, models, jd);
      if (timestampMs - lastReadoutMs >= READOUT_EVERY_MS) {
        lastReadoutMs = timestampMs;
        sync();
        writeReadout(current, models, jd);
        writeStatus(current, models, jd);
      }
    },
    /** Ahead of the camera controls each frame: keeps the close-up's camera limit in force. */
    holdCameraLimits,
    /** The host calls this when another view takes the camera. */
    release: () => release(),
    dispose() {
      release();
      engine = null;
      catalogue = null;
      layer?.dispose();
      layer = null;
      looks.dispose();
      system = null;
    }
  };
}

import './flight.css';
import precursorGuide from '../../../../backend/shipyard/Martian/battlecruiser-precursor/index.html?url';
import rangeGuide from '../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/range.html?url';
import physicsGuide from '../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/flight-physics.html?url';
import type { Group, Object3D, PerspectiveCamera } from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { CatalogBody } from '../../../sim/catalog';
import type { SolarSystemModel } from '../../../sim/solarSystemModel';
import type { SimulationState } from '../../app/stateStore';
import type { TimeController } from '../../app/timeController';
import { AU_KM, DAY_SECONDS } from '../../../constants';
import { PLANETARY_ROTATION } from '../../../data/planetaryRotation';
import type { BayAction } from './bayDynamics';
import { MarsFlight, solarField, type Heading } from './marsFlight';
import { arsia, pavonis, type FlightVehicle } from './vehicles';
import { loadFlightView, type View } from './flightView';
import { navigationPanel } from './navigationPanel';

type Options = {
  model: SolarSystemModel;
  bodies: Map<string, CatalogBody>;
  state: SimulationState;
  time: TimeController;
  mars: Object3D;
  parent: Group;
  camera: PerspectiveCamera;
  controls: OrbitControls;
  canvas: HTMLCanvasElement;
  scale: HTMLInputElement;
  signal: AbortSignal;
  setPaused: (value: boolean) => void;
  focusMars: () => void;
  earthActive: () => boolean;
  closeMobilePanel: () => void;
};

const integer = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const distance = new Intl.NumberFormat('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const km = (metres: number) => distance.format(metres / 1000) + ' km';
const speed = (mps: number) => (mps / 1000).toFixed(3) + ' km/s';
const signed = (n: number, threshold: number) => Math.abs(n) < threshold ? '' : n < 0 ? '−' : '+';
const headingHelp: Record<Heading, string> = {
  prograde: 'Aim along your velocity relative to Mars. Burning adds speed.',
  retrograde: 'Aim against your velocity relative to Mars. Coast through the turn, then burn to slow down.',
  outward: 'Aim away from the center of Mars. An outward burn can brake a descent.',
  inward: 'Aim at the center of Mars. An inward burn first brakes outward motion. Watch the range rate.',
  normal: 'Aim perpendicular to your orbital plane. Burning tilts the orbit.',
  antinormal: 'Aim opposite the orbit normal. Burning tilts the orbit the other way.',
  manual: 'Steer in 5° steps around the ship’s axes. The steering jets hold the new orientation.',
};
function clock(seconds: number) {
  seconds = Math.floor(seconds + 1e-8);
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, Math.floor(seconds % 60)]
    .map(n => String(n).padStart(2,'0')).join(':');
}

export function createFlightController(options: Options) {
  const { state, time, signal, scale, canvas, camera, controls } = options;
  const field = solarField(options.model, options.bodies);
  const element = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
  const panel = element<HTMLDetailsElement>('flight-panel');
  const launch = element<HTMLButtonElement>('flight-launch');
  const launchPavonis = element<HTMLButtonElement>('flight-launch-pavonis');
  const board = element<HTMLButtonElement>('flight-board');
  const strip = element('flight-strip');
  const message = element('flight-message');
  const welcome = message.textContent;
  const acceleration = element<HTMLInputElement>('flight-acceleration');
  element<HTMLAnchorElement>('flight-guide').href = physicsGuide;
  element<HTMLAnchorElement>('flight-gunnery').href = rangeGuide;
  element<HTMLAnchorElement>('flight-precursor').href = precursorGuide;
  const rate = element<HTMLSelectElement>('flight-rate');
  const heading = element<HTMLSelectElement>('flight-heading');
  const water = element<HTMLProgressElement>('flight-water');
  const pause = element<HTMLButtonElement>('flight-pause');
  const cut = element<HTMLButtonElement>('flight-cut');
  const bayPanel = element('flight-bay-controls');
  const bayRate = element<HTMLSelectElement>('flight-bay-rate');
  for (const option of rate.options) bayRate.add(new Option(option.text, option.value));
  const bayActions = Array.from(bayPanel.querySelectorAll<HTMLButtonElement>('[data-flight-bay]'));
  const presets = Array.from(panel.querySelectorAll<HTMLButtonElement>('[data-burn]'));
  let flight: MarsFlight | undefined;
  let view: Awaited<ReturnType<typeof loadFlightView>> | undefined;
  let priorScale = false;
  let savedView: View = 'free';
  let aboard: ReturnType<typeof import('./interior/board').openInterior> | undefined;
  let boardingError = '';
  const autoHeading = new Option('Autopilot', 'auto');
  autoHeading.disabled = autoHeading.hidden = true;
  heading.add(autoHeading);
  const director = navigationPanel(signal, (name, mode) => {
    if (!flight) return;
    flight.startNavigation(name, mode);
    instruments(flight);
  }, () => burn(0));

  function showVehicle(ship?: FlightVehicle) {
    element('flight-fleet').hidden = !!ship;
    element('flight-class').hidden = element('flight-spec').hidden = !ship;
    text('flight-name', ship?.name ?? 'Martian fleet');
    if (!ship) return;
    text('flight-callsign', ship.name.toUpperCase());
    text('flight-class', 'Martian battlecruiser · ' + (ship.id === 'arsia' ? 'Heavy V3' : 'Precursor'));
    text('flight-spec', `${ship.lengthM} m · ${integer.format(ship.dryMassKg / 1000)} t dry · ${integer.format(ship.crew.complement)} crew`);
    text('flight-solar-speed-label', ship.name + ' vs Sun');
    text('flight-trail-label', ship.name + ' trail');
    text('flight-drive-note', ship.id === 'arsia'
      ? 'Arsia can hold 15 g for 24 hours from full tanks.'
      : 'Pavonis uses estimated mass and drive ratings with a 12 g command limit.');
    element('pilot').setAttribute('aria-label', ship.name + ' flight controls');
    board.hidden = element('flight-bay').hidden = !ship.hasHangar;
    element('flight-gunnery').hidden = element('flight-guide').hidden = ship.id !== 'arsia';
    acceleration.max = element('flight-max-burn').dataset.burn = String(ship.maxGravityG);
    text('flight-max-burn', ship.maxGravityG + ' g');
  }

  function text(id: string, value: string) {
    const node = element(id);
    if (node.textContent !== value) node.textContent = value;
  }

  function bayInstruments(f: MarsFlight) {
    const { bay, kite } = f;
    element('flight-kite').hidden = !kite;
    element('flight-speed-readout').hidden = !!kite;
    element('flight-kite-readout').hidden = !kite;
    // In the hangar the guidance panel is hidden, so retain its disengage action.
    const guided = !!f.pilot?.active;
    cut.hidden = !f.demand && (bayPanel.hidden ? guided : !guided);
    if (kite) {
      const metres = kite.position.distanceTo(f.position);
      text('flight-kite-state', kite.impact ? 'Kite impact' : 'Kite in flight');
      text('flight-kite-range', metres < 1000 ? metres.toFixed(1) + ' m' : (metres / 1000).toFixed(2) + ' km');
    }
    if (bayPanel.hidden) return;

    // Run the pumps quickly while leaving time to watch Kite turn and fly out.
    // The interior has its own speed selector on the same simulation clock.
    const action = bay.operation;
    const auto = action === 'vent' || action === 'pressurize' ? 60
      : action === 'open' || action === 'close' ? 4 : 10;
    const label = 'Auto · ' + auto + '×';
    if (bayRate.options[0].text !== label) bayRate.options[0].text = label;
    if (!aboard) time.setFlightRate(bayRate.value === 'auto' ? auto : Number(bayRate.value));
    const pressure = bay.pressurePa < 1000 ? Math.round(bay.pressurePa) + ' Pa'
      : (bay.pressurePa / 1000).toFixed(1) + ' kPa';
    const progress = action === 'launch' ? (-bay.y).toFixed(1) + ' m out · ' + (-bay.speed).toFixed(1) + ' m/s'
      : !bay.locked && !kite ? (bay.pitch * 180 / Math.PI).toFixed(1) + '° pitch · ' + (bay.pitchRate * 180 / Math.PI).toFixed(1) + '°/s'
      : pressure + ' · ' + Math.round(bay.doors * 100) + '% open';
    text('flight-bay-status', bay.status);
    text('flight-bay-detail', f.impact ? 'Reset orbit to fly again' : state.paused ? 'Resume to operate'
      : f.demand ? 'Cut thrust to operate' : !f.baySafe ? 'Waiting for steady flight'
      : progress);
    for (const button of bayActions) {
      const command = button.dataset.flightBay as BayAction;
      button.hidden = command !== action && !bay.can(command, true);
      button.disabled = state.paused || !bay.can(command, f.baySafe);
    }
  }

  function navigation(f: MarsFlight) {
    const n = f.navigation;
    director.update(f);
    const body = n.name;
    text('flight-speed-label', 'Speed vs ' + body);
    text('flight-live-speed-label', 'Speed vs ' + body);
    text('flight-altitude-label', body + ' altitude');
    text('flight-live-altitude-label', body + ' altitude');
    text('flight-outward-label', 'Away from ' + body);
    text('flight-inward-label', 'Toward ' + body);
    const radial = Math.abs(n.radialSpeed);
    const trend = radial < .005 ? 'Steady range' : n.radialSpeed < 0 ? 'Closing' : 'Receding';
    const rate = signed(n.radialSpeed, .005) + (radial < 100 ? radial.toFixed(2) + ' m/s' : speed(radial));
    const unbound = n.speed >= n.escapeSpeed;
    const passed = unbound && n.radialSpeed > 0;
    const crossing = n.periapsisAltitude !== null && n.periapsisAltitude <= 0 && !passed;
    const altitude = km(n.altitude);
    const relative = speed(n.speed);
    text('flight-aim-help', f.pilot?.active ? 'Change heading or thrust to take manual control.'
      : headingHelp[f.heading].replace('Mars', body));
    text('flight-altitude', altitude);
    text('flight-live-altitude', altitude);
    text('flight-speed', relative);
    text('flight-live-speed', relative);
    text('flight-direction', trend + ' · radial');
    text('flight-live-direction', trend);
    text('flight-radial', rate);
    text('flight-live-radial', rate);
    text('flight-transverse', speed(n.transverseSpeed));
    text('flight-binding', f.impact ? 'Impact' : crossing ? 'Impact if coasting' : unbound ? 'Unbound' : 'Bound orbit');
    element('flight-binding').classList.toggle('flight-alert', crossing || unbound);
    if (view?.mode === 'map') {
      text('flight-frame', body + ' orbit map');
      text('status-focus', 'Orbit map · ' + body);
      const distanceKm = camera.position.distanceTo(controls.target) * AU_KM;
      const kmPerPixel = 2 * distanceKm * Math.tan(camera.getEffectiveFOV() * Math.PI / 360)
        / Math.max(1, canvas.clientHeight);
      text('flight-scale', integer.format(100 * kmPerPixel) + ' km');
    }
    if (!element<HTMLDetailsElement>('flight-orbit-data').open) return;
    text('flight-range-label', 'From ' + body + ' center');
    text('flight-mars-g-label', body + ' gravity');
    text('flight-mars-speed-label', body + ' vs Sun');
    text('flight-orbit-rate-label', body + ' around Sun');
    text('flight-mars-spin-label', body + ' axial spin');
    text('flight-range', km(n.range));
    text('flight-radial-a', signed(n.radialAcceleration, .00005) + Math.abs(n.radialAcceleration).toFixed(4) + ' m/s²');
    text('flight-mars-g', n.bodyGravity.toPrecision(4) + ' m/s²');
    text('flight-circular', speed(n.circularSpeed));
    text('flight-escape', speed(n.escapeSpeed));
    text('flight-periapsis', passed ? 'Passed' : crossing ? 'Below surface'
      : n.periapsisAltitude === null ? '—' : km(n.periapsisAltitude));
    text('flight-solar-speed', n.solar ? speed(n.solar.shipSpeed) : '—');
    text('flight-mars-speed', n.solar ? speed(n.solar.bodySpeed) : '—');
    text('flight-orbit-rate', n.solar ? (n.solar.bodyAngularSpeed * DAY_SECONDS * 180 / Math.PI).toFixed(4) + '°/day' : '—');
    const spin = PLANETARY_ROTATION[body.toLowerCase()];
    text('flight-mars-spin', spin ? (spin.primeMeridianRateDegPerDay / 24).toFixed(4) + '°/h' : '—');
  }

  function instruments(f: MarsFlight) {
    const ship = f.vehicle;
    bayInstruments(f);
    navigation(f);
    const limit = f.driveLimit;
    const g = f.gravity.toFixed(limit === 'rated' ? 3 : 2) + ' g';
    const limitLabel = limit === 'thermal' ? 'Heat limited' : limit === 'rated' ? 'Rated thrust' : '';
    const angle = f.turnRemaining * 180 / Math.PI;
    text('flight-demand', f.demand.toFixed(2) + ' g');
    text('flight-g', g);
    text('flight-limit', limitLabel);
    element('flight-delivered').style.width = (f.gravity / ship.maxGravityG * 100).toFixed(2) + '%';
    text('flight-live-g', g);
    text('flight-elapsed', clock(f.elapsed));
    text('flight-state', f.impact ? 'Impact' : state.paused ? 'Paused' : !f.water ? 'Tanks empty'
      : limitLabel || (f.gravity ? 'Thrust' : 'Coasting'));
    text('flight-turn', angle.toFixed(1) + '°');
    if (f.heading === 'manual' && !f.pilot?.active) {
      const roll = f.rollRemaining * 180 / Math.PI;
      text('flight-roll', Math.abs(roll) < .05 ? '0.0°' : Math.abs(roll).toFixed(1) + (roll < 0 ? '° left' : '° right'));
    }
    const thrust = f.gravity * f.mass * ship.standardGravity;
    text('flight-thrust', (thrust / 1e6).toFixed(1) + ' MN');
    text('flight-flow', f.waterFlow.toFixed(1) + ' kg/s');
    text('flight-dv', (f.remainingDv / 1000).toFixed(1) + ' km/s');
    text('flight-water-mass', integer.format(f.water / 1000) + ' t');
    text('flight-mass', integer.format(f.mass / 1000) + ' t');
    text('flight-com', f.properties.com.z.toFixed(2) + ' m');
    text('flight-spin', (f.attitude.omega.length() * 180 / Math.PI).toFixed(3) + '°/s');
    text('flight-rcs', f.attitude.rcsFlow.toFixed(3) + ' kg/s');
    text('flight-request-n', (f.requestedThrust / 1e6).toFixed(1) + ' MN');
    text('flight-sustained', f.sustainedGravity.toFixed(3) + ' g');
    const power = f.thermal.instruments(thrust);
    const generation = power.generation < 1e12 ? (power.generation / 1e6).toFixed(1) + ' MW'
      : (power.generation / 1e15).toFixed(3) + ' PW';
    text('flight-endurance', thrust ? clock(f.remainingDv * f.mass / thrust) : '—');
    text('flight-load', (100 * power.generation / ship.reactorPowerW).toFixed(2) + '%');
    text('flight-generation', generation);
    text('flight-power', (power.jet / 1e15).toFixed(3) + ' PW');
    text('flight-reactor-temp', f.thermal.reactor.temperature.toFixed(1) + ' K');
    text('flight-temp', f.thermal.nozzle.temperature.toFixed(1) + ' K');
    text('flight-heat', (power.absorbed / 1e6).toFixed(1) + ' MW');
    text('flight-radiated', (power.radiated / 1e6).toFixed(1) + ' MW');
    water.value = f.water / ship.waterKg;
    text('flight-pause', state.paused ? 'Resume' : 'Pause');
    const guided = !!f.pilot?.active;
    text('flight-cut', f.demand ? 'Cut thrust' : guided ? 'Disengage' : 'Burn 0.38 g');
    const stopped = !!f.impact || !f.water || f.bay.requiresCoast;
    heading.disabled = stopped;
    const mode = guided ? 'auto' : f.heading;
    if (heading.value !== mode) heading.value = mode;
    const label = f.pilot?.mode === 'brake' ? 'Auto turn' : 'Autopilot';
    if (guided && autoHeading.text !== label) autoHeading.text = label;
    element('flight-steer').hidden = stopped || f.heading !== 'manual';
    cut.disabled = acceleration.disabled = stopped;
    if (stopped || f.pilot) acceleration.value = String(f.demand);
    for (const b of presets) {
      b.disabled = stopped;
      const pressed = !guided && Number(b.dataset.burn) === Number(acceleration.value);
      if (b.getAttribute('aria-pressed') !== String(pressed)) b.setAttribute('aria-pressed', String(pressed));
    }
    text('flight-message', boardingError || (f.impact ? 'Impact with ' + f.impact + '. Reset orbit to fly again.'
      : !f.water ? 'Water depleted. Coasting under gravity.'
      : f.bay.requiresCoast ? 'Drives locked · ' + f.bay.status + (bayPanel.hidden ? '. Use Rear hangar to operate the bay.' : '')
      : limit === 'thermal' ? 'Drive temperature high · Coast to cool the drives.'
      : limit === 'rated' ? 'Full thrust · Current mass limits acceleration.'
      : !bayPanel.hidden && !f.kite ? 'Recover the bay air, open the doors and turn Kite to face the ventral exit.'
      : (f.pilot?.target.name ?? 'Mars') + ' reference frame · True scale'));
  }

  async function enter(mode?: string, deckNumber?: number) {
    if (!flight?.vehicle.hasHangar || board.disabled || aboard) return;
    board.disabled = true;
    boardingError = '';
    const current = flight;
    try {
      const { openInterior } = await import('./interior/board');
      if (current !== flight || signal.aborted) return;
      options.closeMobilePanel();
      aboard = openInterior({
        flight, isPaused: () => state.paused, pause: options.setPaused, burn,
        rate: Number(rate.value), setRate: time.setFlightRate,
        close() {
          aboard?.dispose();
          aboard = undefined;
          if (bayPanel.hidden) time.setFlightRate(Number(rate.value));
          else bayInstruments(current);
        }
      }, mode, deckNumber);
    } catch (err) {
      if (current !== flight || signal.aborted) return;
      boardingError = 'Unable to board. ' + (err instanceof Error ? err.message : 'Try again.');
    } finally {
      if (current === flight && !signal.aborted) board.disabled = false;
    }
  }

  function setScale(real: boolean) {
    if (scale.checked === real) return;
    scale.checked = real;
    scale.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function select(mode: View) {
    if (!flight || !view || (mode === 'kite' && !flight.kite)) return;
    const { vehicle } = flight;
    if ((mode === 'bay' || mode === 'kite') && !vehicle.hasHangar) return;
    const body = flight.pilot?.target.name ?? 'Mars';
    if (mode !== 'free') {
      if (view.mode === 'free' || state.focusedBodyId !== 'mars') options.focusMars();
      state.followBodyId = null;
      text('status-focus', mode === 'ship' ? 'Following · ' + vehicle.name : mode === 'aft' ? 'Aft view · ' + vehicle.name
        : mode === 'bay' ? 'Rear hangar · Arsia'
        : mode === 'kite' ? 'Following · Kite' : 'Orbit map · ' + body);
    }
    view.select(mode, flight);
    const inspecting = mode === 'bay' || mode === 'kite';
    text('flight-frame', mode === 'map' ? body + ' orbit map' : 'Heliocentric view');
    element('flight-map-key').hidden = mode !== 'map';
    element('flight-motion').hidden = inspecting;
    bayPanel.hidden = element('flight-ship').hidden = !inspecting;
    element('flight-rate-field').hidden = inspecting;
    if (!inspecting) {
      bayRate.value = 'auto';
      if (!aboard) time.setFlightRate(Number(rate.value));
    }
    bayInstruments(flight);
    element('flight-chase').setAttribute('aria-pressed', String(mode === 'ship'));
    element('flight-aft').setAttribute('aria-pressed', String(mode === 'aft'));
    element('flight-map').setAttribute('aria-pressed', String(mode === 'map'));
    element('flight-bay').setAttribute('aria-pressed', String(mode === 'bay'));
    element('flight-kite').setAttribute('aria-pressed', String(mode === 'kite'));
  }

  function reset(vehicle: FlightVehicle) {
    if (!view) return;
    director.reset();
    board.disabled = false;
    boardingError = '';
    flight = new MarsFlight(state.julianDate, field, vehicle);
    savedView = 'free';
    acceleration.value = '0';
    heading.value = 'prograde';
    element('flight-steer').hidden = true;
    view.update(flight, options.mars);
    select('ship');
    instruments(flight);
    strip.hidden = element('pilot').hidden = false;
    options.closeMobilePanel();
    panel.scrollIntoView({block: 'start'});
  }

  function startFromUrl(query: URLSearchParams) {
    const id = query.get('flight');
    if (id === 'arsia' || id === 'pavonis') void start(id === 'arsia' ? arsia : pavonis, query);
  }

  async function start(vehicle: FlightVehicle, query?: URLSearchParams) {
    if (launch.disabled || flight || signal.aborted || options.earthActive()) return;
    panel.open = true;
    launch.disabled = launchPavonis.disabled = true;
    message.textContent = `Loading ${vehicle.name} · ${vehicle.lengthM} m…`;
    try {
      const loaded = await loadFlightView(camera, controls, vehicle);
      if (signal.aborted || options.earthActive()) {
        loaded.dispose();
        message.textContent = welcome;
        return;
      }
      view = loaded;
      priorScale = scale.checked;
      setScale(true);
      scale.disabled = true;
      time.setFlightRate(Number(rate.value));
      options.parent.add(view.root);
      showVehicle(vehicle);
      reset(vehicle);
      const cameraMode = query?.get('view');
      if (vehicle.hasHangar && query?.has('aboard')) void enter(query.get('aboard')!, Number(query.get('deck')));
      else if (cameraMode === 'bay' || cameraMode === 'aft' || cameraMode === 'map') select(cameraMode);
    } catch (e) {
      end();
      message.textContent = 'Unable to start flight. ' + (e instanceof Error ? e.message : 'Try again.');
    } finally {
      if (!signal.aborted) launch.disabled = launchPavonis.disabled = false;
    }
  }

  function end() {
    if (!view?.root.parent) return;
    aboard?.dispose();
    aboard = undefined;
    flight = undefined;
    director.reset();
    view.dispose();
    view = undefined;
    time.setFlightRate(null);
    scale.disabled = false;
    setScale(priorScale);
    strip.hidden = element('pilot').hidden = true;
    text('flight-frame', 'Heliocentric view');
    showVehicle();
    message.textContent = welcome;
    if (!options.earthActive()) options.focusMars();
  }

  function update() {
    if (!flight || !view) return;
    if (options.earthActive()) {
      if (savedView === 'free') savedView = view.mode;
      if (flight.demand || flight.pilot?.active) burn(0);
    }
    // Use the shared absolute clock. Repeated frames at the same JD cost no fuel.
    if (!flight.impact) {
      try {
        flight.advanceTo(state.julianDate);
      } catch (error) {
        end();
        message.textContent = error instanceof Error ? error.message : 'Flight data unavailable.';
        return;
      }
      if (flight.impact) options.setPaused(true);
    }
    if (!options.earthActive()) {
      view.update(flight, options.mars);
      if (savedView !== 'free') { select(savedView); savedView = 'free'; }
    }
    instruments(flight);
  }

  function burn(g: number) {
    if (!flight || flight.impact || !flight.water || flight.bay.requiresCoast) return;
    flight.stopNavigation();
    flight.demand = g;
    acceleration.value = String(g);
    instruments(flight);
  }

  // Viewed from aft with dorsal up, +X points left and positive twist
  // around the bow is clockwise. Touch and keyboard share the same steps.
  const step = Math.PI / 36;
  const steering: Record<string, [number, number, number]> = {
    q: [0, 0, -step], w: [0, step, 0], e: [0, 0, step],
    a: [step, 0, 0], s: [0, -step, 0], d: [-step, 0, 0],
  };
  function aim(key: string) {
    if (!flight || flight.impact || !flight.water || flight.bay.requiresCoast) return;
    flight.nudge(...steering[key]);
    instruments(flight);
  }

  function click(target: HTMLElement, fn: () => void) {
    target.addEventListener('click',fn,{signal});
  }
  click(launch, () => void start(arsia));
  click(launchPavonis, () => void start(pavonis));
  click(board, () => void enter());
  click(element('flight-telemetry'), () => {
    const diagnostic = element('flight-diagnostics');
    diagnostic.hidden = !diagnostic.hidden;
    element('flight-telemetry').setAttribute('aria-expanded',String(!diagnostic.hidden));
  });
  click(element('flight-reset'), () => { if (flight) reset(flight.vehicle); });
  click(element('flight-end'), () => {
    const choice = flight?.vehicle.id === 'pavonis' ? launchPavonis : launch;
    end();
    panel.scrollIntoView({ block: 'start' });
    choice.focus({ preventScroll: true });
  });
  click(element('flight-chase'), () => select('ship'));
  click(element('flight-aft'), () => select('aft'));
  click(element('flight-map'), () => select('map'));
  click(element('flight-ship'), () => select('ship'));
  click(element('flight-bay'), () => select('bay'));
  click(element('flight-kite'), () => select('kite'));
  for (const button of bayActions) click(button, () => {
    if (!flight || state.paused) return;
    flight.operateBay(button.dataset.flightBay as BayAction);
    instruments(flight);
  });
  click(cut, () => burn(flight?.demand || flight?.pilot?.active ? 0 : .38));
  click(pause, () => options.setPaused(!state.paused));
  for (const b of presets) click(b, () => burn(Number(b.dataset.burn)));
  panel.querySelectorAll<HTMLButtonElement>('[data-steer]').forEach(b => click(b, () => aim(b.dataset.steer!)));
  acceleration.addEventListener('input', () => burn(Number(acceleration.value)), {signal});
  rate.addEventListener('change', () => { if (flight) time.setFlightRate(Number(rate.value)); }, {signal});
  bayRate.addEventListener('change', () => { if (flight) bayInstruments(flight); }, {signal});
  heading.addEventListener('change', () => {
    flight?.steer(heading.value as Heading);
    if (flight) instruments(flight);
    element('flight-steer').hidden = heading.value !== 'manual';
  }, {signal});
  canvas.addEventListener('keydown', e => {
    if (!flight || aboard || options.earthActive() || e.ctrlKey || e.metaKey || e.altKey) return;
    const key = e.key.toLowerCase();
    if (key === 'x') burn(0);
    else if (Object.hasOwn(steering, key)) aim(key);
    else return;
    e.preventDefault();
  }, {signal});
  launch.disabled = launchPavonis.disabled = false;
  return {
    startFromUrl, end, update,
    onTimeJump() { flight?.reanchor(state.julianDate); },
    get active() { return !!flight; },
    get mapping() { return !!flight && !options.earthActive() && view?.mode === 'map'; },
    get mappedBodyId() {
      return this.mapping ? flight?.pilot?.target.name.toLowerCase() ?? 'mars' : undefined;
    },
    get following() {
      return !!flight && !options.earthActive() && (view?.mode === 'ship' || view?.mode === 'aft' || view?.mode === 'bay' || view?.mode === 'kite');
    },
    release() { if (flight && !options.earthActive()) select('free'); },
    renderInterior() {
      if (!aboard) return false;
      aboard.render();
      return true;
    },
    dispose() { aboard?.dispose(); view?.dispose(); },
  };
}

import './flight.css';
import type { Group, Object3D, PerspectiveCamera } from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { CatalogBody } from '../../../sim/catalog';
import type { SolarSystemModel } from '../../../sim/solarSystemModel';
import type { SimulationState } from '../../app/stateStore';
import type { TimeController } from '../../app/timeController';
import type { WorkspaceView } from '../../app/workspaceNavigation';
import { AU_KM, DAY_SECONDS } from '../../../constants';
import { PLANETARY_ROTATION } from '../../../data/planetaryRotation';
import carrierLayout from '../../../../backend/shipyard/Martian/assault-carrier/layout.json' with { type: 'json' };
import type { BayAction } from './bayDynamics';
import { MarsFlight, solarField, type Heading } from './marsFlight';
import { DROPSHIP_MASS_KG, DROPSHIP_STATIONS, kite as kiteVehicle, type FlightVehicle } from './vehicles';
import { arsiaYard, carrierYard, createFleetPicker, fleet } from './fleetPicker';
import { loadFlightView, type View } from './flightView';
import { courseMonitor, courseWarning } from './courseMonitor';
import { predictCourse } from './flightCourse';
import { createPilotAssist, pilotReference } from './pilotAssist';
import { createPilotLook } from './pilotLook';
import { createPilotLayout } from './pilotLayout';
import { createPilotHud } from './pilotHud';
import { createPilotThrottle, driveAssistStatus, hasDriveAssist, throttleControls, type ThrottleAction } from './pilotThrottle';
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
  focusSun: () => void;
  /** Change tabs, as a press on the tab would. */
  openView: (view: WorkspaceView) => void;
  resizeInterior: import('../../app/graphicsResolution').InteriorResize;
  setPilotPanel: (active: boolean) => void;
  resizeViewport: () => void;
  setMobilePanel: (open: boolean) => void;
  /** A flight started, ended, was held for solar inspection or resumed. */
  onFlightChange: () => void;
  /** A ship is loading or failed to load. An empty message clears either one. */
  onLoading: (message: string, failed: boolean) => void;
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
  manual: 'Pitch and yaw by 1° per tap. Hold Shift for 5°. Roll by 5° with Q/E. The diamond marks your requested heading.',
};
// Keep short pulses legible even on Kite, whose peak tank draw is below 1 g/s.
function metric(value: number, unit: string) {
  if (!value) return '0 ' + unit;
  const scale = Math.max(-3, Math.min(6, Math.floor(Math.log10(value) / 3)));
  const prefix = ['n','µ','m','','k','M','G','T','P','E'][scale + 3];
  return Number((value / 1000 ** scale).toPrecision(4)) + ' ' + prefix + unit;
}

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
  const picker = createFleetPicker(element('flight-fleet'), signal, ship => void start(ship));
  picker.busy(true); // Ships launch into the Starship view, which opens after the first frame.
  const inspectSun = element<HTMLButtonElement>('flight-inspect-sun');
  const board = element<HTMLButtonElement>('flight-board');
  const strip = element('flight-strip');
  const helm = element<HTMLButtonElement>('flight-kite-helm');
  const defenceButton = element<HTMLButtonElement>('flight-pdc');
  const defence = { deployed: true, extension: 1 };
  let lastRigFrame = performance.now();
  const pilotButton = element('flight-pilot');
  const pilotExit = element('flight-pilot-exit');
  const mapPilot = element('flight-map-pilot');
  const scope = element('pilot-scope');
  const lookControl = element('pilot-look-control');
  const freeLook = element<HTMLButtonElement>('pilot-free-look');
  const look = createPilotLook(canvas, signal, mode => {
    freeLook.setAttribute('aria-pressed', String(mode === 'locked'));
    freeLook.querySelector('kbd')!.textContent = mode === 'locked' ? 'Esc' : 'L';
    text('pilot-look-hint', mode === 'unavailable' ? 'Mouse capture unavailable. Drag to look.'
      : mode === 'pending' ? 'Starting…' : mode === 'locked' ? 'Esc releases · F centers' : '');
  });
  const visor = createPilotHud(canvas, camera, look);
  const layout = createPilotLayout(canvas, signal, options.setMobilePanel);
  const dock = element<HTMLDetailsElement>('pilot-dock');
  const arrival = element('flight-arrival');
  const quickBurn = element<HTMLButtonElement>('flight-burn');
  const throttle = createPilotThrottle();
  const sharedThrottle = ['less', 'more', 'mix'] as const;
  const throttleButtons = [
    ...sharedThrottle.map(action => throttleButton('flight', action)),
    ...sharedThrottle.map(action => throttleButton('pilot', action)),
    throttleButton('pilot', 'brake'), throttleButton('pilot', 'toggle'),
  ];
  const assist = createPilotAssist();
  const courses = courseMonitor(f => predictCourse(f, field));
  const project = element<HTMLInputElement>('flight-course');
  const courseKey = element('flight-course-key');
  const message = element('flight-message');
  const welcome = message.textContent;
  const brakes = element<HTMLButtonElement>('flight-brakes');
  const cruise = element<HTMLSelectElement>('flight-cruise');
  const customCruise = new Option();
  customCruise.hidden = true;
  const acceleration = element<HTMLInputElement>('flight-acceleration');
  const guide = element<HTMLAnchorElement>('flight-guide');
  const gallery = element<HTMLAnchorElement>('flight-gallery');
  gallery.href = carrierYard + 'gallery.html';
  element<HTMLAnchorElement>('flight-gunnery').href = arsiaYard + 'range.html';
  const inspector = element<HTMLAnchorElement>('flight-precursor');
  const section = element<HTMLAnchorElement>('flight-section');
  const dropships = element<HTMLAnchorElement>('flight-dropships');
  const boatGuide = element<HTMLAnchorElement>('flight-boat');
  const rate = element<HTMLSelectElement>('flight-rate');
  const heading = element<HTMLSelectElement>('flight-heading');
  const propellant = element<HTMLProgressElement>('flight-propellant');
  const refill = element<HTMLButtonElement>('flight-refill');
  const pause = element<HTMLButtonElement>('flight-pause');
  const cut = element<HTMLButtonElement>('flight-cut');
  const bayPanel = element('flight-bay-controls');
  const bayRate = element<HTMLSelectElement>('flight-bay-rate');
  const dropPanel = element('flight-drop-controls');
  const dropView = element<HTMLButtonElement>('flight-carrier-bay');
  const dropSelect = element<HTMLSelectElement>('flight-drop-select');
  const dropRate = element<HTMLSelectElement>('flight-drop-rate');
  const launchDrop = element<HTMLButtonElement>('flight-drop-launch');
  const followDrop = element<HTMLButtonElement>('flight-drop-follow');
  const showBays = element<HTMLButtonElement>('flight-drop-bays');
  for (const option of rate.options) {
    bayRate.add(new Option(option.text, option.value));
    dropRate.add(new Option(option.text, option.value));
  }
  DROPSHIP_STATIONS.forEach((_, i) => dropSelect.add(new Option('Bay ' + (i + 1), String(i + 1))));
  const { dropshipLengthM, dropshipCrew, dropshipSeats, dropshipClamps } = carrierLayout;
  const dropMass = DROPSHIP_MASS_KG / 1000 + ' t';
  text('flight-drop-length', dropshipLengthM + ' m');
  text('flight-drop-capacity', `TV-inspired layout per craft · ${dropshipCrew} pilots side by side · ${dropshipSeats} folding seats for regular Marines · ${dropshipClamps} Goliath clamps`);
  text('flight-drop-test', `Uncrewed test · Only the ${dropMass} craft leaves Scirocco. All personnel stay aboard.`);
  element<HTMLDetailsElement>('flight-drop-manifest').open = !matchMedia('(max-width: 735px) and (max-height: 560px)').matches;
  const bayActions = Array.from(bayPanel.querySelectorAll<HTMLButtonElement>('[data-flight-bay]'));
  const presets = Array.from(panel.querySelectorAll<HTMLButtonElement>('[data-burn]'));
  let flight: MarsFlight | undefined;
  let held: { craft: MarsFlight; jd: number; paused: boolean } | undefined;
  let shown = false; // The Starship view has the camera.
  let view: Awaited<ReturnType<typeof loadFlightView>> | undefined;
  let priorScale = false;
  let savedView: View = 'free';
  let fromPilot = false;
  let aboard: ReturnType<typeof import('./interior/board').openInterior> | undefined;
  let boarding = 0;
  let flightError = '';
  let pending: { message: string } | undefined;
  const autoHeading = new Option('Autopilot', 'auto');
  autoHeading.disabled = autoHeading.hidden = true;
  heading.add(autoHeading);
  // Visiting another workspace hands over the camera, never the engines.
  function acceptingCommands() {
    return shown && !aboard && !strip.hidden && !signal.aborted;
  }
  function automated(f: MarsFlight) { return !!(f.pilot?.active || f.route); }
  const director = navigationPanel(signal, (name, mode, low) => {
    if (!acceptingCommands() || !flight || automated(flight)) return;
    if (mode === 'orbit' && !flight.pilot?.active && flight.demand > 0) flight.setCruiseG(flight.demand);
    flight.startNavigation(name, mode, undefined, low);
    instruments(flight);
  }, () => { if (flight?.pilot?.active) burn(0); });

  function showSpecs(f: MarsFlight) {
    const ship = f.vehicle;
    const recon = ship.forceRecon ?? 0;
    const troops = ship.marines ? ` · ${integer.format(ship.marines - recon)} marines` : '';
    const detachment = recon ? ` + ${integer.format(recon)} Force Recon` : '';
    text('flight-spec', `${ship.lengthM} m · ${integer.format(f.dryMassKg / 1000)} t dry · ${integer.format(ship.crew.complement)} crew${troops}${detachment}`);
    if (f.dropships.length) {
      const docked = f.dropships.filter(craft => !craft).length;
      text('flight-drop-staging', `${docked} docked · ${docked * dropshipSeats} seats · ${docked * dropshipClamps} clamps`);
    }
  }

  function showVehicle(ship?: FlightVehicle) {
    picker.show(ship);
    element('flight-class').hidden = element('flight-spec').hidden = !ship;
    text('flight-name', ship?.name ?? 'Martian fleet');
    inspectSun.hidden = !ship;
    if (!ship) return;
    text('flight-callsign', ship.name.toUpperCase());
    const entry = fleet.find(item => item.ship.id === ship.id)!;
    text('flight-class', 'Martian ' + entry.type);
    inspector.href = entry.guide;
    section.href = entry.section;
    const carrier = ship.id === 'scirocco';
    dropships.hidden = boatGuide.hidden = gallery.hidden = !carrier;
    if (carrier) {
      dropships.href = entry.guide + '#bay';
      boatGuide.href = element<HTMLAnchorElement>('flight-drop-cutaway').href = entry.guide + '#boat';
    }
    inspector.setAttribute('aria-label', `Explore ${ship.name} in 3D (opens in a new tab)`);
    section.setAttribute('aria-label', `${ship.name} cutaway (opens in a new tab)`);
    text('flight-solar-speed-label', ship.name + ' vs Sun');
    text('flight-trail-label', ship.name + ' trail');
    text('flight-drive-note', ship.id === 'arsia'
      ? 'The four main drives support up to 15 g.'
      : `${ship.name} uses estimated mass and drive ratings with a ${ship.maxGravityG} g command limit.`);
    element('pilot').setAttribute('aria-label', ship.name + ' flight controls');
    brakes.hidden = !ship.brakes;
    const corvette = ship.id === 'kite';
    element('flight-kite-tools').hidden = !corvette;
    board.hidden = !ship.hasHangar && !carrier && !corvette;
    text('flight-board', corvette ? 'Board Kite · Decks & stairs' : carrier ? 'Board Scirocco' : 'Board Hyperion · Decks & hangar');
    element('flight-bay').hidden = !ship.hasHangar;
    element('flight-gunnery').hidden = ship.id !== 'arsia';
    guide.hidden = ship.id !== 'arsia' && !carrier;
    guide.href = (carrier ? carrierYard : arsiaYard) + 'flight-physics.html';
    acceleration.max = element('flight-max-burn').dataset.burn = String(ship.maxGravityG);
    text('flight-max-burn', ship.maxGravityG + ' g');
    for (const b of presets) b.hidden = Number(b.dataset.burn) > ship.maxGravityG;
    customCruise.value = '';
    cruise.replaceChildren(customCruise);
    for (const g of new Set([.3, .38, 1, 2, 5, 10, ship.maxGravityG])) {
      if (g <= ship.maxGravityG) cruise.add(new Option(g + ' g', String(g)));
    }
  }

  function text(id: string, value: string) {
    const node = element(id);
    if (node.textContent !== value) node.textContent = value;
  }

  function dropshipInstruments(f: MarsFlight) {
    const i = f.selectedDrop;
    const boat = f.dropships[i];
    const following = view?.mode === 'drop';
    const departing = f.departingDrop;
    const label = 'Dropship ' + (i + 1);
    const release = departing !== null ? 'Clearing bay ' + (departing + 1) : '';
    const blocked = f.impact ? 'Reset orbit to fly again' : state.paused ? 'Resume to launch'
      : release || (f.route ? 'Cancel route to launch' : f.pilot?.active ? 'Disengage autopilot' : f.demand ? 'Cut thrust to launch'
        : !f.dropSafe ? 'Waiting for steady flight' : '');
    const status = !boat ? label + ' · Docked' : boat.impact ? label + ' · Impact'
      : departing === i ? release + (boat.onLauncher ? ' · Ejecting stern-first' : ' · Coasting') : label + ' · Coasting';
    text('flight-drop-status', status);
    const range = boat?.position.distanceTo(f.position) ?? 0;
    text('flight-drop-range', boat ? (range < 1000 ? range.toFixed(1) + ' m' : km(range)) + ' from ship'
      : blocked || `Ready · ${dropMass} · Uncrewed`);
    launchDrop.hidden = !!boat;
    launchDrop.disabled = !!boat || !!blocked;
    followDrop.hidden = !boat || following;
    showBays.hidden = !following;
    if (!aboard) time.setFlightRate(Number(dropRate.value));
  }

  function bayInstruments(f: MarsFlight) {
    const { bay, kite } = f;
    element('flight-kite').hidden = !kite;
    element('flight-speed-readout').hidden = !!kite;
    element('flight-kite-readout').hidden = !kite;
    // In the hangar the guidance panel is hidden, so retain its disengage action.
    const guided = !!f.pilot?.active;
    const inspecting = !bayPanel.hidden || !dropPanel.hidden;
    cut.hidden = !f.route && !f.demand && (guided ? !inspecting : inspecting && !!f.propellant);
    quickBurn.hidden = inspecting || automated(f);
    throttleInstruments(f);
    if (!dropPanel.hidden) dropshipInstruments(f);
    if (kite) {
      const metres = kite.position.distanceTo(f.position);
      text('flight-kite-state', kite.impact ? 'Kite impact' : 'Kite in flight');
      text('flight-kite-range', metres < 1000 ? metres.toFixed(1) + ' m' : (metres / 1000).toFixed(2) + ' km');
    }
    if (bayPanel.hidden) return;
    helm.hidden = !f.canPilotKite;
    helm.disabled = !!pending;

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
      : f.route ? 'Cancel route to operate' : guided ? 'Disengage autopilot' : f.demand ? 'Cut thrust to operate' : !f.baySafe ? 'Waiting for steady flight'
      : progress);
    for (const button of bayActions) {
      const command = button.dataset.flightBay as BayAction;
      button.hidden = command !== action && !bay.can(command, true);
      button.disabled = state.paused || automated(f) || !bay.can(command, f.baySafe);
    }
  }

  function throttleInstruments(f: MarsFlight) {
    const enabled = throttleControls(f);
    const assistStatus = driveAssistStatus(f, enabled.mix);
    const burnLabel = 'Burn ' + throttle.resume(f) + ' g';
    text('flight-burn', burnLabel);
    const pilot = piloting();
    for (const { button, action, seat } of throttleButtons) {
      const hidden = (!seat && (pilot || quickBurn.hidden))
        || (action === 'brake' && !f.brakeMaxG) || (action === 'mix' && !hasDriveAssist(f));
      const disabled = !enabled[action];
      if (button.hidden !== hidden) button.hidden = hidden;
      if (button.disabled !== disabled) button.disabled = disabled;
      if (action === 'toggle') {
        button.toggleAttribute('data-cut', enabled.toggle && !!f.demand);
        text(button.id, f.impact ? 'Impact' : !f.propellant ? 'Tanks empty' : f.driveLocked ? 'Locked'
          : automated(f) ? 'Guidance' : f.demand ? 'Cut thrust' : burnLabel);
      } else if (action === 'brake' || action === 'mix') {
        const pressed = String(action === 'brake' ? f.brakesSelected : enabled.mix && f.driveAssist);
        if (button.getAttribute('aria-pressed') !== pressed) button.setAttribute('aria-pressed', pressed);
        if (action === 'mix') text(button.id + '-status', assistStatus);
      }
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
    text('flight-aim-help', f.pilot?.active && f.pilot.mode === 'orbit'
      ? 'Cruise sets the travel acceleration. Autopilot can brake harder. Select Take control or press X to fly manually.'
      : automated(f) ? 'Guidance has control. Press X to cancel and cut thrust.'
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
    if (f.vehicle.id === 'kite' && defenceButton.getAttribute('aria-pressed') !== String(defence.deployed)) {
      defenceButton.setAttribute('aria-pressed', String(defence.deployed));
      defenceButton.textContent = defence.deployed ? 'Stow PDCs' : 'Deploy PDCs';
    }
    const ship = f.vehicle;
    bayInstruments(f);
    navigation(f);
    const limit = f.driveLimit;
    const opening = f.brakesSelected && f.brakeDoors < 1;
    const axial = f.axialG;
    const precision = limit === 'rated' ? 3 : 2;
    const g = axial.toFixed(precision) + ' g';
    const limitLabel = limit === 'thermal' ? 'Heat limited' : limit === 'rated' ? 'Rated thrust' : '';
    const angle = f.turnRemaining * 180 / Math.PI;
    const cruising = f.pilot?.active && f.pilot.mode === 'orbit';
    const requested = cruising ? f.cruiseG : Math.max(0, f.demand);
    cruise.hidden = !cruising;
    if (cruising && cruise.value !== String(requested)) {
      cruise.value = String(requested);
      if (cruise.selectedIndex < 0) {
        customCruise.value = String(requested);
        customCruise.text = requested + ' g';
        customCruise.selected = true;
      }
    }
    text('flight-demand-label', cruising ? 'Autopilot cruise' : f.brakesSelected ? 'Forward thrust' : 'Requested acceleration');
    text('flight-demand', requested.toFixed(2) + ' g');
    text('flight-g', g);
    text('flight-limit', limitLabel);
    const capacity = axial < 0 ? f.brakeMaxG : ship.maxGravityG;
    element('flight-delivered').style.width = (Math.abs(axial) / capacity * 100).toFixed(2) + '%';
    text('flight-live-g', g);
    if (piloting()) visor.engine(axial, precision, opening ? 'Brakes opening' : limitLabel);
    text('flight-elapsed', clock(f.elapsed));
    text('flight-state', f.impact ? 'Impact' : state.paused ? 'Paused' : !f.propellant ? 'Tanks empty'
      : opening ? 'Opening brakes' : limitLabel || (f.brakingG ? 'Braking' : f.gravity ? 'Thrust' : 'Coasting'));
    text('flight-turn', angle.toFixed(1) + '°');
    if (f.heading === 'manual' && !f.pilot?.active) {
      const roll = f.rollRemaining * 180 / Math.PI;
      text('flight-roll', Math.abs(roll) < .05 ? '0.0°' : Math.abs(roll).toFixed(1) + (roll < 0 ? '° left' : '° right'));
    }
    const thrust = f.nozzleThrust;
    text('flight-thrust', (thrust / 1e6).toFixed(1) + ' MN');
    text('flight-flow', f.propellantFlow.toFixed(2) + ' kg/s');
    text('flight-dv', (f.remainingDv / 1000).toFixed(1) + ' km/s');
    text('flight-propellant-mass', integer.format(f.propellant / 1000) + ' t');
    text('flight-mass', integer.format(f.mass / 1000) + ' t');
    text('flight-com', f.properties.com.z.toFixed(2) + ' m');
    text('flight-spin', (f.attitude.omega.length() * 180 / Math.PI).toFixed(3) + '°/s');
    const jets = f.steering;
    text('flight-rcs-force', metric(jets.forceN, 'N'));
    text('flight-rcs-power', metric(jets.powerW, 'W'));
    text('flight-rcs-input', metric(jets.inputW, 'W'));
    text('flight-rcs-energy', metric(jets.energyJ, 'J'));
    text('flight-rcs-baseline', metric(jets.baselineKgS * 1000, 'g/s'));
    text('flight-rcs', metric(jets.tankKgS * 1000, 'g/s'));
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
    propellant.value = f.propellant / ship.propellantKg;
    refill.disabled = !!f.route || !!f.impact || f.propellant >= ship.propellantKg;
    text('flight-pause', state.paused ? 'Resume' : 'Pause');
    const guided = automated(f);
    const canRefillDry = !f.propellant && !f.impact;
    text('flight-cut', canRefillDry ? 'Refill CO₂' : f.route ? 'Cancel route' : guided ? 'Disengage' : f.demand ? 'Cut thrust' : 'Coasting');
    const stopped = !!f.impact || !f.propellant || f.driveLocked;
    brakes.disabled = heading.disabled = stopped || guided;
    quickBurn.disabled = stopped || guided || !!f.demand;
    brakes.setAttribute('aria-pressed', String(f.brakesSelected));
    if (ship.brakes) {
      const start = Math.min(ship.brakes.maxG, f.brakeMaxG);
      const maximum = f.brakeMaxG.toFixed(2) + ' g';
      text('pilot-brake-limit', '≤' + maximum);
      text('flight-brakes', f.brakesSelected
        ? 'Cut brakes · ' + (-f.demand).toFixed(2) + ' of ' + maximum
        : 'Shoulder brakes · ' + start + ' g' + (start < f.brakeMaxG ? ' · max ' + maximum : ''));
    }
    const mode = guided ? 'auto' : f.heading;
    if (heading.value !== mode) heading.value = mode;
    const label = f.route ? 'Avoidance route' : f.pilot?.label ?? 'Autopilot';
    if (guided && autoHeading.text !== label) autoHeading.text = label;
    element('flight-steer').hidden = stopped || guided || f.heading !== 'manual';
    acceleration.disabled = stopped || (guided && !cruising);
    cut.disabled = !canRefillDry && !guided && (stopped || !f.demand);
    const minimum = cruising ? '0.05' : '0';
    if (acceleration.min !== minimum) acceleration.min = minimum;
    if (Number(acceleration.value) !== requested) acceleration.value = String(requested);
    for (const b of presets) {
      b.disabled = stopped || (guided && (!cruising || Number(b.dataset.burn) === 0));
      const pressed = !f.brakesSelected && (!guided || cruising) && Number(b.dataset.burn) === Number(acceleration.value);
      if (b.getAttribute('aria-pressed') !== String(pressed)) b.setAttribute('aria-pressed', String(pressed));
    }
    text('flight-message', pending?.message || flightError || (f.impact ? 'Impact with ' + f.impact + '. Reset orbit to fly again.'
      : !f.propellant ? 'CO₂ depleted. Coasting under gravity. Select Refill to restore thrust.'
      : f.departingDrop !== null ? 'Drives locked · Dropship ' + (f.departingDrop + 1) + ' clearing the bay'
      : f.bay.requiresCoast ? 'Drives locked · ' + f.bay.status + (bayPanel.hidden ? '. Use Rear hangar to operate the bay.' : '')
      : opening ? 'Opening shoulder armor · ' + Math.floor(f.brakeDoors * 100) + '%'
      : f.brakingG ? 'Shoulder brakes · Thrust opposite the bow · X to cut'
      : limit === 'thermal' ? 'Drive temperature high · Coast to cool the drives.'
      : limit === 'rated' ? 'Full thrust · Current mass limits acceleration.'
      : !bayPanel.hidden && !f.kite ? 'Recover the bay air, open the doors and turn Kite to face the ventral exit.'
      : (f.pilot?.target.name ?? 'Mars') + ' reference frame · True scale'));
  }

  function cancelBoarding() {
    boarding++;
    board.disabled = false;
  }

  async function enter(mode?: string, deckNumber?: number, station?: string) {
    if (!shown || !flight || board.hidden || board.disabled || aboard || pending) return;
    board.disabled = true;
    flightError = '';
    const current = flight;
    const request = ++boarding;
    try {
      const openInterior = current.vehicle.id === 'scirocco'
        ? (await import('./interior/carrierBoard')).openCarrierInterior
        : (await import('./interior/board')).openInterior;
      if (request !== boarding || current !== flight || !shown || signal.aborted) return;
      options.setMobilePanel(false);
      aboard = openInterior({
        resizeInterior: options.resizeInterior,
        flight, isPaused: () => state.paused, pause: options.setPaused, burn: g => burn(g, true),
        rate: Number(dropPanel.hidden ? rate.value : dropRate.value), setRate: time.setFlightRate,
        defence,
        pilot() {
          disembark();
          if (current.vehicle.id === 'kite') {
            select('pilot');
            canvas.focus({ preventScroll: true });
          } else {
            void start(kiteVehicle, undefined, current);
          }
        },
        close: disembark,
      }, mode, deckNumber, station);
      syncPilot();
      options.onFlightChange();
    } catch (err) {
      if (request !== boarding || current !== flight || !shown || signal.aborted) return;
      flightError = 'Unable to board. ' + (err instanceof Error ? err.message : 'Try again.');
    } finally {
      if (request === boarding && current === flight && !signal.aborted) board.disabled = false;
    }
  }

  function disembark() {
    aboard?.dispose();
    aboard = undefined;
    syncPilot();
    options.onFlightChange();
    if (!flight) return;
    if (bayPanel.hidden && dropPanel.hidden) time.setFlightRate(Number(rate.value));
    else bayInstruments(flight);
  }

  function setScale(real: boolean) {
    if (scale.checked === real) return;
    scale.checked = real;
    scale.dispatchEvent(new Event('change', { bubbles: true }));
  }

  // The ship needs true scale. The other views keep the visitor's own setting.
  function lockScale(on: boolean) {
    if (scale.disabled === on) return;
    if (on) priorScale = scale.checked;
    scale.disabled = on;
    setScale(on || priorScale);
  }

  // The Starship tab opened. A held flight resumes, and the camera returns to the ship on the next update.
  function show() {
    shown = true;
    message.after(inspectSun);
    if (held) resume(held);
    if (!flight) return;
    panel.open = true;
    strip.hidden = false;
    lockScale(true);
    if (flight.impact) options.setPaused(true);
  }

  // Another view takes the camera. The craft, its burn and its autopilot carry on.
  function hide() {
    shown = false;
    cancelBoarding();
    if (aboard) disembark();
    if (!flight || !view) return;
    if (savedView === 'free') savedView = view.mode === 'free' ? 'ship' : view.mode;
    view.select('free', flight);
    syncPilot();
    leaveWreck();
    strip.hidden = true;
    text('flight-frame', 'Heliocentric view');
    lockScale(false);
    // Next to the speed that the flight still sets, and in reach from every view.
    element('time-controls').append(inspectSun);
  }

  function piloting() {
    return shown && !!flight && view?.mode === 'pilot' && !aboard;
  }

  function syncPilot() {
    const active = piloting();
    pilotButton.setAttribute('aria-pressed', String(active));
    if (flight?.vehicle.id === 'kite') {
      text('flight-board', active ? 'Stand up · Walk inside Kite' : 'Board Kite · Decks & stairs');
    }
    const map = shown && !!flight && view?.mode === 'map' && !aboard;
    pilotExit.hidden = !active;
    element('pilot-help').hidden = !active && !map;
    mapPilot.hidden = !map || !fromPilot;
    if (!map) courseKey.hidden = true;
    if (!map && !active) courses.invalidate();
    // Move the existing flight controls so shortcuts, focus and state have a single owner.
    dock.hidden = !active;
    if (active && strip.parentElement !== dock) {
      dock.querySelector('summary')!.after(strip);
      element('pilot-views').before(arrival);
      dock.open = true;
    } else if (!active && strip.parentElement === dock) {
      element('flight-match-field').before(arrival);
      element('pilot-instruments').after(strip);
    }
    // Temporary camera handoffs preserve the seated view, never mouse capture.
    const keepView = !!flight && (!shown || !!aboard || (map && fromPilot));
    look.setActive(active, keepView);
    lookControl.hidden = !active;
    layout.setActive(active);
    assist.show(active);
    visor.setActive(active);
    options.setPilotPanel(active || (map && fromPilot));
  }

  function select(mode: View) {
    if (!shown || !flight || !view || (mode === 'kite' && !flight.kite)) return;
    const { vehicle } = flight;
    if ((mode === 'bay' || mode === 'kite') && !vehicle.hasHangar) return;
    const drops = mode === 'dropships' || mode === 'drop';
    if (drops && (vehicle.id !== 'scirocco' || (mode === 'drop' && !flight.dropships[flight.selectedDrop]))) return;
    const body = flight.pilot?.target.name ?? 'Mars';
    if (mode !== 'free') {
      if (view.mode === 'free' || state.focusedBodyId !== 'mars') options.focusMars();
      state.followBodyId = null;
      text('status-focus', mode === 'pilot' ? 'Pilot view · ' + vehicle.name
        : mode === 'ship' ? 'Following · ' + vehicle.name : mode === 'aft' ? 'Aft view · ' + vehicle.name
        : mode === 'bay' ? 'Rear hangar · Hyperion'
        : mode === 'dropships' ? 'Ventral bays · Scirocco'
        : mode === 'drop' ? 'Following · Dropship ' + (flight.selectedDrop + 1)
        : mode === 'kite' ? 'Following · Kite' : 'Orbit map · ' + body);
    }
    const mapChanged = (mode === 'map') !== (view.mode === 'map');
    const pilotChanged = (mode === 'pilot') !== (view.mode === 'pilot');
    if (mode === 'map' && view.mode !== 'map' && savedView !== 'map') fromPilot = view.mode === 'pilot';
    view.select(mode, flight);
    syncPilot();
    const inspecting = mode === 'bay' || mode === 'kite' || drops;
    text('flight-frame', mode === 'pilot' ? 'Pilot view' : mode === 'map' ? body + ' orbit map' : 'Heliocentric view');
    element('flight-map-key').hidden = mode !== 'map';
    element('flight-motion').hidden = inspecting;
    bayPanel.hidden = element('flight-ship').hidden = !inspecting || drops;
    dropPanel.hidden = element('flight-drop-return').hidden = !drops;
    dropView.hidden = vehicle.id !== 'scirocco' || mode === 'drop';
    dropView.setAttribute('aria-pressed', String(mode === 'dropships'));
    element('flight-rate-field').hidden = inspecting;
    if (!inspecting) {
      bayRate.value = 'auto';
      dropRate.value = '1';
      if (!aboard) time.setFlightRate(Number(rate.value));
    }
    bayInstruments(flight);
    element('flight-chase').setAttribute('aria-pressed', String(mode === 'ship'));
    element('flight-aft').setAttribute('aria-pressed', String(mode === 'aft'));
    element('flight-map').setAttribute('aria-pressed', String(mode === 'map'));
    element('flight-bay').setAttribute('aria-pressed', String(mode === 'bay'));
    element('flight-kite').setAttribute('aria-pressed', String(mode === 'kite'));
    // The orbit strip occupies its own row. Match the camera to the new
    // canvas before painting even the first frame after switching views.
    if (mapChanged || pilotChanged) options.resizeViewport();
  }

  /** An impact pauses the clock for the wreck. Leaving the wreck runs it again, for the Sun too. */
  function leaveWreck() {
    if (flight?.impact) options.setPaused(false);
  }

  function reset(vehicle: FlightVehicle, approach = false, released?: MarsFlight) {
    if (!view) return;
    leaveWreck();
    director.reset();
    cancelBoarding();
    flightError = '';
    assist.desired.value = '';
    if (!released) {
      defence.deployed = true;
      defence.extension = 1;
    }
    view.setDefence(defence.extension);
    // Optional, reproducible approach drill. Fly the setup in the same
    // model and end at the current solar epoch, paused before any correction.
    flight = released ?? new MarsFlight(state.julianDate - (approach ? 225 / DAY_SECONDS : 0), field, vehicle);
    if (approach) {
      options.setPaused(true);
      flight.steer('inward');
      flight.advance(180);
      flight.demand = 5;
      flight.advance(45);
      flight.demand = 0;
      rate.value = '10';
    }
    showSpecs(flight);
    dropSelect.selectedIndex = 0;
    savedView = 'free';
    acceleration.min = '0';
    acceleration.value = '0';
    heading.value = flight.heading;
    element('flight-steer').hidden = true;
    view.update(flight, options.mars);
    select('ship');
    instruments(flight);
    strip.hidden = element('pilot').hidden = false;
    options.setMobilePanel(false);
    panel.scrollIntoView({block: 'start'});
  }

  function startFromUrl(query: URLSearchParams) {
    picker.busy(false);
    const id = query.get('flight');
    const match = fleet.find(({ ship }) => ship.id === id || ship.name.toLowerCase() === id);
    if (match) void start(match.ship, query);
  }

  // Keep a reload on the chosen hull without reopening a previous ship's camera or deck.
  function setFlightUrl(vehicle?: FlightVehicle) {
    const url = new URL(location.href);
    if (vehicle) url.searchParams.set('flight', vehicle.name.toLowerCase());
    else url.searchParams.delete('flight');
    for (const key of ['view', 'aboard', 'deck', 'station', 'approach']) url.searchParams.delete(key);
    history.replaceState(history.state, '', url);
  }

  function cancelLoad(error = '') {
    pending = undefined;
    picker.busy(false);
    options.onLoading(error, !!error);
  }

  async function start(vehicle: FlightVehicle, query?: URLSearchParams, carrier?: MarsFlight) {
    options.openView('starship');
    if (!shown || pending || flight?.vehicle === vehicle || aboard || signal.aborted) return;
    panel.open = true;
    picker.busy(true);
    const request = { message: `Loading ${vehicle.name} · ${vehicle.lengthM} m…` };
    pending = request;
    flightError = '';
    message.textContent = request.message;
    options.onLoading(request.message, false);

    // Continue flying the current ship while its replacement loads. Resetting
    // or ending the flight invalidates this request, even if the pilot picks
    // the same hull again before the original GLB arrives.
    let loaded;
    try {
      loaded = await loadFlightView(camera, controls, vehicle, look);
    } catch (e) {
      if (pending !== request || signal.aborted) return;
      flightError = `Unable to start flight. Could not load ${vehicle.name}. Try again.`;
      cancelLoad(flightError);
      message.textContent = flightError;
      if (!query && document.activeElement === document.body) picker.focus(vehicle);
      console.warn(flightError, e);
      return;
    }
    if (pending !== request || signal.aborted) {
      loaded.dispose();
      return;
    }
    cancelLoad();
    if (!shown || aboard) {
      loaded.dispose();
      if (!flight) message.textContent = welcome;
      return;
    }

    // While the model loads, both craft continue moving on the shared clock.
    // Sample Kite only after confirming that the same carrier is still active.
    const released = carrier === flight ? carrier?.takeKiteHelm() : undefined;
    if (carrier && !released) {
      loaded.dispose();
      flightError = 'Kite unavailable. Check its status and disengage Hyperion guidance.';
      return;
    }
    view?.dispose();
    view = loaded;
    options.parent.add(view.root);
    try {
      lockScale(true);
      time.setFlightRate(Number(rate.value));
      showVehicle(vehicle);
      reset(vehicle, vehicle.id === 'arsia' && query?.get('view') === 'pilot'
        && query.get('approach') === 'mars' && !query.has('aboard'), released ?? undefined);
      options.onFlightChange();
      if (!query) {
        setFlightUrl(vehicle);
        picker.focus(vehicle);
        // With the drawer closed the picker is out of reach. The canvas takes the pilot's keys.
        if (document.activeElement === document.body) canvas.focus({ preventScroll: true });
      }
      const cameraMode = released ? 'pilot' : query?.get('view');
      if (!board.hidden && query?.has('aboard')) void enter(query.get('aboard')!, Number(query.get('deck')), query.get('station') ?? undefined);
      else if (vehicle.id === 'scirocco' && (cameraMode === 'dropships' || cameraMode === 'bay')) select('dropships');
      else if (cameraMode === 'pilot' || cameraMode === 'bay' || cameraMode === 'aft' || cameraMode === 'map') {
        select(cameraMode);
        if (cameraMode === 'pilot' && (released || document.activeElement === document.body || document.activeElement === element('panel-toggle'))) {
          canvas.focus({ preventScroll: true });
        }
      }
    } catch (e) {
      end();
      message.textContent = 'Unable to start flight. ' + (e instanceof Error ? e.message : 'Try again.');
      options.onLoading(message.textContent, true);
    }
  }

  function end() {
    cancelLoad();
    cancelBoarding();
    if (!view?.root.parent) return;
    aboard?.dispose();
    aboard = undefined;
    leaveWreck();
    flight = held = undefined;
    syncPilot();
    element('flight-fleet').hidden = false;
    director.reset();
    view.dispose();
    view = undefined;
    time.setFlightRate(null);
    lockScale(false);
    strip.hidden = element('pilot').hidden = true;
    text('flight-frame', 'Heliocentric view');
    showVehicle();
    flightError = '';
    message.textContent = welcome;
    setFlightUrl();
    if (shown) options.focusMars();
    options.onFlightChange();
  }

  function resume({ craft, jd, paused }: NonNullable<typeof held>) {
    held = undefined;
    options.setPaused(paused);
    time.setFlightRate(Number(rate.value));
    // Restore the scene first. Its jump handler must not reanchor the
    // original trajectory, discard a trail or restart active guidance.
    time.jumpTo(jd, { keepPlannerDates: true });
    flight = craft;
    view!.root.visible = true;
    element('pilot').hidden = element('flight-fleet').hidden = false;
    inspectSun.textContent = 'Hold flight & explore Sun';
    instruments(flight);
    options.onFlightChange();
  }

  // A solar inspection can run backwards or days per second. Detach the
  // whole flight, including the pilot and Kite, before releasing the clock.
  // No flight commands, date jumps or physics ticks reach it while held.
  function inspect() {
    if (!view || aboard) return;
    if (held) options.openView('starship');
    else if (flight) {
      cancelLoad();
      options.openView('solar');
      held = { craft: flight, jd: state.julianDate, paused: state.paused };
      flight = undefined;
      view.root.visible = false;
      element('pilot').hidden = element('flight-fleet').hidden = true;
      time.setFlightRate(null);
      options.focusSun();
      inspectSun.textContent = 'Return to ' + held.craft.vehicle.name;
      message.textContent = 'Flight held. Explore at any speed. Returning restores the flight date and controls.';
      options.onFlightChange();
    }
    inspectSun.focus();
  }

  // Advance once on the same epoch as the planets, independent of camera
  // updates, solar data requests and the currently selected display.
  function advance(julianDate: number) {
    if (!flight) return;
    if (!flight.impact) {
      try {
        flight.advanceTo(julianDate, view?.observeJets);
      } catch (error) {
        end();
        message.textContent = error instanceof Error ? error.message : 'Flight data unavailable.';
        return;
      }
      // From another view the clock would appear to stop for no reason.
      if (flight.impact && shown) options.setPaused(true);
    }
  }

  function update() {
    if (!flight || !view) return;
    const mapping = shown && !aboard && view.mode === 'map' && !flight.impact;
    const now = performance.now();
    const step = Math.min(100, now - lastRigFrame) / 1200;
    lastRigFrame = now;
    if (defence.extension !== Number(defence.deployed)) {
      defence.extension = defence.deployed ? Math.min(1, defence.extension + step) : Math.max(0, defence.extension - step);
      view.setDefence(defence.extension);
    }
    const report = mapping ? courses.read(flight, now) : null;
    view.update(flight, options.mars, project.checked ? report : null);
    if (!mapping) courseKey.hidden = true;
    else {
      const alert = report && courseWarning(report, flight.elapsed - report.elapsed);
      courseKey.hidden = !alert && !project.checked;
      const assumption = report?.mode === 'route' ? 'Timed route' : report?.mode === 'hold' ? 'Hold thrust' : 'Coast';
      const label = report ? assumption + ' · ' + report.horizon + ' s' : 'Course unavailable';
      text('flight-course-key', alert ? alert.title + ' · ' + alert.action : label);
      courseKey.toggleAttribute('data-risk', !!alert);
      courseKey.toggleAttribute('data-route', !!report?.alternative && project.checked);
    }
    if (shown && savedView !== 'free') { select(savedView); savedView = 'free'; }
    instruments(flight);
  }

  function burn(g: number, interior = false) {
    if (!flight || (interior ? !aboard : !acceptingCommands())) return;
    if (throttle.burn(flight, g)) instruments(flight);
  }

  function adjust(action: ThrottleAction) {
    if (!flight || !acceptingCommands() || document.hidden || layout.moving) return;
    if (throttle.command(flight, action)) instruments(flight);
  }

  function throttleButton(group: 'pilot' | 'flight', action: ThrottleAction) {
    const button = element<HTMLButtonElement>(group + '-' + action);
    const seat = group === 'pilot';
    click(button, event => {
      if (seat !== piloting()) return;
      adjust(action);
      // Return pointer users to the helm while retaining keyboard button focus.
      if (seat && (event.detail || button.disabled)) canvas.focus({ preventScroll: true });
    });
    return { button, action, seat };
  }

  // Viewed from aft with dorsal up, +X points left and positive twist
  // around the bow is clockwise. Touch and keyboard share the same steps.
  const step = Math.PI / 180;
  const steering: Record<string, [number, number, number]> = {
    q: [0, 0, -5 * step], w: [0, step, 0], e: [0, 0, 5 * step],
    a: [step, 0, 0], s: [0, -step, 0], d: [-step, 0, 0],
  };
  function aim(key: string, coarse = false) {
    if (!flight || !acceptingCommands() || automated(flight) || flight.impact || !flight.propellant || flight.driveLocked) return;
    const [yaw, pitch, roll] = steering[key];
    const factor = coarse ? 5 : 1;
    flight.nudge(yaw * factor, pitch * factor, roll);
    instruments(flight);
  }

  function click(target: HTMLElement, fn: (event: MouseEvent) => void) {
    target.addEventListener('click', event => {
      if (target.matches(':disabled') || target.closest('[hidden], [inert]')) return;
      if (target === inspectSun || acceptingCommands()) fn(event);
    }, { signal });
  }
  function afterAssist() {
    courses.invalidate();
    if (flight) {
      acceleration.value = String(Math.max(0, flight.demand));
      instruments(flight);
    }
    options.setMobilePanel(false);
    canvas.focus({ preventScroll: true });
  }
  click(freeLook, () => {
    if (piloting() && !canvas.closest('[data-move-hud]')) look.toggleLock();
  });
  const quarter = Math.PI / 2;
  const seatViews = [
    ['center', 0, 0], ['look-port', -quarter, 0], ['look-starboard', quarter, 0],
    ['look-aft', Math.PI, 0], ['look-up', 0, quarter], ['look-down', 0, -quarter],
  ] as const;
  for (const [id, yaw, pitch] of seatViews) {
    click(element('pilot-' + id), () => {
      if (!piloting()) return;
      options.setMobilePanel(false);
      look.setView(yaw, pitch);
      canvas.focus({ preventScroll: true });
    });
  }
  click(element('pilot-cancel'), () => {
    if (piloting() && flight?.route) { burn(0); afterAssist(); }
  });
  click(assist.level, () => {
    const body = flight?.localBody;
    if (!piloting() || !flight || automated(flight) || !body || assist.level.hidden) return;
    flight.startNavigation(body.name, 'level');
    afterAssist();
  });
  click(assist.match, () => {
    if (!piloting() || !flight || automated(flight) || assist.match.hidden) return;
    const speed = assist.desired;
    if (!speed.reportValidity()) return;
    const reference = pilotReference(flight, courses.read(flight, performance.now()));
    flight.startCourseMatch(speed.value === '' ? undefined : speed.valueAsNumber * 1000, reference.name);
    afterAssist();
  });
  click(assist.route, () => {
    if (!piloting() || !flight || automated(flight) || assist.route.hidden) return;
    // The hull may already have rotated since the last sampled warning.
    const fresh = predictCourse(flight, field);
    if (fresh?.alternative?.burn) flight.flyRoute(fresh);
    afterAssist();
  });
  click(inspectSun, inspect);
  click(board, () => {
    if (piloting() && flight?.vehicle.id === 'kite') void enter('kite-walk', 1);
    else void enter();
  });
  click(helm, () => {
    if (flight?.canPilotKite) void start(kiteVehicle, undefined, flight);
  });
  click(defenceButton, () => { defence.deployed = !defence.deployed; });
  function refillTanks() {
    if (!flight) return;
    flight.refillPropellant();
    courses.invalidate();
    instruments(flight);
  }
  click(refill, refillTanks);
  click(element('flight-telemetry'), () => {
    const diagnostic = element('flight-diagnostics');
    diagnostic.hidden = !diagnostic.hidden;
    element('flight-telemetry').setAttribute('aria-expanded',String(!diagnostic.hidden));
  });
  click(element('flight-reset'), () => {
    cancelLoad();
    if (flight) reset(flight.vehicle);
  });
  click(element('flight-end'), () => {
    const choice = flight?.vehicle;
    end();
    panel.scrollIntoView({ block: 'start' });
    if (choice) picker.focus(choice);
  });
  click(element('flight-chase'), () => select('ship'));
  click(scope, () => {
    if (!piloting() || scope.hidden || flight?.impact) return;
    select('map');
    canvas.focus();
  });
  click(mapPilot, () => {
    if (!shown || aboard || view?.mode !== 'map' || strip.hidden) return;
    select('pilot');
    canvas.focus();
  });
  click(pilotButton, () => {
    if (!shown || !flight || aboard || strip.hidden) return;
    select('pilot');
    options.setMobilePanel(false);
    canvas.focus();
  });
  click(pilotExit, () => {
    if (!piloting()) return;
    select('ship');
    options.setMobilePanel(false);
    canvas.focus();
  });
  click(element('flight-aft'), () => select('aft'));
  click(element('flight-map'), () => select('map'));
  click(element('flight-ship'), () => select('ship'));
  click(element('flight-bay'), () => select('bay'));
  click(dropView, () => select('dropships'));
  click(element('flight-drop-return'), () => select('ship'));
  click(showBays, () => select('dropships'));
  click(followDrop, () => select('drop'));
  dropSelect.addEventListener('change', () => {
    if (!acceptingCommands() || !flight || dropSelect.selectedIndex < 0 || dropPanel.hidden) return;
    flight.selectedDrop = dropSelect.selectedIndex;
    select(view?.mode === 'drop' && flight.dropships[flight.selectedDrop] ? 'drop' : 'dropships');
  }, { signal });
  dropRate.addEventListener('change', () => {
    if (acceptingCommands() && flight && !dropPanel.hidden) dropshipInstruments(flight);
  }, { signal });
  click(launchDrop, () => {
    if (!flight || state.paused || dropPanel.hidden) return;
    flightError = flight.launchDrop(flight.selectedDrop) ?? '';
    showSpecs(flight);
    instruments(flight);
  });
  click(element('flight-kite'), () => select('kite'));
  for (const button of bayActions) click(button, () => {
    if (!flight || state.paused) return;
    flight.operateBay(button.dataset.flightBay as BayAction);
    instruments(flight);
  });
  click(brakes, () => adjust('brake'));
  click(quickBurn, () => { if (flight && !flight.demand) adjust('toggle'); });
  click(cut, () => {
    if (flight && !flight.propellant) refillTanks();
    else burn(0);
  });
  click(pause, () => options.setPaused(!state.paused));
  for (const b of presets) click(b, () => burn(Number(b.dataset.burn)));
  panel.querySelectorAll<HTMLButtonElement>('[data-steer]').forEach(b => {
    b.addEventListener('click', e => aim(b.dataset.steer!, e.shiftKey), { signal });
  });
  cruise.addEventListener('change', () => { if (!cruise.hidden) burn(Number(cruise.value)); }, {signal});
  acceleration.addEventListener('input', () => { if (!acceleration.disabled) burn(Number(acceleration.value)); }, {signal});
  rate.addEventListener('change', () => { if (flight && acceptingCommands()) time.setFlightRate(Number(rate.value)); }, {signal});
  bayRate.addEventListener('change', () => { if (flight && acceptingCommands()) bayInstruments(flight); }, {signal});
  heading.addEventListener('change', () => {
    if (!flight || automated(flight) || !acceptingCommands()) return;
    flight.steer(heading.value as Heading);
    if (flight) instruments(flight);
    element('flight-steer').hidden = heading.value !== 'manual';
  }, {signal});
  canvas.addEventListener('keydown', e => {
    if (!flight || aboard || !shown || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.isComposing || e.defaultPrevented || document.hidden || canvas.closest('[inert]') ||
        document.activeElement !== canvas || strip.hidden) return;
    const key = e.key.toLowerCase();
    if (key === 'x') burn(0);
    else if (piloting() && (key === '+' || key === '=' || e.code === 'NumpadAdd')) {
      if (!e.repeat) adjust('more');
    } else if (piloting() && (key === '-' || e.code === 'NumpadSubtract')) {
      if (!e.repeat) adjust('less');
    } else if (key === ' ' && piloting()) { if (!e.repeat) options.setPaused(!state.paused); }
    else if (Object.hasOwn(steering, key)) aim(key, e.shiftKey);
    else return;
    e.preventDefault();
  }, {signal});
  return {
    content: [panel], enter: show, leave: hide,
    startFromUrl, launch: (vehicle: FlightVehicle) => void start(vehicle), end, advance, update,
    get piloting() { return piloting(); },
    // Solar overlays update before the follow camera restores the selected view.
    get pilotViewRequested() { return piloting() || (shown && !!flight && !aboard && savedView === 'pilot'); },
    renderPilotHud() {
      if (piloting() && view && flight) {
        const report = courses.read(flight, performance.now());
        assist.render(flight, report);
        visor.render(flight, view.root.position, state.paused, report, defence.extension);
      }
    },
    onTimeJump() { courses.invalidate(); flight?.reanchor(state.julianDate); },
    get active() { return !!flight; },
    get aboard() { return !!aboard; },
    get mapping() { return !!flight && view?.mode === 'map'; },
    get mappedBodyId() {
      return this.mapping ? flight?.pilot?.target.name.toLowerCase() ?? 'mars' : undefined;
    },
    get following() {
      return !!flight && !!view && view.mode !== 'map' && view.mode !== 'free';
    },
    release() { if (view?.mode !== 'free') select('free'); },
    renderInterior() {
      if (!aboard) return false;
      aboard.render();
      return true;
    },
    dispose() {
      aboard?.dispose();
      view?.dispose();
      flight = undefined;
      strip.hidden = true;
      syncPilot();
      visor.dispose();
    },
  };
}

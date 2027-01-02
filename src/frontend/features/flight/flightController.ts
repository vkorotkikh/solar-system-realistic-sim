import './flight.css';
import { missionTime } from './missionTime';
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
import { damagePresets } from '../../../../backend/shipyard/Martian/assault-carrier/damage.mjs';
import { createIsolationControls } from '../../../../backend/shipyard/Martian/assault-carrier/damageIsolation.mjs';
import { carrierDecks } from '../../../../backend/shipyard/Martian/assault-carrier/deckTour.mjs';
import { marineHallDecks } from '../../../../backend/shipyard/Martian/assault-carrier/marineHallLayout.mjs';
import type { BayAction } from './bayDynamics';
import { MarsFlight, solarField, type Heading } from './marsFlight';
import { DROPSHIP_MASS_KG, DROPSHIP_STATIONS, type FlightVehicle } from './vehicles';
import { arsiaYard, carrierYard, createFleetPicker, fleet } from './fleetPicker';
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
  focusSun: () => void;
  earthActive: () => boolean;
  /** Change tabs, as a press on the tab would. */
  openView: (view: WorkspaceView) => void;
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
  manual: 'Steer in 5° steps around the ship’s axes. The steering jets hold the new orientation.',
};
// Keep short pulses legible even on Kite, whose peak tank draw is below 1 g/s.
function metric(value: number, unit: string) {
  if (!value) return '0 ' + unit;
  const scale = Math.max(-3, Math.min(6, Math.floor(Math.log10(value) / 3)));
  const prefix = ['n','µ','m','','k','M','G','T','P','E'][scale + 3];
  return Number((value / 1000 ** scale).toPrecision(4)) + ' ' + prefix + unit;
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
  const drill = element<HTMLButtonElement>('flight-damage');
  const damagePanel = element('flight-damage-panel');
  const damageTarget = element<HTMLSelectElement>('flight-damage-target');
  const damageFocus = element<HTMLButtonElement>('flight-damage-focus');
  const isolation = createIsolationControls(element('flight-isolation'), { signal });
  const rail = element<HTMLButtonElement>('flight-rail');
  const blast = element<HTMLButtonElement>('flight-blast');
  const repair = element<HTMLButtonElement>('flight-repair');
  damageTarget.replaceChildren(...damagePresets.map(preset => new Option(preset.name)));
  let lastTarget = -1;
  let missed = false;
  const dropView = element<HTMLButtonElement>('flight-carrier-bay');
  const dropSelect = element<HTMLSelectElement>('flight-drop-select');
  const dropRate = element<HTMLSelectElement>('flight-drop-rate');
  const launchDrop = element<HTMLButtonElement>('flight-drop-launch');
  const walkDrop = element<HTMLButtonElement>('flight-drop-walk');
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
  let aboard: ReturnType<typeof import('./interior/board').openInterior> | undefined;
  let flightError = '';
  let pending: { message: string } | undefined;
  const autoHeading = new Option('Autopilot', 'auto');
  autoHeading.disabled = autoHeading.hidden = true;
  heading.add(autoHeading);
  const director = navigationPanel(signal, (name, mode) => {
    if (!flight) return;
    if (mode === 'orbit' && !flight.pilot?.active && flight.demand > 0) flight.setCruiseG(flight.demand);
    flight.startNavigation(name, mode);
    instruments(flight);
  }, () => burn(0));

  function showSpecs(f: MarsFlight) {
    const ship = f.vehicle;
    const recon = ship.forceRecon ?? 0;
    const troops = ship.marines ? ` · ${integer.format(ship.marines - recon)} marines` : '';
    const detachment = recon ? ` + ${integer.format(recon)} Force Recon` : '';
    text('flight-spec', `${ship.lengthM} m · ${integer.format(f.dryMassKg / 1000)} t dry · ${integer.format(ship.crew.complement)} crew${troops}${detachment}`);
    if (f.dropships.length) {
      const docked = f.dropships.filter((craft, i) => !craft && f.dropDamage(i) !== 'destroyed').length;
      text('flight-drop-staging', `${docked} docked · ${docked * dropshipSeats} seats · ${docked * dropshipClamps} clamps`);
      if (dropPanel.hidden) dropshipInstruments(f);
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
    board.hidden = !ship.hasHangar && !carrier;
    text('flight-board', carrier ? 'Board Scirocco' : 'Board Hyperion · Decks & hangar');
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

  function showDrill(open: boolean) {
    damagePanel.hidden = !open;
    element('flight-navigation').hidden = open;
    drill.setAttribute('aria-expanded', String(open));
  }

  function drillFocus(f: MarsFlight) {
    const preset = damagePresets[damageTarget.selectedIndex];
    if (!preset) return;
    const hit = lastTarget === damageTarget.selectedIndex ? f.damage?.history.at(-1) : undefined;
    const focus = preset.focus ?? hit?.entry;
    if (focus) return { focus, direction: preset.direction, partId: preset.partId };
  }

  function damageInstruments(f: MarsFlight) {
    const d = f.damage;
    if (!d) return;
    drill.classList.toggle('damaged', !!d.history.length);
    if (damagePanel.hidden) return;
    isolation(d);
    const selected = damageTarget.selectedIndex;
    const preset = damagePresets[selected];
    const part = preset?.partId ? d.parts.find(p => p.id === preset.partId) : undefined;
    const compartment = preset?.compartmentId ? d.compartments.find(c => c.id === preset.compartmentId) : undefined;
    const last = lastTarget === selected ? d.history.at(-1) : undefined;
    const pct = (n: number) => Math.round(n * 100) + '%';
    text('flight-hull', pct(d.hull));
    text('flight-pressure', pct(d.pressure));
    text('flight-drive-health', pct(d.thrust));
    text('flight-rcs-health', pct(d.attitude));
    text('flight-leak', integer.format(f.leakKgS) + ' kg/s');
    rail.disabled = blast.disabled = !!f.impact || f.driveLocked || !!part?.launched || part?.health === 0;
    repair.disabled = !d.history.length && d.isolation.autoSeal && !d.isolation.sectors.some(s => s.sealed);
    const focused = view?.mode === 'damage';
    damageFocus.disabled = !focused && !preset?.focus && !last;
    text('flight-damage-focus', focused ? 'Whole ship' : preset?.focus ? 'Focus' : 'Focus hit');
    const result = last?.kind === 'blast' ? 'Blast' : last?.exit ? 'Through hit' : 'Stopped hit';
    const hits = last?.affected ?? [];
    // The spine and its magazines can precede the selected deck in a blast.
    // Keep the first contact and include the target only if it took damage.
    const targetHit = hits.find(c => c.id === compartment?.id || c.name === preset?.name);
    const summary = hits.slice(0, 2);
    if (targetHit && !summary.includes(targetHit)) summary[1] = targetHit;
    const reading = compartment && (compartment.pressure === null
      ? pct(compartment.health) + ' intact' : pct(compartment.pressure) + ' air');
    const names = summary.map(c => (c.id.startsWith('D') ? c.id + ' ' : '') + c.name +
      (c.id === compartment?.id ? ' · ' + reading : '')).join(' · ');
    const disabled = part?.disabled && (part.kind === 'railgun' || part.kind === 'dropship');
    const supply = part?.kind === 'railgun' ? ' · ' + pct(d.power(part.id)) + ' supply' : '';
    const condition = part && (part.health === 0 ? 'destroyed' : pct(part.health) + (disabled ? ' · disabled' : ' intact') + supply);
    const touched = last && part && last.parts.some(p => p.id === part.id);
    const collateral = last && part ? last.parts.length - Number(touched) : 0;
    const contact = !last ? '' : touched ? result + ' · ' : 'Target missed · ';
    text('flight-damage-report', f.impact ? 'Reset orbit to fly again.'
      : part?.launched ? part.name + ' launched · Bay empty'
      : f.driveLocked ? 'Wait for dropship separation.'
      : missed ? 'Miss · Choose another target.'
      : part ? contact + part.name + ' · ' + condition +
        (collateral > 0 ? ' · +' + collateral + ' other ' + (collateral === 1 ? 'part' : 'parts') : '')
      : last ? (compartment && !targetHit ? 'Target missed' : result) + ' · ' +
        (names || 'Outer hull') + (hits.length > 2 ? ' +' + (hits.length - 2) : '')
      : compartment ? compartment.name + ' · ' + reading
      : 'Hits affect this flight. Repair seals breaches and restores systems. Lost fuel stays lost.');
  }

  function dropshipInstruments(f: MarsFlight) {
    const i = f.selectedDrop;
    const boat = f.dropships[i];
    const following = view?.mode === 'drop';
    const departing = f.departingDrop;
    const label = 'Dropship ' + (i + 1);
    const damage = f.dropDamage(i);
    const release = departing !== null ? 'Clearing bay ' + (departing + 1) : '';
    const blocked = f.impact ? 'Reset orbit to fly again'
      : damage === 'destroyed' || damage === 'disabled' ? 'Repair in Damage drill'
      : state.paused ? 'Resume to launch'
      : release || (f.pilot?.active ? 'Disengage autopilot' : f.demand ? 'Cut thrust to launch'
        : !f.canLaunchDrop(i) ? 'Waiting for steady flight' : '');
    const status = damage ? label + ' · ' + damage[0].toUpperCase() + damage.slice(1)
      : !boat ? label + ' · Docked' : boat.impact ? label + ' · Impact'
      : departing === i ? release + (boat.onLauncher ? ' · Ejecting stern-first' : ' · Coasting') : label + ' · Coasting';
    text('flight-drop-status', status);
    element('flight-drop-status').classList.toggle('damaged', !!damage);
    const range = boat?.position.distanceTo(f.position) ?? 0;
    text('flight-drop-range', boat ? (range < 1000 ? range.toFixed(1) + ' m' : km(range)) + ' from ship'
      : blocked || `Ready · ${dropMass} · Uncrewed`);
    launchDrop.hidden = !!boat;
    launchDrop.disabled = !!boat || !!blocked;
    followDrop.hidden = !boat || following;
    showBays.hidden = !following;
    walkDrop.hidden = following;
    if (!aboard && !dropPanel.hidden) time.setFlightRate(Number(dropRate.value));
  }

  function bayInstruments(f: MarsFlight) {
    const { bay, kite } = f;
    element('flight-kite').hidden = !kite;
    element('flight-speed-readout').hidden = !!kite;
    element('flight-kite-readout').hidden = !kite;
    // In the hangar the guidance panel is hidden, so retain its disengage action.
    const guided = !!f.pilot?.active;
    cut.hidden = !f.demand && damagePanel.hidden && (bayPanel.hidden && dropPanel.hidden ? guided : !guided);
    if (!dropPanel.hidden) dropshipInstruments(f);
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
    text('flight-aim-help', f.pilot?.active && f.pilot.mode === 'orbit'
      ? 'Adjust cruise acceleration during flight. Autopilot times the flip and can brake harder. Coast returns to manual control.'
      : f.pilot?.active ? 'Change heading or thrust to take manual control.'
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
    damageInstruments(f);
    navigation(f);
    const limit = f.driveLimit;
    const opening = f.brakesSelected && f.brakeDoors < 1;
    const g = f.axialG.toFixed(limit === 'rated' ? 3 : 2) + ' g';
    const limitLabel = limit === 'thermal' ? 'Heat limited' : limit === 'rated' ? 'Rated thrust'
      : limit === 'damage' ? 'Drive damage' : '';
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
    text('flight-demand-label', cruising ? 'Autopilot cruise' : 'Requested acceleration');
    text('flight-demand', requested.toFixed(2) + ' g');
    text('flight-g', g);
    text('flight-limit', limitLabel);
    element('flight-delivered').style.width = (Math.abs(f.axialG) / ship.maxGravityG * 100).toFixed(2) + '%';
    text('flight-live-g', g);
    text('flight-elapsed', missionTime(f.elapsed));
    text('flight-state', f.impact ? 'Impact' : state.paused ? 'Paused' : !f.propellant ? 'Tanks empty' : f.driveOffline ? 'Drive offline'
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
    text('flight-endurance', thrust || f.leakKgS ? missionTime(f.endurance) : '—');
    text('flight-load', (100 * power.generation / ship.reactorPowerW).toFixed(2) + '%');
    text('flight-generation', generation);
    text('flight-power', (power.jet / 1e15).toFixed(3) + ' PW');
    text('flight-reactor-temp', f.thermal.reactor.temperature.toFixed(1) + ' K');
    text('flight-temp', f.thermal.nozzle.temperature.toFixed(1) + ' K');
    text('flight-heat', (power.absorbed / 1e6).toFixed(1) + ' MW');
    text('flight-radiated', (power.radiated / 1e6).toFixed(1) + ' MW');
    propellant.value = f.propellant / ship.propellantKg;
    refill.disabled = !!f.impact || f.propellant >= ship.propellantKg;
    text('flight-pause', state.paused ? 'Resume' : 'Pause');
    const guided = !!f.pilot?.active;
    const canRefillDry = !f.propellant && !f.impact;
    text('flight-cut', canRefillDry ? 'Refill CO₂' : f.demand ? 'Cut thrust' : guided ? 'Disengage' : 'Burn 0.38 g');
    const stopped = !!f.impact || !f.propellant || f.driveLocked;
    brakes.disabled = stopped;
    brakes.setAttribute('aria-pressed', String(f.brakesSelected));
    text('flight-brakes', f.brakesSelected ? 'Cut shoulder brakes' : 'Shoulder brakes · ' + f.brakeMaxG + ' g');
    heading.disabled = stopped;
    const mode = guided ? 'auto' : f.heading;
    if (heading.value !== mode) heading.value = mode;
    const label = f.pilot?.mode === 'brake' ? 'Auto turn' : 'Autopilot';
    if (guided && autoHeading.text !== label) autoHeading.text = label;
    element('flight-steer').hidden = stopped || f.heading !== 'manual';
    acceleration.disabled = stopped || f.driveOffline;
    cut.disabled = acceleration.disabled && !canRefillDry;
    const minimum = cruising ? '0.05' : '0';
    if (acceleration.min !== minimum) acceleration.min = minimum;
    if (acceleration.disabled || f.pilot) acceleration.value = String(requested);
    for (const b of presets) {
      b.disabled = acceleration.disabled;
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
      : f.driveOffline ? 'Drive offline · Repair systems in Damage drill.'
      : limit === 'damage' ? 'Reduced thrust · Repair systems in Damage drill.'
      : limit === 'rated' ? 'Full thrust · Current mass limits acceleration.'
      : !bayPanel.hidden && !f.kite ? 'Recover the bay air, open the doors and turn Kite to face the ventral exit.'
      : (f.pilot?.target.name ?? 'Mars') + ' reference frame · True scale'));
  }

  async function enter(mode?: string, deckNumber?: number, station?: string) {
    if (!flight || board.hidden || board.disabled || aboard || pending) return;
    board.disabled = true;
    flightError = '';
    const current = flight;
    try {
      const openInterior = current.vehicle.id === 'scirocco'
        ? (await import('./interior/carrierBoard')).openCarrierInterior
        : (await import('./interior/board')).openInterior;
      if (current !== flight || !shown || signal.aborted) return;
      options.setMobilePanel(false);
      aboard = openInterior({
        flight, isPaused: () => state.paused, pause: options.setPaused, burn,
        rate: Number(dropPanel.hidden ? rate.value : dropRate.value), setRate: time.setFlightRate,
        close: disembark,
      }, mode, deckNumber, station);
    } catch (err) {
      if (current !== flight || signal.aborted) return;
      flightError = 'Unable to board. ' + (err instanceof Error ? err.message : 'Try again.');
    } finally {
      if (current === flight && !signal.aborted) board.disabled = false;
    }
  }

  function disembark() {
    aboard?.dispose();
    aboard = undefined;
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
    if (aboard) disembark();
    if (!flight || !view) return;
    if (savedView === 'free') savedView = view.mode === 'free' ? 'ship' : view.mode;
    view.select('free', flight);
    leaveWreck();
    strip.hidden = true;
    text('flight-frame', 'Heliocentric view');
    lockScale(false);
    // Next to the speed that the flight still sets, and in reach from every view.
    element('time-controls').append(inspectSun);
  }

  function select(mode: View) {
    if (!flight || !view || (mode === 'kite' && !flight.kite)) return;
    const shot = mode === 'damage' ? drillFocus(flight) : undefined;
    if (mode === 'damage' && !shot) return;
    const { vehicle } = flight;
    if ((mode === 'bay' || mode === 'kite') && !vehicle.hasHangar) return;
    const drops = mode === 'dropships' || mode === 'drop';
    if (drops && (vehicle.id !== 'scirocco' || (mode === 'drop' && !flight.dropships[flight.selectedDrop]))) return;
    const body = flight.pilot?.target.name ?? 'Mars';
    if (mode !== 'free') {
      if (view.mode === 'free' || state.focusedBodyId !== 'mars') options.focusMars();
      state.followBodyId = null;
      text('status-focus', mode === 'ship' ? 'Following · ' + vehicle.name : mode === 'aft' ? 'Aft view · ' + vehicle.name
        : mode === 'damage' ? 'Damage drill · ' + damageTarget.value
        : mode === 'bay' ? 'Rear hangar · Hyperion'
        : mode === 'dropships' ? 'Ventral bays · Scirocco'
        : mode === 'drop' ? 'Following · Dropship ' + (flight.selectedDrop + 1)
        : mode === 'kite' ? 'Following · Kite' : 'Orbit map · ' + body);
    }
    view.select(mode, flight, shot);
    const inspecting = mode === 'bay' || mode === 'kite' || drops;
    drill.hidden = !flight.damage || inspecting;
    if (drill.hidden || (mode !== 'ship' && mode !== 'aft' && mode !== 'damage')) showDrill(false);
    text('flight-frame', mode === 'map' ? body + ' orbit map' : 'Heliocentric view');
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
  }

  /** An impact pauses the clock for the wreck. Leaving the wreck runs it again, for the Sun too. */
  function leaveWreck() {
    if (flight?.impact) options.setPaused(false);
  }

  function reset(vehicle: FlightVehicle) {
    if (!view) return;
    leaveWreck();
    director.reset();
    showDrill(false);
    damageTarget.selectedIndex = 0;
    lastTarget = -1;
    missed = false;
    board.disabled = false;
    flightError = '';
    flight = new MarsFlight(state.julianDate, field, vehicle);
    showSpecs(flight);
    dropSelect.selectedIndex = 0;
    savedView = 'free';
    acceleration.min = '0';
    acceleration.value = '0';
    heading.value = 'prograde';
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
    for (const key of ['view', 'aboard', 'deck', 'station']) url.searchParams.delete(key);
    history.replaceState(history.state, '', url);
  }

  function cancelLoad(error = '') {
    pending = undefined;
    picker.busy(false);
    options.onLoading(error, !!error);
  }

  async function start(vehicle: FlightVehicle, query?: URLSearchParams) {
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
      loaded = await loadFlightView(camera, controls, vehicle);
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

    view?.dispose();
    view = loaded;
    options.parent.add(view.root);
    try {
      lockScale(true);
      time.setFlightRate(Number(rate.value));
      showVehicle(vehicle);
      reset(vehicle);
      options.onFlightChange();
      if (!query) {
        setFlightUrl(vehicle);
        picker.focus(vehicle);
        // With the drawer closed the picker is out of reach. The canvas takes the pilot's keys.
        if (document.activeElement === document.body) canvas.focus({ preventScroll: true });
      }
      const cameraMode = query?.get('view');
      if (!board.hidden && query?.has('aboard')) void enter(query.get('aboard')!, Number(query.get('deck')), query.get('station') ?? undefined);
      else if (vehicle.id === 'scirocco' && (cameraMode === 'dropships' || cameraMode === 'bay')) select('dropships');
      else if (cameraMode === 'bay' || cameraMode === 'aft' || cameraMode === 'map') select(cameraMode);
    } catch (e) {
      end();
      message.textContent = 'Unable to start flight. ' + (e instanceof Error ? e.message : 'Try again.');
      options.onLoading(message.textContent, true);
    }
  }

  function end() {
    cancelLoad();
    if (!view?.root.parent) return;
    aboard?.dispose();
    aboard = undefined;
    leaveWreck();
    flight = held = undefined;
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
    if (options.earthActive() && (flight.demand || flight.pilot?.active)) burn(0);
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
    if (options.earthActive()) {
      if (savedView === 'free') savedView = view.mode;
    } else {
      view.update(flight, options.mars, !damagePanel.hidden, state.paused);
      if (shown && savedView !== 'free') { select(savedView); savedView = 'free'; }
    }
    instruments(flight);
  }

  function burn(g: number) {
    if (!flight || flight.impact || !flight.propellant || flight.driveLocked) return;
    if (g > 0 && flight.pilot?.active && flight.pilot.mode === 'orbit') {
      flight.setCruiseG(g);
    } else {
      flight.stopNavigation();
      flight.demand = g;
    }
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
    if (!flight || flight.impact || !flight.propellant || flight.driveLocked) return;
    flight.nudge(...steering[key]);
    instruments(flight);
  }

  function click(target: HTMLElement, fn: () => void) {
    target.addEventListener('click',fn,{signal});
  }
  click(inspectSun, inspect);
  click(board, () => void enter());
  function refillTanks() {
    if (!flight) return;
    flight.refillPropellant();
    instruments(flight);
  }
  click(refill, refillTanks);
  click(drill, () => {
    if (!flight?.damage || !view) return;
    if (view.mode !== 'ship' && view.mode !== 'aft') select('ship');
    showDrill(damagePanel.hidden);
    instruments(flight);
  });
  damageTarget.addEventListener('change', () => {
    if (!flight?.damage || damagePanel.hidden) return;
    missed = false;
    if (damagePresets[damageTarget.selectedIndex]?.focus) select('damage');
    else if (view?.mode === 'damage') select('ship');
    damageInstruments(flight);
  }, { signal });
  click(damageFocus, () => {
    if (!flight?.damage || damagePanel.hidden) return;
    select(view?.mode === 'damage' ? 'ship' : 'damage');
    damageInstruments(flight);
  });
  function simulateHit(kind: 'rail' | 'blast') {
    if (!flight?.damage || damagePanel.hidden || damageTarget.selectedIndex < 0) return;
    const hit = flight.simulateHit({ kind, ...damagePresets[damageTarget.selectedIndex] });
    missed = !hit;
    lastTarget = hit ? damageTarget.selectedIndex : -1;
    showSpecs(flight);
    instruments(flight);
  }
  click(rail, () => simulateHit('rail'));
  click(blast, () => simulateHit('blast'));
  click(repair, () => {
    if (!flight?.damage) return;
    flight.repairDamage();
    lastTarget = -1;
    missed = false;
    if (view?.mode === 'damage' && !drillFocus(flight)) select('ship');
    showSpecs(flight);
    instruments(flight);
  });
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
  click(element('flight-aft'), () => select('aft'));
  click(element('flight-map'), () => select('map'));
  click(element('flight-ship'), () => select('ship'));
  click(element('flight-bay'), () => select('bay'));
  click(dropView, () => select('dropships'));
  click(element('flight-drop-return'), () => select('ship'));
  click(showBays, () => select('dropships'));
  click(walkDrop, () => {
    if (!flight || dropPanel.hidden) return;
    const floor = marineHallDecks[flight.selectedDrop];
    const deck = carrierDecks.findIndex(d => d.z === floor);
    if (deck >= 0) void enter('walk', deck + 1, 'Boarding');
  });
  click(followDrop, () => select('drop'));
  dropSelect.addEventListener('change', () => {
    if (!flight || dropSelect.selectedIndex < 0 || dropPanel.hidden) return;
    flight.selectedDrop = dropSelect.selectedIndex;
    select(view?.mode === 'drop' && flight.dropships[flight.selectedDrop] ? 'drop' : 'dropships');
  }, { signal });
  dropRate.addEventListener('change', () => {
    if (flight && !dropPanel.hidden) dropshipInstruments(flight);
  }, { signal });
  click(launchDrop, () => {
    if (!flight || aboard || state.paused || dropPanel.hidden) return;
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
  click(brakes, () => {
    if (!flight) return;
    flight.setBrakes(!flight.brakesSelected);
    acceleration.value = '0';
    instruments(flight);
  });
  click(cut, () => {
    if (flight && !flight.propellant) refillTanks();
    else burn(flight?.demand || flight?.pilot?.active ? 0 : .38);
  });
  click(pause, () => options.setPaused(!state.paused));
  for (const b of presets) click(b, () => burn(Number(b.dataset.burn)));
  panel.querySelectorAll<HTMLButtonElement>('[data-steer]').forEach(b => click(b, () => aim(b.dataset.steer!)));
  cruise.addEventListener('change', () => burn(Number(cruise.value)), {signal});
  acceleration.addEventListener('input', () => burn(Number(acceleration.value)), {signal});
  rate.addEventListener('change', () => { if (flight) time.setFlightRate(Number(rate.value)); }, {signal});
  bayRate.addEventListener('change', () => { if (flight) bayInstruments(flight); }, {signal});
  heading.addEventListener('change', () => {
    flight?.steer(heading.value as Heading);
    if (flight) instruments(flight);
    element('flight-steer').hidden = heading.value !== 'manual';
  }, {signal});
  canvas.addEventListener('keydown', e => {
    if (!flight || aboard || !shown || e.ctrlKey || e.metaKey || e.altKey) return;
    const key = e.key.toLowerCase();
    if (key === 'x') burn(0);
    else if (Object.hasOwn(steering, key)) aim(key);
    else return;
    e.preventDefault();
  }, {signal});
  return {
    content: [panel], enter: show, leave: hide,
    startFromUrl, launch: (vehicle: FlightVehicle) => void start(vehicle), end, advance, update,
    onTimeJump() { flight?.reanchor(state.julianDate); },
    get active() { return !!flight; },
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
    dispose() { aboard?.dispose(); view?.dispose(); },
  };
}

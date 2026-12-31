import { ship, type MarsFlight } from '../marsFlight';
import { pods } from './cicPods';
import { isCommandDeck, commandLevels, commandOffset, commandSector } from './commandLayout';
import { levels, liftLanding, pitch } from './cutter';
import type { BayAction } from '../bayDynamics';
import { createInteriorScene, type InteriorMode, views } from './interiorScene';
import panel from './panel.html?raw';
import './board.css';

type Options = {
  flight: MarsFlight;
  isPaused(): boolean;
  pause(on: boolean): void;
  burn(g: number): void;
  rate: number;
  setRate(n: number): void;
  close(): void;
};

const pad = (value: number) => String(value).padStart(2, '0');
const labels: Record<InteriorMode, string> = {
  stack: 'Pressure hull', deck: 'Deck plan', walk: 'Crew view', hangar: 'Rear hangar', kite: 'Kite',
};

export function openInterior(options: Options, requested = 'stack', requestedDeck = 16) {
  const { flight: f } = options;
  const dlg = document.createElement('dialog');
  dlg.id = 'aboard';
  dlg.setAttribute('aria-label', 'Aboard ' + f.vehicle.name);
  dlg.innerHTML = panel;
  document.body.append(dlg);
  const byId = <T extends HTMLElement = HTMLElement>(name: string) => dlg.querySelector<T>('#aboard-' + name)!;
  const button = (id: string) => byId<HTMLButtonElement>(id);
  const set = (id: string, text: string) => {
    const el = byId(id);
    if (el.textContent !== text) el.textContent = text;
  };
  set('name', f.vehicle.name.toUpperCase());
  const canvas = byId<HTMLCanvasElement>('canvas');
  const rate = byId<HTMLSelectElement>('rate');
  const deck = byId<HTMLSelectElement>('deck');
  const tabs = Array.from(dlg.querySelectorAll<HTMLButtonElement>('[data-view]'));
  const actions = Array.from(dlg.querySelectorAll<HTMLButtonElement>('[data-bay]'));
  const cut = { hangar:true, kite:true };
  const { corvette, hangar } = ship;
  const aperture = `${hangar.openingWidthM} × ${hangar.openingHeightM} m`;
  set('bay-size', `${hangar.heightM} m high · ${hangar.levels} service levels · ${hangar.depthM} m deep. Gallery spacing ${hangar.levelPitchM} m. Passage height 2.7 m.`);
  set('kite-size', `${corvette.lengthM} m long · ${corvette.beamM} m beam · ~${(corvette.massKg/1000).toLocaleString('en-US')} t`);
  const lift = document.createElement('span');
  lift.setAttribute('role','status');
  byId('kite-size').append(' · ',lift);
  set('kite-note', `${pitch} m floor spacing · 3.03 m below the slab. The open-sided lift serves D04–D10. Take the ladder from Medbay (D04) to D01–D03.`);
  const kiteDecks = byId('levels');
  kiteDecks.setAttribute('role','group');
  kiteDecks.setAttribute('aria-describedby','aboard-kite-note');
  let selected: number | null = null;
  const compartments = levels.map(([name], index) => {
    const b = document.createElement('button');
    const id = document.createElement('span');
    id.textContent = pad(index + 1);
    b.append(id, name);
    b.onclick = () => {
      selected = cut.kite && selected === index ? null : index;
      cut.kite = true;
      activate('kite');
    };
    kiteDecks.append(b);
    return b;
  });
  let n = Number.isInteger(requestedDeck) && ship.decks[requestedDeck - 1] ? requestedDeck : 16;
  const catwalk = requested === 'catwalk';
  if (requested === 'kite-hull') cut.kite = false;
  let mode: InteriorMode = catwalk ? 'hangar' : requested === 'kite-hull' ? 'kite' : views.find(v => v === requested) ?? 'stack';
  let scene: ReturnType<typeof createInteriorScene>;
  const zoneButtons = new Map<number, HTMLButtonElement>();
  let normalRate = options.rate;
  let sector = 0;
  let hatch: typeof pods[number] | undefined;
  for (const d of ship.decks) {
    // Keep the full department name in the directory and heading.
    const shortName = d.number === 16 ? 'CIC' : d.use;
    deck.add(new Option(pad(d.number) + ' · ' + shortName, String(d.number)));
    if (d.use === ship.decks[d.number - 2]?.use) continue;
    const end = ship.decks.find(a => a.number > d.number && a.use !== d.use);
    const btn = document.createElement('button');
    const range = document.createElement('span');
    const last = (end?.number ?? 33) - 1;
    range.textContent = d.number === last ? pad(d.number) : pad(d.number) + '–' + pad(last);
    btn.append(range,d.use);
    btn.onclick = () => activate('stack',d.number);
    zoneButtons.set(d.number,btn);
    byId('directory').append(btn);
  }

  function setCatwalk(on: boolean) {
    button('catwalk').setAttribute('aria-pressed',String(on));
    set('catwalk',on ? 'Bay overview' : 'Catwalk view');
    if (on) {
      set('subtitle', `Gallery ${pad(hangar.boardingLevel)}   ·   Kite D03   ·   Level crossing`);
      scene.catwalkView();
    } else {
      set('subtitle','Ventral entrance   ·   ' + aperture);
      scene.resetView();
    }
  }
  const onCatwalk = () => button('catwalk').getAttribute('aria-pressed') === 'true';

  function activate(view: InteriorMode, number = n, section = 0, pod?: typeof pods[number]) {
    if (!ship.decks[number-1]) return;
    if (onCatwalk()) setCatwalk(false);
    mode = view;
    n = number;
    sector = section;
    hatch = pod;
    dlg.dataset.view = view;
    const d = ship.decks[n-1];
    const walking = view === 'walk';
    const inspection = view === 'hangar' || view === 'kite';
    const open = inspection && cut[view];
    tabs.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === view)));
    for (const [start,b] of zoneButtons) {
      b.setAttribute('aria-pressed', String(start <= n && ship.decks.slice(start-1,n).every(a => a.use === d.use)));
    }
    set('group', f.vehicle.name + '   /   ' + (inspection ? 'Flight operations' : labels[view]));
    set('title', inspection ? labels[view] : 'D' + pad(n) + '   ' + d.use);
    set('subtitle', view === 'hangar' ? 'Ventral entrance   ·   ' + aperture
      : view === 'kite' ? `Corvette   ·   ${levels.length} decks`
      : view === 'stack' ? `32 decks   ·   ${ship.crew.complement.toLocaleString('en-US')} crew`
      : walking ? 'Lift lobby   ·   Sector ' + 'ABCDEFGH'[sector] : d.kind === 'cabins'
        ? `${ship.crew.berthsPerDeck} berths   ·   8 sectors` : isCommandDeck(n) ? '30.8 m square   ·   Armoured command' : '44 m across flats   ·   8 sectors');
    byId('floors').hidden = inspection;
    byId('rooms').hidden = view === 'stack';
    byId('approach').hidden = view === 'stack' || !isCommandDeck(n);
    set('route', isCommandDeck(n) ? commandLevels[n].route : '');
    byId('pods').hidden = n !== 15;
    byId('directory').hidden = view !== 'stack';
    byId('berth').hidden = view !== 'hangar';
    byId('cutter').hidden = view !== 'kite';
    byId('cut-controls').hidden = !inspection;
    set('cutaway', open ? 'Show exterior' : 'Show cutaway');
    set('gravity-label', inspection ? 'Gravity at Kite' : 'Local gravity');
    byId('walker').hidden = byId('keys').hidden = !walking;
    deck.value = String(n);
    button('up').disabled = n <= 1;
    button('down').disabled = n >= ship.decks.length;
    set('height', (d.floor_m + .16).toFixed(2) + ' m from stern   ·   3.5 m pitch');
    set('hint', walking ? 'WASD to move   ·   Drag to look   ·   Real time'
      : view === 'stack' ? 'Select a floor on the stack   ·   Drag to orbit   ·   Scroll to zoom'
      : 'Drag to orbit   ·   Scroll to zoom   ·   Right-drag to pan');
    rate.disabled = walking;
    rate.value = String(walking ? 1 : normalRate);
    options.setRate(Number(rate.value));
    const rooms = scene.show(view,n,open,sector,pod);
    if (view === 'kite') {
      const active = open ? selected : null;
      scene.selectKite(active);
      lift.textContent = 'Lift at D' + pad(liftLanding(active) + 1);
      compartments.forEach((b,i) => b.setAttribute('aria-pressed', String(i === active)));
      if (active !== null) set('subtitle', 'D' + pad(active + 1) + '   ·   ' + levels[active][0]);
    }
    byId('sectors').replaceChildren(...rooms.map((name,index) => {
      const b = document.createElement('button');
      const tag = document.createElement('span');
      tag.textContent = 'ABCDEFGH'[index];
      b.append(tag,name);
      b.setAttribute('aria-pressed',String(walking && sector === index));
      b.onclick = () => activate('walk',n,index);
      return b;
    }));
    if (!walking) canvas.focus({preventScroll:true});
    update();
  }

  function update() {
    const { bay, attitude, thermal } = f;
    const interaction = !!f.impact || bay.requiresCoast || f.propellant <= 0;
    const paused = options.isPaused();
    const g = scene.gravity().multiplyScalar(1 / ship.standardGravity);
    set('g', g.length().toFixed(4) + ' g');
    set('lateral', Math.hypot(g.x,g.y).toFixed(4) + ' g');
    set('temperature', thermal.temperature.toFixed(1) + ' K');
    const localAttitude = mode === 'kite' && f.kite ? f.kite.attitude : attitude;
    set('rotation', (localAttitude.omega.length()*180/Math.PI).toFixed(3) + '°/s');
    set('running', f.impact ? 'Impact' : paused ? 'Paused' : f.brakingG ? 'Braking'
      : f.brakesSelected && f.brakeDoors < 1 ? 'Opening brakes' : f.gravity ? 'Under thrust' : 'Coasting');
    const t = Math.floor(f.elapsed + 1e-8);
    set('time', [Math.floor(t/3600),Math.floor(t/60)%60,t%60].map(pad).join(':'));
    set('pause', paused ? 'Resume' : 'Pause');
    set('thrust', interaction ? 'Drive locked' : f.demand ? 'Cut thrust' : 'Burn 0.38 g');
    button('thrust').disabled = interaction;
    set('interlock', f.impact ? 'Impact with ' + f.impact + '. Return to flight to reset.'
      : !f.propellant ? 'CO₂ propellant depleted.' : bay.requiresCoast ? 'Drive interlock active. Finish bay operations and close the doors to burn.'
      : thermal.limited ? 'Thermal limit active. The drives are reducing thrust.' : '');
    if (mode === 'hangar') {
      if (onCatwalk() && !bay.locked) setCatwalk(false);
      button('catwalk').disabled = !bay.locked;
      set('gravity-label', bay.launched ? 'Gravity in bay' : 'Gravity at Kite');
      byId('range-row').hidden = !f.kite;
      if (f.kite) {
        const metres = f.kite.position.distanceTo(f.position);
        set('range', metres < 1000 ? metres.toFixed(1) + ' m' : (metres/1000).toFixed(2) + ' km');
      }
      const pa = bay.pressurePa;
      set('air', pa < 1000 ? pa.toFixed(1) + ' Pa' : (pa/1000).toFixed(2) + ' kPa');
      set('bank', (bay.tankPressurePa/1e6).toFixed(2) + ' MPa');
      set('status', bay.status);
      set('doors', (bay.doors * 100).toFixed(0) + '%');
      set('clamps', bay.locked ? 'Locked' : bay.release === 1 ? 'Released'
        : bay.operation === 'recover' ? 'Locking' : 'Releasing');
      byId('pitch-row').hidden = byId('turn-row').hidden = bay.launched;
      byId('travel-row').hidden = byId('speed-row').hidden = bay.operation !== 'launch';
      if (!bay.launched) {
        set('pitch', (bay.pitch * 180 / Math.PI).toFixed(1) + '°');
        set('turn', (bay.pitchRate * 180 / Math.PI).toFixed(2) + '°/s');
      } else if (bay.operation === 'launch') {
        set('travel', (-bay.y).toFixed(1) + ' m');
        set('speed', (-bay.speed).toFixed(1) + ' m/s');
      }
      for (const b of actions) b.disabled = paused || !bay.can(b.dataset.bay as BayAction, f.baySafe);
      set('advice', paused ? 'Resume the simulation to continue bay operations.'
        : !f.baySafe ? 'Cut thrust and let the ship finish turning before operating the bay.'
        : bay.operation === 'launch' ? `Kite is flying out bow first. The doors stay open until the stern clears ${f.vehicle.name}.`
        : bay.launched && bay.can('close',true) ? 'Kite is in free flight. Close the empty bay to release the drive interlock.'
        : bay.launched && bay.can('pressurize',true) ? 'Doors closed. Refill the empty bay to restore pressure.'
        : bay.launched && bay.can('vent',true) ? 'Kite is in free flight. Return to flight to follow the corvette.'
        : bay.can('vent',true) ? `Recover the air before opening the doors. The pump takes about ${Math.round(bay.ventSeconds)} simulated seconds.`
        : bay.can('open',true) ? 'Bay evacuated. Open the doors or refill the bay.'
        : bay.can('deploy',true) ? 'Release the clamps. Kite’s thrusters turn it 90° in place to face the ventral doors.'
        : bay.can('recover',true) ? 'Launch to fly out under Kite’s own power, or retrieve Kite to turn back and lock the clamps. Retrieval ends at launch.'
        : 'Wait for the current operation to finish.');
    }
    if (scene.crew) {
      const c = scene.crew;
      const current = isCommandDeck(n) ? commandSector(c.position.x, c.position.y, sector)
        : (Math.round(Math.atan2(c.position.y,c.position.x) * 4/Math.PI) + 8) % 8;
      set('contact', (c.grounded ? 'On deck' : 'Floating') + '  ·  ' + c.velocity.length().toFixed(2) + ' m/s  ·  Eye ' + c.position.z.toFixed(2) + ' m');
      const pod = n === 15 && pods.find(p => {
        const x = c.position.x - commandOffset;
        return x >= p.front && x <= p.back && Math.abs(c.position.y - p.y) < 2.8;
      });
      const location = pod ? (pod.name === 'GNC' ? 'GNC' : 'Gunnery') : 'Sector ' + 'ABCDEFGH'[current];
      set('subtitle', paused ? 'Paused   ·   Resume to move' : location + '   ·   ' + (c.grounded ? 'On deck' : 'Floating'));
    }
  }

  button('pause').onclick = () => {
    options.pause(!options.isPaused());
    if (scene.crew) canvas.focus({preventScroll:true});
  };
  button('thrust').onclick = () => {
    options.burn(f.demand ? 0 : .38);
    if (scene.crew) canvas.focus({preventScroll:true});
  };
  for (const pod of pods) button(pod.name.toLowerCase()).onclick = () => activate('walk', 15, 0, pod);
  button('exit').onclick = options.close;
  // Let the modal's native cancel event handle Escape before the document's
  // panel shortcuts can collapse the simulator behind it.
  dlg.onkeydown = e => { if (e.key === 'Escape') e.stopPropagation(); };
  dlg.oncancel = e => { e.preventDefault(); options.close(); };
  button('up').onclick = () => activate(mode,n-1);
  button('down').onclick = () => activate(mode,n+1);
  button('catwalk').onclick = () => setCatwalk(!onCatwalk());
  button('frame').onclick = () => onCatwalk() ? setCatwalk(false) : scene.resetView(sector,hatch);
  button('cutaway').onclick = () => {
    if (mode === 'hangar' || mode === 'kite') cut[mode] = !cut[mode];
    activate(mode);
  };
  deck.onchange = () => activate(mode,Number(deck.value));
  rate.onchange = () => { normalRate = Number(rate.value); options.setRate(normalRate); };
  for (const b of tabs) b.onclick = () => activate(b.dataset.view as InteriorMode);
  for (const b of actions) b.onclick = () => {
    if (options.isPaused()) return;
    f.operateBay(b.dataset.bay as BayAction);
    update();
  };
  dlg.querySelectorAll<HTMLButtonElement>('[data-code]').forEach(b => {
    b.onpointerdown = e => {
      e.preventDefault();
      b.setPointerCapture(e.pointerId);
      scene.setKey(b.dataset.code!,true);
    };
    b.onlostpointercapture = () => scene.setKey(b.dataset.code!,false);
  });

  try {
    dlg.showModal();
    scene = createInteriorScene(canvas, f, deckNumber => activate('stack',deckNumber));
    activate(mode);
    if (catwalk && f.bay.locked) setCatwalk(true);
  } catch (err) {
    scene!?.dispose();
    dlg.remove();
    options.setRate(options.rate);
    throw err;
  }
  return {
    render() { scene.render(); update(); },
    dispose() { dlg.close(); scene.dispose(); dlg.remove(); },
  };
}

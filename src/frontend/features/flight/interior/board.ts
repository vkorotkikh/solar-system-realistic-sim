import type { InteriorResize } from '../../../app/graphicsResolution';
import { ship, type MarsFlight } from '../marsFlight';
import { cornerX, cornerY, innerRow } from './aisle';
import { crossingHalfWidth } from './cicWalks';
import { landingStart, lowerRoom, pods, returnStart, roomFront, roomHalfWidth, vestibuleFront } from './commandRooms';
import { isCommandDeck, commandLevels, commandOffset, bridgeStart, hallStart, hallEnd, hallHalfWidth } from './commandLayout';
import { levels, pitch } from './cutter';
import { cycleSeconds, sampleCycle } from './kiteCycle';
import { AIRLOCK, airlockDeck } from './kiteSection';
import { liftWidth } from './lifts';
import { cornerCut, deckWidth, outerHatch } from './pressure';
import type { BayAction } from '../bayDynamics';
import { createInteriorScene, isolatesKiteDeck, kiteCameras, kiteSections, type Hatch, type InteriorMode, views } from './interiorScene';
import { thrustControl } from './thrustControl';
import panel from './panel.html?raw';
import sectionsUrl from '../../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/views/kite-bridge-sections.svg?url';
import planUrl from '../../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/views/kite-bridge.svg?url';
import upperDecksUrl from '../../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/views/kite-upper-decks.svg?url';
import lowerDecksUrl from '../../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/views/kite-lower-decks.svg?url';
import hullUrl from '../../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/views/kite-hull-fit.svg?url';
import './board.css';
import './kiteMarkup.css';

type Options = {
  flight: MarsFlight;
  resizeInterior: InteriorResize;
  isPaused(): boolean;
  pause(on: boolean): void;
  burn(g: number): void;
  rate: number;
  setRate(n: number): void;
  close(): void;
  pilot?(): void;
  defence?: { deployed: boolean; extension: number };
};

const pad = (value: number) => String(value).padStart(2, '0');
const labels: Record<InteriorMode, string> = {
  stack: 'Pressure hull', deck: 'Deck plan', walk: 'Crew view', hangar: 'Rear hangar', kite: 'Kite', 'kite-walk': 'Kite',
};

function crewLocation(deck: number, x: number, y: number) {
  if (!isCommandDeck(deck)) {
    if (Math.abs(x) >= outerHatch && Math.abs(y) < liftWidth / 2) {
      return x > 0 ? 'Lift A approach' : 'Lift B approach';
    }
    if (deck === 17 && Math.abs(y) < lowerRoom.halfWidth) {
      if (x >= lowerRoom.front && x <= lowerRoom.rear) return 'Medical receiving';
      if (x >= lowerRoom.wellStart && x < lowerRoom.front
        && Math.abs(Math.abs(y) - lowerRoom.doorY) < lowerRoom.doorWidth / 2) return 'Receiving approach';
    }
    if (Math.max(Math.abs(x), Math.abs(y)) < cornerX) {
      if (Math.abs(y) < innerRow) return 'Cross-deck aisle';
      const column = Math.abs(x) < cornerY ? 1 : x < 0 ? 0 : 2;
      return 'Sector ' + (y > 0 ? 'DCB' : 'FGH')[column];
    }
    const sector = (Math.round(Math.atan2(y,x) * 4/Math.PI) + 8) % 8;
    return 'Sector ' + 'ABCDEFGH'[sector];
  }
  const localX = x - commandOffset;
  if (localX < (deck === 16 ? bridgeStart : hallStart)) return 'Lift B landing';
  if (localX > hallEnd) return 'Lift A landing';
  if (deck === 15) {
    const [gunnery, gnc] = pods;
    const pod = pods.find(p => localX >= p.front && localX <= p.back && Math.abs(y - p.y) < roomHalfWidth);
    if (pod) return pod.name === 'GNC' ? 'GNC' : 'Gunnery';
    if (localX < gnc.front - 2 * crossingHalfWidth) return 'Gunnery and GNC approach';
    if (localX < gnc.front) return 'GNC crossing';
    if (localX < gunnery.front && y < gunnery.y + roomHalfWidth) return 'Gunnery crossing';
    if (localX < gunnery.back) return 'Connecting bridge';
    return localX < gunnery.back + 2 * crossingHalfWidth ? 'Lift A crossing' : 'Lift A approach';
  }
  if (deck === 16) {
    if (localX < landingStart) return 'CIC approach';
    if (localX < vestibuleFront) return 'CIC landing';
    if (localX >= returnStart) return 'Lift A landing';
    if (Math.abs(y) > roomHalfWidth) return 'Side catwalk';
    if (localX < roomFront) return 'CIC vestibule';
  }
  return commandLevels[deck].room;
}

export function openInterior(options: Options, requested = 'stack', requestedDeck = 16) {
  const { flight: f } = options;
  const standalone = f.vehicle.id === 'kite';
  const dlg = document.createElement('dialog');
  dlg.id = 'aboard';
  dlg.className = 'battlecruiser';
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
  const updateThrust = thrustControl(dlg, f, options.burn);
  const menu = byId('menu');
  const rate = byId<HTMLSelectElement>('rate');
  const deck = byId<HTMLSelectElement>('deck');
  const tabs = Array.from(dlg.querySelectorAll<HTMLButtonElement>('[data-view]'));
  if (standalone) {
    set('type', 'Martian corvette');
    for (const b of tabs) {
      b.hidden = !b.dataset.view?.startsWith('kite');
      if (b.dataset.view === 'kite') b.textContent = 'Inspect';
    }
  }
  const actions = Array.from(dlg.querySelectorAll<HTMLButtonElement>('[data-bay]'));
  const cut = { hangar:true, kite:true };
  const { corvette, hangar } = ship;
  const deckSpan = `${deckWidth} m across flats`;
  const hallSpan = `${(hallEnd - hallStart).toFixed(1)} × ${2 * hallHalfWidth} m hall`;
  set('footprint', `${deckSpan} · ${cornerCut} m corner setbacks`);
  const aperture = `${hangar.openingWidthM} × ${hangar.openingHeightM} m`;
  set('bay-size', `${hangar.heightM} m high · ${hangar.levels} service levels · ${hangar.widthM} m wide · ${hangar.depthM} m deep. Gallery spacing ${hangar.levelPitchM} m. Passage height 2.7 m.`);
  // The corvette model counts from the stern. Its directory starts at the bow.
  const airlockIndex = levels.length - 1 - airlockDeck;
  const airlock = 'Kite D' + pad(airlockIndex + 1);
  set('inspect-airlock', 'Inspect ' + airlock + ' airlock');
  set('kite-dimensions', `${corvette.lengthM} m long · ${corvette.beamM} m beam · ~${(corvette.massKg/1000).toLocaleString('en-US')} t`);
  set('kite-pitch', `${pitch} m pitch · 3.03 m clear`);
  set('kite-note', 'The ventral stairs connect D02–D10. Climb the inclined ladder from the bridge to the D01 pilot station.');
  const hullView = byId<HTMLSelectElement>('kite-camera');
  for (const camera of kiteCameras) hullView.add(new Option(camera.name));
  const sectionView = byId<HTMLSelectElement>('kite-section');
  for (const name of kiteSections) sectionView.add(new Option(name));
  const sheets = new Map([
    ['Bridge fit · X and Y', sectionsUrl],
    ['Bridge plan and stairs', planUrl],
    ['Flight, Ops and boarding', upperDecksUrl],
    ['Lower decks · D04–10', lowerDecksUrl],
    ['Hull elevations', hullUrl],
  ]);
  const drawings = document.createElement('optgroup');
  drawings.label = 'Scale drawings';
  for (const title of sheets.keys()) drawings.append(new Option(title));
  sectionView.append(drawings);
  const sheet = byId<HTMLAnchorElement>('kite-sheet');
  const image = sheet.querySelector('img')!;
  const bridgeViews = Array.from(sectionView.options).filter(o =>
    ['Pilot ladder', 'Restraint close-up', 'Stairwell'].includes(o.value));
  const lockView = Array.from(sectionView.options).find(o => o.value === 'Inside airlock')!;
  const lock = byId('kite-lock');
  const cycleButton = button('kite-cycle');
  const cycleStatus = byId('kite-cycle-status');
  const cycleProgress = byId<HTMLProgressElement>('kite-cycle-progress');
  // Inspection is a real-time preview independent of the ship's time multiplier.
  // Changing cameras preserves it. Walking always uses the secured chamber.
  let elapsed = 0;
  let lastTick: number | null = null;
  function displayCycle() {
    const pose = sampleCycle(elapsed);
    if (pose.done) lastTick = null;
    const running = lastTick !== null;
    scene.setAirlock(pose);
    const state = running ? 'running' : pose.done ? 'complete' : 'ready';
    if (cycleStatus.dataset.state !== state) cycleStatus.dataset.state = state;
    cycleProgress.value = pose.progress;
    set('kite-cycle', running ? 'Reset cycle' : 'Cycle airlock');
    set('kite-cycle-status', running && options.isPaused() ? 'Paused · ' + pose.label : pose.label);
    set('kite-cycle-time', Math.floor(pose.progress * cycleSeconds) + ' / ' + cycleSeconds + ' s');
    cycleButton.disabled = !running && options.isPaused();
  }
  cycleButton.onclick = () => {
    elapsed = 0;
    lastTick = lastTick === null ? performance.now() : null;
    displayCycle();
  };
  function tickCycle(paused: boolean) {
    if (lock.hidden) return;
    if (lastTick !== null) {
      const now = performance.now();
      if (!paused) elapsed += (now - lastTick) / 1000;
      lastTick = now;
      displayCycle();
    } else if (cycleButton.disabled !== paused) cycleButton.disabled = paused;
  }
  const profile = button('profile');
  hullView.onchange = () => activate('kite');
  profile.onclick = () => {
    hullView.value = 'Side profile';
    cut.kite = false;
    activate('kite');
    scene.resetView();
  };
  sectionView.onchange = () => {
    if (sheets.get(sectionView.value) === lowerDecksUrl) selected = selected !== null && selected >= 3 ? selected : 3;
    else if (sheets.has(sectionView.value)) selected = 1;
    else if (isolatesKiteDeck(sectionView.value)) selected ??= 0;
    activate('kite');
  };
  const room = requested === 'kite-room' || (standalone && requested === 'stack');
  const fit = requested === 'kite-fit';
  const solo = requested === 'kite-detail' || room || fit;
  let selected = (solo || requested === 'kite' || requested === 'kite-walk') && Number.isInteger(requestedDeck) && levels[requestedDeck - 1]
    ? requestedDeck - 1 : null;
  if (fit) {
    sectionView.value = 'Bridge fit · X and Y';
    selected = 1;
  } else if (solo) {
    sectionView.value = room ? 'Room view' : 'Deck detail';
    selected ??= 0;
  }
  function inspectKite(index: number | null) {
    if (sheets.has(sectionView.value)) sectionView.value = 'Room view';
    if (index === null && isolatesKiteDeck(sectionView.value)) sectionView.selectedIndex = 0;
    selected = index;
    cut.kite = true;
    activate('kite');
  }
  const compartments = levels.map(([name], index) => {
    const b = document.createElement('button');
    const id = document.createElement('span');
    id.textContent = pad(index + 1);
    b.append(id, name);
    b.onclick = () => inspectKite(cut.kite && selected === index ? null : index);
    byId('levels').append(b);
    return b;
  });
  // A link to a corvette compartment leaves Hyperion at the command deck.
  let n = selected === null && Number.isInteger(requestedDeck) && ship.decks[requestedDeck - 1] ? requestedDeck : 16;
  const catwalk = !standalone && requested === 'catwalk';
  if (requested === 'kite-profile') hullView.value = 'Side profile';
  if (requested === 'kite-hull' || requested === 'kite-profile') cut.kite = false;
  let mode: InteriorMode = requested === 'kite-walk' ? 'kite-walk' : standalone || !cut.kite || solo
    ? 'kite' : catwalk ? 'hangar' : views.find(v => v === requested) ?? 'stack';
  let scene: ReturnType<typeof createInteriorScene>;
  const zoneButtons = new Map<number, HTMLButtonElement>();
  let normalRate = options.rate;
  let sector = 0;
  let hatch: Hatch | undefined;
  for (const d of ship.decks) {
    // Keep the full department name in the directory and heading.
    const shortName = d.number === 16 ? 'CIC' : d.use;
    deck.add(new Option(pad(d.number) + ' · ' + shortName, String(d.number)));
    if (d.use === ship.decks[d.number - 2]?.use) continue;
    const end = ship.decks.find(a => a.number > d.number && a.use !== d.use);
    const btn = document.createElement('button');
    const range = document.createElement('span');
    const last = end ? end.number - 1 : ship.decks.length;
    range.textContent = d.number === last ? pad(d.number) : pad(d.number) + '–' + pad(last);
    btn.append(range,d.use);
    btn.onclick = () => activate('stack',d.number);
    zoneButtons.set(d.number,btn);
    byId('directory').append(btn);
  }

  const walkingPanel = byId('kite-walk');
  const stops = levels.map(([name], index) => {
    const b = document.createElement('button');
    b.dataset.stop = String(index + 1);
    b.textContent = 'D' + pad(index + 1);
    b.title = name;
    b.setAttribute('aria-label', b.textContent + ' · ' + name);
    b.onclick = () => {
      if (scene.rider?.travel(index)) canvas.focus({preventScroll:true});
    };
    byId('kite-stops').append(b);
    return b;
  });
  const washButton = button('kite-wash');
  washButton.onclick = () => {
    if (!options.isPaused() && scene.rider?.decontaminate()) {
      canvas.focus({ preventScroll: true });
      update();
    }
  };
  button('kite-enter').onclick = () => activate('kite-walk');
  button('kite-leave').onclick = () => {
    sectionView.value = 'Room view';
    inspectKite(scene.rider!.deck);
  };
  button('kite-seat').onclick = () => {
    if ((standalone || f.canPilotKite) && scene.rider?.nearPilot) options.pilot?.();
  };
  button('pdc').onclick = () => {
    if (options.defence) options.defence.deployed = !options.defence.deployed;
  };

  function setCatwalk(on: boolean) {
    button('catwalk').setAttribute('aria-pressed',String(on));
    button('inspect-airlock').hidden = !on;
    set('catwalk',on ? 'Bay overview' : 'Catwalk view');
    if (on) {
      set('subtitle', `Gallery ${pad(hangar.boardingLevel)}   ·   ${airlock}   ·   Level crossing`);
      scene.catwalkView();
    } else {
      set('subtitle','Ventral entrance   ·   ' + aperture);
      scene.resetView();
    }
  }
  const onCatwalk = () => button('catwalk').getAttribute('aria-pressed') === 'true';

  function activate(view: InteriorMode, number = n, section = 0, entry?: Hatch) {
    if (!ship.decks[number-1]) return;
    if (onCatwalk()) setCatwalk(false);
    if (view !== mode) menu.scrollTop = 0;
    mode = view;
    n = number;
    sector = section;
    hatch = entry;
    dlg.dataset.view = view;
    const d = ship.decks[n-1];
    const aboardKite = view === 'kite-walk';
    const walking = view === 'walk' || aboardKite;
    const command = isCommandDeck(n) ? commandLevels[n] : undefined;
    const inspection = view === 'hangar' || view === 'kite' || aboardKite;
    const open = (view === 'hangar' || view === 'kite') && cut[view];
    tabs.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === view)));
    for (const [start,b] of zoneButtons) {
      b.setAttribute('aria-pressed', String(start <= n && ship.decks.slice(start-1,n).every(a => a.use === d.use)));
    }
    set('group', f.vehicle.name + '   /   ' + (inspection ? 'Flight operations' : labels[view]));
    set('title', inspection ? labels[view] : 'D' + pad(n) + '   ' + d.use);
    set('subtitle', view === 'hangar' ? 'Ventral entrance   ·   ' + aperture
      : view === 'kite' ? `Corvette   ·   ${levels.length} decks`
      : view === 'stack' ? `${ship.decks.length} decks   ·   ${ship.crew.complement.toLocaleString('en-US')} crew`
      : command ? `${hallSpan}   ·   Armoured command`
      : walking ? 'Cross-deck aisle   ·   Sector ' + 'ABCDEFGH'[sector]
      : d.kind === 'cabins' ? `${ship.crew.berthsPerDeck} berths   ·   8 sectors` : `${deckSpan}   ·   8 sectors`);
    set('entry', inspection ? '' : command ? 'Enter from lift B' : 'Enter a sector');
    byId('floors').hidden = inspection;
    byId('rooms').hidden = view === 'stack';
    byId('approach').hidden = view === 'stack' || (!command && n !== 17);
    set('route', inspection ? '' : command ? command.route : n === 17
      ? 'Both hatches under the CIC lead into medical receiving. Follow either side aisle around the room to reach the lifts.' : '');
    byId('pods').hidden = n !== 15;
    byId('receiving').hidden = n !== 17;
    for (const pod of pods) button(pod.name.toLowerCase()).setAttribute('aria-pressed', String(hatch === pod));
    for (const side of ['left', 'right']) button(side + '-hatch').setAttribute('aria-pressed', String(hatch === side));
    byId('directory').hidden = view !== 'stack';
    button('stack-plan').hidden = view !== 'stack';
    set('stack-plan', 'Open D' + pad(n) + ' plan');
    byId('berth').hidden = view !== 'hangar';
    button('catwalk').hidden = view !== 'hangar';
    byId('cutter').hidden = view !== 'kite';
    hullView.hidden = view !== 'kite' || open;
    sectionView.hidden = view !== 'kite' || !open;
    for (const option of bridgeViews) {
      option.hidden = option.disabled = selected !== 1;
      if (option.hidden && option.selected) sectionView.value = 'Room view';
    }
    lockView.hidden = lockView.disabled = selected !== airlockIndex;
    if (lockView.disabled && lockView.selected) sectionView.value = 'Room view';
    const drawing = !sectionView.hidden && sheets.get(sectionView.value);
    sheet.hidden = !drawing;
    dlg.toggleAttribute('data-drawing', !!drawing);
    if (drawing) {
      sheet.href = image.src = drawing;
      image.alt = sectionView.value;
    }
    dlg.toggleAttribute('data-room', !sectionView.hidden && isolatesKiteDeck(sectionView.value));
    profile.hidden = view !== 'kite';
    profile.setAttribute('aria-pressed', String(!open && hullView.value === 'Side profile'));
    byId('cut-controls').hidden = !inspection || aboardKite;
    walkingPanel.hidden = !aboardKite;
    button('kite-enter').hidden = view !== 'kite';
    button('pdc').hidden = !options.defence || (!aboardKite && view !== 'kite');
    byId('keys').querySelectorAll<HTMLButtonElement>('[data-code="Space"],[data-code="KeyC"]').forEach(b => b.hidden = aboardKite);
    if (aboardKite) menu.scrollTop = 0;
    set('cutaway', open ? 'Show exterior' : 'Show cutaway');
    set('gravity-label', inspection ? 'Gravity at Kite' : 'Local gravity');
    byId('walker').hidden = view !== 'walk';
    byId('keys').hidden = !walking;
    deck.value = String(n);
    button('up').disabled = n <= 1;
    button('down').disabled = n >= ship.decks.length;
    set('height', (d.floor_m + .16).toFixed(2) + ' m from stern   ·   3.5 m pitch');
    set('hint', walking ? 'WASD to move   ·   Drag or use arrows to look   ·   Real time'
      : view === 'stack' ? 'Select a floor on the stack   ·   Drag to orbit   ·   Scroll to zoom'
      : view === 'kite' && open && isolatesKiteDeck(sectionView.value) ? 'Drag to orbit   ·   Scroll to zoom   ·   Right-drag to pan'
      : view === 'kite' && open ? 'Select a deck to inspect it   ·   Select it again for the full ship'
      : 'Drag to orbit   ·   Scroll to zoom   ·   Right-drag to pan');
    rate.disabled = walking;
    rate.value = String(walking ? 1 : normalRate);
    options.setRate(Number(rate.value));
    const rooms = scene.show(view,n,open,aboardKite ? selected ?? 0 : sector,hatch);
    if (view === 'kite') {
      const active = open ? selected : null;
      scene.selectKite(active, open ? null : hullView.selectedIndex, drawing ? 'Front elevation' : kiteSections[sectionView.selectedIndex]);
      compartments.forEach((b,i) => b.setAttribute('aria-pressed', String(i === active)));
      if (!open) set('subtitle', hullView.value);
      if (active !== null) set('subtitle', 'D' + pad(active + 1) + '   ·   ' + levels[active][0]);
    }
    lock.hidden = sectionView.hidden || !!drawing || selected !== airlockIndex || !isolatesKiteDeck(sectionView.value);
    if (lock.hidden) {
      elapsed = 0;
      lastTick = null;
    } else displayCycle();
    byId('sectors').replaceChildren(...rooms.map((name,index) => {
      const b = document.createElement('button');
      const tag = document.createElement('span');
      tag.textContent = command ? 'D' + pad(n) : 'ABCDEFGH'[index];
      b.append(tag,name);
      b.setAttribute('aria-pressed',String(walking && !hatch && sector === index));
      b.onclick = () => activate('walk',n,index);
      return b;
    }));
    if (!walking && !menu.contains(document.activeElement)) (drawing ? sheet : canvas).focus({preventScroll:true});
    update();
  }

  function update() {
    const { bay, attitude, thermal } = f;
    const rider = scene.rider;
    if (options.defence) {
      const { deployed, extension } = options.defence;
      scene.setDefence(extension);
      if (button('pdc').getAttribute('aria-pressed') !== String(deployed)) {
        button('pdc').setAttribute('aria-pressed',String(deployed));
        set('pdc', deployed ? 'Stow PDCs' : 'Deploy PDCs');
      }
    }
    const paused = options.isPaused();
    const g = scene.gravity().multiplyScalar(1 / ship.standardGravity);
    set('g', g.length().toFixed(4) + ' g');
    set('lateral', Math.hypot(g.x,g.y).toFixed(4) + ' g');
    set('temperature', thermal.temperature.toFixed(1) + ' K');
    const localAttitude = (mode === 'kite' || rider) && f.kite ? f.kite.attitude : attitude;
    set('rotation', (localAttitude.omega.length()*180/Math.PI).toFixed(3) + '°/s');
    set('running', f.impact ? 'Impact' : paused ? 'Paused' : f.brakingG ? 'Braking'
      : f.brakesSelected && f.brakeDoors < 1 ? 'Opening brakes' : f.gravity ? 'Under thrust' : 'Coasting');
    const t = Math.floor(f.elapsed + 1e-8);
    set('time', [Math.floor(t/3600),Math.floor(t/60)%60,t%60].map(pad).join(':'));
    set('pause', paused ? 'Resume' : 'Pause');
    updateThrust();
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
      set('advice', f.route ? 'Cancel the route or wait for it to finish before operating the bay.'
        : f.pilot?.active ? 'Disengage guidance before operating the bay.'
        : paused ? 'Resume the simulation to continue bay operations.'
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
    if (rider) {
      selected = rider.deck;
      const { deck, nearPilot, nearStairs, nearLadder, target, moving, decon, inWashZone } = rider;
      washButton.hidden = deck !== airlockIndex || !!moving;
      washButton.disabled = paused || !inWashZone || (decon !== null && !decon.done);
      const id = pad(deck + 1);
      const trip = target === null ? '' : (moving === 'stairs' ? 'Stairs' : 'Ladder') + ' to D' + pad(target + 1);
      if (walkingPanel.dataset.deck !== String(deck + 1)) {
        walkingPanel.dataset.deck = String(deck + 1);
      }
      set('title', 'D' + id + ' ' + levels[deck][0]);
      set('subtitle', trip || (nearPilot ? 'Pilot chair' : nearLadder && nearStairs ? 'Bridge ladder and stairs'
        : nearLadder ? 'Bridge ladder' : nearStairs ? 'Stair landing'
        : inWashZone ? 'Decontamination grate' : deck === airlockIndex && rider.y > AIRLOCK.innerY ? 'Airlock' : 'Cross-deck aisle'));
      set('kite-location', 'D' + id + ' · ' + levels[deck][0]);
      set('kite-route', paused ? (decon && !decon.done ? 'Paused · ' + decon.label : 'Paused · Resume to move')
        : target !== null ? trip + ' · ' + levels[target][0]
        : decon ? decon.label + ' · Outer hatch sealed'
        : inWashZone ? 'Ready to decontaminate. The outer hatch stays sealed.'
        : deck === airlockIndex && nearStairs ? 'Stairs to D02–D10 · Walk to the yellow marks to decontaminate.'
        : deck === airlockIndex ? 'Stand on the yellow marks to decontaminate. Return to the stairs to change decks.'
        : nearPilot ? (standalone ? 'Take the pilot seat or use the ladder to D02.'
          : f.canPilotKite ? 'Taking the seat ends the Hyperion flight. Kite keeps its trajectory.'
          : 'Choose D02 to descend. Launch Kite or select it in the fleet to fly.')
        : nearLadder && nearStairs ? 'Ladder to D01 · Stairs to D03–D10'
        : nearLadder ? 'Ladder to ' + (deck === 0 ? 'the bridge' : 'the pilot station')
        : nearStairs ? (deck === 1 ? 'Stairs to D03–D10' : 'Stairs to D02–D10 · Change at D02 for the pilot ladder.')
        : deck === 0 ? 'Return to the ladder beside the pilot seat.' : 'Return to the ventral stair landing.');
      button('kite-seat').hidden = (!standalone && !f.canPilotKite) || deck !== 0;
      button('kite-seat').disabled = !nearPilot;
      stops.forEach((b,i) => {
        const disabled = paused || !rider.canTravel(i);
        if (b.disabled !== disabled) b.disabled = disabled;
        if (b.getAttribute('aria-current') !== String(i === deck)) b.setAttribute('aria-current',String(i === deck));
      });
    }
    if (scene.crew) {
      const c = scene.crew;
      set('contact', (c.grounded ? 'On deck' : 'Floating') + '  ·  ' + c.velocity.length().toFixed(2) + ' m/s  ·  Eye ' + c.position.z.toFixed(2) + ' m');
      const { x, y } = c.position;
      const location = crewLocation(n, x, y);
      set('subtitle', paused ? 'Paused   ·   Resume to move' : location + '   ·   ' + (c.grounded ? 'On deck' : 'Floating'));
    }
  }

  button('pause').onclick = () => {
    options.pause(!options.isPaused());
    if (scene.crew || scene.rider) canvas.focus({preventScroll:true});
  };
  for (const pod of pods) button(pod.name.toLowerCase()).onclick = () => activate('walk', 15, 0, pod);
  for (const side of ['left', 'right'] as const) button(side + '-hatch').onclick = () => activate('walk', 17, 0, side);
  button('exit').onclick = options.close;
  // Let the modal's native cancel event handle Escape before the document's
  // panel shortcuts can collapse the simulator behind it.
  dlg.onkeydown = e => { if (e.key === 'Escape') e.stopPropagation(); };
  dlg.oncancel = e => { e.preventDefault(); options.close(); };
  button('up').onclick = () => activate(mode,n-1);
  button('down').onclick = () => activate(mode,n+1);
  button('stack-plan').onclick = () => activate('deck');
  button('catwalk').onclick = () => setCatwalk(!onCatwalk());
  button('inspect-airlock').onclick = () => inspectKite(airlockIndex);
  button('frame').onclick = () => onCatwalk() ? setCatwalk(false) : scene.resetView(sector,hatch);
  button('cutaway').onclick = () => {
    if (mode === 'hangar' || mode === 'kite') cut[mode] = !cut[mode];
    activate(mode);
  };
  deck.onchange = () => activate(mode,Number(deck.value));
  rate.onchange = () => { normalRate = Number(rate.value); options.setRate(normalRate); };
  for (const b of tabs) b.onclick = () => activate(b.dataset.view as InteriorMode);
  for (const b of actions) b.onclick = () => {
    if (!dlg.open || mode !== 'hangar' || b.disabled || options.isPaused()) return;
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
    scene = createInteriorScene(canvas, f, deckNumber => activate('stack',deckNumber), options.resizeInterior);
    activate(mode);
    if (catwalk && f.bay.locked) setCatwalk(true);
  } catch (err) {
    scene!?.dispose();
    canvas.remove();
    dlg.remove();
    options.setRate(options.rate);
    throw err;
  }
  return {
    render() {
      const paused = options.isPaused();
      tickCycle(paused);
      scene.render(paused, sheet.hidden ? undefined : image.alt);
      update();
    },
    dispose() {
      dlg.close();
      scene.dispose();
      // A retained WebGL context must not keep the menu and all its handlers alive.
      canvas.remove();
      dlg.remove();
    },
  };
}

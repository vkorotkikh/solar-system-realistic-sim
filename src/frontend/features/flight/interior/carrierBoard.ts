import { instruments, headingDegrees } from '../../../../../backend/shipyard/Martian/assault-carrier/goliath/instruments';
import { drawRadar } from '../../../../../backend/shipyard/Martian/assault-carrier/goliath/radar.mjs';
import { operatorBindings } from '../../../../../backend/shipyard/Martian/assault-carrier/goliath/operator.mjs';
import layout from '../../../../../backend/shipyard/Martian/assault-carrier/layout.json' with { type: 'json' };
import { localLevels } from '../../../../../backend/shipyard/Martian/assault-carrier/airDistribution.mjs';
import { bankLitres, banks } from '../../../../../backend/shipyard/Martian/assault-carrier/freshwater.mjs';
import { marineHall } from '../../../../../backend/shipyard/Martian/assault-carrier/marineHallLayout.mjs';
import { cabinLayout } from '../../../../../backend/shipyard/Martian/assault-carrier/embarkedCabin.mjs';
import { GOLIATH, MIN_DECK_LOAD } from './suitPhysics';
import { carrierYard } from '../fleetPicker';
import type { openInterior } from './board';
import {
  boardingDeck, bridgeSeats, carrierDecks, chariotIndex, commandDeck, liftStops, resolveStation, slab, walkStations, type WalkStart,
} from './carrierDeck';
import { cabinLoads } from './carrierMarkings';
import { carrierScene, type CarrierView } from './carrierScene';
import { reactorIntegrity, watchNames } from './carrierManifold';
import panel from './carrier.html?raw';
import './board.css';
import '../../../../../backend/shipyard/Martian/assault-carrier/goliath/instruments.css';
import './carrier.css';

const pad = (value:number) => String(value).padStart(2,'0');

export function openCarrierInterior(
  options: Parameters<typeof openInterior>[0], requested?: string, requestedDeck = carrierDecks.indexOf(commandDeck) + 1, initialStation?: string,
) {
  const { flight } = options;
  const dlg = document.createElement('dialog');
  dlg.id = 'aboard';
  dlg.className = 'carrier';
  dlg.setAttribute('aria-label','Aboard Scirocco');
  dlg.innerHTML = panel;
  const byId = <T extends HTMLElement = HTMLElement>(name:string) => dlg.querySelector<T>('#aboard-' + name)!;
  const button = (name:string) => byId<HTMLButtonElement>(name);
  const set = (name:string, text:string) => {
    const el = byId(name);
    if (el.textContent !== text) el.textContent = text;
  };
  const canvas = byId<HTMLCanvasElement>('canvas');
  const rate = byId<HTMLSelectElement>('rate');
  const selector = byId<HTMLSelectElement>('deck');
  const glass = byId('glass');
  glass.innerHTML = instruments;
  const radar = glass.querySelector<HTMLCanvasElement>('#hud-radar')!;
  const fuelStrip = glass.querySelector<HTMLElement>('#hud-propellant')!;
  const compass = glass.querySelector('#hud-bearing')!;
  const degrees = glass.querySelector('#hud-heading')!;
  const suitPanel = byId('suit');
  const jump = button('jump');
  const ladder = button('ladder');
  const boots = button('boots');
  byId<HTMLAnchorElement>('inspect').href = carrierYard + 'index.html#trainer';
  byId<HTMLAnchorElement>('drill').href = carrierYard + 'goliath-range.html#trainer';
  byId<HTMLAnchorElement>('range').href = carrierYard + 'goliath-range.html';
  byId<HTMLAnchorElement>('cinematic').href = carrierYard + 'goliath.html';
  const stores = flight.vehicle.tanks;
  function tankBank(vessels: typeof stores, code: 'T' | 'N') {
    const main = code === 'T';
    const tonnes = vessels.reduce((sum,tank) => sum + tank.capacityKg,0) / 1000;
    return `
      <div class="tank-heading">
        <a target="_blank" rel="noopener" href="${carrierYard}index.html#section/${main ? 'tanks' : 'buffers'}">${main ? 'Main tanks' : 'Nacelle buffers'} ↗</a>
        <span>${Math.round(tonnes).toLocaleString('en-US')} t max</span>
      </div>
      <div class="tank-bank">${vessels.map(({aftEndM:[x,y]},i) => {
        const side = x < 0 ? 'Port' : 'Starboard';
        const vertical = y < 0 ? 'Ventral' : 'Dorsal';
        const position = main ? `${side} ${vertical.toLowerCase()} main tank` : `${x ? side : vertical} nacelle buffer`;
        return `<label title="${position}">${code}${pad(i + 1)}<meter aria-label="${position}" value="0"></meter></label>`;
      }).join('')}</div>`;
  }
  const tanks = document.createElement('section');
  tanks.id = 'aboard-tanks';
  tanks.setAttribute('aria-label','Engineering tank levels');
  tanks.innerHTML = `
    <div class="watch-controls">
      <select id="aboard-seat" aria-label="Engineering console"></select>
      <button class="button" id="aboard-strap">Strap in</button>
    </div>
    <div class="tank-heading"><strong>CO₂ propellant</strong><span id="aboard-co2-mass"></span></div>
    ${tankBank(stores.slice(0,layout.tankAxes.length),'T')}
    ${tankBank(stores.slice(layout.tankAxes.length),'N')}
    <div class="tank-heading"><span>Proportional feed</span><span>Main drive <b id="aboard-co2-flow"></b></span></div>
    <p><strong>D₂</strong> · Four orange-banded vessels hold deuterium for two fusion reactors rated at ${layout.reactors.powerW / 1e15} PW each. Flight tracks CO₂ consumption only.</p>
    <div class="tank-heading"><span>Ring integrity</span><b id="aboard-rings"></b></div>
    <p>Orange handles below the catwalk isolate the two service buses around the lift.</p>
    <div class="plant-links">
      <a target="_blank" rel="noopener" href="${carrierYard}index.html#reactor">See reactors ↗</a>
      <a target="_blank" rel="noopener" href="${carrierYard}index.html#section/power">Power feeds ↗</a>
      <a target="_blank" rel="noopener" href="${carrierYard}index.html#section/reserve">Emergency reserves ↗</a>
      <a target="_blank" rel="noopener" href="${carrierYard}index.html#section/cables">Cable runs ↗</a>
      <a target="_blank" rel="noopener" href="${carrierYard}index.html#section/cooling">Cooling ↗</a>
    </div>`;
  byId('note').after(tanks);
  const seat = byId<HTMLSelectElement>('seat');
  const seatControls = seat.parentElement!;
  const engineeringOptions = watchNames.map((name,i) => new Option(pad(i+1)+' · '+name,String(i)));
  const bridgeOptions = bridgeSeats.map(({name},i) => new Option(name,String(i)));
  seat.replaceChildren(...engineeringOptions);
  const loads = cabinLoads(flight.vehicle.crew.complement + (flight.vehicle.marines ?? 0));
  const waterLitres = Math.round(bankLitres * banks.length / 1000) * 1000;
  const air = document.createElement('section');
  air.id = 'aboard-air';
  air.setAttribute('aria-label','Life support design loads');
  air.innerHTML = `
    <strong>Daily estimate · ${loads.people} aboard</strong>
    <div>O₂ demand <b>${loads.oxygenKg.toFixed(1)} kg</b></div>
    <div>CO₂ to remove <b>${loads.carbonKg} kg</b></div>
    <small>Full complement at average activity</small>
    <p><strong>Fresh water</strong> · ${banks.length} banks hold about ${waterLitres.toLocaleString('en-US')} L in total.</p>
    <a target="_blank" rel="noopener" href="${carrierYard}index.html#section/water">Cutaway → Fresh water ↗</a>
    <p>Paired stations on ${localLevels.length} decks hold smaller emergency supplies.</p>`;
  byId('note').after(air);
  const stations = document.createElement('div');
  stations.id = 'aboard-stations';
  stations.setAttribute('role','group');
  stations.setAttribute('aria-label','Walk starting point');
  suitPanel.before(stations);
  const gauges = tanks.querySelectorAll('meter');
  const tonnes = new Intl.NumberFormat('en-US',{ minimumFractionDigits:3, maximumFractionDigits:3 });
  const views = Array.from(dlg.querySelectorAll<HTMLButtonElement>('[data-view]'));
  let scene: ReturnType<typeof carrierScene>;
  let normalRate = Array.from(rate.options).some(o => Number(o.value) === options.rate) ? options.rate : 1;
  let deck = boardingDeck(requestedDeck);
  let berth = chariotIndex(deck);
  let docked = false;
  let cabinButton: HTMLButtonElement | undefined;
  const isDocked = (index:number) => flight.dropships[index] === null && flight.dropDamage(index) !== 'destroyed';
  const compartments = new Map(flight.damage?.compartments.map(c => [c.id,c]));
  let view: CarrierView = requested === 'walk' || requested === 'stack' ? requested : 'deck';
  const directory = new Map<string, HTMLButtonElement>();
  // Keep D17 selectable even though the other watch decks share one entry.
  function directoryName(d: typeof deck) {
    const index = chariotIndex(d);
    return index < 0 ? d.name : d.name + ' · Chariot ' + pad(index+1);
  }
  carrierDecks.forEach((d,i) => {
    const name = directoryName(d);
    selector.add(new Option(d.id + ' · ' + name,String(i + 1)));
    if (directory.has(name)) return;
    const item = document.createElement('button');
    const id = document.createElement('span');
    id.textContent = d.id;
    item.append(id,name);
    item.onclick = () => activate(i + 1);
    directory.set(name,item);
    byId('directory').append(item);
  });

  let station:WalkStart = 0;
  const lifts = byId('lifts');
  const liftButtons = liftStops.map(lift => {
    const b = document.createElement('button');
    b.textContent = lift.name + ' lift';
    b.title = 'Go to the ' + lift.name.toLowerCase() + ' lift, then choose a deck';
    b.onclick = () => setStation(lift);
    lifts.append(b);
    return b;
  });

  function syncSeat() {
    const { seated } = scene;
    const bridge = view === 'walk' && deck === commandDeck;
    dlg.classList.toggle('bridge-seat',bridge && seated);
    button('strap').textContent = seated ? 'Release' : bridge ? 'Take seat' : 'Strap in';
    seat.disabled = seated;
    if (bridge && !seated) {
      const stop = typeof station === 'number' ? walkStations[deck.id][station] : undefined;
      seat.selectedIndex = Math.max(0,bridgeSeats.findIndex(s => s.station === stop?.name));
    }
    byId('keys').hidden = view !== 'walk' || seated;
    liftButtons.forEach((b,i) => b.setAttribute('aria-pressed',String(!seated && liftStops[i] === station)));
    Array.from(stations.children).forEach((b,i) => b.setAttribute('aria-pressed',String(!seated && i === station)));
  }
  button('strap').onclick = () => takeSeat(seat.selectedIndex);
  function takeSeat(index:number) {
    if (scene.seated) return setStation(station);
    seat.selectedIndex = index;
    scene.strapIn(index);
    if (scene.seated && deck === commandDeck) {
      const exit = bridgeSeats[seat.selectedIndex].station;
      station = Math.max(0,walkStations[deck.id].findIndex(stop => stop.name === exit));
    }
    syncSeat();
    update();
  }
  function setStation(index:WalkStart) {
    station = index;
    showScene(true);
  }

  function showScene(reset:boolean) {
    docked = isDocked(berth);
    station = resolveStation(deck,station,docked);
    const sealed = berth >= 0 && !docked;
    const reason = sealed ? 'Chariot ' + pad(berth+1) +
      (flight.dropships[berth] ? ' launched.' : ' destroyed.') + ' Boarding gate sealed.' : '';
    if (cabinButton) {
      cabinButton.disabled = sealed;
      cabinButton.title = reason || 'Enter Chariot ' + pad(berth+1);
    }
    set('note',sealed ? reason + ' The Marine hall remains open for training.'
      : view === 'walk' && docked ? deck.note + ' From Chariot, follow the aisle to the ladder. Press F or tap Climb to reach the flight deck.' : deck.note);
    scene.show(deck,view,reset,station,docked);
    syncSeat();
    update();
  }

  function activate(number:number, mode:CarrierView = view, start?:string) {
    deck = boardingDeck(number);
    berth = chariotIndex(deck);
    view = mode;
    const walk = view === 'walk';
    dlg.dataset.view = view;
    selector.value = String(carrierDecks.indexOf(deck) + 1);
    button('up').disabled = deck === carrierDecks[0];
    button('down').disabled = deck === carrierDecks.at(-1);
    for (const b of views) b.setAttribute('aria-pressed',String(b.dataset.view === view));
    for (const [name,b] of directory) b.setAttribute('aria-pressed',String(directoryName(deck) === name));
    set('group',walk ? 'Scirocco / Crew view' : view === 'stack' ? 'Scirocco / Deck stack' : 'Scirocco / Deck plan');
    set('title',deck.id + '  ' + deck.name);
    set('height',deck.stationM + ' m from stern   ·   ' + (deck.height-slab).toFixed(2) + ' m clear');
    byId<HTMLAnchorElement>('plan').href = carrierYard + 'index.html#plan/' + deck.id;
    tanks.hidden = !walk || deck.id !== 'D20';
    if (walk && deck === commandDeck) {
      stations.after(seatControls);
      seat.setAttribute('aria-label','Bridge console');
      seat.replaceChildren(...bridgeOptions);
    } else if (seatControls.parentElement !== tanks) {
      tanks.prepend(seatControls);
      seat.setAttribute('aria-label','Engineering console');
      seat.replaceChildren(...engineeringOptions);
    }
    const stops = walkStations[deck.id];
    if (walk && start) {
      // Keep old bookmarks for the central lift and the D20 inspection well.
      let name = start.toLowerCase();
      if (name === 'lift') name = 'central';
      if (deck.id === 'D20' && name === 'trunk') name = 'switchyard';
      station = liftStops.find(stop => stop.name.toLowerCase() === name)
        ?? Math.max(0,stops.findIndex(stop => stop.name.toLowerCase() === name));
    } else if (!walk) station = 0;
    else station = scene.availableLift ?? (typeof station === 'number' ? 0 : station);
    lifts.hidden = !walk;
    stations.replaceChildren();
    stations.hidden = !walk;
    cabinButton = undefined;
    if (walk) stops.forEach(({ name },i) => {
      const b = document.createElement('button');
      if (name === 'Chariot') cabinButton = b;
      b.textContent = name;
      b.onclick = () => setStation(i);
      stations.append(b);
    });
    air.hidden = !walk || deck.id !== 'D08';
    byId('trainer').hidden = !['D10','D11','D12','D13'].includes(deck.id);
    if (!walk) set('hint',view === 'stack' ? 'Select a floor   ·   Drag to orbit   ·   Scroll or pinch to zoom'
      : 'Drag to orbit   ·   Scroll or pinch to zoom   ·   Right-drag to pan');
    byId('walker').hidden = !walk;
    rate.disabled = walk;
    rate.value = String(walk ? 1 : normalRate);
    options.setRate(Number(rate.value));
    if (walk) dlg.querySelector('.aboard-menu')!.scrollTop = 0;
    showScene(false);
  }

  const touch = matchMedia('(pointer:coarse)');
  let lastControls = '';
  let impactId = 0, touchdownUntil = 0;
  let wearer: typeof scene.crew;
  function updateWalk(paused:boolean, localZ:number) {
    const { crew } = scene;
    const { ladderAction, climbing, flightDeck, ladderLabel } = scene;
    const onLadder = climbing || flightDeck;
    const inCabin = !!crew && docked && crew.position.y < cabinLayout.aftDoorY;
    const facingExit = inCabin && Math.sin(scene.yaw) > .5;
    const suit = crew?.suit;
    const worn = !!suit;
    glass.hidden = !suit || !(scene.visor || scene.blocked);
    if (crew && suit && !glass.hidden) {
      const floor = crew.landing?.floor;
      const panels = floor === undefined ? crew.obstacles
        : crew.obstacles.filter(o => o.maxZ === undefined || o.maxZ > floor);
      drawRadar(radar,{eye:crew.position,yaw:scene.yaw,panels});
      const heading = headingDegrees(scene.yaw);
      degrees.textContent = heading.text;
      compass.setAttribute('stroke-dashoffset',heading.ticks);
      fuelStrip.style.height = (100*suit.fuelKg/GOLIATH.fuelKg) + '%';
      glass.classList.toggle('magnetic',suit.boots);
      glass.classList.toggle('boosting',suit.boosting);
    }
    const rack = scene.availableRack;
    if (crew && suit) {
      if (wearer !== crew) {
        wearer = crew;
        impactId = suit.impactId;
        touchdownUntil = 0;
      }
      if (impactId !== suit.impactId) {
        impactId = suit.impactId;
        touchdownUntil = flight.elapsed + 1.5;
      }
      const vz = crew.velocity.z;
      set('vertical',climbing ? '' : !crew.grounded
        ? crew.footroom.toFixed(2) + ' m clear · ' + (vz > 0 ? '+' : '') + vz.toFixed(2) + ' m/s'
        : flight.elapsed < touchdownUntil ? 'Touchdown · ' + suit.impactSpeed.toFixed(2) + ' m/s' : '');
      set('jet-state',suit.boosting ? (suit.jumpRemaining > 0 ? 'Jump' : 'Boost') : suit.fuelKg <= 0 ? 'Jets empty' : 'Jet pack');
      set('suit-fuel',suit.fuelKg.toFixed(2) + ' kg');
    } else wearer = undefined;

    // Only the gauges need refreshing during ordinary movement.
    const underLoad = localZ <= -MIN_DECK_LOAD;
    const nearby = scene.availableSeat;
    const lift = scene.availableLift;
    const jetsEmpty = !!suit && suit.fuelKg <= 0;
    const controls = [view,deck.id,rack,worn,crew?.boots,crew?.grounded,jetsEmpty,underLoad,paused,
      nearby,lift?.name,scene.locked,scene.crouched,
      scene.visor,scene.blocked,scene.seated,touch.matches,inCabin,facingExit,ladderAction,ladderLabel].join('/');
    if (controls === lastControls) return;
    lastControls = controls;
    ladder.hidden = !ladderAction && !climbing;
    ladder.disabled = paused || climbing || !crew?.grounded;
    ladder.querySelector('kbd')!.hidden = ladder.disabled;
    set('ladder-action',paused ? 'Resume to use ladder' : climbing ? ladderLabel
      : !crew?.boots && !underLoad ? (touch.matches ? 'Tap Mag boots to attach' : 'Press B to attach boots')
      : !crew?.grounded ? (touch.matches ? 'Hold Down to land' : 'Hold C to land')
      : ladderAction === 'descend' ? 'Descend to cabin' : 'Climb to flight deck');
    byId('hint').hidden = !ladder.hidden;
    suitPanel.hidden = !worn && (!crew || deck.id !== 'D13');
    byId('armor-hud').hidden = !worn;
    button('sprint').hidden = !worn || onLadder;
    jump.disabled = jetsEmpty || onLadder;
    button('descend').disabled = climbing;
    button('crouch').disabled = climbing;
    boots.disabled = climbing;
    jump.setAttribute('aria-keyshortcuts',worn ? 'Space J' : 'Space');
    jump.title = worn ? 'Tap to jump (Space or J), hold to boost (Space)' : 'Lift off or jump (Space)';
    set('jump',worn ? crew.grounded ? 'Jump' : 'Boost' : 'Up');
    boots.hidden = !crew || scene.seated;
    const walking = !!crew && !scene.seated && !worn;
    byId('movement').hidden = !walking;
    byId('hint').classList.toggle('crew-hint',walking && ladder.hidden);
    button('strap').disabled = worn || onLadder;
    button('strap').title = worn ? 'Doff Goliath before taking a seat' : '';
    if (lift) {
      button('up').setAttribute('aria-keyshortcuts','PageUp');
      button('down').setAttribute('aria-keyshortcuts','PageDown');
    } else {
      button('up').removeAttribute('aria-keyshortcuts');
      button('down').removeAttribute('aria-keyshortcuts');
    }
    if (!crew) return;
    if (berth >= 0) {
      set('title',inCabin ? (climbing ? 'Flight ladder' : flightDeck ? 'Pilot station' : 'Marine cabin')
        : deck.id + '  ' + deck.name);
    }
    button('crouch').setAttribute('aria-pressed',String(scene.crouched));
    if (nearby >= 0 || scene.seated) button('strap').setAttribute('aria-keyshortcuts','F');
    else button('strap').removeAttribute('aria-keyshortcuts');
    boots.setAttribute('aria-pressed',String(crew.boots));
    set('boot-state',crew.boots ? 'On' : 'Off');
    if (!suitPanel.hidden) {
      set('equip',worn ? 'Doff Goliath' : 'Equip Goliath');
      button('equip').disabled = !ladder.hidden || (!worn && !rack);
      button('camera').hidden = !worn;
      button('camera').disabled = onLadder;
      if (suit) {
        button('camera').setAttribute('aria-pressed',String(scene.visor));
        const mode = scene.visor ? 'Visor' : scene.blocked ? 'Visor (auto)' : 'Third person';
        set('suit-status',mode + ' · ' + (suit.boots ? 'Mag boots' : 'Boots off'));
        set('suit-help',!ladder.hidden ? 'F operates the ladder here. Move away from the ladder in the cabin to doff your suit.' : touch.matches
          ? 'Drag to look. Hold Run and tap Crouch at speed to slide. Tap Jump or hold to boost. Hold Down to descend. Counter drift with opposite thrust.'
          : 'Hold Shift + W to sprint. Press X at speed to slide. Tap Space or J to jump. Hold Space to boost or C to descend. Counter drift with opposite thrust. B boots · V visor · F doff');
      } else {
        set('suit-help',rack ? rack + (touch.matches ? ' ready to equip.' : ' ready · Press F to equip.')
          : 'Return to the Goliath station or walk to a rack to equip.');
      }
    }
    const look = scene.locked ? 'Esc release mouse' : 'Mouse look';
    const move = 'WASD move   ·   ' + look + '   ·   Q/E lean   ·   X ' + (scene.crouched ? 'stand' : 'crouch');
    if (facingExit && !paused && crew.grounded) set('hint','Follow the aisle through the airlock to return to Scirocco');
    else if (inCabin && !paused && crew.grounded) set('hint',touch.matches
      ? 'Follow the aisle to the ladder' : 'Follow the aisle to the ladder   ·   F to climb');
    else if (scene.seated) set('hint','Harness locked   ·   Drag to look   ·   F release');
    else if (lift && !paused) set('hint',lift.name + ' lift   ·   ' + (touch.matches
      ? 'Choose a deck' : 'PgUp / PgDn change deck'));
    else if (worn) set('hint',paused ? 'P resume' : move + '   ·   Shift + W sprint   ·   F doff   ·   P pause');
    else {
      const up = touch.matches ? 'Up' : 'Space';
      const down = touch.matches ? 'Down' : 'C';
      const engage = touch.matches ? 'Tap Mag boots' : 'Press B';
      const seatName = deck === commandDeck ? bridgeSeats[nearby]?.name : watchNames[nearby];
      const action = rack ? 'F equip Goliath' : nearby >= 0 ? 'F sit · ' + seatName : '';
      const walk = touch.matches ? '' : (action ? action + '   ·   ' : '') + move + '   ·   ';
      if (paused) set('hint',crew.grounded ? 'Resume to move'
        : (crew.boots || underLoad ? '' : engage + ', then ') + 'Resume to return to deck');
      else if (underLoad) set('hint',walk + up + ' to jump');
      else if (crew.grounded) set('hint',walk + 'Hold ' + up + ' to lift off   ·   ' + down + ' to descend');
      else if (crew.boots) set('hint','Release ' + up + ' to return to deck   ·   Hold ' + down + ' to descend');
      else set('hint','Hold ' + down + ' to pull down   ·   ' + engage + ' to reattach');
    }
  }

  function update() {
    const { crew } = scene;
    const { attitude, thermal, propellant, vehicle, impact, dropships, driveLocked, driveOffline } = flight;
    const paused = options.isPaused();
    const g = scene.gravity();
    updateWalk(paused,g.z);
    g.multiplyScalar(1 / vehicle.standardGravity);
    const locked = !!impact || driveLocked || propellant <= 0 || (driveOffline && !flight.demand && !flight.pilot?.active);
    set('g',g.length().toFixed(4) + ' g');
    set('lateral',Math.hypot(g.x,g.y).toFixed(4) + ' g');
    set('temperature',thermal.temperature.toFixed(1) + ' K');
    set('rotation',(attitude.omega.length()*180/Math.PI).toFixed(3) + '°/s');
    set('boats',dropships.filter((_,i) => isDocked(i)).length + ' / ' + dropships.length);
    const fill = propellant / vehicle.propellantKg;
    set('fuel',(100*fill).toFixed(1) + '%');
    const room = compartments.get(deck.id);
    set('integrity',room ? (room.health*100).toFixed(1)+'%' : '—');
    set('pressure',room?.pressure != null ? (room.pressure*100).toFixed(1)+'%' : '—');
    byId('integrity').classList.toggle('breached',!!room && room.health < 1);
    byId('pressure').classList.toggle('breached',room?.pressure != null && room.pressure < 1);
    if (!tanks.hidden) {
      set('rings',reactorIntegrity(flight).map((health,i) => 'R'+(i+1)+' '+(health*100).toFixed(1)+'%').join(' · '));
      // The mass model draws from each tank in proportion to its capacity.
      for (const gauge of gauges) if (gauge.value !== fill) gauge.value = fill;
      set('co2-mass',tonnes.format(propellant / 1000) + ' t');
      set('co2-flow',flight.propellantFlow.toFixed(2) + ' kg/s');
    }
    set('running',impact ? 'Impact' : paused ? 'Paused' : flight.gravity ? 'Under thrust' : 'Coasting');
    const t = Math.floor(flight.elapsed + 1e-8);
    set('time',[Math.floor(t/3600),Math.floor(t/60)%60,t%60].map(pad).join(':'));
    set('pause',paused ? 'Resume' : 'Pause');
    set('thrust',locked ? (driveOffline ? 'Drive offline' : 'Drive locked')
      : flight.demand ? 'Cut thrust' : flight.pilot?.active ? 'Disengage' : 'Burn 0.38 g');
    button('thrust').disabled = locked;
    set('interlock',impact ? 'Impact with ' + impact + '. Return to flight to reset.'
      : !propellant ? 'CO₂ propellant depleted.'
      : driveLocked ? 'Drive locked until the dropship clears the carrier.'
      : driveOffline ? 'Drive offline. Return to flight and repair systems in Damage drill.'
      : flight.driveLimit === 'damage' ? 'Reduced thrust. Return to flight and repair systems in Damage drill.'
      : thermal.limited ? 'Drive temperature high. Thrust is limited.' : '');
    const contact = scene.climbing ? scene.ladderLabel : scene.seated ? 'Strapped in' : crew?.grounded ? 'On deck' : 'Floating';
    if (crew) {
      if (berth >= 0) {
        const { y } = crew.position;
        const location = y >= marineHall.innerY ? 'Crew view'
          : !docked ? 'Bay ' + pad(berth+1) + ' sealed'
          : y >= marineHall.dockY ? 'Marine hall ' + pad(berth+1)
          : y >= cabinLayout.aftDoorY ? 'Boarding lock ' + pad(berth+1) : 'Chariot ' + pad(berth+1);
        set('group','Scirocco / ' + location + (scene.flightDeck && !scene.climbing ? ' · Flight deck' : ''));
      }
      const speed = crew.velocity.length().toFixed(2) + ' m/s';
      const detail = scene.seated ? (deck === commandDeck ? bridgeSeats[seat.selectedIndex].name : watchNames[seat.selectedIndex])
        : !crew.suit && !crew.grounded ? crew.footroom.toFixed(2) + ' m clear' : speed;
      set('subtitle',(paused ? 'Paused   ·   ' : '') + (scene.climbing ? scene.ladderLabel : contact + '   ·   ' + detail));
      set('contact',contact + '  ·  ' + speed + '  ·  Eye ' + scene.eyeHeight.toFixed(2) + ' m');
    } else set('subtitle',vehicle.crew.complement + ' crew   ·   ' + vehicle.marines + ' marines');
  }

  button('close').onclick = options.close;
  dlg.oncancel = e => { e.preventDefault(); options.close(); };
  dlg.onkeydown = e => {
    e.stopPropagation();
    if (e.target !== canvas || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.code === 'KeyP') {
      e.preventDefault();
      if (!e.repeat) button('pause').click();
    } else if ((e.code === 'PageUp' || e.code === 'PageDown') && scene.availableLift) {
      e.preventDefault();
      if (!e.repeat) button(e.code === 'PageUp' ? 'up' : 'down').click();
    }
  };
  button('pause').onclick = () => {
    scene.resetInput();
    options.pause(!options.isPaused());
    canvas.focus({preventScroll:true});
  };
  button('thrust').onclick = () => {
    options.burn(flight.demand || flight.pilot?.active ? 0 : .38);
    canvas.focus({preventScroll:true});
  };
  for (const [id,code] of [
    ['equip',operatorBindings.interact],['ladder',operatorBindings.interact],['crouch',operatorBindings.crouch],['boots',operatorBindings.boots],
    ['camera',operatorBindings.view],
  ]) {
    const control = button(id);
    const activateControl = () => {
      scene.suitControl(code);
      canvas.focus({preventScroll:true});
      update();
    };
    // A second finger can crouch or toggle boots while the first holds a
    // movement key. It won't always generate a click.
    if (control === boots || id === 'crouch') {
      control.onpointerdown = e => {
        if (e.button !== 0 || control.disabled) return;
        e.preventDefault();
        activateControl();
      };
      control.onclick = e => { if (!e.detail) activateControl(); };
    } else control.onclick = activateControl;
  }
  button('frame').onclick = () => setStation(station);
  button('up').onclick = () => activate(Number(selector.value)-1);
  button('down').onclick = () => activate(Number(selector.value)+1);
  selector.onchange = () => activate(Number(selector.value));
  rate.onchange = () => { normalRate = Number(rate.value); options.setRate(normalRate); };
  for (const b of views) b.onclick = () => activate(Number(selector.value), b.dataset.view as CarrierView);
  jump.onclick = e => {
    // Activating the focused button from the keyboard has no pointer events.
    if (e.detail || !scene.crew?.suit) return;
    scene.press(operatorBindings.jump,true);
    scene.press(operatorBindings.jump,false);
    canvas.focus({preventScroll:true});
  };
  dlg.querySelectorAll<HTMLButtonElement>('[data-code]').forEach(b => {
    b.onpointerdown = e => {
      if (e.button !== 0 || b.disabled) return;
      e.preventDefault();
      canvas.focus({preventScroll:true});
      b.setPointerCapture(e.pointerId);
      scene.press(b.dataset.code!,true,e.pointerId);
    };
    const release = (e:PointerEvent) => scene.press(b.dataset.code!,false,e.pointerId);
    b.onpointerup = b.onpointercancel = b.onlostpointercapture = release;
  });

  document.body.append(dlg);
  try {
    dlg.showModal();
    scene = carrierScene(canvas,flight,activate,takeSeat,options.isPaused);
    activate(carrierDecks.indexOf(deck) + 1,view,initialStation);
  } catch (err) {
    scene!?.dispose();
    dlg.remove();
    options.setRate(options.rate);
    throw err;
  }

  return {
    render() {
      // Never step against a stale cabin collider after a launch or loss.
      if (berth >= 0 && docked !== isDocked(berth)) showScene(true);
      scene.render();
      update();
    },
    dispose() { dlg.close(); scene.dispose(); dlg.remove(); },
  };
}

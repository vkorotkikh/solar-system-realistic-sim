import { carrierYard } from '../fleetPicker';
import type { openInterior } from './board';
import { boardingDeck, carrierDecks } from './carrierDeck';
import { carrierScene, type CarrierView } from './carrierScene';
import panel from './carrier.html?raw';
import './board.css';
import './carrier.css';

const pad = (value:number) => String(value).padStart(2,'0');

export const openCarrierInterior: typeof openInterior = (options, requested, requestedDeck = 2) => {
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
  const tanks = document.createElement('section');
  tanks.id = 'aboard-tanks';
  tanks.setAttribute('aria-label','Engineering tank levels');
  tanks.innerHTML = `
    <div class="tank-heading"><strong>CO₂ propellant</strong><span id="aboard-co2-mass"></span></div>
    <div class="tank-bank">${flight.vehicle.tanks.map(({aftEndM:[x,y]},i) => {
      const position = (x < 0 ? 'Port' : 'Starboard') + (y < 0 ? ' ventral' : ' dorsal');
      return `<label title="${position}">T${pad(i + 1)}<meter aria-label="${position} CO₂ tank" value="0"></meter></label>`;
    }).join('')}</div>
    <div class="tank-heading"><span>Equal feed</span><span>Main drive <b id="aboard-co2-flow"></b></span></div>
    <p><strong>D₂</strong> · Four outboard vessels store deuterium for fusion. Only CO₂ consumption is simulated.</p>
    <a target="_blank" rel="noopener" href="${carrierYard}index.html#section/tanks">View tank cutaway ↗</a>`;
  byId('note').after(tanks);
  const gauges = tanks.querySelectorAll('meter');
  const tonnes = new Intl.NumberFormat('en-US',{ minimumFractionDigits:3, maximumFractionDigits:3 });
  const views = Array.from(dlg.querySelectorAll<HTMLButtonElement>('[data-view]'));
  let scene: ReturnType<typeof carrierScene>;
  let normalRate = Array.from(rate.options).some(o => Number(o.value) === options.rate) ? options.rate : 1;
  let deck = boardingDeck(requestedDeck);
  let view: CarrierView = requested === 'walk' || requested === 'stack' ? requested : 'deck';
  const directory = new Map<string, HTMLButtonElement>();
  carrierDecks.forEach((d,i) => {
    selector.add(new Option(d.id + ' · ' + d.name,String(i + 1)));
    if (directory.has(d.name) || d.name === 'Avionics') return;
    const item = document.createElement('button');
    const id = document.createElement('span');
    id.textContent = d.id;
    item.append(id,d.name);
    item.onclick = () => activate(i + 1);
    directory.set(d.name,item);
    byId('directory').append(item);
  });

  function activate(number:number, mode:CarrierView = view) {
    deck = boardingDeck(number);
    view = mode;
    const walk = view === 'walk';
    dlg.dataset.view = view;
    selector.value = String(carrierDecks.indexOf(deck) + 1);
    button('up').disabled = deck === carrierDecks[0];
    button('down').disabled = deck === carrierDecks.at(-1);
    for (const b of views) b.setAttribute('aria-pressed',String(b.dataset.view === view));
    for (const [name,b] of directory) b.setAttribute('aria-pressed',String(deck.name === name));
    set('group',walk ? 'Scirocco / Crew view' : view === 'stack' ? 'Scirocco / Deck stack' : 'Scirocco / Deck plan');
    set('title',deck.id + '  ' + deck.name);
    set('height',deck.z + ' m from stern   ·   ' + deck.height + ' m pitch');
    tanks.hidden = !walk || deck.name !== 'Engineering';
    set('note',tanks.hidden ? deck.note : 'Each valve station sits above a sealed CO₂ tank.');
    set('hint',walk ? 'WASD to move   ·   Drag to look   ·   Real time'
      : view === 'stack' ? 'Select a floor   ·   Drag to orbit   ·   Scroll or pinch to zoom'
      : 'Drag to orbit   ·   Scroll or pinch to zoom   ·   Right-drag to pan');
    byId('walker').hidden = byId('keys').hidden = !walk;
    rate.disabled = walk;
    rate.value = String(walk ? 1 : normalRate);
    options.setRate(Number(rate.value));
    if (!tanks.hidden) dlg.querySelector('.aboard-menu')!.scrollTop = 0;
    scene.show(deck,view);
    update();
  }

  function update() {
    const { crew } = scene;
    const { attitude, thermal, propellant, vehicle, impact, dropships, driveLocked } = flight;
    const paused = options.isPaused();
    const g = scene.gravity().multiplyScalar(1 / vehicle.standardGravity);
    const locked = !!impact || driveLocked || propellant <= 0;
    set('g',g.length().toFixed(4) + ' g');
    set('lateral',Math.hypot(g.x,g.y).toFixed(4) + ' g');
    set('temperature',thermal.temperature.toFixed(1) + ' K');
    set('rotation',(attitude.omega.length()*180/Math.PI).toFixed(3) + '°/s');
    set('boats',dropships.filter(ship => !ship).length + ' / ' + dropships.length);
    const fill = propellant / vehicle.propellantKg;
    set('fuel',(100*fill).toFixed(1) + '%');
    if (!tanks.hidden) {
      // The mass model draws from each tank in proportion to its capacity.
      for (const gauge of gauges) if (gauge.value !== fill) gauge.value = fill;
      set('co2-mass',tonnes.format(propellant / 1000) + ' t');
      set('co2-flow',flight.propellantFlow.toFixed(2) + ' kg/s');
    }
    set('running',impact ? 'Impact' : paused ? 'Paused' : flight.gravity ? 'Under thrust' : 'Coasting');
    const t = Math.floor(flight.elapsed + 1e-8);
    set('time',[Math.floor(t/3600),Math.floor(t/60)%60,t%60].map(pad).join(':'));
    set('pause',paused ? 'Resume' : 'Pause');
    set('thrust',locked ? 'Drive locked' : flight.demand ? 'Cut thrust' : 'Burn 0.38 g');
    button('thrust').disabled = locked;
    set('interlock',impact ? 'Impact with ' + impact + '. Return to flight to reset.'
      : !propellant ? 'CO₂ propellant depleted.'
      : driveLocked ? 'Drive locked until the dropship clears the carrier.'
      : thermal.limited ? 'Drive temperature high. Thrust is limited.' : '');
    const contact = crew?.grounded ? 'On deck' : 'Floating';
    set('subtitle',crew ? paused ? 'Paused   ·   Resume to move' : contact + '   ·   ' + crew.velocity.length().toFixed(2) + ' m/s'
      : vehicle.crew.complement + ' crew   ·   ' + vehicle.marines + ' marines');
    if (crew) set('contact',contact + '  ·  ' + crew.velocity.length().toFixed(2) + ' m/s  ·  Eye ' + crew.position.z.toFixed(2) + ' m');
  }

  button('close').onclick = options.close;
  dlg.oncancel = e => { e.preventDefault(); options.close(); };
  dlg.onkeydown = e => e.stopPropagation();
  button('pause').onclick = () => {
    options.pause(!options.isPaused());
    canvas.focus({preventScroll:true});
  };
  button('thrust').onclick = () => {
    options.burn(flight.demand ? 0 : .38);
    canvas.focus({preventScroll:true});
  };
  button('frame').onclick = () => scene.show(deck,view,true);
  button('up').onclick = () => activate(Number(selector.value)-1);
  button('down').onclick = () => activate(Number(selector.value)+1);
  selector.onchange = () => activate(Number(selector.value));
  rate.onchange = () => { normalRate = Number(rate.value); options.setRate(normalRate); };
  for (const b of views) b.onclick = () => activate(Number(selector.value), b.dataset.view as CarrierView);
  dlg.querySelectorAll<HTMLButtonElement>('[data-code]').forEach(b => {
    b.onpointerdown = e => {
      e.preventDefault();
      b.setPointerCapture(e.pointerId);
      scene.press(b.dataset.code!,true);
    };
    b.onlostpointercapture = () => scene.press(b.dataset.code!,false);
  });

  document.body.append(dlg);
  try {
    dlg.showModal();
    scene = carrierScene(canvas,flight,activate);
    activate(carrierDecks.indexOf(deck) + 1);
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
};

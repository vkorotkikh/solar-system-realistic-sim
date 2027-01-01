// The bench resets independently of the flight simulation. The two use
// the same mesh tracer, compartment solver and effect renderer.
import { Matrix4, Vector3 } from 'three';
import { createDamage, damagePresets } from './damage.mjs';
import { createIsolationControls } from './damageIsolation.mjs';
import { createDamageView } from './damageView.mjs';
import { powerRoutes } from './powerFeeds.mjs';

const pct = value => Math.round(100*value) + '%';
const wide = {dir:[-1,.4,-.22],at:[0,0,132.5],w:302,h:147,portrait:true};
const help = 'Choose a target or tap the hull. Fire repeats the shot.';
const spans = {railgun:46, dropship:34, armor:26, structure:31};
const feeds = new Map(powerRoutes.map(route => [route.id,route.target]));

function describe(hit) {
  if (hit.kind === 'blast') return 'Blast · ' + hit.radius.toFixed(1) + ' m radius';
  const path = new Vector3(...hit.end).distanceTo(new Vector3(...hit.entry));
  if (path < .05) return 'Surface hit';
  return (hit.exit ? 'Through hull' : 'Stopped') + ' · ' + path.toFixed(1) + ' m' +
    (hit.exit ? ' · ' + pct(hit.remainingEnergy/hit.energy) + ' energy left' : '');
}

export function damageFocus(ray, part, hit) {
  // From the port cutaway, show the selected internal station and the
  // penetration track at an angle, even before the first shot.
  if (ray.compartmentId) return {at:ray.focus,dir:[-1,.3,.42],w:68,h:68};
  if (part) {
    // Look along the shot but frame the whole part. The skiff is hit at
    // its stern and the railgun near its bearing, far from their centres.
    const at = new Vector3(...ray.focus).lerp(new Vector3(...part.center),2/3);
    const span = spans[part.kind];
    return {at:at.toArray(),dir:ray.direction.map(v => -v),w:span,h:span};
  }
  if (!hit) return;
  const mid = new Vector3(...hit.entry).lerp(new Vector3(...hit.end),.5);
  const span = Math.max(84,2*mid.distanceTo(new Vector3(...hit.entry))+25);
  // A custom shot travels along the camera ray. Rotate the close-up
  // away from that ray so its entry and exit resolve separately.
  const along = new Vector3(...wide.dir).normalize().dot(new Vector3(...hit.direction));
  return {at:mid.toArray(),dir:Math.abs(along) > .9 ? [-1,.1,.8] : wide.dir,w:span,h:span};
}

export function createDamagePanel({ship,assembly,aim,draw,controls,updateHull}) {
  const model = createDamage(ship);
  const fx = createDamageView(model);
  assembly.add(fx.group);
  const get = id => controls.querySelector('#damage-' + id);
  const target = get('target'), kind = get('kind'), trace = get('trace');
  const result = get('result'), status = get('status'), focus = get('focus');
  const affected = get('affected'), fireButton = get('fire');
  const boxes = new Map(model.compartments.map(c => [c.id,c]));
  const parts = new Map(model.parts.map(p => [p.id,p]));
  const isolation = createIsolationControls(get('isolation'),{
    beforeChange:advance,
    onChange() { report(); draw(); },
  });
  for (const {name} of damagePresets) target.add(new Option(name));
  const custom = new Option('Custom');
  let preset = 2, ray = damagePresets[preset];
  target.selectedIndex = preset;
  let frame, timer, previous, lastStep, detail, close = false;

  function report() {
    isolation(model);
    status.textContent = 'Hull ' + pct(model.hull) + '   ·   Air ' + pct(model.pressure) +
      '   ·   Thrust ' + pct(model.thrust) + (model.tankLeak > 0 ? '   ·   CO₂ leak' : '');
    for (const row of affected.children) {
      if (!row.dataset.id) continue;
      const c = boxes.get(row.dataset.id);
      const load = feeds.get(c.id);
      let text = c.pressure === null ? pct(c.health) + ' intact' : pct(c.pressure) + ' air';
      if (load) text += ' · ' + pct(model.power(load)) + ' supply';
      if (row.lastChild.textContent !== text) row.lastChild.textContent = text;
    }
  }

  function showDamage(part, hit, selected) {
    fireButton.disabled = part?.health === 0;
    affected.replaceChildren();
    function compartment({id,name,pressure,health}) {
      const row = document.createElement('span');
      row.dataset.id = id;
      if (!health) row.dataset.state = 'destroyed';
      row.append((pressure === null ? '' : id+' ') + name+' ',document.createElement('b'));
      affected.append(row);
    }
    if (selected) compartment(selected);
    // Put the selected part first even when the shot also crossed multiple
    // panels. Separate compartment IDs keep air readings live during venting.
    const ids = new Set();
    if (part) ids.add(part.id);
    for (const p of hit?.parts ?? []) ids.add(p.id);
    // A blast can graze dozens of plates. Keep all guns and boats visible
    // and summarize distant panels so the deck readings stay in reach.
    let other = 0, destroyed = 0;
    for (const id of ids) {
      const p = parts.get(id);
      const equipment = p.kind === 'railgun' || p.kind === 'dropship';
      if (!equipment && affected.children.length >= 3) {
        ++other;
        if (!p.health) ++destroyed;
        continue;
      }
      const row = document.createElement('span'), state = document.createElement('b');
      row.dataset.part = id;
      if (!p.health) {
        row.dataset.state = state.textContent = 'destroyed';
      } else {
        const health = p.health*100;
        const percent = health < .5 ? '<1%' : health >= 99.5 && health < 100 ? '>99%' : pct(p.health);
        state.textContent = percent+' intact';
        if (p.kind === 'railgun') state.textContent += ' · '+pct(model.power(id))+' supply';
        if (equipment && p.disabled) {
          row.dataset.state = 'disabled';
          state.textContent += ' · disabled';
        }
      }
      row.append(p.name+' ',state);
      affected.append(row);
    }
    if (other) {
      const more = document.createElement('span');
      more.textContent = '+'+other+' more'+(destroyed ? ' · '+destroyed+' destroyed' : '');
      affected.append(more);
    }
    for (const {id} of hit?.affected ?? []) if (id !== selected?.id) compartment(boxes.get(id));
    affected.scrollLeft = 0;
  }

  function camera(zoom) {
    close = zoom && !!detail;
    focus.textContent = close ? 'Whole ship' : 'Focus hit';
    focus.disabled = !detail;
    aim({...wide,...(close && detail),title:'Damage drill',
      note:'Amber marks entry, red marks exit. Damage stays in this view.'});
  }

  // Draw only while debris is moving. The much slower blowdown needs
  // textual updates only, and pauses when leaving the inspection view.
  function animate(now, changed = false) {
    const more = fx.update(model.history, (now-previous)/1000, trace.checked);
    previous = now;
    if (changed) updateHull(parts);
    draw();
    if (more) frame = requestAnimationFrame(animate);
  }
  function advance() {
    const now = performance.now();
    model.step((now-lastStep)/1000);
    lastStep = now;
  }
  function start() {
    cancelAnimationFrame(frame);
    previous = performance.now();
    animate(previous,true);
    report();
    if (model.history.length && timer === undefined) timer = setInterval(() => {
      advance();
      report();
    },250);
  }
  function stop() {
    clearInterval(timer);
    timer = undefined;
    cancelAnimationFrame(frame);
  }
  function fire(shot) {
    advance();
    const hit = model.impact({...shot,kind:kind.value});
    if (!hit) {
      result.textContent = 'Miss · Tap the hull to fire again.';
      return false;
    }
    const part = parts.get(shot.partId);
    const selected = boxes.get(shot.compartmentId);
    const bypassed = (part && !hit.parts.some(contact => contact.id === part.id)) ||
      (selected && !hit.affected.some(contact => contact.id === selected.id));
    result.textContent = (bypassed ? 'Target missed · ' : '') + describe(hit);
    showDamage(part,hit,selected);
    // Frame the first preset shot after repair. Further shots, including
    // canvas taps, must leave the user's orbit, pan and zoom alone.
    const first = !detail;
    detail = damageFocus(shot,part,hit);
    if (first && shot.focus) camera(true);
    focus.disabled = false;
    start();
    return true;
  }
  target.onchange = () => {
    const selected = damagePresets[target.selectedIndex];
    if (!selected) return;
    preset = target.selectedIndex;
    custom.remove();
    ray = selected;
    const part = parts.get(ray.partId);
    detail = damageFocus(ray,part);
    focus.disabled = !detail;
    showDamage(part,undefined,boxes.get(ray.compartmentId));
    report();
    result.textContent = fireButton.disabled ? 'Target destroyed · Repair or choose another target.' : help;
    if (detail || close) camera(!!detail);
  };
  fireButton.onclick = () => fire(ray);
  trace.onchange = start;
  focus.onclick = () => camera(!close);
  get('repair').onclick = () => {
    stop();
    model.reset();
    custom.remove();
    target.selectedIndex = preset;
    ray = damagePresets[preset];
    detail = undefined;
    showDamage();
    result.textContent = help;
    // Replace any disposed fracture outlines before rendering the reset.
    start();
    camera(false);
  };
  result.textContent = help;
  return {
    model,
    show(preserveCamera) {
      lastStep = performance.now();
      fx.setActive(true);
      if (!preserveCamera) camera(!!ray.focus);
      start();
    },
    shoot(worldRay) {
      // Orthographic near plane can be panned into the ship. Start each
      // shot outside the full hull, also in the bow-up mobile orientation.
      const local = worldRay.clone().applyMatrix4(new Matrix4().copy(assembly.matrixWorld).invert());
      local.origin.addScaledVector(local.direction,-350);
      const shot = {origin:local.origin.toArray(),direction:local.direction.toArray()};
      if (fire(shot)) {
        ray = shot;
        if (!custom.parentElement) target.add(custom);
        custom.selected = true;
      }
    },
    hide() {
      advance();
      stop();
      fx.setActive(false);
      updateHull();
    },
  };
}

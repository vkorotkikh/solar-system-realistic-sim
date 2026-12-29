// The bench resets independently of the flight simulation. The two use
// the same mesh tracer, compartment solver and effect renderer.
import { Matrix4, Vector3 } from 'three';
import { createDamage, damagePresets } from './damage.mjs';
import { createDamageView } from './damageView.mjs';

const pct = value => Math.round(100*value) + '%';
const wide = {dir:[-1,.4,-.22],at:[0,0,132.5],w:302,h:147,portrait:true};
const help = 'Choose a target and fire, or tap the hull for a custom hit. Drag to orbit.';

function describe(hit) {
  if (hit.kind === 'blast') return 'Blast · ' + hit.radius.toFixed(1) + ' m radius';
  const path = new Vector3(...hit.end).distanceTo(new Vector3(...hit.entry));
  return (hit.exit ? 'Through hull' : 'Stopped') + ' · ' + path.toFixed(1) + ' m' +
    (hit.exit ? ' · ' + pct(hit.remainingEnergy/hit.energy) + ' energy left' : '');
}

export function createDamagePanel({ship,assembly,aim,draw,controls}) {
  const model = createDamage(ship);
  const fx = createDamageView();
  assembly.add(fx.group);
  const get = id => controls.querySelector('#damage-' + id);
  const target = get('target'), kind = get('kind'), trace = get('trace');
  const result = get('result'), status = get('status'), focus = get('focus');
  const boxes = new Map(model.compartments.map(c => [c.id,c]));
  for (const {name} of damagePresets) target.add(new Option(name));
  target.selectedIndex = 2;
  let frame, timer, previous, lastStep, close = false;

  function report() {
    status.textContent = 'Hull ' + pct(model.hull) + '   ·   Air ' + pct(model.pressure) +
      '   ·   Thrust ' + pct(model.thrust) + (model.tankLeak > 0 ? '   ·   CO₂ leak' : '');
    const hit = model.history.at(-1);
    if (!hit) return;
    for (const row of get('affected').children) {
      const c = boxes.get(row.dataset.id);
      row.lastChild.textContent = c.pressure === null ? pct(c.health) + ' intact' : pct(c.pressure) + ' air';
    }
  }

  function camera() {
    const hit = model.history.at(-1);
    close = close && !!hit;
    const shot = {...wide,title:'Damage drill',note:'Amber marks entry, red marks exit. Damage stays in this view.'};
    if (close) {
      const mid = new Vector3(...hit.entry).lerp(new Vector3(...hit.end),.5);
      const length = 2*mid.distanceTo(new Vector3(...hit.entry));
      shot.at = mid.toArray();
      // A custom shot travels along the camera ray. Rotate the close-up
      // away from that ray so its entry and exit resolve separately.
      if (Math.abs(new Vector3(...shot.dir).normalize().dot(new Vector3(...hit.direction))) > .9) {
        shot.dir = [-1,.1,.8];
      }
      shot.w = shot.h = Math.max(84,length+25);
    }
    focus.textContent = close ? 'Whole ship' : 'Focus hit';
    focus.disabled = !hit;
    aim(shot);
  }

  // Draw only while debris is moving. The much slower blowdown needs
  // textual updates only, and pauses when leaving the inspection view.
  function animate(now) {
    const more = fx.update(model.history, (now-previous)/1000, trace.checked);
    previous = now;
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
    animate(previous);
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
  function fire(ray) {
    advance();
    const hit = model.impact({...ray,kind:kind.value});
    if (!hit) {
      result.textContent = 'Miss · Tap the main hull to fire again.';
      return;
    }
    result.textContent = describe(hit);
    const affected = get('affected');
    affected.replaceChildren();
    for (const {id,name} of hit.affected) {
      const row = document.createElement('span');
      row.dataset.id = id;
      row.append((boxes.get(id).pressure === null ? '' : id+' ') + name, document.createElement('b'));
      affected.append(row);
    }
    affected.scrollLeft = 0;
    focus.disabled = false;
    if (close) camera();
    start();
  }
  get('fire').onclick = () => fire(damagePresets[target.selectedIndex]);
  trace.onchange = start;
  focus.onclick = () => { close = !close; camera(); };
  get('repair').onclick = () => {
    stop();
    model.reset();
    get('affected').replaceChildren();
    result.textContent = help;
    if (close) camera();
    focus.disabled = true;
    start();
  };
  result.textContent = help;
  return {
    show() {
      lastStep = performance.now();
      fx.group.visible = true;
      close = false;
      camera();
      start();
    },
    shoot(ray) {
      // Orthographic near plane can be panned into the ship. Start each
      // shot outside the full hull, also in the bow-up mobile orientation.
      const local = ray.clone().applyMatrix4(new Matrix4().copy(assembly.matrixWorld).invert());
      local.origin.addScaledVector(local.direction,-350);
      fire({origin:local.origin.toArray(),direction:local.direction.toArray()});
    },
    hide() {
      advance();
      stop();
      fx.group.visible = false;
    },
  };
}

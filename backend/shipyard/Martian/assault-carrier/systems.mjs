import * as T from 'three';
import { block, drum } from '../battlecruiser-precursor/forms.mjs';
import { batch } from '../battlecruiser-precursor/model.mjs';
import { createDriveGlare, createPlumeMaterial } from '../../../../src/frontend/features/flight/driveGlare.ts';
import { crewMassKg } from '../../../../src/frontend/features/flight/massProperties.ts';
import { arsia, scirocco, driveImpulsePerKg } from '../../../../src/frontend/features/flight/vehicles.ts';
import { pdcPairs } from './battery.mjs';
import { hullScale, hullView } from './scale.mjs';
import { aftPdc } from './drives.mjs';

// A conceptual cutaway inside the flight model's central reactor / thrust
// frame box. Keep the power plant independent of the four drive windings.
export function createReactor() {
  const reactor = new T.Group();
  reactor.name = 'Reactor';
  reactor.position.z = 30;
  drum(reactor,'slate',0,0,0,7.6,31,32,7.6,true);
  drum(reactor,'ion',0,0,0,1.65,23.4);
  drum(reactor,'lamp',0,0,0,.74,22.7);
  for (const y of [-2.4,2.4]) drum(reactor,'edge',0,y,0,.26,24,12);
  for (const sign of [-1,1]) {
    drum(reactor,'steel',0,0,sign*17,5.6,3.5);
    drum(reactor,'black',0,0,sign*14,6.9,3);
    drum(reactor,'edge',0,0,sign*12.6,5.7,.7);
    drum(reactor,'oxide',0,0,sign*12,4.4,.75);
    drum(reactor,'steel',0,0,sign*11.1,3.2,1.1);
    for (const y of [-5.2,5.2]) {
      drum(reactor,'edge',1,y,sign*12,.48,7,12);
      drum(reactor,'oxide',1,y,sign*9,.67,.66,12);
    }
  }
  for (let i = -3; i <= 3; i++) {
    const z = i*2.9;
    drum(reactor,'steel',0,0,z,5.6,1.5,32,5.6,true);
    drum(reactor,'black',0,0,z,2.84,.71,32,2.84,true);
    for (const offset of [-.31,.31]) drum(reactor,'edge',0,0,z+offset,2.82,.11,32,2.82,true);
    drum(reactor,'oxide',0,0,z,3.6,1.2,32,3.6,true);
    drum(reactor,'hot',0,0,z,3.5,.21,32,3.5,true);
    for (const side of [-1,1]) {
      block(reactor,'black',0,side*5.5,z,2.2,3.6,1.9);
      block(reactor,'plate',0,side*5.4,z,2.5,2.8,1.35);
      block(reactor,'cream',0,side*6.3,z,2.7,.33,1.12);
      block(reactor,'oxide',0,side*4.1,z,2.5,.65,1.55);
    }
  }
  batch(reactor);
  for (const part of reactor.children) {
    part.material = part.material.clone();
    part.material.side = T.DoubleSide;
    if (part.material.name === 'ion') {
      part.material.color.setHex(0x183f74);
      part.material.emissive.setHex(0x2689de);
    }
  }
  return reactor;
}

function propulsion({ship, assembly, baseMaterial}) {
  const {nozzles, nozzleRadiusM} = scirocco;
  // Same inner and outer streams as flightView, here in +Z bow coordinates.
  const scale = nozzleRadiusM / arsia.nozzleRadiusM;
  const jets = new T.Group();
  jets.name = 'Main drive plumes';
  const stream = new T.CylinderGeometry(nozzleRadiusM,26*scale,48*scale,32,1,true)
    .translate(0,-24*scale,0).rotateX(Math.PI/2);
  const plume = createPlumeMaterial();
  const rings = new Map();
  const axes = [];
  nozzles.forEach(([x,y],i) => {
    const drive = ship.getObjectByName('Drive ' + (i+1));
    if (!drive) return;
    axes.push([x,y]);
    const outer = new T.Mesh(stream,plume);
    outer.position.set(x,y,0);
    const inner = outer.clone();
    inner.scale.set(.55,.55,.65);
    jets.add(outer,inner);
    for (const part of drive.children) {
      const paint = baseMaterial(part);
      if (paint?.name === 'ion') rings.set(paint,paint.emissiveIntensity);
    }
  });
  const glare = createDriveGlare(axes, scale);
  assembly.add(jets,glare.root);
  function burn(g) {
    const power = Math.sqrt(g/(1+g));
    jets.visible = power > 0;
    jets.scale.z = 7*power;
    plume.uniforms.power.value = power;
    glare.setPower(power);
    for (const paint of rings.keys()) paint.emissiveIntensity = 4*power;
  }
  return {burn, hide() {
    jets.visible = false;
    glare.setPower(0);
    for (const [paint,intensity] of rings) paint.emissiveIntensity = intensity;
  }};
}

// Keep anchors in the same frame as the batched model. The outboard face
// of each drive is local +X. The forward pairs use their deck's local +Y.
function stations(ship) {
  const all = [];
  for (const [bank,{angle,positions}] of Object.entries(pdcPairs)) {
    if (!ship.getObjectByName(bank + ' PDCs')) continue;
    const normal = new T.Vector3(-Math.sin(angle),Math.cos(angle),0);
    positions.forEach(([x,y,z],i) => {
      const side = bank === 'Ventral' ? (x < 0 ? 'port' : 'starboard') : i+1;
      all.push({name:bank+' '+side, at:new T.Vector3(x,y,z), normal, sign:1});
    });
  }
  scirocco.nozzles.forEach((_,i) => {
    const name = 'Drive ' + (i+1);
    const drive = ship.getObjectByName(name);
    if (!drive) return;
    const normal = new T.Vector3(1,0,0).applyQuaternion(drive.quaternion);
    const at = new T.Vector3(...aftPdc).applyQuaternion(drive.quaternion).add(drive.position);
    all.push({name, at, normal, sign:-1});
  });
  return all;
}

export function createSystems(ctx) {
  const {ship, assembly, controls, draw, camera, canvas} = ctx;
  const aim = view => ctx.aim(hullView(view));
  const mass = scirocco.dryMassKg + scirocco.propellantKg + crewMassKg(scirocco);
  const limit = scirocco.maxGravityG;
  const mounts = stations(ship);
  controls.innerHTML = `
    <style>
    #burn-preview,#pdc-map{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:6px 12px;width:100%}
    #burn-preview[hidden],#pdc-map[hidden]{display:none}
    #burn-preview div{display:flex;gap:5px;align-items:center}
    #burn-preview label{flex:1;max-width:300px;min-width:160px;display:flex;align-items:center;gap:8px}
    #burn-preview input{flex:1;width:0;min-width:48px}
    #burn-preview b{font-variant-numeric:tabular-nums;white-space:nowrap;color:var(--accent)}
    #burn-preview span{font-size:13px;color:var(--muted);font-variant-numeric:tabular-nums;white-space:nowrap;min-width:180px}
    #pdc-map select{max-width:100%}
    #pdc-marks{position:absolute;inset:0;overflow:hidden;pointer-events:none}
    #pdc-marks button{position:absolute;left:0;top:0;padding:0;border-radius:50%;background:#92dfff;color:#071621;border:1px solid #03111a;box-shadow:0 0 0 1px #b9eaff;pointer-events:auto;font:bold 12px/1 ui-monospace,monospace;width:var(--diameter);height:var(--diameter)}
    #pdc-marks button.aft{background:#ffac78;box-shadow:0 0 0 1px #ffd4b9}
    #pdc-marks button.far{background:#122435ed;color:#b9eaff}
    #pdc-marks button.far.aft{background:#36251ced;color:#ffd4b9}
    #pdc-marks button:enabled:hover,#pdc-marks button:enabled:focus-visible{background:white;color:#071621;z-index:1}
    #pdc-marks.compact button{font-size:0}
    @media(max-width:740px){
      #burn-preview,#pdc-map{gap:4px 6px}
      #burn-preview span{min-width:0;font-size:12px}
      #burn-preview label{min-width:108px;font-size:12px}
    }
    @media(max-width:560px){
      #burn-preview div{width:100%;justify-content:center}
      #pdc-map select{min-width:0;flex:1}
    }
    </style>
    <div id="burn-preview" hidden>
      <div>${[0,.3,.38,1,limit].map(g =>
        `<button data-g="${g}">${g ? g+' g' : 'Coast'}</button>`).join('')}</div>
      <label><input id="burn-g" aria-label="Acceleration in g" type="range" min="0" max="${limit}" step=".01"><b></b></label>
      <span aria-live="polite"></span>
    </div>
    <div id="pdc-map" hidden>
      <button id="pdc-prev" aria-label="Previous mount">‹</button>
      <select id="pdc-station" aria-label="Point-defense mount"></select>
      <button id="pdc-next" aria-label="Next mount">›</button>
      <button id="pdc-all">All mounts</button>
    </div>`;
  const burnPanel = controls.querySelector('#burn-preview');
  const map = controls.querySelector('#pdc-map');
  const slider = controls.querySelector('#burn-g');
  const select = controls.querySelector('#pdc-station');
  const marks = document.createElement('div');
  marks.id = 'pdc-marks';
  marks.hidden = true;
  canvas.parentElement.append(marks);
  let engines, mode;

  function setBurn(value) {
    if (mode !== 'propulsion') return;
    const g = Number.isFinite(value) ? T.MathUtils.clamp(value,0,limit) : 0;
    const force = mass * g * scirocco.standardGravity;
    slider.value = g;
    burnPanel.querySelector('b').textContent = g.toFixed(2)+' g';
    burnPanel.querySelector('span').textContent = (force/1e6).toFixed(1)+' MN · ' +
      (force/driveImpulsePerKg(scirocco)).toFixed(2)+' kg/s CO₂';
    for (const button of burnPanel.querySelectorAll('[data-g]')) {
      button.ariaPressed = String(g === Number(button.dataset.g));
    }
    engines.burn(g);
  }
  slider.oninput = () => { setBurn(slider.valueAsNumber); draw(); };
  for (const button of burnPanel.querySelectorAll('[data-g]')) {
    button.onclick = () => { setBurn(Number(button.dataset.g)); draw(); };
  }

  function focus(i) {
    if (mode !== 'pdc') return;
    const mount = mounts[i];
    select.selectedIndex = mount ? i+1 : 0;
    marks.hidden = !!mount;
    controls.querySelector('#pdc-all').textContent = mount ? 'All mounts' : 'Recenter';
    if (!mount) {
      // Separate the projected markers on the inclined flanks and keel.
      aim({dir:[-1,.65,-.08],at:[0,0,100],w:226,h:103,portrait:true, title:'PDC layout',
        note:'Blue mounts face forward. Orange mounts face aft. Outlines mark the far side.'});
      return;
    }
    const {normal,sign,at,name} = mount;
    const dir = [normal.x - .85*normal.y, normal.y + .85*normal.x, .55*sign];
    const centre = at.clone().addScaledVector(normal,1.4);
    centre.z += .9*sign;
    aim({dir,at:centre.toArray(),w:10,h:8,title:'PDC '+(i+1)+' · '+name,
      note:(at.z*hullScale).toFixed(1)+' m from the stern · Faces '+(sign > 0 ? 'forward' : 'aft')});
  }
  select.add(new Option('All '+mounts.length+' mounts','all'));
  if (!mounts.length) {
    for (const control of map.children) control.disabled = true;
  }
  mounts.forEach((mount,i) => {
    const name = (i+1)+' · '+mount.name+' · '+(mount.at.z*hullScale).toFixed(1)+' m';
    select.add(new Option(name,String(i+1)));
    const button = document.createElement('button');
    button.textContent = i+1;
    button.title = 'PDC '+name;
    button.setAttribute('aria-label',button.title);
    button.classList.toggle('aft',mount.sign < 0);
    button.onclick = () => focus(i);
    marks.append(button);
    mount.button = button;
    mount.anchor = mount.at.clone().addScaledVector(mount.normal,1.5).multiplyScalar(hullScale);
  });
  select.onchange = () => focus(select.selectedIndex-1);
  controls.querySelector('#pdc-next').onclick = () => focus(select.selectedIndex % mounts.length);
  controls.querySelector('#pdc-prev').onclick = () =>
    focus((Math.max(1,select.selectedIndex)-2+mounts.length)%mounts.length);
  controls.querySelector('#pdc-all').onclick = () => focus(-1);

  const point = new T.Vector3(), eye = new T.Vector3();
  function update() {
    if (marks.hidden) return;
    camera.updateMatrixWorld();
    assembly.updateWorldMatrix(true,false);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const size = T.MathUtils.clamp(w*camera.zoom/(camera.right-camera.left)*7.6,9,28);
    marks.style.setProperty('--diameter',size+'px');
    marks.classList.toggle('compact',size<18);
    camera.getWorldDirection(eye);
    for (const {anchor,button,normal} of mounts) {
      button.classList.toggle('far',point.copy(normal).transformDirection(assembly.matrixWorld).dot(eye) > 0);
      point.copy(anchor).applyMatrix4(assembly.matrixWorld).project(camera);
      button.hidden = Math.abs(point.x) > 1 || Math.abs(point.y) > 1;
      button.style.transform = `translate(${(1+point.x)*w/2-size/2}px,${(1-point.y)*h/2-size/2}px)`;
    }
  }
  function show(name, preset) {
    mode = name;
    map.hidden = mode !== 'pdc';
    burnPanel.hidden = mode !== 'propulsion';
    if (mode === 'pdc') focus(-1);
    if (mode === 'propulsion') {
      engines ??= propulsion(ctx);
      setBurn(preset === '8' ? limit : .38);
      aim({dir:[-1,.43,-.78],at:[0,0,20],w:165,h:103,portrait:true,title:'Propulsion',
        note:'Total thrust and CO₂ flow with four full main tanks, four full nacelle buffers and three docked dropships.'});
    }
  }
  function hide() {
    if (mode === 'propulsion') engines.hide();
    marks.hidden = true;
    mode = null;
  }
  return {show,hide,update};
}

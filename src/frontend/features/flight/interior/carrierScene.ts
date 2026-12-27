import {
  BoxGeometry, CanvasTexture, DirectionalLight, HemisphereLight, InstancedMesh, Matrix4, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, Plane, PlaneGeometry, PointLight,
  Raycaster, Scene, SRGBColorSpace, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { MarsFlight } from '../marsFlight';
import { carrierDecks, carrierInterior, slab, type CarrierDeck } from './carrierDeck';
import { deckSection } from '../../../../../backend/shipyard/Martian/assault-carrier/deckTour.mjs';
import type { Crew } from './crew';
import { carrierLining } from './carrierLining';

// One live readout, shared by the 36 screens on the bridge.
function bridgeDisplays(positions: Vector3[], flight: MarsFlight) {
  const panel = document.createElement('canvas');
  panel.width = 576;
  panel.height = 160;
  const pen = panel.getContext('2d')!;
  const map = new CanvasTexture(panel);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  const material = new MeshBasicMaterial({ map });
  const geometry = new PlaneGeometry(3.13,.88);
  const screens = new InstancedMesh(geometry, material, positions.length);
  positions.forEach(({x,y,z}, i) => {
    const side = Math.sign(y);
    const m = new Matrix4().makeRotationX(Math.PI / 2);
    if (side < 0) m.premultiply(new Matrix4().makeRotationZ(Math.PI));
    screens.setMatrixAt(i,m.setPosition(x,y - side*.058,z));
  });
  let previous = '';
  function update() {
    const g = flight.gravity.toFixed(3);
    const remaining = Math.floor(1000 * flight.propellant / flight.vehicle.propellantKg);
    const berths = flight.dropships.map(ship => ship ? 'AWAY' : 'DOCKED');
    const key = [g, remaining, ...berths].join();
    if (key === previous) return;
    previous = key;
    pen.fillStyle = '#081420';
    pen.fillRect(0,0,576,160);
    pen.fillStyle = '#9edbe3';
    pen.font = 'bold 21px monospace';
    pen.fillText('MCRN   /   SCIROCCO',16,30);
    pen.fillText('PROPELLANT',364,30);
    pen.fillStyle = '#365466';
    pen.fillRect(364,48,192,16);
    pen.fillStyle = '#ff7748';
    pen.fillRect(364,48,192*remaining/1000,16);
    pen.font = 'bold 48px monospace';
    pen.fillStyle = '#d2fbff';
    pen.fillText(g + ' g',16,90);
    pen.font = 'bold 19px monospace';
    berths.forEach((state,i) => {
      pen.fillStyle = state === 'AWAY' ? '#ff9461' : '#82e8d3';
      pen.fillText('0' + (i+1) + '  ' + state,16+188*i,137);
    });
    map.needsUpdate = true;
  }
  return { screens, update, dispose() { screens.dispose(); geometry.dispose(); material.dispose(); map.dispose(); } };
}

export type CarrierView = 'stack' | 'deck' | 'walk';

export function carrierScene(canvas: HTMLCanvasElement, flight: MarsFlight, pick: (number: number) => void) {
  const { root, screens, enter, obstacles } = carrierInterior();
  const display = bridgeDisplays(screens, flight);
  const lining = carrierLining();
  const renderer = new WebGLRenderer({canvas, alpha:true, antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));
  const scene = new Scene();
  const camera = new PerspectiveCamera(37,1,.035,400);
  camera.up.set(0,0,1);
  const controls = new OrbitControls(camera, canvas);
  controls.minDistance = 3;
  controls.maxDistance = 190;
  controls.maxPolarAngle = 1.44;
  const base = new Plane(new Vector3(0,0,1));
  const top = new Plane(new Vector3(0,0,-1));
  const section = deckSection(root, scene);
  const ambient = new HemisphereLight(0xe6eeff,0x556277,2.1);
  ambient.position.set(0,0,1);
  const key = new DirectionalLight(0xffefdb,2.7);
  key.position.set(3,-4,7);
  const rim = new DirectionalLight(0xa3ceff,1.7);
  rim.position.set(-5,3,4);
  const torch = new PointLight(0xfff1df,12,10);
  const reds = [-8,8].map(y => {
    const light = new PointLight(0xff2510,85,11);
    light.position.set(0,y,161.5);
    return light;
  });
  // The lift is closed at this landing. Its two doorways otherwise look
  // straight through the clipped shaft and into the sky behind the deck.
  const doors = new Mesh(new BoxGeometry(3.54,3.85,1), new MeshStandardMaterial({color:0x652d24}));
  scene.add(root, lining.root, display.screens, doors, ambient, key, rim, torch, ...reds);
  const pressed = new Set<string>();
  let deck: CarrierDeck;
  let stack = false;
  let crew: Crew | undefined;
  let yaw = 0, pitch = 0;
  let drag: { id:number; x:number; y:number } | undefined;
  let then = flight.elapsed, previousFrame = performance.now();
  let w = 0, h = 0;

  function distance() {
    if (stack) return Math.max(226, 104 / camera.aspect);
    return Math.max(72, 86 / camera.aspect);
  }
  function size() {
    if (!canvas.clientWidth || !canvas.clientHeight || (w === canvas.clientWidth && h === canvas.clientHeight)) return;
    const old = distance();
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    camera.aspect = w/h;
    camera.updateProjectionMatrix();
    renderer.setSize(w,h,false);
    if (!crew) camera.position.sub(controls.target).multiplyScalar(distance()/old).add(controls.target);
  }

  function show(next: CarrierDeck, view: CarrierView, reset = false) {
    size();
    const previous = deck;
    const walk = view === 'walk';
    const keep = !reset && previous && !walk && !crew && stack === (view === 'stack');
    deck = next;
    stack = view === 'stack';
    section.show(stack);
    section.highlight(deck);
    renderer.clippingPlanes = stack ? [section.side] : [base, top];
    controls.maxDistance = stack ? 290 : 190;
    controls.maxPolarAngle = stack ? Math.PI : 1.44;
    base.constant = -deck.z + slab + .001;
    // Keep the selected deck's overhead slab only in the first-person view.
    top.constant = deck.z + deck.height - (walk ? .001 : slab + .001);
    doors.scale.z = deck.height - slab;
    doors.position.z = deck.z + doors.scale.z/2;
    doors.visible = walk;
    lining.show(deck,walk,obstacles.get(deck)!);
    const bridge = deck.name === 'Bridge';
    const lounge = deck.name === 'R&R lounge';
    const warm = lounge || deck.name === 'Crew quarters' || deck.name === 'Chow hall';
    display.screens.visible = bridge && !stack;
    reds.forEach(light => light.visible = bridge && walk);
    ambient.color.setHex(walk && warm ? 0xffe5d0 : 0xe6eeff);
    ambient.intensity = walk ? bridge || lounge ? .79 : 1.32 : 2.1;
    key.color.setHex(walk && warm ? 0xffd39e : 0xffefdb);
    key.intensity = walk ? bridge || lounge ? .65 : 1.38 : 2.7;
    rim.intensity = walk ? .84 : 1.7;
    torch.visible = walk;
    torch.intensity = bridge ? 4 : lounge ? 6 : 10;
    controls.enabled = !walk;
    camera.fov = walk ? 75 : 37;
    camera.updateProjectionMatrix();
    pressed.clear();
    drag = undefined;
    then = flight.elapsed;
    if (walk) {
      ({ crew, yaw, pitch } = enter(deck));
      crew.grounded = field(crew.position,crew.velocity).z <= -.5;
    } else {
      crew = undefined;
      if (stack) {
        if (!keep) {
          controls.target.set(section.x,0,114);
          camera.position.set(-1,.4,.15).setLength(distance()).add(controls.target);
        }
      } else if (keep) {
        const shift = deck.z - previous.z;
        controls.target.z += shift;
        camera.position.z += shift;
      } else {
        controls.target.set(0,0,deck.z + 1);
        camera.position.set(.19,-.54,1).setLength(distance()).add(controls.target);
      }
      controls.update();
    }
    canvas.focus({preventScroll:true});
  }

  function turn(dx: number, dy: number) {
    yaw += dx;
    pitch = Math.min(1.45,Math.max(-1.45,pitch+dy));
  }
  const listeners = new AbortController();
  const { signal } = listeners;
  canvas.addEventListener('keydown', e => {
    if (!crew || e.altKey || e.ctrlKey || e.metaKey) return;
    if (['KeyW','KeyA','KeyS','KeyD','KeyC','Space','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.code)) {
      e.preventDefault();
      pressed.add(e.code);
    }
  },{signal});
  window.addEventListener('keyup', e => pressed.delete(e.code),{signal});
  window.addEventListener('blur', () => { pressed.clear(); drag = undefined; },{signal});
  canvas.addEventListener('blur', () => pressed.clear(),{signal});
  let tap: PointerEvent | undefined;
  canvas.addEventListener('pointerdown', e => {
    canvas.focus({preventScroll:true});
    tap = stack && e.isPrimary ? e : undefined;
    if (!crew || drag) return;
    canvas.setPointerCapture(e.pointerId);
    drag = {id:e.pointerId, x:e.clientX, y:e.clientY};
  },{signal});
  canvas.addEventListener('pointermove', e => {
    if (drag?.id !== e.pointerId) return;
    turn((drag.x-e.clientX)*.005,(drag.y-e.clientY)*.005);
    drag.x = e.clientX;
    drag.y = e.clientY;
  },{signal});
  canvas.addEventListener('lostpointercapture', () => { drag = undefined; },{signal});
  canvas.addEventListener('pointerup', e => {
    if (!stack || !tap || e.pointerId !== tap.pointerId ||
      Math.hypot(tap.clientX-e.clientX, tap.clientY-e.clientY) > 4) return;
    const r = canvas.getBoundingClientRect();
    const ray = new Raycaster();
    ray.setFromCamera(new Vector2((e.clientX-r.left)*2/r.width-1, 1-(e.clientY-r.top)*2/r.height),camera);
    const parts: Mesh[] = [];
    root.traverseVisible(part => { if (part instanceof Mesh) parts.push(part); });
    const hit = ray.intersectObjects(parts,false).find(({point}) => section.side.distanceToPoint(point) >= 0);
    if (hit) {
      const i = carrierDecks.findIndex(d => hit.point.z >= d.z - slab - .001);
      pick(i < 0 ? carrierDecks.length : i + 1);
    }
  },{signal});

  const point = new Vector3(), move = new Vector3();
  const start = new Vector3(0,0,1.65);
  function field(p: Vector3, velocity?: Vector3) {
    point.copy(p);
    point.z += deck.z;
    return flight.localGravity(point,velocity);
  }
  const axis = (plus:string,minus:string) => Number(pressed.has(plus))-Number(pressed.has(minus));
  function render() {
    size();
    const now = performance.now();
    if (crew) {
      const dt = Math.min(.1,(now-previousFrame)/1000);
      turn(1.7*dt*axis('ArrowLeft','ArrowRight'),1.3*dt*axis('ArrowUp','ArrowDown'));
      const ahead = axis('KeyW','KeyS'), left = axis('KeyA','KeyD');
      move.set(ahead*Math.cos(yaw)-left*Math.sin(yaw),ahead*Math.sin(yaw)+left*Math.cos(yaw),axis('Space','KeyC'));
      crew.step(flight.elapsed-then,move,field);
      camera.position.copy(crew.position);
      camera.position.z += deck.z;
      point.set(Math.cos(yaw)*Math.cos(pitch), Math.sin(yaw)*Math.cos(pitch), Math.sin(pitch));
      camera.lookAt(point.add(camera.position));
      torch.position.copy(camera.position);
    }
    previousFrame = now;
    then = flight.elapsed;
    if (display.screens.visible) display.update();
    renderer.render(scene,camera);
  }

  return {
    show, render,
    get crew() { return crew; },
    gravity: () => field(crew?.position ?? start, crew?.velocity),
    press(code:string, down:boolean) { if (down) pressed.add(code); else pressed.delete(code); },
    dispose() {
      listeners.abort();
      controls.dispose();
      section.dispose();
      display.dispose();
      lining.dispose();
      doors.geometry.dispose();
      doors.material.dispose();
      root.traverse(part => {
        if (part instanceof Mesh) {
          part.geometry.dispose();
          part.material.dispose();
        }
      });
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}

import {
  DirectionalLight, Group, HemisphereLight, InstancedMesh, Line, MathUtils, Mesh,
  PerspectiveCamera, PointLight, Raycaster, Scene, Texture, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ship, type MarsFlight } from '../marsFlight';
import { KITE } from '../bayDynamics';
import { Crew } from './crew';
import { pods } from './cicPods';
import { approachY, commandOffset, isCommandDeck } from './commandLayout';
import { roomSpawn } from './squareRooms';
import { createDeck } from './deck';
import { createFittings } from './fittings';
import { floorZ, levels } from './cutter';
import { createFlyingKite, placeKiteAtBay } from './kitePose';
import { AIRLOCK } from './kiteSection';
import { createHangar } from './hangar';
import { commandPressureSlice, createStack } from './stack';

export const views = ['stack', 'deck', 'walk', 'hangar', 'kite'] as const;
export type InteriorMode = typeof views[number];

function discard(group: Group) {
  group.removeFromParent();
  group.traverse(o => {
    if (o instanceof InstancedMesh) o.dispose();
    if (o instanceof Mesh || o instanceof Line) {
      o.geometry.dispose();
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        for (const value of Object.values(m)) if (value instanceof Texture) value.dispose();
        m.dispose();
      }
    }
  });
}

function buildFloor(n: number) {
  const fittings = createFittings(n);
  const structure = createDeck(n, fittings.rooms);
  structure.root.add(fittings.root);
  if (isCommandDeck(n)) structure.root.add(commandPressureSlice(n));
  return { ...structure, number: n, rooms: fittings.rooms, obstacles: [...structure.obstacles, ...fittings.obstacles] };
}

/** Body-frame scene in metres. The simulator owns the one clock for the solar and interior views. */
export function createInteriorScene(canvas: HTMLCanvasElement, flight: MarsFlight, pick: (deck:number) => void) {
  const controller = new AbortController();
  const { signal } = controller;
  const renderer = new WebGLRenderer({canvas, alpha:true, antialias:true});
  renderer.setPixelRatio(Math.min(1.75, devicePixelRatio));
  const camera = new PerspectiveCamera(36,1,.035,1400);
  camera.up.set(0,0,1);
  const scene = new Scene();
  const controls = new OrbitControls(camera,canvas);
  controls.enableDamping = false;
  controls.zoomSpeed = 1.1;
  const sky = new HemisphereLight(0xe8f4ff,0x50668a,2.0);
  sky.position.set(0,0,1);
  const keyLight = new DirectionalLight(0xfff4e7,2.5);
  keyLight.position.set(5,-6,8);
  const rim = new DirectionalLight(0xa6c9ff,2);
  rim.position.set(-3,1,6);
  const fill = new DirectionalLight(0xd9efff,1.1);
  fill.position.set(0,-8,1);
  const torch = new PointLight(0xfff3dc,22,12,1.7);
  const well = new PointLight(0xbdedff, 0, 7);
  const watch = new PointLight(0xcadfff, 0, 5);
  const group = new Group();
  scene.add(group,sky,keyLight,rim,fill,torch,well,watch);
  let mode: InteriorMode = 'stack';
  let number = 16;
  let stack: ReturnType<typeof createStack> | undefined;
  let floor: ReturnType<typeof buildFloor> | undefined;
  let bay: ReturnType<typeof createHangar> | undefined;
  let cutter: ReturnType<typeof createFlyingKite> | undefined;
  let hangarCutaway = true;
  let launchOffset = 0;
  let kiteDeck: number | null = null;
  let crew: Crew | undefined;
  let lastTime = flight.elapsed;
  let yaw = 0;
  let pitch = 0;
  let pointer: { id:number; x:number; y:number; distance:number } | undefined;
  let previousW = 0, previousH = 0;
  let framed = 1;
  const pressed = new Set<string>();
  const ray = new Raycaster();
  const move = new Vector3();
  const eye = new Vector3();
  const at = new Vector3();

  function size() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h || (w === previousW && h === previousH)) return;
    previousW = w;
    previousH = h;
    camera.aspect = w/h;
    renderer.setSize(w,h,false);
    const next = Math.min(1,camera.aspect);
    if (framed !== next && controls.enabled) {
      camera.position.sub(controls.target).multiplyScalar(framed/next).add(controls.target);
    }
    framed = next;
    camera.updateProjectionMatrix();
  }

  function look() {
    if (!crew) return;
    camera.position.copy(crew.position);
    at.set(Math.cos(yaw)*Math.cos(pitch), Math.sin(yaw)*Math.cos(pitch), Math.sin(pitch));
    camera.lookAt(at.add(camera.position));
    torch.position.copy(camera.position);
    if (isCommandDeck(number)) {
      const {x, y} = crew.position;
      const weight = MathUtils.smoothstep(x - commandOffset, 3.2, 6.34)
        * (1 - MathUtils.smoothstep(Math.abs(y), 11.5, 12.5));
      sky.intensity = 2 - 1.24 * weight;
      keyLight.intensity = 2.5 - 2.02 * weight;
      rim.intensity = 2 - 1.45 * weight;
      fill.intensity = 1.1 - .94 * weight;
      torch.intensity = 22 - 20.8 * weight;
      well.intensity = (number === 15 ? 12 : 19) * weight;
      watch.intensity = (number === 15 ? 12 : 5.8) * weight;
    }
  }

  function resetView(sector = 0, pod?: typeof pods[number]) {
    size();
    controls.target.set(0,0,0);
    controls.enabled = mode !== 'walk';
    controls.minDistance = mode === 'deck' ? 4 : 10;
    controls.maxDistance = 1200;
    controls.maxPolarAngle = mode === 'deck' ? Math.PI*.485 : Math.PI;
    camera.fov = mode === 'walk' ? (isCommandDeck(number) && !sector ? 86 : 72) : 36;
    camera.updateProjectionMatrix();
    torch.visible = mode === 'walk';
    pressed.clear();
    pointer = undefined;
    crew = undefined;
    well.visible = watch.visible = mode === 'walk' && isCommandDeck(number);
    torch.intensity = 22;
    sky.intensity = 2;
    keyLight.intensity = 2.5;
    rim.intensity = 2;
    fill.intensity = 1.1;
    if (mode === 'hangar') bay?.setCutaway(hangarCutaway);
    if (mode === 'walk') {
      crew = new Crew(floor!.obstacles, sector);
      pitch = -.065;
      if (isCommandDeck(number)) {
        const start = roomSpawn(sector);
        yaw = start.yaw;
        if (sector) {
          crew.position.set(start.x + commandOffset, start.y, 1.65);
        } else if (pod && number === 15) {
          // Start on the crossing facing the open doorway, clear of the rails.
          pitch = .155;
          crew.position.set(pod.front - 1.47 + commandOffset, pod.y, 1.65);
        } else {
          // Just clear of the hatch so the other decks are in view immediately.
          crew.position.set(7 + commandOffset, approachY(number), 1.65);
          pitch = number === 16 ? .18 : number === 14 ? -.39 : -.21;
        }
        const [gunnery, gnc] = pods;
        well.position.set(10.9 + commandOffset, approachY(number), 2.45);
        watch.position.set(commandOffset + 16.8, 0, 2.72);
        if (number === 15) {
          well.position.set((gunnery.front + gunnery.back) / 2 + commandOffset, gunnery.y, 2.6);
          watch.position.set((gnc.front + gnc.back) / 2 + commandOffset, gnc.y, 2.6);
        }
      } else {
        yaw = sector * Math.PI / 4;
        crew.position.set(3.85 * Math.cos(yaw), 3.85 * Math.sin(yaw), 1.65);
      }
      lastTime = flight.elapsed;
      look();
      canvas.focus({preventScroll:true});
      return;
    }
    // Keep the narrow models tall on portrait screens.
    let distance: number;
    switch (mode) {
      case 'stack':
        camera.position.set(.92,-1,.34);
        distance = Math.max(214, 113/framed);
        break;
      case 'kite':
        camera.position.set(.12,-1,.085);
        distance = Math.max(119,44/framed);
        break;
      case 'hangar':
        launchOffset = 0;
        camera.position.set(1,-.62,.29);
        controls.target.set(0,-7,-3);
        distance = Math.max(202,51+201 / camera.aspect);
        break;
      case 'deck':
        camera.position.set(.28,-.48,1);
        distance = 84/framed;
        break;
    }
    camera.position.setLength(distance).add(controls.target);
    controls.update();
  }

  function show(next: InteriorMode, n: number, cutaway: boolean, sector = 0, pod?: typeof pods[number]) {
    const keepCamera = mode === next && next !== 'walk' && group.children.length > 0;
    mode = next;
    number = n;
    group.clear();
    if (mode === 'stack') {
      stack ??= createStack(ship.decks);
      stack.select(n);
      group.add(stack.root);
    } else if (mode === 'deck' || mode === 'walk') {
      if (floor?.number !== n) {
        if (floor) discard(floor.root);
        floor = buildFloor(n);
      }
      floor.ceiling.visible = mode === 'walk';
      group.add(floor.root);
    } else {
      cutter ??= createFlyingKite();
      cutter.setCutaway(mode === 'kite' && cutaway);
      cutter.root.position.set(0,0,0);
      cutter.root.quaternion.identity();
      if (mode === 'hangar') {
        bay ??= createHangar();
        hangarCutaway = cutaway;
        bay.setCutaway(cutaway);
        group.add(bay.root);
      }
      group.add(cutter.root);
    }
    if (!keepCamera) resetView(sector, pod);
    return floor?.rooms ?? [];
  }

  function setKey(code: string, down: boolean) {
    if (down) pressed.add(code);
    else pressed.delete(code);
  }
  canvas.addEventListener('keydown', e => {
    if (!crew || e.ctrlKey || e.metaKey || e.altKey) return;
    if (['KeyW','KeyA','KeyS','KeyD','Space','KeyC','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.code)) {
      setKey(e.code,true);
      e.preventDefault();
    }
  },{signal});
  window.addEventListener('keyup', e => setKey(e.code,false),{signal});
  canvas.addEventListener('blur', () => pressed.clear(),{signal});
  window.addEventListener('blur', () => pressed.clear(),{signal});
  canvas.addEventListener('pointerdown', e => {
    if (pointer) return;
    canvas.focus({preventScroll:true});
    if (crew) canvas.setPointerCapture(e.pointerId);
    pointer = {id:e.pointerId,x:e.clientX,y:e.clientY,distance:0};
  },{signal});
  canvas.addEventListener('pointermove', e => {
    if (!pointer || e.pointerId !== pointer.id) return;
    const x=e.clientX-pointer.x, y=e.clientY-pointer.y;
    pointer.x=e.clientX;
    pointer.y=e.clientY;
    pointer.distance += Math.abs(x)+Math.abs(y);
    if (crew) turn(-x*.005,-y*.005);
  },{signal});
  canvas.addEventListener('pointercancel', () => {pointer=undefined;},{signal});
  canvas.addEventListener('pointerup', e => {
    if (!pointer || e.pointerId !== pointer.id) return;
    const tap = pointer.distance < 6;
    pointer = undefined;
    if (mode !== 'stack' || !tap || !stack) return;
    const rect = canvas.getBoundingClientRect();
    ray.setFromCamera(new Vector2(2*(e.clientX-rect.left)/rect.width-1, 1-2*(e.clientY-rect.top)/rect.height),camera);
    const floor = stack.pick(ray);
    if (floor !== null) pick(floor);
  },{signal});

  function turn(x:number,y:number) {
    yaw += x;
    pitch = Math.max(-1.45,Math.min(1.45,pitch+y));
  }
  const axis = (plus:string,minus:string) => Number(pressed.has(plus))-Number(pressed.has(minus));
  let lastFrame = performance.now();
  function render() {
    size();
    const now = performance.now();
    const realDt = Math.min(.1,(now-lastFrame)/1000);
    lastFrame = now;
    if (mode === 'hangar' || mode === 'kite') cutter?.updateJets(flight);
    if (mode === 'hangar' && bay && cutter) {
      const {doors,release,y,launched} = flight.bay;
      bay.setState(doors,release,y,launched);
      placeKiteAtBay(cutter.root, flight);
      // Keep the bow and the sill in the cutaway through clearance. Ease
      // back to the bay as Kite coasts away, preserving manual pan and zoom.
      const depth = ship.hangar.depthM;
      const travel = cutter.root.position.length();
      const offset = .375 * Math.min(travel, depth) * (1 - MathUtils.smoothstep(travel, depth, 2 * depth));
      if (offset !== launchOffset) {
        // Allow room for both hulls across a portrait viewport at clearance.
        const zoom = (depth + .32 * offset) / (depth + .32 * launchOffset);
        camera.position.sub(controls.target).multiplyScalar(zoom);
        controls.target.y += launchOffset - offset;
        camera.position.add(controls.target);
        launchOffset = offset;
      }
    }
    if (crew) {
      turn(axis('ArrowLeft','ArrowRight')*realDt*1.7,axis('ArrowUp','ArrowDown')*realDt*1.3);
      const ahead = axis('KeyW','KeyS'), left = axis('KeyA','KeyD');
      move.set(ahead*Math.cos(yaw)-left*Math.sin(yaw),ahead*Math.sin(yaw)+left*Math.cos(yaw),axis('Space','KeyC'));
      crew.step(flight.elapsed - lastTime, move, field);
      look();
    } else controls.update();
    lastTime = flight.elapsed;
    renderer.render(scene,camera);
  }

  function field(p: Vector3, velocity: Vector3) {
    eye.copy(p);
    const onKite = mode === 'kite' || (mode === 'hangar' && !flight.bay.launched);
    if (mode === 'hangar' || mode === 'kite') {
      eye.z += KITE.centreZ;
      if (mode === 'kite' && kiteDeck !== null) eye.z += floorZ(levels.length - 1 - kiteDeck);
    } else eye.z += ship.decks[number-1].floor_m + .16;
    return flight.localGravity(eye,velocity,onKite);
  }

  return {
    show, render, resetView, setKey,
    catwalkView() {
      bay?.setCutaway(false);
      sky.intensity = .72;
      keyLight.intensity = .6;
      rim.intensity = .82;
      fill.intensity = .39;
      camera.position.set(AIRLOCK.x, AIRLOCK.y+10.7, AIRLOCK.floor+1.65);
      controls.target.set(AIRLOCK.x, AIRLOCK.y, AIRLOCK.floor+3.86);
      controls.minDistance = 2;
      camera.fov = 52;
      camera.updateProjectionMatrix();
      controls.update();
    },
    selectKite(index: number | null) {
      kiteDeck = index;
      cutter?.select(index);
    },
    get crew() { return crew; },
    gravity: () => field(crew?.position ?? new Vector3(0,0,1.65),crew?.velocity ?? new Vector3()),
    dispose() {
      controller.abort();
      controls.dispose();
      for (const body of [stack,floor,bay,cutter]) if (body) discard(body.root);
      renderer.dispose();
      renderer.forceContextLoss();
    }
  };
}

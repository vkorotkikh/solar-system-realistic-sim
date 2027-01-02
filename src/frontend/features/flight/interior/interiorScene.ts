import {
  DirectionalLight, Group, HemisphereLight, InstancedMesh, Line, MathUtils, Mesh,
  OrthographicCamera, PerspectiveCamera, PointLight, Raycaster, Scene, Texture, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { InteriorResize } from '../../../app/graphicsResolution';
import { ship, type MarsFlight } from '../marsFlight';
import { KITE } from '../bayDynamics';
import { Crew } from './crew';
import { crossingHalfWidth } from './cicWalks';
import { lowerRoom, pods, roomFront, roomRear, vestibuleFront } from './commandRooms';
import {
  approachY, commandOffset, commandEntryX, hallStart, hallEnd, hallHalfWidth, isCommandDeck, medicalEntry,
} from './commandLayout';
import { createDeck } from './deck';
import { createFittings } from './fittings';
import { deckHalf, flatHalf } from './pressure';
import { cabinOptics } from './kiteOptics';
import { sampleCrewWash, washSeconds, type CyclePose } from './kiteCycle';
import { createAirlockRig } from './kiteOperations';
import { KiteWalk } from './kiteWalk';
import { kiteAspect } from './kiteAspect';
import { createKiteMarkup } from './kiteMarkup';
import { createKiteWalkSection, createKiteDetail, floorZ, levels, pitch as kitePitch } from './cutter';
import { createFlyingKite, placeKiteAtBay } from './kitePose';
import { AIRLOCK, CARGO_LOCK, halfWidth } from './kiteSection';
import { createHangar } from './hangar';
import { commandPressureSlice, createStack } from './stack';

export const views = ['stack', 'deck', 'walk', 'hangar', 'kite', 'kite-walk'] as const;
// Body axes in metres. Distances fit the feature vertically and horizontally
// so that the same detail stays in frame when a tablet changes orientation.
export const kiteCameras = [
  { name: 'Three-quarter hull', direction: [.85,-1,.34], target: [0,0,0], vertical: 123, horizontal: 48 },
  { name: 'Ventral · railgun', direction: [0,-1,0], target: [0,0,0], vertical: 121, horizontal: 44 },
  { name: 'Dorsal · docking side', direction: [0,1,0], target: [0,0,0], vertical: 121, horizontal: 44 },
  { name: 'Side profile', direction: [1,0,0], target: [0,0,0], vertical: 121, horizontal: 40 },
  { name: 'Bow · sensors', direction: [.52,-1,.47], target: [0,0,20], vertical: 45, horizontal: 42 },
  { name: 'D03 · boarding lock', direction: [.1,1,.06], target: [AIRLOCK.x,AIRLOCK.y,AIRLOCK.floor+1.45], vertical: 10, horizontal: 12 },
  { name: 'D10 · service lock', direction: [1,-.24,.03], target: [CARGO_LOCK.x,0,CARGO_LOCK.z], vertical: 9, horizontal: 10 },
  { name: 'Drive · bell and truss', direction: [.68,-1,-.88], target: [0,0,-26], vertical: 35, horizontal: 34 },
] as const;

export const kiteSections = ['Front elevation', 'Perspective', 'Deck detail', 'Room view', 'Port close-up', 'Starboard close-up', 'Pilot ladder', 'Restraint close-up', 'Stairwell', 'Inside airlock'] as const;

export function isolatesKiteDeck(section: string) {
  return section !== 'Front elevation' && section !== 'Perspective';
}

export type InteriorMode = typeof views[number];
export type Hatch = typeof pods[number] | 'left' | 'right';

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

const orbitFov = 36;
const halfField = Math.tan(MathUtils.degToRad(orbitFov / 2));
// Leave room for the armour belt and the nearer corners of the tilted plan.
const planDistance = Math.hypot(deckHalf, flatHalf) / (.82 * halfField);

/** Body-frame scene in metres. The simulator owns the one clock for the solar and interior views. */
export function createInteriorScene(
  canvas: HTMLCanvasElement, flight: MarsFlight, pick: (deck: number) => void, resizeInterior: InteriorResize,
) {
  const controller = new AbortController();
  const { signal } = controller;
  const renderer = new WebGLRenderer({canvas, alpha:true, antialias:true});
  const resize = resizeInterior(renderer);
  const camera = new PerspectiveCamera(orbitFov,1,.035,1400);
  camera.up.set(0,0,1);
  const elevation = new OrthographicCamera(-1,1,1,-1,.01,1400);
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
  const receiving = new PointLight(0xbdedff, 7.5, 4.5);
  // Track the rider with one set of local lights. The other nine floors
  // do not need their own lamps in the forward lighting pass.
  const cabinLights = new Group();
  const task = new PointLight(0xa8ddff, 3.8, 3.8);
  task.position.set(.1, -.98, 2.7);
  cabinLights.add(task);
  for (const side of [-1, 1]) {
    const strip = new PointLight(0x9fdcff, 10, 5.6);
    strip.position.set(side * 2.8, -.07, 2.65);
    cabinLights.add(strip);
  }
  const group = new Group();
  scene.add(group,cabinLights,sky,keyLight,rim,fill,torch,well,watch,receiving);
  let mode: InteriorMode = 'stack';
  let number = 16;
  let stack: ReturnType<typeof createStack> | undefined;
  let floor: ReturnType<typeof buildFloor> | undefined;
  let bay: ReturnType<typeof createHangar> | undefined;
  let cutter: ReturnType<typeof createFlyingKite> | undefined;
  let hangarCutaway = true;
  let launchOffset = 0;
  let kiteDeck: number | null = null;
  let hullCamera: number | null = null;
  let kiteSection: typeof kiteSections[number] = 'Front elevation';
  let detail: Group | undefined;
  let airlockRig: ReturnType<typeof createAirlockRig> | undefined;
  let crewLock: ReturnType<typeof createAirlockRig> | undefined;
  let orthographic = false;
  let crew: Crew | undefined;
  let cabins: ReturnType<typeof createKiteWalkSection> | undefined;
  let rider: KiteWalk | undefined;
  let optics: ReturnType<typeof cabinOptics> | undefined;
  let lastTime = flight.elapsed;
  let yaw = 0;
  let pitch = 0;
  let pointer: { id:number; x:number; y:number; distance:number } | undefined;
  let distanceForAspect = (_aspect: number) => 1;
  const markup = canvas.parentElement && createKiteMarkup(canvas.parentElement, canvas);
  const stamp = canvas.parentElement?.querySelector<HTMLElement>('.aboard-stamp');
  const hint = canvas.parentElement?.querySelector<HTMLElement>('#aboard-hint');
  const pressed = new Set<string>();
  const ray = new Raycaster();
  const move = new Vector3();
  const eye = new Vector3();
  const at = new Vector3();

  function size(reset = false) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h || (!resize(w, h) && !reset)) return;

    // The model already has a margin. Add just the space the title and
    // instructions need beyond it, keeping the deck picker in projection.
    const before = camera.aspect / camera.zoom;
    const orbit = camera.fov === orbitFov;
    const top = orbit && stamp ? Math.max(0, stamp.offsetTop + stamp.offsetHeight - .06 * h) : 0;
    const bottom = orbit && hint?.offsetHeight ? Math.max(0, h - hint.offsetTop - .06 * h) : 0;
    camera.zoom = Math.max(.5, 1 - (top + bottom) / h);
    camera.setViewOffset(w, h, 0, (bottom - top) / 2, w, h);
    if (!reset && controls.enabled) {
      // Keep the user's orbit, pan and relative zoom through an orientation change.
      const scale = distanceForAspect(camera.aspect / camera.zoom) / distanceForAspect(before);
      camera.position.sub(controls.target).multiplyScalar(scale).add(controls.target);
    }
  }

  function frameOrbit(distance: (aspect: number) => number) {
    distanceForAspect = distance;
    camera.position.setLength(distance(camera.aspect / camera.zoom)).add(controls.target);
    controls.update();
  }

  // The open door leaves set the minimum vertical clearance. As the view
  // tracks the bow the far gallery moves across the frame and recedes.
  function hangarDistance(aspect: number, offset = launchOffset) {
    return Math.max(196, (182 + 2.75 * offset) / aspect + .5 * offset);
  }

  function look() {
    if (!crew) return;
    camera.position.copy(crew.position);
    at.set(Math.cos(yaw)*Math.cos(pitch), Math.sin(yaw)*Math.cos(pitch), Math.sin(pitch));
    camera.lookAt(at.add(camera.position));
    torch.position.copy(camera.position);
    if (isCommandDeck(number)) {
      const {x, y} = crew.position;
      // Fade the landing lights equally at both ends of the protected hall.
      const localX = x - commandOffset;
      const weight = MathUtils.smoothstep(Math.min(localX - hallStart, hallEnd - localX), -1.4, .6)
        * (1 - MathUtils.smoothstep(Math.abs(y), hallHalfWidth - .15, hallHalfWidth + .85));
      sky.intensity = 2 - 1.24 * weight;
      keyLight.intensity = 2.5 - 2.02 * weight;
      rim.intensity = 2 - 1.45 * weight;
      fill.intensity = 1.1 - .94 * weight;
      torch.intensity = 7 - 5.8 * weight;
      well.intensity = (number === 15 ? 17 : number === 16 ? 5 : 19) * weight;
      watch.intensity = (number === 15 ? 17 : 5.8) * weight;
    }
  }

  function resetView(sector = 0, hatch?: Hatch) {
    orthographic = false;
    controls.target.set(0,0,0);
    controls.enabled = mode !== 'walk' && !rider;
    controls.minDistance = mode === 'deck' ? 4 : 10;
    controls.maxDistance = 1200;
    controls.maxPolarAngle = mode === 'deck' ? Math.PI*.485 : Math.PI;
    camera.fov = rider ? 85 : mode === 'walk' ? (isCommandDeck(number) ? 86 : 72) : orbitFov;
    size(true);
    cabinLights.visible = !!rider;
    torch.visible = mode === 'walk';
    pressed.clear();
    pointer = undefined;
    crew = undefined;
    well.visible = watch.visible = mode === 'walk' && isCommandDeck(number);
    // Light the same hatch frames in the view through the grating and on D17.
    receiving.visible = mode === 'walk' && (number === 16 || number === 17);
    receiving.position.set(lowerRoom.front - 1.25, 0, 2.35 + (number - 17) * 3.5);
    torch.intensity = 22;
    sky.intensity = 2;
    keyLight.intensity = 2.5;
    rim.intensity = 2;
    fill.intensity = 1.1;
    if (rider) {
      yaw = Math.PI / 2;
      pitch = rider.deck === 0 ? -.43 : rider.deck === 1 ? .12 : -.1;
      sky.intensity = .58;
      keyLight.intensity = .45;
      rim.intensity = 1.05;
      fill.intensity = .27;
      torch.visible = true;
      torch.intensity = 1.25;
      canvas.focus({preventScroll:true});
      lastFrame = performance.now();
      return;
    }
    if (mode === 'hangar') bay?.setCutaway(hangarCutaway);
    if (mode === 'walk') {
      crew = new Crew(floor!.obstacles, sector);
      pitch = -.065;
      if (isCommandDeck(number)) {
        yaw = 0;
        if (number === 15 && typeof hatch === 'object') {
          // Each hatch faces a different crossing.
          pitch = .04;
          crew.position.set(hatch.front - crossingHalfWidth + commandOffset, hatch.y, 1.65);
        } else {
          crew.position.set(commandEntryX(number), approachY(number), 1.65);
          pitch = -.08;
        }
        watch.distance = number === 15 ? 7 : 5;
        if (number === 15) {
          const [gunnery, gnc] = pods;
          well.position.set((gunnery.front + gunnery.back) / 2 + commandOffset, gunnery.y, 2.6);
          watch.position.set((gnc.front + gnc.back) / 2 + commandOffset, gnc.y, 2.6);
        } else {
          // Keep the fill below the vestibule grilles and the four flush lights.
          well.position.set((vestibuleFront + roomFront) / 2 + commandOffset, approachY(number), number === 16 ? 1.72 : 2.45);
          watch.position.set((roomFront + roomRear) / 2 + commandOffset, 0, number === 16 ? 2.05 : 2.72);
        }
      } else if (number === 17) {
        // Looking from lift B, positive ship Y is to the left.
        const entry = typeof hatch === 'string'
          ? { x: lowerRoom.front - 2.35, y: hatch === 'left' ? lowerRoom.doorY : -lowerRoom.doorY, yaw: 0 }
          : medicalEntry(sector);
        yaw = entry.yaw;
        crew.position.set(entry.x, entry.y, 1.65);
      } else {
        yaw = sector * Math.PI / 4;
        crew.position.set(2 * Math.cos(yaw), 2 * Math.sin(yaw), 1.65);
      }
      lastTime = flight.elapsed;
      look();
      canvas.focus({preventScroll:true});
      return;
    }
    switch (mode) {
      case 'stack':
        // Include the selected band around the 70 m tower.
        camera.position.set(.47,-1.28,.34);
        frameOrbit(aspect => Math.max(214, 150 / aspect));
        break;
      case 'kite':
        controls.minDistance = 2;
        if (hullCamera !== null) {
          const pose = kiteCameras[hullCamera];
          orthographic = pose.direction[2] === 0;
          controls.target.fromArray(pose.target);
          camera.position.fromArray(pose.direction);
          frameOrbit(aspect => Math.max(pose.vertical, pose.horizontal / aspect));
        } else if (detail && kiteDeck !== null) {
          sky.intensity = .76;
          keyLight.intensity = .75;
          rim.intensity = 1.25;
          fill.intensity = .58;
          const z = floorZ(levels.length - 1 - kiteDeck);
          if (kiteSection !== 'Deck detail') {
            // Place the eye inside the cabin. Backing a narrow camera through
            // the bulkhead hides the console behind the wall panels.
            const side = kiteSection === 'Port close-up' ? -1 : kiteSection === 'Starboard close-up' ? 1 : 0;
            controls.minDistance = .33;
            let fov = 68;
            if (kiteDeck === 1) {
              if (kiteSection === 'Restraint close-up') {
                controls.target.set(2.065, -1.16, z + 1.015);
                camera.position.set(3.04, -.67, z + 1.56);
                fov = 65;
              } else if (kiteSection === 'Stairwell') {
                controls.target.set(-.42, -2.96, z - .93);
                camera.position.set(1.06, -2.85, z + 1.90);
                fov = 66;
              } else if (kiteSection === 'Pilot ladder') {
                controls.target.set(0, 0, z + 1.45);
                camera.position.set(0, -3.08, z + 1.49);
                fov = MathUtils.clamp(MathUtils.radToDeg(2 * Math.atan(1.19 / camera.aspect)), 82, 102);
              } else if (side) {
                fov = 74;
                controls.target.set(side * 2.55, .69, z + 1.14);
                camera.position.set(side * .86, -1.98, z + 1.54);
              } else {
                controls.target.set(.22, -.1, z + 1.34);
                camera.position.set(-1.02, 3.71, z + 1.95);
                fov = 75;
              }
            } else if (kiteDeck === 2) {
              if (kiteSection === 'Inside airlock') {
                controls.target.set(0, AIRLOCK.outerY, z + 1.24);
                camera.position.set(0, AIRLOCK.innerY + .34, z + 1.51);
                fov = Math.max(71, MathUtils.radToDeg(2 * Math.atan(.63 / camera.aspect)));
              } else if (side) {
                controls.target.set(side * 2, -.13, z + 1.29);
                camera.position.set(-side * 1.02, -.45, z + 1.54);
                fov = Math.max(62, MathUtils.radToDeg(2 * Math.atan(.48 / camera.aspect)));
              } else {
                controls.target.set(0, .75, z + 1.35);
                camera.position.set(0, -1.79, z + 1.60);
                fov = MathUtils.clamp(MathUtils.radToDeg(2 * Math.atan(1.44 / camera.aspect)), 78, 111);
              }
            } else if (kiteDeck === 0) {
              controls.target.set(0, 2.89, z + .90);
              camera.position.set(side * 1.43, side ? 1.55 : .04, z + (side ? 1.31 : 1.67));
              fov = Math.max(side ? 66 : 54, MathUtils.radToDeg(2 * Math.atan((side ? .405 : .29) / camera.aspect)));
            } else {
              const x = side * (kiteDeck === 4 ? 2.87 : 3.32);
              const span = side ? (kiteDeck === 4 ? 2.5 : 2.04) : 5.35;
              controls.target.set(x, .76, z + 1.32);
              camera.position.set(-.12 * side, -1, side ? .135 : .15);
              frameOrbit(aspect => Math.max(side ? 1.62 : 2.1, span / aspect) / halfField);
              break;
            }
            camera.fov = fov;
            size(true);
            const distance = camera.position.distanceTo(controls.target);
            distanceForAspect = () => distance;
            controls.update();
            break;
          }
          if (kiteDeck === 2) {
            controls.target.set(0, .88, z + 1.28);
            camera.position.set(.26, -1, 3.3);
            frameOrbit(aspect => Math.max(5.78, 5.2 / aspect) / halfField);
            break;
          }
          const width = kiteDeck < 2 ? 6.4 : kiteDeck === 9 ? 7.4 : 6.46;
          const height = kiteDeck < 2 ? 6.4 : 4.10;
          controls.target.set(kiteDeck === 9 ? .55 : 0, kiteDeck < 2 ? 0 : -.62,
            z + (kiteDeck < 2 ? 1.22 - (kiteDeck === 0 ? kitePitch : 0) : 1.28));
          camera.position.set(kiteDeck < 2 ? .32 : .19,-1,kiteDeck < 2 ? .82 : 1.38);
          frameOrbit(aspect => Math.max(height, width / aspect) / halfField);
        } else {
          orthographic = kiteSection === 'Front elevation';
          if (orthographic) camera.position.set(0,-1,0);
          else camera.position.set(.12,-1,.085);
          if (kiteDeck === null) frameOrbit(aspect => Math.max(118, 44 / aspect));
          else focusKite(kiteDeck);
        }
        break;
      case 'hangar':
        launchOffset = 0;
        camera.position.set(1,-.62,.29);
        controls.target.set(0,-7,-3);
        frameOrbit(hangarDistance);
        break;
      case 'deck':
        camera.position.set(.13,-.4,1);
        controls.target.set(0,-1,0);
        frameOrbit(aspect => planDistance / Math.min(1, aspect));
        break;
    }
  }

  function focusKite(index: number) {
    const floor = floorZ(levels.length - 1 - index);
    // Put the selected room at eye level with its neighbours visible for context.
    const width = Math.max(halfWidth(floor), halfWidth(floor + kitePitch)) + 1.1;
    controls.target.set(0,0,floor + kitePitch / 2);
    frameOrbit(aspect => Math.max(1.36 * kitePitch, width / aspect) / halfField);
  }

  function show(next: InteriorMode, n: number, cutaway: boolean, sector = 0, hatch?: Hatch) {
    const keepCamera = mode === next && next !== 'walk' && group.children.length > 0;
    mode = next;
    number = n;
    group.clear();
    if (mode !== 'kite-walk') rider = undefined;
    if (mode === 'kite-walk') {
      if (!cabins) {
        cabins = createKiteWalkSection(true);
        crewLock = createAirlockRig(AIRLOCK.floor, true);
        cabins.root.add(crewLock.root);
      }
      if (!rider) {
        rider = new KiteWalk(sector);
        crewLock!.apply(sampleCrewWash(0), washSeconds);
      }
      group.add(cabins.root);
    } else if (mode === 'stack') {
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
      group.add(mode === 'kite' && detail ? detail : cutter.root);
    }
    if (!keepCamera) resetView(sector, hatch);
    return floor?.rooms ?? [];
  }

  function setKey(code: string, down: boolean) {
    if (down) pressed.add(code);
    else pressed.delete(code);
  }
  canvas.addEventListener('keydown', e => {
    if ((!crew && !rider) || e.ctrlKey || e.metaKey || e.altKey) return;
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
    if (crew || rider) canvas.setPointerCapture(e.pointerId);
    pointer = {id:e.pointerId,x:e.clientX,y:e.clientY,distance:0};
  },{signal});
  canvas.addEventListener('pointermove', e => {
    if (!pointer || e.pointerId !== pointer.id) return;
    const x=e.clientX-pointer.x, y=e.clientY-pointer.y;
    pointer.x=e.clientX;
    pointer.y=e.clientY;
    pointer.distance += Math.abs(x)+Math.abs(y);
    if (crew || rider) turn(-x*.005,-y*.005);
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
  function render(paused = false, drawing?: string) {
    size();
    if (drawing) {
      markup?.update(true, drawing, drawing);
      lastFrame = performance.now();
      return;
    }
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
        const aspect = camera.aspect / camera.zoom;
        const zoom = hangarDistance(aspect, offset) / hangarDistance(aspect);
        camera.position.sub(controls.target).multiplyScalar(zoom);
        controls.target.y += launchOffset - offset;
        camera.position.add(controls.target);
        launchOffset = offset;
      }
    }
    if (crew || rider) turn(axis('ArrowLeft','ArrowRight')*realDt*1.7,axis('ArrowUp','ArrowDown')*realDt*1.3);
    if (rider && cabins) {
      const traveling = rider.moving;
      if (!paused) rider.update(realDt, axis('KeyW','KeyS'), axis('KeyD','KeyA'), Math.PI / 2 - yaw);
      if (crewLock) {
        crewLock.root.visible = Math.abs(rider.z - AIRLOCK.floor) <= kitePitch;
        if (rider.decon) crewLock.apply(rider.decon, washSeconds);
      }
      if (traveling && !rider.moving) {
        yaw = Math.PI / 2;
        pitch = rider.deck === 0 ? -.43 : .12;
      }
      cabinLights.position.z = rider.z;
      task.color.setHex(rider.deck === 1 || rider.deck === 7 ? 0xff7556
        : rider.deck === 5 || rider.deck === 6 ? 0xffc492 : 0xb1eaff);
      camera.position.set(rider.x, rider.y, rider.z + 1.60);
      // Face along the flight as we step into the bay, and look back
      // across the aisle at each landing. Free look stays active throughout.
      const stairs = rider.moving === 'stairs';
      const blend = stairs ? MathUtils.smoothstep(-rider.y, 1.8, 2.96) : 0;
      const ascending = rider.target !== null && rider.target < rider.deck;
      const heading = yaw + blend * (ascending ? -Math.PI / 2 : Math.PI / 2);
      const progress = stairs ? rider.stairProgress ?? 0 :
        rider.moving ? MathUtils.clamp((rider.z - floorZ(8)) / kitePitch, 0, 1) : 0;
      const slope = stairs && !ascending ? -1.15 * blend
        : Math.sin(progress * Math.PI) * (ascending ? .68 : -.85);
      const tilt = MathUtils.clamp(pitch + slope, -1.45, 1.45);
      camera.lookAt(at.set(Math.cos(heading)*Math.cos(tilt), Math.sin(heading)*Math.cos(tilt), Math.sin(tilt)).add(camera.position));
      torch.position.copy(camera.position);
    } else if (crew) {
      const ahead = axis('KeyW','KeyS'), left = axis('KeyA','KeyD');
      move.set(ahead*Math.cos(yaw)-left*Math.sin(yaw),ahead*Math.sin(yaw)+left*Math.cos(yaw),axis('Space','KeyC'));
      crew.step(flight.elapsed - lastTime, move, field);
      look();
    } else controls.update();
    lastTime = flight.elapsed;
    // With 24-bit depth this resolves roughly 0.5 mm at the orbit target.
    // A fixed walk near plane makes the grating and floor markings flicker.
    const near = crew || rider ? .035 : Math.max(.035, camera.position.distanceToSquared(controls.target) / 8192);
    if (near !== camera.near) {
      camera.near = near;
      camera.updateProjectionMatrix();
    }
    if (orthographic) {
      // Match the orbit camera’s scale at its target, with parallel rays through
      // the whole ship. Keep the near side in frame even at maximum zoom.
      const height = camera.position.distanceTo(controls.target) * halfField;
      elevation.top = height;
      elevation.bottom = -height;
      elevation.right = height * camera.aspect;
      elevation.left = -elevation.right;
      elevation.zoom = camera.zoom;
      elevation.position.copy(camera.position);
      elevation.quaternion.copy(camera.quaternion);
      elevation.translateZ(KITE.lengthM);
      const v = camera.view;
      if (!v) return; // First frame while the board is still hidden.
      elevation.setViewOffset(v.fullWidth, v.fullHeight, v.offsetX, v.offsetY, v.width, v.height);
    }
    if (markup && mode === 'kite') {
      const { x, y, z } = at.subVectors(camera.position, controls.target);
      const view = [x,y,z,controls.target.x,controls.target.y,controls.target.z,camera.zoom]
        .map(v => Math.round(v * 1e4)).join(',');
      markup.update(true, kiteAspect(x,y,z), [hullCamera, kiteDeck, kiteSection, view].join('/'));
    } else markup?.update(false, '', '');
    if (rider || (mode === 'kite' && detail)) {
      (optics ??= cabinOptics(renderer)).draw(scene, camera);
    } else renderer.render(scene, orthographic ? elevation : camera);
  }

  function field(p: Vector3, velocity: Vector3) {
    eye.copy(p);
    const onKite = mode === 'kite' || mode === 'kite-walk' || (mode === 'hangar' && !flight.bay.launched);
    const independent = flight.vehicle.id === 'kite';
    if (mode === 'hangar' || onKite) {
      eye.z += independent ? KITE.lengthM / 2 : KITE.centreZ;
      if (mode === 'kite' && kiteDeck !== null) eye.z += floorZ(levels.length - 1 - kiteDeck);
    } else eye.z += ship.decks[number-1].floor_m + .16;
    return flight.localGravity(eye,velocity,onKite && !independent);
  }

  return {
    show, render, resetView, setKey,
    catwalkView() {
      bay?.setCutaway(false);
      sky.intensity = .72;
      keyLight.intensity = .6;
      rim.intensity = .82;
      fill.intensity = .39;
      // Stay on the boarding bridge at eye height even when the tablet turns.
      distanceForAspect = () => 1;
      camera.position.set(AIRLOCK.x, AIRLOCK.y+10.7, AIRLOCK.floor+1.65);
      controls.target.set(AIRLOCK.x, AIRLOCK.y, AIRLOCK.floor+2.35);
      controls.minDistance = 2;
      camera.fov = 52;
      size(true);
      controls.update();
    },
    selectKite(index: number | null, exterior: number | null = null,
               section: typeof kiteSections[number] = 'Front elevation') {
      if (index === kiteDeck && exterior === hullCamera && section === kiteSection) return;
      const isolate = index !== null && isolatesKiteDeck(section);
      const inside = section !== 'Deck detail';
      if (index !== kiteDeck || isolate !== !!detail ||
          (isolate && inside !== (kiteSection !== 'Deck detail'))) {
        if (detail) discard(detail);
        const animated = isolate && index === 2;
        detail = isolate ? createKiteDetail(index, inside, animated) : undefined;
        airlockRig = animated ? createAirlockRig(AIRLOCK.floor, inside) : undefined;
        if (airlockRig) detail!.add(airlockRig.root);
      }
      kiteDeck = index;
      hullCamera = exterior;
      kiteSection = section;
      if (cutter) {
        cutter.select(index);
        group.clear().add(detail ?? cutter.root);
      }
      resetView();
    },
    setAirlock(pose: CyclePose) { airlockRig?.apply(pose); },
    get crew() { return crew; },
    get rider() { return rider; },
    setDefence(progress: number) { cutter?.setDefence(progress); },
    gravity: () => field(rider ? camera.position : crew?.position ?? at.set(0,0,1.65),crew?.velocity ?? move.set(0,0,0)),
    dispose() {
      controller.abort();
      markup?.dispose();
      controls.dispose();
      if (detail) discard(detail);
      for (const body of [stack,floor,bay,cutter,cabins]) if (body) discard(body.root);
      optics?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    }
  };
}

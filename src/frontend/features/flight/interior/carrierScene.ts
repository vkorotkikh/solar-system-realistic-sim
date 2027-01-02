import {
  BoxGeometry, DirectionalLight, HemisphereLight, Mesh, type Group,
  MeshStandardMaterial, PCFShadowMap, PerspectiveCamera, Plane, PointLight,
  Raycaster, Scene, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { MarsFlight } from '../marsFlight';
import { bridgeSeats, commandDeck, carrierInterior, chariotIndex, nearbyLift, slab, suitRack, type CarrierDeck, type WalkStart } from './carrierDeck';
import { deckCut, deckSection, isAftDeck, stackCenter, stackIndex } from '../../../../../backend/shipyard/Martian/assault-carrier/deckTour.mjs';
import { marineHall } from '../../../../../backend/shipyard/Martian/assault-carrier/marineHallLayout.mjs';
import { cabinLayout, disposeCabin } from '../../../../../backend/shipyard/Martian/assault-carrier/embarkedCabin.mjs';
import { dorsalRoom, hasDorsal } from '../../../../../backend/shipyard/Martian/assault-carrier/dorsalLayout.mjs';
import { sideLobby } from '../../../../../backend/shipyard/Martian/assault-carrier/commandPassages.mjs';
import layout from '../../../../../backend/shipyard/Martian/assault-carrier/layout.json' with { type: 'json' };
import { engineeringSeats } from '../../../../../backend/shipyard/Martian/assault-carrier/engineeringStations.mjs';
import { plot } from '../../../../../backend/shipyard/Martian/assault-carrier/engineering.mjs';
import { operatorBindings } from '../../../../../backend/shipyard/Martian/assault-carrier/goliath/operator.mjs';
import { carrierControls } from './carrierControls';
import { CarrierStance } from './carrierStance';
import type { Crew } from './crew';
import { SuitCamera } from './suitCamera';
import { SuitPhysics } from './suitPhysics';
import { wornGoliath } from './wornGoliath';
import { carrierFinishes } from './carrierFinishes';
import { indexCarrierGeometry } from './indexCarrierGeometry';
import { marineOverhead } from './marineOverhead';
import { carrierLining } from './carrierLining';

import { bridgeDisplays, flightDeckDisplays } from './carrierInstruments';
import { manifoldDisplays } from './carrierManifold';
import { engineeringProjectors } from './carrierProjectors';
import { carrierMarkings, cabinLoads } from './carrierMarkings';
import { cinemaScreen } from './carrierCinema';

export type CarrierView = 'stack' | 'deck' | 'walk';

export function carrierScene(
  canvas: HTMLCanvasElement, flight: MarsFlight, pick: (number: number) => void, takeSeat: (index:number) => void,
  paused: () => boolean,
) {
  const { root, cabin, flightScreens, enter, obstacles, racks, ladder } = carrierInterior();
  const finishes = carrierFinishes(root);
  indexCarrierGeometry(root);
  let display: ReturnType<typeof bridgeDisplays> | undefined;
  let instruments: ReturnType<typeof flightDeckDisplays> | undefined;
  let plant: ReturnType<typeof manifoldDisplays> | undefined;
  let projectors: ReturnType<typeof engineeringProjectors> | undefined;
  const markings = carrierMarkings(cabinLoads(flight.vehicle.crew.complement + (flight.vehicle.marines ?? 0)));
  let cinema: ReturnType<typeof cinemaScreen> | undefined;
  const lining = carrierLining();
  const overhead = marineOverhead();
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
  // Static luminaires and fittings need one depth pass per deck change.
  // The pressure shell never casts, so light can enter from the overheads.
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  key.shadow.mapSize.set(2048,2048);
  Object.assign(key.shadow.camera,{left:-26,right:26,bottom:-26,top:26,near:1,far:72});
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.normalBias = .022;
  key.shadow.bias = -.00018;
  key.shadow.radius = 2.5;
  scene.add(key.target);
  const rim = new DirectionalLight(0xa3ceff,1.7);
  rim.position.set(-5,3,4);
  const torch = new PointLight(0xfff1df,12,10);
  // Four task lights stay in the shader when changing rooms.
  const lamps = Array.from({length:4}, () => new PointLight(0xffffff,0,8));
  // The lift is closed at this landing. Its two doorways otherwise look
  // straight through the clipped shaft and into the sky behind the deck.
  const doors = new Mesh(new BoxGeometry(3.54,3.85,1), new MeshStandardMaterial({color:0x652d24}));
  const { dockHalf, dockHead, dockY, wall } = marineHall;
  const gate = new Mesh(new BoxGeometry(dockHalf*2,wall,dockHead),
    new MeshStandardMaterial({color:0x8f3e2e,metalness:.35,roughness:.58}));
  scene.add(root, cabin, gate, markings.root, lining.root, overhead.root, doors, ambient, key, rim, torch, ...lamps);
  const steady = matchMedia('(prefers-reduced-motion: reduce)');
  let stance: CarrierStance;
  let deck: CarrierDeck;
  let stack = false;
  let crew: Crew | undefined;
  let seatHeading: number | undefined;
  let consoleFov = 0;
  let crewBoots = true;
  // Keep the Marine's propellant cartridge and settings across station
  // resets, deck changes and doffing for the whole boarding session.
  const suit = new SuitPhysics();
  const suitCamera = new SuitCamera();
  let armor: ReturnType<typeof wornGoliath> | undefined;
  let emptyRack: Group | undefined;
  let yaw = 0, pitch = 0;
  let then = flight.elapsed, previousFrame = performance.now();
  let w = 0, h = 0;

  function distance() {
    if (stack) return Math.max(226, 104 / camera.aspect);
    // The cross is narrower than the main rooms but the four tanks
    // visible in the same cut extend beyond the pressure walls.
    if (deck && isAftDeck(deck)) return Math.max(82, 94 / camera.aspect);
    if (deck && chariotIndex(deck) >= 0) return Math.max(91, 100 / camera.aspect);
    if (deck && hasDorsal(deck.z)) return Math.max(95, 100 / camera.aspect);
    return Math.max(72, 86 / camera.aspect);
  }
  // Keep the full console in view on narrow displays. Limit wide-angle
  // distortion in portrait, where the operator can still look sideways.
  function frameConsole() {
    const width = Math.tan(consoleFov * Math.PI / 360);
    camera.fov = Math.min(110, Math.max(65, Math.atan(width / camera.aspect) * 360 / Math.PI));
  }
  function size() {
    if (!canvas.clientWidth || !canvas.clientHeight || (w === canvas.clientWidth && h === canvas.clientHeight)) return;
    const old = distance();
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    camera.aspect = w/h;
    if (consoleFov) frameConsole();
    camera.updateProjectionMatrix();
    renderer.setSize(w,h,false);
    if (!crew) camera.position.sub(controls.target).multiplyScalar(distance()/old).add(controls.target);
  }

  function rackInReach() {
    return crew && deck.id === 'D13' && !emptyRack ? suitRack(racks, crew, yaw) : undefined;
  }

  function fit(marine:Crew, fromRack = false) {
    if (!armor) {
      armor = wornGoliath(renderer,true);
      ladder.attachHands(armor.root);
      scene.add(armor.root);
    }
    marine.wear(suit,field);
    // Face the lift when stepping out of a rack. At a named stop the
    // wearer keeps its heading, including the straight run into a boat.
    if (fromRack) {
      yaw = marine.position.x < 13 ? Math.PI : 0;
      pitch = -.19;
    }
    armor.face(yaw);
    suitCamera.blocked = false;
  }

  function seatInReach() {
    if (!crew || crew.suit || seatHeading !== undefined) return -1;
    const seats = deck === commandDeck ? bridgeSeats : deck.id === 'D20' ? engineeringSeats : [];
    const { x,y,z } = crew.position;
    let index = -1, best = 1.9;
    for (let i = 0; i < seats.length; i++) {
      const seat = seats[i];
      // The lower CIC and the Watch gallery overlap in plan.
      const level = deck === commandDeck ? bridgeSeats[i].z : 0;
      if (Math.abs(z - crew.eyeHeight - level) > .35) continue;
      const distance = Math.hypot(seat.x-x,seat.y-y);
      if (distance < best) { best = distance; index = i; }
    }
    return index;
  }

  function ladderAction() {
    return crew && cabin.visible && seatHeading === undefined ? ladder.action(crew) : null;
  }

  function suitControl(code:string) {
    if (!crew || ladder.moving) return;
    if (code === operatorBindings.interact) {
      // A failed grab must never doff the suit under the hatch.
      if (ladderAction()) {
        if (!paused() && ladder.begin(crew,yaw,pitch)) {
          input.clear();
          stance.reset();
        }
        return;
      }
      const seat = seatInReach();
      if (seatHeading !== undefined || seat >= 0) return takeSeat(seat);
      if (emptyRack) {
        crew.wear(undefined,field);
        armor!.root.visible = false;
        emptyRack.visible = true;
        emptyRack = undefined;
      } else {
        emptyRack = rackInReach();
        if (!emptyRack) return;
        emptyRack.visible = false;
        suitCamera.visor = false;
        fit(crew,true);
      }
      input.wear(!!crew.suit);
      stance.reset();
      renderer.shadowMap.needsUpdate = true;
    } else if (seatHeading !== undefined || (ladder.upper && code === operatorBindings.view)) return;
    else if (code === operatorBindings.crouch) {
      stance.crouched = !stance.crouched;
    } else if (code === operatorBindings.boots) {
      crew.setBoots(!crew.boots,field);
      if (!crew.suit) crewBoots = crew.boots;
    } else if (crew.suit && code === operatorBindings.view) suitCamera.visor = !suitCamera.visor;
  }

  function show(next: CarrierDeck, view: CarrierView, reset:boolean, station:WalkStart, docked:boolean) {
    size();
    const previous = deck;
    const walk = view === 'walk';
    if (!walk) ladder.reset();
    const boarding = chariotIndex(next) >= 0;
    const keep = !reset && previous && !walk && !crew && stack === (view === 'stack')
      && (stack || (isAftDeck(previous) === isAftDeck(next) && hasDorsal(previous.z) === hasDorsal(next.z)
        && (chariotIndex(previous) >= 0) === boarding));
    deck = next;
    stack = view === 'stack';
    section.show(stack);
    section.highlight(deck,walk);
    renderer.clippingPlanes = stack ? [section.side] : [base, top];
    controls.maxDistance = stack ? 290 : 240;
    controls.maxPolarAngle = stack ? Math.PI : 1.44;
    base.constant = deckCut(deck);
    // Keep the selected deck's overhead slab only in the first-person view.
    top.constant = deck.z + deck.height - (walk ? .001 : slab + .001);
    doors.scale.z = deck.height - slab;
    doors.position.z = deck.z + doors.scale.z/2;
    doors.visible = walk;
    gate.visible = boarding && !docked && !stack;
    gate.position.set(0,dockY + wall/2,deck.z + dockHead/2);
    const changeRoom = previous !== deck || Boolean(crew) !== walk || cabin.visible !== (walk && docked);
    if (changeRoom) {
      // The three berths share one furnished cabin. Its own deck is z=0.
      cabin.visible = walk && docked;
      cabin.position.z = deck.z;
      markings.show(deck,walk,docked);
      lining.show(deck,walk,obstacles.get(deck)!);
      overhead.show(deck,walk);
    }
    const bridge = deck === commandDeck;
    const lounge = deck.name === 'R&R lounge';
    const warm = lounge || deck.name.endsWith('quarters') || deck.name === 'Chow hall';
    const medical = deck.id === 'D07';
    if (bridge && !stack && !display) {
      display = bridgeDisplays(flight);
      scene.add(display.screens);
    }
    if (display) display.screens.visible = bridge && !stack;
    if (bridge && !stack && !instruments) {
      instruments = flightDeckDisplays(flightScreens, flight);
      scene.add(instruments.screens);
    }
    if (instruments) instruments.screens.visible = bridge && !stack;
    const engineering = deck.id === 'D20', aft = isAftDeck(deck);
    if (engineering && walk && !plant) {
      plant = manifoldDisplays(flight);
      projectors = engineeringProjectors(flight);
      scene.add(plant.screens,projectors.screens);
    }
    if (plant && projectors) plant.screens.visible = projectors.screens.visible = engineering && walk;
    if (lounge && walk && !cinema) {
      cinema = cinemaScreen();
      scene.add(cinema);
    }
    if (cinema) cinema.visible = lounge && walk;
    lamps.forEach((light,i) => {
      const s = i%2 ? 1 : -1;
      light.visible = walk;
      light.color.setHex(warm ? 0xffbe81 : 0xb8e0ff);
      light.intensity = 21;
      light.distance = 8;
      light.position.set(s*9,i < 2 ? -8 : 8,deck.z+3.28);
      if (aft) {
        // One pool of light per arm, inside the pressure boundary.
        light.position.set(i < 2 ? s*11 : 0,i < 2 ? 0 : s*8.9,deck.z+3.15);
        light.color.setHex(i < 2 ? 0xc8e4ff : 0xffe8c7);
        light.intensity = i < 2 ? 19 : 25;
      } else if (engineering) {
        light.position.set(s*(i<2 ? plot.x : 5.74),i<2 ? plot.y : 5.67,i<2 ? 87.28 : 89);
        light.color.setHex(i<2 ? 0x3dbef6 : 0xff6832);
        light.intensity = i<2 ? 6 : 22;
      } else if (lounge && i < 2) {
        light.position.set(i ? 10 : 7.8,i ? -11 : -5.8,deck.z+3);
        light.color.setHex(i ? 0xff9a66 : 0xffbe81);
      } else if (deck.id === 'D08') {
        light.position.x = s*8.68;
        light.color.setHex(i < 2 ? 0x89c7ff : 0x91ffef);
      } else if (medical) {
        light.position.set(s*(i<2 ? 13.55 : 9.6),i<2 ? -9.58 : 8.5,deck.z+3.04);
        light.color.setHex(i<2 ? 0xf6ffff : 0xc9efff);
        light.intensity = i<2 ? 29 : 25;
      } else if (deck.id === 'D19' && i===2) {
        light.color.setHex(0xd0efff);
        light.intensity = 26;
      } else if (overhead.root.visible) {
        const prep = deck.id === 'D13' && i<2;
        light.position.set(s*9.1,i<2 ? (prep ? -4.28 : -6.05) : 6.05,deck.z+3.22);
        light.color.setHex(warm ? 0xffd6a1 : prep ? 0x98dbff : 0xd0eeff);
        light.intensity = warm ? 29 : 27;
        light.distance = 9.5;
      }
    });
    if (boarding && walk) boardingFixtures(bridge,docked);
    ambient.color.setHex(walk && warm ? 0xffe5d0 : 0xe6eeff);
    ambient.intensity = walk ? bridge || lounge ? .68 : overhead.root.visible ? .88 : 1.06 : 2.1;
    key.color.setHex(walk && warm ? 0xffd39e : 0xffefdb);
    key.castShadow = walk;
    if (walk && changeRoom) renderer.shadowMap.needsUpdate = true;
    key.target.position.set(0,boarding && walk ? -14 : 0,walk ? deck.z : 0);
    key.position.set(3,-4,7).multiplyScalar(4.2).add(key.target.position);
    key.intensity = walk ? bridge || lounge ? 1.1 : engineering ? 1.65 : 2.18 : 2.7;
    rim.intensity = walk ? .64 : 1.7;
    torch.visible = walk;
    torch.intensity = bridge ? 3 : lounge || medical || overhead.root.visible ? 5 : 7;
    controls.enabled = !walk;
    camera.fov = walk ? (bridge ? 65 : 75) : 37;
    camera.updateProjectionMatrix();
    input.reset();
    seatHeading = undefined;
    consoleFov = 0;
    then = flight.elapsed;
    if (armor) armor.root.visible = false;
    if (walk) {
      ({ crew, yaw, pitch } = enter(deck,station,crewBoots,docked));
      if (emptyRack) fit(crew);
      else crew.wear(undefined,field);
      stance = new CarrierStance(crew);
    } else {
      crew = undefined;
      if (stack) {
        if (!keep) {
          controls.target.set(section.x,0,stackCenter - layout.deckOffsetM);
          camera.position.set(-1,.4,.15).setLength(distance()).add(controls.target);
        }
      } else if (keep) {
        const shift = deck.z - previous.z;
        controls.target.z += shift;
        camera.position.z += shift;
      } else {
        controls.target.set(0,boarding ? -7 : hasDorsal(deck.z) ? 7 : 0,deck.z + 1);
        camera.position.set(.19,-.54,1).setLength(distance()).add(controls.target);
      }
      controls.update();
    }
    canvas.focus({preventScroll:true});
  }

  function turn(dx: number, dy: number) {
    yaw += dx;
    if (seatHeading !== undefined) yaw = Math.max(seatHeading-1.5,Math.min(seatHeading+1.5,yaw));
    pitch = Math.min(1.45,Math.max(-1.45,pitch+dy));
  }
  const listeners = new AbortController();
  const { signal } = listeners;
  const input = carrierControls(canvas,signal,() => !!crew,() => seatHeading !== undefined,suitControl);
  let tap: PointerEvent | undefined;
  canvas.addEventListener('pointerdown', e => {
    tap = stack && e.isPrimary ? e : undefined;
  },{signal});
  canvas.addEventListener('pointerup', e => {
    if (!stack || !tap || e.pointerId !== tap.pointerId ||
      Math.hypot(tap.clientX-e.clientX, tap.clientY-e.clientY) > 4) return;
    const r = canvas.getBoundingClientRect();
    const ray = new Raycaster();
    ray.setFromCamera(new Vector2((e.clientX-r.left)*2/r.width-1, 1-(e.clientY-r.top)*2/r.height),camera);
    const parts: Mesh[] = [];
    root.traverseVisible(part => { if (part instanceof Mesh) parts.push(part); });
    const hit = ray.intersectObjects(parts,false).find(({point}) => section.side.distanceToPoint(point) >= 0);
    if (hit) pick(stackIndex(hit.point.z,hit.object) + 1);
  },{signal});

  // Share four task lights between the sealed D09 rooms. Keep them on
  // the observer's side of the hatch, below the local overhead.
  function commandLighting(x: number, y: number) {
    lamps.forEach((light,i) => {
      const side = i%2 ? 1 : -1;
      if (y < -4.83 && Math.abs(x) > 2.18) {
        light.position.set(Math.sign(x)*(i<2 ? 12.8+side*1.4 : 10.4+side*5.2),i<2 ? -9.7 : -6.6,deck.z+3.25);
        light.color.setHex(i<2 ? (x>0 ? 0x91ffef : 0x89c7ff) : 0xc9ebff);
        light.intensity = i<2 ? 23 : 17;
        light.distance = 8;
      } else if (y < -4.83) {
        light.position.set(side*1.5,i<2 ? -6 : -10.5,deck.z+3.35);
        light.color.setHex(i<2 ? 0xc9ebff : 0xff542f);
        light.intensity = i<2 ? 17 : 8;
        light.distance = i<2 ? 6.8 : 5.5;
      } else if (y < -1.94 || (Math.abs(x) > sideLobby.inner && y < sideLobby.end)) {
        light.position.set(side*(i<2 ? 5.8 : 16.9),i<2 ? -3.43 : -1.85,deck.z+2.54);
        light.color.setHex(0xc9ebff);
        light.intensity = 14;
        light.distance = 7;
      } else if (x < -5.1) {
        light.position.set(-11.93 + side*3.5,i<2 ? 3.8 : 7.68,deck.z+(i<2 ? 2.6 : 3.85));
        light.color.setHex(i<2 ? 0xff2914 : 0x92ccff);
        light.intensity = i<2 ? 27 : 19;
        light.distance = 8;
      } else {
        const [u,v,z,color,power,range] = (x > 7.85 ? supportLights : watchLights)[i];
        light.position.set(u,v,deck.z+z);
        light.color.setHex(color);
        light.intensity = power;
        light.distance = range;
      }
    });
  }
  const supportLights = [
    [10.4,8.9,3.25,0x92ccff,26,7], [16.25,6.4,3.25,0xffad82,23,6],
    [10.4,2.1,3.2,0xc2eaff,19,7], [13.6,10.9,3.2,0x91ffef,14,5],
  ];
  const watchLights = [
    [0,5.4,4.38,0xc2eaff,28,7], [0,10.98,5.1,0xb1e5ff,15,5],
    [0,10.45,2.18,0xff674c,9,3.4], [0,8.32,3.13,0xabddff,10,5],
  ];
  // Use the nearest four fixed luminaires along the route. The high
  // training room carries its lights on the D09 rappel gantry.
  const fixtures: number[][] = [];
  function boardingFixtures(bridge:boolean, docked:boolean) {
    fixtures.length = 0;
    for (const light of lamps) {
      const { x,y,z } = light.position;
      fixtures.push([x,y,z-deck.z,light.color.getHex(),light.intensity,light.distance]);
    }
    fixtures.push([0,-14.2,2.96,0xd1ebff,17,7]);
    for (const side of [-1,1]) {
      for (const x of [5,11.1]) fixtures.push([side*x,-20,bridge ? 6.18 : 3.18,0xc0ddff,bridge ? 68 : 27,11]);
      fixtures.push([side*4.55,-26.5,3.18,0xffdfb8,24,9]);
    }
    const { hingeY, rampDoorY, aftDoorY, aisleY, backY } = cabinLayout;
    if (docked) fixtures.push(
      [0,(dockY+hingeY)/2,2.28,0xd3edff,10,5],
      [0,(rampDoorY+aftDoorY)/2,2.28,0xffeecc,10,5],
      [0,(aftDoorY+aisleY)/2,2.28,0x91bbff,14,7],
      [0,(aisleY+backY)/2,2.28,0xff8462,12,7],
      [0,backY+1.2,5.05,0xd0e7ff,16,7],
    );
    else fixtures.push([0,dockY+1,2.45,0xff4730,9,5]);
  }
  function boardingLighting(x:number,y:number,z:number) {
    const squared = ([u,v,h]:number[]) => (x-u)**2 + (y-v)**2 + (z-h)**2;
    fixtures.sort((a,b) => squared(a)-squared(b));
    lamps.forEach((light,i) => {
      const [u,v,z,color,power,range] = fixtures[i];
      light.position.set(u,v,deck.z+z);
      light.color.setHex(color);
      light.intensity = power;
      light.distance = range;
    });
  }
  const point = new Vector3();
  const start = new Vector3(0,0,1.65);
  function field(p: Vector3, velocity?: Vector3) {
    point.copy(p);
    // Gravity needs a position relative to the hull's stern. The camera and
    // collision meshes stay in the pressure compartment's local frame.
    point.z += deck.stationM;
    return flight.localGravity(point,velocity);
  }
  function render() {
    size();
    const now = performance.now();
    if (crew) {
      const dt = Math.min(.1,(now-previousFrame)/1000);
      const intent = input.read(dt);
      const climbing = ladder.moving;
      if (climbing) {
        const pose = ladder.step(crew,paused() ? 0 : dt,input.reducedMotion ?? steady.matches);
        if (pose) ({yaw,pitch} = pose);
        if (!ladder.moving) input.clear();
      } else {
        turn(intent.turn,intent.tilt);
        if (ladder.upper) {
          intent.jump = intent.jog = false;
          intent.lift = Math.min(intent.lift,0);
        }
        if (seatHeading === undefined && flight.elapsed > then) {
          crew.step(flight.elapsed-then,stance.movement(yaw,intent),field);
        }
      }
      if (seatHeading === undefined) stance.update(yaw,climbing ? 0 : intent.lean,dt);
      if (deck === commandDeck && crew.position.y > -11.5) commandLighting(crew.position.x,crew.position.y);
      else if (chariotIndex(deck) >= 0) {
        const {x,y,z} = crew.position;
        boardingLighting(x,y,z);
        // Ease off the helmet lamp as the walls close in beyond the hatch.
        const cabinLight = Math.max(0, Math.min(1,(cabinLayout.aftDoorY-y)/3));
        const lamp = deck === commandDeck ? 3 : overhead.root.visible && y > -14 ? 5 : 7;
        torch.intensity = lamp*(1-cabinLight) + .82*cabinLight;
        // Chariot's two decks share the same opening in the carrier.
        // Keep the adjacent carrier deck clipped when back in the hall.
        top.constant = deck.z + (cabin.visible && y < cabinLayout.aftDoorY
          ? Math.max(deck.height,5.6) : deck.height) - .001;
      }
      if (hasDorsal(deck.z)) {
        // Shift the two dorsal lamps from the cabins to the passage and
        // repair bench as the observer approaches the pressure hatch.
        const spine = crew.position.y > dorsalRoom.wallY-1.5;
        const aftClinic = deck.id === 'D19';
        lamps[2].position.set(spine ? 0 : aftClinic ? -9.66 : -9,spine ? 19 : aftClinic ? 4.7 : 8,deck.z+3.28);
        lamps[3].position.set(spine ? 0 : 9,spine ? dorsalRoom.end-3 : 8,deck.z+3.28);
      }
      const follow = crew.suit && !climbing && !ladder.upper && suitCamera.follow(camera,crew,yaw,pitch,stance.eye);
      if (armor && crew.suit) {
        armor.root.visible = !!follow;
        armor.update(crew,deck.z,flight.elapsed,Math.max(0,flight.elapsed-then),yaw,pitch,
          undefined,0,0,undefined,undefined,stance.crouch,stance.lean.amount);
      }
      if (!follow) {
        camera.position.copy(stance.eye);
        point.set(Math.cos(yaw)*Math.cos(pitch), Math.sin(yaw)*Math.cos(pitch), Math.sin(pitch));
        camera.lookAt(point.add(camera.position));
        if (!(input.reducedMotion ?? steady.matches)) camera.rotateZ(-.067*stance.lean.amount);
      }
      camera.position.z += deck.z;
      torch.position.copy(camera.position);
    }
    previousFrame = now;
    then = flight.elapsed;
    if (display?.screens.visible) display.update();
    if (instruments?.screens.visible) instruments.update();
    if (plant?.screens.visible) plant.update();
    if (projectors?.screens.visible) projectors.update();
    renderer.render(scene,camera);
  }

  return {
    show, render, suitControl,
    get ladderAction() { return ladderAction(); },
    get climbing() { return ladder.moving; },
    get flightDeck() { return ladder.upper; },
    get ladderLabel() { return ladder.label; },
    get availableSeat() { return seatInReach(); },
    get availableLift() { return crew && seatHeading === undefined ? nearbyLift(crew,yaw) : undefined; },
    get eyeHeight() { return stance.eye.z; },
    get crouched() { return !!crew && stance.crouched; },
    get locked() { return input.locked; },
    get availableRack() { return rackInReach()?.name; },
    get yaw() { return yaw; },
    get visor() { return suitCamera.visor; },
    get blocked() { return ladder.moving || ladder.upper || suitCamera.blocked; },
    get seated() { return seatHeading !== undefined; },
    strapIn(index:number) {
      if (ladder.moving || ladder.upper) return;
      const bridge = deck === commandDeck ? bridgeSeats[index] : undefined;
      const seat = deck.id === 'D20' ? engineeringSeats[index] : bridge;
      if (!crew || crew.suit || !seat) return;
      seatHeading = yaw = seat.yaw + Math.PI/2;
      pitch = bridge?.pitch ?? -.075;
      if (bridge) {
        consoleFov = bridge.horizontalFov;
        frameConsole();
        camera.updateProjectionMatrix();
      }
      crew.position.set(seat.x - .08*Math.cos(yaw),seat.y - .08*Math.sin(yaw),1.49 + (bridge?.z ?? 0));
      crew.velocity.set(0,0,0);
      stance.reset();
      input.reset();
      canvas.focus({preventScroll:true});
    },
    get crew() { return crew; },
    gravity: () => field(crew?.position ?? start, crew?.velocity),
    press: input.press,
    resetInput: input.reset,
    dispose() {
      listeners.abort();
      controls.dispose();
      section.dispose();
      key.shadow.dispose();
      finishes.dispose();
      display?.dispose();
      instruments?.dispose();
      plant?.dispose();
      projectors?.dispose();
      markings.dispose();
      cinema?.geometry.dispose();
      cinema?.material.map?.dispose();
      cinema?.material.dispose();
      lining.dispose();
      overhead.dispose();
      doors.geometry.dispose();
      doors.material.dispose();
      gate.geometry.dispose();
      gate.material.dispose();
      ladder.dispose();
      disposeCabin(cabin);
      armor?.dispose();
      // D13 armor and matching decks share geometry and materials.
      const resources = new Set<{dispose(): void}>();
      root.traverse(part => {
        if (part instanceof Mesh) {
          resources.add(part.geometry);
          resources.add(part.material);
        }
      });
      for (const resource of resources) resource.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}

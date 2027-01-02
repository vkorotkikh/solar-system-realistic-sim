import {
  ArrowHelper, BufferGeometry, CircleGeometry, CylinderGeometry, EllipseCurve, Float32BufferAttribute,
  Group, Line, LineBasicMaterial, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial, PointLight,
  Quaternion, Vector3, type Object3D, type PerspectiveCamera
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { AU_M } from '../../../constants';
import { flushOrbitDamping } from '../earth/groundCamera';
import { planetViewDistances } from '../planetary/planetView';
import { ship, type MarsFlight } from './marsFlight';
import { arsia, DROPSHIP_RADIUS_M, type FlightVehicle } from './vehicles';
import { KITE } from './bayDynamics';
import { createDriveGlare, createPlumeMaterial } from './driveGlare';
import { dropshipShot, rigDropships } from './dropshipView';
import { rigBrakes } from './brakingRig';
import { attachHullLights } from './hullLights';
import { rigHullEffects } from './hullEffects';
import { isDoorPart, rigDoors } from './doorRig';
import { createFlyingKite, placeKiteAtBay } from './interior/kitePose';
import { createBerth } from './interior/hangar';
import arsiaGlb from '../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/models/battlecruiser-heavy-v3.glb?url';
import pavonisGlb from '../../../../backend/shipyard/Martian/battlecruiser-precursor/pavonis.glb?url';
import ascraeusGlb from '../../../../backend/shipyard/Martian/battlecruiser-precursor/ascraeus.glb?url';
import sciroccoGlb from '../../../../backend/shipyard/Martian/assault-carrier/scirocco.glb?url';
import { hullScale } from '../../../../backend/shipyard/Martian/assault-carrier/scale.mjs';
import { addNavigationLights } from '../../../../backend/shipyard/Martian/assault-carrier/lights.mjs';
import type { DamagePoint } from '../../../../backend/shipyard/Martian/assault-carrier/damage.mjs';
import { createDamageView } from '../../../../backend/shipyard/Martian/assault-carrier/damageView.mjs';
import kiteGlb from '../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/models/kite-corvette.glb?url';
import { surfaceTextures } from '../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/armour.mjs';

export type View = 'ship' | 'aft' | 'bay' | 'kite' | 'dropships' | 'drop' | 'damage' | 'map' | 'free';
type DamageFocus = { focus: DamagePoint; direction: DamagePoint; partId?: string };

const hulls = { arsia: arsiaGlb, pavonis: pavonisGlb, ascraeus: ascraeusGlb, scirocco: sciroccoGlb, kite: kiteGlb };

// At planetary distances replace each hull independently with its map symbol and wake.
function orbitDisplay(root: Group, name: string, color: number, size: number) {
  const marker = new Mesh(new CircleGeometry(1, 32), new MeshBasicMaterial({ color }));
  marker.name = name + ' position';
  const trail = new Line(new BufferGeometry(), new LineBasicMaterial({ color, transparent: true, opacity: .85 }));
  trail.name = name + ' trail';
  const track = new Float32BufferAttribute(new Float32Array(721 * 3), 3);
  const tip = new Vector3();
  trail.geometry.setAttribute('position', track);
  trail.frustumCulled = false;
  root.add(marker, trail);

  return (camera: PerspectiveCamera, centre: Vector3, hull: Object3D | undefined,
    orbiter?: Pick<MarsFlight, 'position' | 'trail'>, wake?: { origin: Vector3; trail: readonly Vector3[] }) => {
    const distance = camera.position.distanceTo(centre);
    const far = distance > 30_000 / AU_M;
    if (hull) hull.visible = !!orbiter && !far;
    marker.visible = trail.visible = !!orbiter && far;
    if (!orbiter || !far) return marker;
    // Keep both end points on the trajectory of the COM, even when the hull flips.
    marker.position.copy(orbiter.position).divideScalar(AU_M);
    marker.scale.setScalar(distance * size);
    marker.quaternion.copy(camera.quaternion);
    let i = 0;
    // Keep the Float32 wake local. At several AU, absolute coordinates can
    // separate its tip from the marker by kilometres during a close zoom.
    trail.position.copy(marker.position);
    // A navigation wake was sampled relative to the moving planet at each instant.
    const { x, y, z } = wake ? tip.subVectors(orbiter.position, wake.origin) : orbiter.position;
    for (const p of wake?.trail ?? orbiter.trail) track.setXYZ(i++, (p.x - x) / AU_M, (p.y - y) / AU_M, (p.z - z) / AU_M);
    track.setXYZ(i++, 0, 0, 0);
    track.needsUpdate = true;
    trail.geometry.setDrawRange(0, i);
    return marker;
  };
}

export async function loadFlightView(camera: PerspectiveCamera, controls: OrbitControls, vehicle: FlightVehicle = arsia) {
  const heavy = vehicle.id === 'arsia';
  const { scene: model } = await new GLTFLoader().loadAsync(hulls[vehicle.id]);
  // Hyperion embeds its maps and Kite uses vertex colors. The other GLBs
  // have texture coordinates only on plated panels.
  const plating = heavy || vehicle.id === 'kite' ? undefined : surfaceTextures();
  const halfLength = vehicle.lengthM / 2;
  const root = new Group();
  const craft = new Group();
  root.add(craft);
  craft.add(model);
  root.name = vehicle.name + ' flight';
  craft.scale.setScalar(1 / AU_M);
  // The GLBs stand on their stern, +Y toward the bow. Kite's existing
  // hangar export is already centered around its geometric midpoint.
  model.position.y = vehicle.id === 'kite' ? 0 : -halfLength;
  const materials = new Set<MeshStandardMaterial>();
  const exits: MeshStandardMaterial[] = [];
  const doorParts: ReturnType<typeof rigDoors>[] = [];
  let opening = 0;
  let cutter: ReturnType<typeof createFlyingKite> | undefined;
  let berth: ReturnType<typeof createBerth> | undefined;
  model.traverse(part => {
    if (!(part instanceof Mesh)) return;
    if (isDoorPart(part)) doorParts.push(rigDoors(part));
    // The pressure vessel, tanks and fittings are enclosed behind opaque armour.
    if (['rooms','decks','habitat','tanks'].includes(part.userData.group)) part.visible = false;
    const mat = part.material;
    if (!(mat instanceof MeshStandardMaterial) || materials.has(mat)) return;
    materials.add(mat);
    if (mat.name === 'plasma' || mat.name === 'ion') {
      exits.push(mat);
      mat.color.setHex(0x18242f);
    } else if (mat.emissive.getHex() === 0) {
      if (plating && part.geometry.hasAttribute('uv')) Object.assign(mat, plating);
      // Preserve panel contrast under the fill light on the night side, too.
      for (const map of [mat.map, mat.normalMap, mat.roughnessMap]) if (map) map.anisotropy = 4;
      // Like the yard DataTexture, the embedded normal map already follows our UV axes.
      if (mat.normalMap) mat.normalScale.y = 1;
      mat.emissiveMap = mat.map;
      mat.emissive.copy(mat.color);
      // Both the PDC and fixture housings use vertex colours. Emission ignores
      // those colours, so a white base would wash out the dark recesses.
      mat.emissiveIntensity = mat.vertexColors ? .006 : .19;
    }
  });

  if (heavy) attachHullLights(model);
  const carrier = vehicle.id === 'scirocco' ? model.getObjectByName('Scirocco') : undefined;
  if (carrier) addNavigationLights(carrier);
  let breaches: ReturnType<typeof createDamageView> | undefined;
  let attachedDamage: MarsFlight['damage'];
  let lastFrame = performance.now();
  const dropships = carrier && rigDropships(root, carrier);
  const dropOrbits: ReturnType<typeof orbitDisplay>[] = [];

  // Fade down the length and at grazing angles so the transparent exhaust has soft edges.
  const jets = new Group();
  jets.name = 'Main drive plumes';
  craft.add(jets);
  const plume = createPlumeMaterial();
  const updateBrakes = vehicle.brakes ? rigBrakes(model, vehicle.brakes) : undefined;
  const updateHull = rigHullEffects(model, vehicle);
  // The precursors retain the original plume length and flare. Scale other
  // ships' plumes around each aperture, leaving the engine spacing unchanged.
  const scale = vehicle.id === 'pavonis' || vehicle.id === 'ascraeus' ? 1 : vehicle.nozzleRadiusM / arsia.nozzleRadiusM;
  const stream = new CylinderGeometry(vehicle.nozzleRadiusM, 26*scale, 48*scale, 32, 1, true)
    .translate(0, -24*scale, 0);
  jets.position.y = (vehicle.nozzleStationM ?? 0) - halfLength;
  for (const [x, y] of vehicle.nozzles) {
    const outer = new Mesh(stream, plume);
    const inner = new Mesh(stream, plume);
    inner.scale.set(.55,.65,.55);
    outer.position.set(x,0,-y);
    inner.position.copy(outer.position);
    jets.add(outer, inner);
  }

  // Keep the aperture fixed when the exhaust column stretches with thrust.
  const glare = createDriveGlare(vehicle.nozzles, scale);
  glare.root.rotation.x = -Math.PI / 2;
  glare.root.position.y = jets.position.y;
  craft.add(glare.root);

  // Scirocco shares one GLTF material across the four bells. Give each
  // nozzle its own emission and exhaust so a failed drive goes dark.
  const driveEffects = carrier && vehicle.nozzles.map((_, i) => {
    const bell = carrier.getObjectByName('Drive_' + (i + 1));
    const liner = bell?.children.find(part => part instanceof Mesh && part.material.name === 'ion') as
      Mesh<BufferGeometry, MeshStandardMaterial> | undefined;
    const outer = jets.children[2 * i] as Mesh<BufferGeometry, typeof plume>;
    const inner = jets.children[2 * i + 1] as Mesh<BufferGeometry, typeof plume>;
    const flare = glare.root.children[i] as Mesh<BufferGeometry, typeof plume>;
    if (i) {
      if (liner) liner.material = liner.material.clone();
      outer.material = inner.material = plume.clone();
      flare.material = flare.material.clone();
    }
    return (level: number) => {
      if (liner) liner.material.emissiveIntensity = 4 * level;
      outer.visible = inner.visible = flare.visible = level > 0;
      outer.scale.y = 7 * level;
      inner.scale.y = .65 * outer.scale.y;
      outer.material.uniforms.power.value = flare.material.uniforms.power.value = level;
    };
  });

  const shipOrbit = orbitDisplay(root, vehicle.name, 0xffa34c, .007);
  const kiteOrbit = vehicle.hasHangar ? orbitDisplay(root, 'Kite', 0x89e5ed, .005) : undefined;
  // Symbol length in marker radii. Direction is relative to the map centre, independent of the bow.
  const velocity = new ArrowHelper(new Vector3(0,1,0), new Vector3(), 6, 0x89e5ed, 1.7, 1.5);
  velocity.name = vehicle.name + ' velocity';
  const pole = new Vector3(0, 0, 1);
  const targetOrbit = new Line(new BufferGeometry().setFromPoints(new EllipseCurve(0, 0, 1, 1).getPoints(192)),
    new LineBasicMaterial({ color: 0x85edaf, transparent: true, opacity: .85 }));
  targetOrbit.name = 'Target orbit';
  targetOrbit.visible = false;
  root.add(velocity, targetOrbit);
  // Local inspection light for the ventral face, often in shadow. The cutoff
  // is in AU like the solar scene, so it cannot light the rest of the system.
  const fill = new PointLight(0xd2e8ff, 2.6, 165 / AU_M, 0);
  const rim = new PointLight(0xffdbb0, 1.35, 120 / AU_M, 0);
  if (vehicle.hasHangar || carrier) root.add(fill, rim);
  const bodyFromGLTF = new Quaternion().setFromAxisAngle(new Vector3(1,0,0), Math.PI / 2);
  const up = new Vector3(0,0,1);
  const shipCentre = new Vector3();
  const bayCentre = new Vector3();
  const kiteCentre = new Vector3();
  const aim = new Vector3();
  const direction = new Vector3();
  const previous = new Vector3();
  const impactPoint = new Vector3();
  const impactView = new Vector3();
  const swing = new Quaternion();
  let view: View = 'free';
  let mapMinimum = 0;
  let mappedPilot: MarsFlight['pilot'] = null;
  let mappedComplete = false;
  let framedEdge = 0;
  let trackLaunch = false;
  let framedScale = 1;

  function frameScale() {
    const aspect = Math.min(1, camera.aspect);
    return view === 'dropships' || view === 'drop' || view === 'damage'
      ? aspect * Math.tan(MathUtils.degToRad(camera.getEffectiveFOV() / 2)) : aspect;
  }

  function mapFrame(flight: MarsFlight) {
    const pilot = flight.pilot;
    const centre = root.position.clone();
    const position = flight.position.clone();
    const velocity = flight.velocity.clone();
    if (pilot) {
      centre.addScaledVector(pilot.target.centre, 1 / AU_M);
      position.sub(pilot.target.centre);
      velocity.sub(pilot.target.velocity);
    }
    // Frame the destination even when a released craft stays behind at Mars.
    let radius = Math.max(position.length(), pilot
      ? (pilot.mode === 'orbit' ? pilot.orbit.radius : pilot.target.radius)
      : flight.kite?.position.length() ?? 0);
    if (!pilot) for (const drop of flight.dropships) {
      if (drop) radius = Math.max(radius, drop.position.length());
    }
    // Leave vertical room for the flight strip, especially when receding straight down-screen.
    const halfAngle = Math.atan(Math.tan(MathUtils.degToRad(camera.getEffectiveFOV() / 2)) * Math.min(.74, camera.aspect));
    const edge = radius / Math.sin(halfAngle);
    return { pilot, centre, position, velocity, edge };
  }

  // Keep the line of sight between the nacelles while the bow turns out.
  // Move alongside only as the ship clears the sill. In Kite's axes the
  // same viewing direction is (x,z,-y) after its quarter-turn.
  function bayShot(flight: MarsFlight) {
    const { bay, kite } = flight;
    aim.copy(bayCentre);
    if ((trackLaunch || view === 'kite') && kite) {
      const sill = ship.hangar.depthM / 2;
      const pan = MathUtils.smoothstep(-bay.y, 5, sill + KITE.lengthM / 2);
      aim.lerp(kiteCentre, MathUtils.smoothstep(-bay.y, 0, sill));
      // A constant azimuth avoids rolling the image when the opening faces
      // the orbit pole, as it does in the initial Mars parking orbit.
      const lateral = .2 + .8 * pan;
      direction.set(-.4 * lateral, lateral, 1 - .64 * pan).applyQuaternion(kite.orientation);
    } else {
      direction.set(-.08, -1, .2).applyQuaternion(flight.attitude.orientation);
    }
    direction.normalize();
  }

  // Track the original station even after a fragment, or the entire part,
  // tears away. The camera tracks the hull frame, independent of COM.
  function damageShot(flight: MarsFlight) {
    const q = flight.attitude.orientation;
    aim.copy(impactPoint).applyQuaternion(q).divideScalar(AU_M).add(shipCentre);
    direction.copy(impactView).applyQuaternion(q);
  }

  function follow(flight: MarsFlight, map?: ReturnType<typeof mapFrame>) {
    if (view === 'free') return;
    if (view === 'drop' && !flight.dropships[flight.selectedDrop]) return select('dropships', flight);
    if (map && (map.pilot !== mappedPilot || !!map.pilot?.complete !== mappedComplete)) return select('map', flight);
    camera.position.sub(controls.target);
    const inspecting = view === 'dropships' || view === 'drop' || view === 'damage';
    if (inspecting || view === 'bay' || view === 'kite' || view === 'aft') {
      if (view === 'aft') direction.copy(flight.bow).negate();
      else if (view === 'damage') damageShot(flight);
      else if (inspecting) dropshipShot(flight, view === 'drop', root.position, shipCentre, aim, direction);
      else bayShot(flight);
      // Follow changes in heading without copying roll. The hull rolls in
      // the frame and the pilot keeps any extra camera orbit and zoom.
      camera.position.applyQuaternion(swing.setFromUnitVectors(previous, direction));
      previous.copy(direction);
    }
    const target = inspecting || view === 'bay' ? aim : view === 'kite' ? kiteCentre : map?.centre ?? shipCentre;
    // Preserve the pilot's zoom relative to the shorter edge when the viewport rotates.
    const scale = frameScale();
    if (scale !== framedScale) {
      // The stern spans the short edge at the exit plane, half a hull length aft of the target.
      const station = view === 'aft' ? halfLength / AU_M : 0;
      camera.position.setLength(station + (camera.position.length() - station) * framedScale / scale);
    }
    framedScale = scale;
    if (map) {
      // Continuous fitting cancels apparent radial motion. During a transfer
      // also step in as the range halves, keeping the arrival visible.
      const { edge, pilot } = map;
      if (camera.position.length() < edge * 1.08 / AU_M || (pilot && edge < framedEdge / 2)) {
        camera.position.setLength(edge * 1.55 / AU_M);
        framedEdge = edge;
      }
      controls.minDistance = mapMinimum = edge * 1.08 / AU_M;
    }
    camera.position.add(target);
    controls.target.copy(target);
  }

  function updateHangar(flight: MarsFlight) {
    const q = flight.attitude.orientation;
    bayCentre.set(0, -ship.hangar.depthM / 2, KITE.centreZ - halfLength)
      .applyQuaternion(q).multiplyScalar(1 / AU_M).add(shipCentre);
    if (opening !== flight.bay.doors) {
      opening = flight.bay.doors;
      for (const slide of doorParts) slide(opening);
    }
    const free = flight.kite;
    if (opening && !berth) {
      berth = createBerth();
      berth.root.rotation.x = -Math.PI / 2;
      berth.root.position.y = KITE.centreZ - halfLength;
      craft.add(berth.root);
    }
    if (berth) {
      berth.root.visible = opening > 0;
      if (opening) berth.update(flight.bay.release, flight.bay.y, !!free);
    }
    // Keep the same mesh in the Mars frame throughout the transfer. Both
    // trajectories refer to mass centres, but Kite's model origin is geometric.
    if ((opening || free) && !cutter) {
      cutter = createFlyingKite();
      cutter.root.scale.setScalar(1 / AU_M);
      root.add(cutter.root);
    }
    const kite = cutter?.root;
    cutter?.updateJets(flight);
    if (kite) {
      if (free) {
        kite.quaternion.copy(free.orientation);
        kite.position.set(0, 0, -KITE.comOffsetZM).applyQuaternion(free.orientation)
          .add(free.position).multiplyScalar(1 / AU_M);
      } else {
        placeKiteAtBay(kite, flight);
        kite.quaternion.premultiply(q);
        kite.position.z += KITE.centreZ - halfLength;
        kite.position.applyQuaternion(q).multiplyScalar(1 / AU_M).add(craft.position);
      }
      kiteCentre.copy(root.position).add(kite.position);
    }
    if (free) {
      const inside = Math.max(0, ship.hangar.depthM / 2 + flight.bay.y);
      fill.position.set(-38, 26, 78 + inside).applyQuaternion(free.orientation).divideScalar(AU_M).add(kiteCentre);
    } else {
      fill.position.set(-38, -78, 26).applyQuaternion(q).divideScalar(AU_M).add(bayCentre);
    }
    fill.position.sub(root.position);
    rim.position.set(31, -25, -36).applyQuaternion(q).multiplyScalar(1 / AU_M).add(bayCentre).sub(root.position);
    return kite;
  }

  function update(flight: MarsFlight, centre: Object3D, traceDamage = false, paused = false) {
    centre.getWorldPosition(root.position);
    const q = flight.attitude.orientation;
    // The orbit follows the changing mass centre, not the middle of the hull.
    craft.position.set(0,0,halfLength).sub(flight.properties.com).applyQuaternion(q)
      .add(flight.position).multiplyScalar(1 / AU_M);
    shipCentre.copy(root.position).add(craft.position);
    craft.quaternion.copy(q).multiply(bodyFromGLTF);
    up.set(0,1,0).applyQuaternion(q);
    const kite = vehicle.hasHangar ? updateHangar(flight) : undefined;
    const gravity = flight.gravity;
    const power = Math.sqrt(gravity / (1 + gravity));
    for (const exit of exits) exit.emissiveIntensity = power * 4;
    glare.setPower(power);
    jets.visible = power > 0;
    jets.scale.y = 7 * power;
    plume.uniforms.power.value = power;
    if (carrier && flight.damage && driveEffects) {
      const damage = flight.damage;
      if (!breaches || attachedDamage !== damage) {
        // Restore the actual model before indexing it for a new flight.
        // Launched boats were reparented out of the carrier into the Mars frame.
        breaches?.dispose();
        attachedDamage?.setHull(null);
        dropships?.forEach(boat => boat?.update(null));
        damage.setHull(carrier);
        attachedDamage = damage;
        breaches = createDamageView(damage);
        // The carrier child scales the yard drawing. Its sibling uses metres.
        breaches.group.rotation.x = -Math.PI / 2;
        model.add(breaches.group);
      }
      // The drill flash is visual feedback. Let it fade at real speed even
      // when paused so the impact scar remains legible at every clock rate.
      const now = performance.now();
      const dt = Math.min(.1, (now - lastFrame) / 1000);
      breaches.update(damage.history, dt, traceDamage, paused);
      lastFrame = now;
      const drives = damage.drives;
      const total = drives.reduce((sum, level) => sum + level, 0);
      jets.scale.y = 1;
      driveEffects.forEach((setPower, i) => {
        const g = total ? gravity * drives.length * drives[i] / total : 0;
        setPower(Math.sqrt(g / (1 + g)));
      });
    }
    updateHull(flight);
    updateBrakes?.(flight.brakeDoors, flight.brakingG);
    const map = view === 'map' ? mapFrame(flight) : undefined;
    follow(flight, map);
    const pilot = map?.pilot;
    const marker = shipOrbit(camera, shipCentre, craft, flight,
      pilot ? { origin: pilot.target.centre, trail: pilot.trail } : undefined);
    kiteOrbit?.(camera, kiteCentre, kite, flight.kite,
      pilot ? { origin: pilot.target.centre, trail: pilot.kiteTrail } : undefined);
    if (dropships) {
      fill.visible = rim.visible = view === 'dropships' || view === 'drop' || view === 'damage';
      if (fill.visible) {
        fill.position.copy(aim).sub(root.position).addScaledVector(direction, 36 / AU_M);
        const boat = view === 'drop' ? flight.dropships[flight.selectedDrop] : null;
        rim.position.set(boat ? -25 : 25, 0, 0).applyQuaternion(boat?.orientation ?? q).divideScalar(AU_M).add(aim).sub(root.position);
      }
      dropships.forEach((boat, i) => {
        if (!boat) return;
        const drop = flight.dropships[i];
        boat.update(drop);
        if (drop) dropOrbits[i] ??= orbitDisplay(root, 'Dropship ' + (i + 1), [0x89e5ed, 0xffdd8a, 0xd2adff][i], .005);
        dropOrbits[i]?.(camera, boat.centre, drop ? boat.hull : undefined, drop ?? undefined,
          pilot ? { origin: pilot.target.centre, trail: pilot.dropTrails[i] } : undefined);
      });
    }
    targetOrbit.visible = pilot?.mode === 'orbit';
    if (pilot && targetOrbit.visible) {
      targetOrbit.position.copy(pilot.target.centre).divideScalar(AU_M);
      targetOrbit.scale.setScalar(pilot.orbit.radius / AU_M);
      targetOrbit.quaternion.setFromUnitVectors(pole, pilot.orbit.normal);
    }
    velocity.visible = !!map && marker.visible && !flight.impact && map.velocity.lengthSq() > .01;
    if (map && velocity.visible) {
      velocity.position.copy(marker.position);
      velocity.scale.copy(marker.scale);
      velocity.setDirection(map.velocity.normalize());
    }
    if (kite && !flight.kite) kite.visible = opening > 0 && craft.visible;
  }

  function select(next: View, flight: MarsFlight, shot?: DamageFocus) {
    if (!vehicle.hasHangar && (next === 'bay' || next === 'kite')) return;
    if (next === 'damage' && (!carrier || !shot)) return;
    if (next === 'dropships' && !dropships?.some(Boolean)) return;
    if (next === 'drop' && (!dropships?.[flight.selectedDrop] || !flight.dropships[flight.selectedDrop])) return;
    // A separate focus action may already have set a different body's zoom.
    if (view === 'map' && next === 'free' && controls.minDistance === mapMinimum) {
      controls.minDistance = planetViewDistances((flight.pilot?.target.radius ?? flight.marsRadius) / AU_M).minimum;
    }
    view = next;
    if (next === 'free') return;
    // A few pixels of residual map pan can move a chase camera by kilometres.
    if (controls.enableDamping) flushOrbitDamping(camera, controls);
    let target: Vector3, frame: number, minimum: number;
    const offset = new Vector3();
    framedScale = frameScale();
    if (next === 'damage' && shot) {
      const part = flight.damage?.parts.find(p => p.id === shot.partId);
      impactPoint.fromArray(shot.focus);
      // The gun is hit at its rear pivot. Centre the length from there
      // to the muzzle to keep the barrel above the flight instruments.
      if (part?.kind === 'railgun') impactPoint.z = (impactPoint.z + part.bounds.max[2]) / 2;
      impactPoint.z -= halfLength;
      impactView.fromArray(shot.direction).negate().normalize();
      damageShot(flight);
      previous.copy(direction);
      target = aim;
      offset.copy(direction);
      const bounds = part?.bounds;
      const span = bounds ? new Vector3(...bounds.max).distanceTo(new Vector3(...bounds.min)) : 30;
      // Leave space for flying fragments, without letting a long panel
      // push the camera all the way back out to the chase view.
      frame = MathUtils.clamp(span * (part?.kind === 'railgun' ? .76 : .66), 13, 34) / framedScale;
      minimum = 16; // Clear the host's 12 m near plane at the point of impact.
    } else if (next === 'dropships' || next === 'drop') {
      dropshipShot(flight, next === 'drop', root.position, shipCentre, aim, direction);
      previous.copy(direction);
      target = aim;
      offset.copy(direction);
      // The berth spacing follows the carrier. Frame the boat by its own turning radius.
      frame = (next === 'drop' ? 1.4 * DROPSHIP_RADIUS_M : 32 * hullScale) / framedScale;
      // The host clamps the near plane to 12 m, even on a close approach.
      minimum = next === 'drop' ? 12 + DROPSHIP_RADIUS_M : 36 * hullScale;
    } else if (next === 'bay' || next === 'kite') {
      // Re-selecting the bay after separation returns to Hyperion for door closure.
      trackLaunch = !flight.bay.launched || flight.bay.operation === 'launch';
      bayShot(flight);
      previous.copy(direction);
      target = next === 'bay' ? aim : kiteCentre;
      offset.copy(direction);
      frame = (next === 'bay' ? ship.hangar.openingHeightM * 1.4 : KITE.lengthM * 1.32) / framedScale;
      minimum = next === 'bay' ? 60 : KITE.lengthM * .7;
    } else if (next === 'ship' || next === 'aft') {
      target = shipCentre;
      if (next === 'aft') {
        offset.copy(flight.bow).negate();
        previous.copy(offset);
      } else {
        offset.copy(flight.position).setLength(.58).addScaledVector(flight.bow, -.66).addScaledVector(up, .62);
      }
      frame = next === 'aft' ? vehicle.lengthM * (.5 + .6 / framedScale) : vehicle.lengthM * 1.5 / framedScale;
      minimum = vehicle.lengthM * .71;
    } else {
      const { pilot, centre, position, velocity, edge } = mapFrame(flight);
      target = centre;
      mappedPilot = pilot;
      mappedComplete = !!pilot?.complete;
      framedEdge = edge;
      // Look down the destination pole unless that would hide a polar approach.
      if (pilot?.mode === 'orbit' && Math.abs(position.dot(pilot.orbit.normal)) < .9 * position.length()) {
        offset.copy(pilot.orbit.normal);
      } else {
        offset.crossVectors(position, velocity);
        if (offset.lengthSq() < 1) {
          offset.set(Math.abs(position.z) < .9 * position.length() ? 0 : 1, 0, 1).projectOnPlane(position);
        }
      }
      frame = edge * 1.55;
      minimum = edge * 1.08;
    }
    controls.minDistance = minimum / AU_M;
    if (view === 'map') mapMinimum = controls.minDistance;
    controls.target.copy(target);
    camera.position.copy(target).add(offset.setLength(frame / AU_M));
    controls.update();
  }

  return {
    root, update, select, observeJets: updateHull.observe,
    get mode() { return view; },
    dispose() {
      root.removeFromParent();
      breaches?.dispose();
      attachedDamage?.setHull(null);
      const textures = new Set([...materials].flatMap(m => [m.map, m.normalMap, m.metalnessMap, m.roughnessMap]));
      for (const texture of textures) {
        texture?.dispose();
        if (typeof ImageBitmap !== 'undefined' && texture?.image instanceof ImageBitmap) texture.image.close();
      }
      root.traverse(o => {
        if (!(o instanceof Mesh || o instanceof Line)) return;
        o.geometry.dispose();
        for (const mat of Array.isArray(o.material) ? o.material : [o.material]) mat.dispose();
      });
    },
  };
}

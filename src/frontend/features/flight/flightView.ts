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
import { COURSE_MAP_LOCAL_RADII, createCourseMap } from './courseMap';
import type { CourseForecast } from './courseTypes';
import { pilotLookPose } from './pilotLookPose';
import { createDriveGlare, createPlumeMaterial, driveBankOutput, driveLighting } from './driveGlare';
import { dropshipShot, rigDropships } from './dropshipView';
import { rigBrakes } from './brakingRig';
import { attachHullLights } from './hullLights';
import { rigHullEffects } from './hullEffects';
import { isDoorPart, rigDoors } from './doorRig';
import { rigKiteDefence } from './interior/kiteDefence';
import { createFlyingKite, placeKiteAtBay } from './interior/kitePose';
import { createBerth } from './interior/hangar';
import arsiaGlb from '../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/models/battlecruiser-heavy-v3.glb?url';
import pavonisGlb from '../../../../backend/shipyard/Martian/battlecruiser-precursor/pavonis.glb?url';
import ascraeusGlb from '../../../../backend/shipyard/Martian/battlecruiser-precursor/ascraeus.glb?url';
import sciroccoGlb from '../../../../backend/shipyard/Martian/assault-carrier/scirocco.glb?url';
import { hullScale } from '../../../../backend/shipyard/Martian/assault-carrier/scale.mjs';
import { addNavigationLights } from '../../../../backend/shipyard/Martian/assault-carrier/lights.mjs';
import kiteGlb from '../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/models/kite-corvette.glb?url';
import { surfaceTextures } from '../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/armour.mjs';

export type View = 'ship' | 'pilot' | 'aft' | 'bay' | 'kite' | 'dropships' | 'drop' | 'map' | 'free';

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

export async function loadFlightView(
  camera: PerspectiveCamera, controls: OrbitControls, vehicle: FlightVehicle = arsia,
  look: Readonly<{ yaw: number; pitch: number }> = { yaw: 0, pitch: 0 },
) {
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
  const exits = new Map<MeshStandardMaterial, number>();
  const doorParts: ReturnType<typeof rigDoors>[] = [];
  let opening = 0;
  let cutter: ReturnType<typeof createFlyingKite> | undefined;
  let berth: ReturnType<typeof createBerth> | undefined;
  const rig = vehicle.id === 'kite' ? rigKiteDefence(model) : undefined;
  let deployment = 1;
  model.traverse(part => {
    // The downloadable GLB contains the cutaway. Exterior flight needs only the armour.
    if (vehicle.id === 'kite' && part.userData.name === 'Ten pressure decks') part.visible = false;
    if (!(part instanceof Mesh)) return;
    if (isDoorPart(part)) doorParts.push(rigDoors(part));
    // The pressure vessel, tanks and fittings are enclosed behind opaque armour.
    if (['rooms','decks','habitat','tanks'].includes(part.userData.group)) part.visible = false;
    const mat = part.material;
    if (!(mat instanceof MeshStandardMaterial)) return;
    if (mat.name === 'plasma' || mat.name === 'ion') {
      // GLTF shares each finish across the numbered mouths and other fittings
      // such as the reactor. Only the mouths need separate emission controls.
      const slot = /^exit-(\d+)$/.exec(part.name) ?? /^Drive_(\d+)$/.exec(part.parent?.name ?? '');
      if (slot) part.material = mat.clone();
      exits.set(part.material, slot ? Number(slot[1]) - 1 : -1);
      part.material.color.setHex(0x18242f);
    } else if (!materials.has(mat) && mat.emissive.getHex() === 0) {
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
    materials.add(mat);
  });

  if (heavy) attachHullLights(model);
  const carrier = vehicle.id === 'scirocco' ? model.getObjectByName('Scirocco') : undefined;
  if (carrier) addNavigationLights(carrier);
  const dropships = carrier && rigDropships(root, carrier);
  const dropOrbits: ReturnType<typeof orbitDisplay>[] = [];

  // Fade down the length and at grazing angles so the transparent exhaust has soft edges.
  const jets = new Group();
  jets.name = 'Main drive plumes';
  craft.add(jets);
  const updateBrakes = vehicle.brakes ? rigBrakes(model, vehicle.brakes) : undefined;
  const updateHull = rigHullEffects(model, vehicle);
  // The precursors retain the original plume length and flare. Scale other
  // ships' plumes around each aperture, leaving the engine spacing unchanged.
  const scale = vehicle.id === 'pavonis' || vehicle.id === 'ascraeus' ? 1 : vehicle.nozzleRadiusM / arsia.nozzleRadiusM;
  const stream = new CylinderGeometry(vehicle.nozzleRadiusM, 26*scale, 48*scale, 32, 1, true)
    .translate(0, -24*scale, 0);
  jets.position.y = (vehicle.nozzleStationM ?? 0) - halfLength;
  const engines = vehicle.nozzles.map(([x, y]) => {
    const plume = createPlumeMaterial();
    const outer = new Mesh(stream, plume);
    const inner = new Mesh(stream, plume);
    inner.scale.set(.55,1,.55);
    outer.position.set(x,0,-y);
    inner.position.copy(outer.position);
    jets.add(outer, inner);
    return { outer, inner };
  });

  // Keep the aperture fixed when the exhaust column stretches with thrust.
  const glare = createDriveGlare(vehicle.nozzles, scale);
  glare.root.rotation.x = -Math.PI / 2;
  glare.root.position.y = jets.position.y;
  craft.add(glare.root);

  const course = createCourseMap(root);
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
  // Keep the host's range-based near plane at its 12 m flight minimum.
  const pilotRangeAu = 1e-9;
  const up = new Vector3(0,0,1);
  const shipCentre = new Vector3();
  const bayCentre = new Vector3();
  const kiteCentre = new Vector3();
  const aim = new Vector3();
  const direction = new Vector3();
  const previous = new Vector3();
  const swing = new Quaternion();
  let view: View = 'free';
  let beforePilot: { enabled: boolean; fov: number; minDistance: number } | undefined;
  let mapMinimum = 0;
  let mappedPilot: MarsFlight['pilot'] = null;
  let mappedComplete = false;
  let framedEdge = 0;
  let trackLaunch = false;
  let framedScale = 1;

  function frameScale() {
    const aspect = Math.min(1, camera.aspect);
    return view === 'dropships' || view === 'drop'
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

  function pilotShot(flight: MarsFlight) {
    const q = flight.attitude.orientation;
    // Turn the gaze in place at the bow, even when looking straight aft.
    direction.set(0, 0, 1).applyQuaternion(q);
    camera.position.copy(shipCentre).addScaledVector(direction, halfLength / AU_M);
    pilotLookPose(camera.quaternion, q, look.yaw, look.pitch);
    camera.updateMatrixWorld();
    direction.set(0, 0, -1).applyQuaternion(camera.quaternion);
    controls.target.copy(camera.position).addScaledVector(direction, pilotRangeAu);
  }

  function releasePilot() {
    if (!beforePilot) return;
    controls.enabled = beforePilot.enabled;
    // A new body focus can install its own zoom limit before releasing Pilot.
    if (controls.minDistance === pilotRangeAu) controls.minDistance = beforePilot.minDistance;
    camera.fov = beforePilot.fov;
    camera.updateProjectionMatrix();
    beforePilot = undefined;
  }

  function follow(flight: MarsFlight, map?: ReturnType<typeof mapFrame>) {
    if (view === 'free') return;
    if (view === 'pilot') return pilotShot(flight);
    if (view === 'drop' && !flight.dropships[flight.selectedDrop]) return select('dropships', flight);
    if (map && (map.pilot !== mappedPilot || !!map.pilot?.complete !== mappedComplete)) return select('map', flight);
    camera.position.sub(controls.target);
    const inspecting = view === 'dropships' || view === 'drop';
    if (inspecting || view === 'bay' || view === 'kite' || view === 'aft') {
      if (view === 'aft') direction.copy(flight.bow).negate();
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
      cutter.setDefence(deployment);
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

  function update(flight: MarsFlight, centre: Object3D, report: CourseForecast | null = null) {
    centre.getWorldPosition(root.position);
    const q = flight.attitude.orientation;
    // The orbit follows the changing mass centre, not the middle of the hull.
    craft.position.set(0,0,halfLength).sub(flight.properties.com).applyQuaternion(q)
      .add(flight.position).multiplyScalar(1 / AU_M);
    shipCentre.copy(root.position).add(craft.position);
    craft.quaternion.copy(q).multiply(bodyFromGLTF);
    up.set(0,1,0).applyQuaternion(q);
    const kite = vehicle.hasHangar ? updateHangar(flight) : undefined;
    const drive = driveBankOutput(flight);
    const { power, jetPowers } = driveLighting(drive.mainG, drive.mainFractions);
    for (const [exit, i] of exits) exit.emissiveIntensity = 4 * (jetPowers?.[i] ?? power);
    glare.setPower(power, jetPowers);
    jets.visible = power > 0;
    for (const [i, { outer, inner }] of engines.entries()) {
      const value = jetPowers?.[i] ?? power;
      outer.visible = inner.visible = value > 0;
      // A short idle plume would intersect the landing shoes below Kite’s drive lip.
      outer.scale.y = vehicle.id === 'kite' ? Math.max(1, 7 * value) : 7 * value;
      inner.scale.y = .65 * outer.scale.y;
      outer.material.uniforms.power.value = value;
    }
    updateHull(flight);
    updateBrakes?.(flight.brakeDoors, drive.brakeG, drive.brakeFractions, flight.brakeCapacityG);
    const map = view === 'map' ? mapFrame(flight) : undefined;
    follow(flight, map);
    const pilot = map?.pilot;
    const marker = shipOrbit(camera, shipCentre, craft, view === 'pilot' ? undefined : flight,
      pilot ? { origin: pilot.target.centre, trail: pilot.trail } : undefined);
    kiteOrbit?.(camera, kiteCentre, kite, flight.kite,
      pilot ? { origin: pilot.target.centre, trail: pilot.kiteTrail } : undefined);
    if (dropships) {
      fill.visible = rim.visible = view === 'dropships' || view === 'drop';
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
    course.update(flight, map ? report : null);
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

  function select(next: View, flight: MarsFlight) {
    if (!vehicle.hasHangar && (next === 'bay' || next === 'kite')) return;
    if (next === 'dropships' && !dropships?.some(Boolean)) return;
    if (next === 'drop' && (!dropships?.[flight.selectedDrop] || !flight.dropships[flight.selectedDrop])) return;
    // A separate focus action may already have set a different body's zoom.
    if (view === 'map' && next === 'free' && controls.minDistance === mapMinimum) {
      controls.minDistance = planetViewDistances((flight.pilot?.target.radius ?? flight.marsRadius) / AU_M).minimum;
    }
    if (next !== 'pilot') releasePilot();
    view = next;
    if (next === 'free') return;
    // A few pixels of residual map pan can move a chase camera by kilometres.
    if (controls.enableDamping) flushOrbitDamping(camera, controls);
    if (next === 'pilot') {
      beforePilot ??= { enabled: controls.enabled, fov: camera.fov, minDistance: controls.minDistance };
      controls.enabled = false;
      controls.minDistance = pilotRangeAu;
      camera.fov = 78;
      camera.updateProjectionMatrix();
      craft.visible = false;
      return pilotShot(flight);
    }
    let target: Vector3, frame: number, minimum: number;
    const offset = new Vector3();
    framedScale = frameScale();
    if (next === 'dropships' || next === 'drop') {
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
      const range = position.length();
      // Look down the destination pole unless that would hide a polar approach.
      if (pilot?.mode === 'orbit' && Math.abs(position.dot(pilot.orbit.normal)) < .9 * range) {
        offset.copy(pilot.orbit.normal);
      } else {
        const radial = position.normalize();
        offset.crossVectors(radial, velocity);
        // Radial or stationary flight has no reliable orbit normal below 0.1 m/s across.
        if (offset.lengthSq() < .01) {
          offset.set(Math.abs(radial.z) < .9 ? 0 : 1, 0, 1).projectOnPlane(radial);
        }
        // Open 22.5° toward the ship so its descent stays on the visible side.
        // Only set this on entry, leaving subsequent rotation and zoom to the pilot.
        if (range <= COURSE_MAP_LOCAL_RADII * (pilot?.target.radius ?? flight.marsRadius)) {
          offset.normalize().addScaledVector(radial, Math.tan(Math.PI / 8));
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
    setDefence(progress: number) {
      if (progress === deployment) return;
      deployment = progress;
      rig?.(progress);
      cutter?.setDefence(progress);
    },
    get mode() { return view; },
    dispose() {
      releasePilot();
      root.removeFromParent();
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

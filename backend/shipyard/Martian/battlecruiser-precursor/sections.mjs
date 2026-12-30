import { MathUtils, Plane } from 'three';
import { axialScale, flankDriveX, lengthM, plateauHalf, raisedZ } from './stations.mjs';
import { makeInterior } from './interior.mjs';

// All distances on the inspector, including the compartment shortcuts, are
// physical metres. Only the meshes use the original loft stations.
// Show both reserve racks and the shaft at the nearest half-metre station.
const magazine = Math.round(raisedZ * axialScale * 2) / 2;
const carouselHeight = 41.5;
const stations = { plant:66, tanks:82, cargo:217, crew:261.5, magazine, ops:293 };

export function sections({ renderer, assembly, camera, orbit, canvas, label, frame }) {
  const panel = document.querySelector('#section');
  const traverse = document.querySelector('#traverse');
  const carrier = document.querySelector('#carrier');
  const rotation = carrier.querySelector('input');
  const plan = document.querySelector('#carousel-angle');
  const axes = panel.querySelectorAll('[data-axis]');
  const zones = panel.querySelectorAll('[data-zone]');
  const slice = panel.querySelector('#slice');
  const value = panel.querySelector('#sliceValue');
  const scale = document.querySelector('#scale');
  const interiors = new Map();
  const plane = new Plane();
  // Keep a short slab behind the transverse plane. This leaves enough
  // depth to inspect machinery while hiding distant engine bells.
  const back = new Plane();
  let interior, heavy, defaultNote, transverse = false, station = 0, focused = false, overhead = false;
  // The cut ends past Acheron's outer engines, or at the cargo collars of Pavonis.
  const halfBeam = () => heavy ? flankDriveX + 19 : 76;

  // Keep a bookmarked Acheron cut in sync without reloading the ship or
  // adding a browser history entry for each movement of the slider.
  function updateBookmark() {
    if (!heavy) return;
    const zone = overhead ? 'carousel' : focused ? 'magazine' : transverse && ['crew', 'ops'].find(id => station === stations[id]);
    const hash = '#acheron/section' + (zone ? '/' + zone : '');
    if (location.hash !== hash) history.replaceState(null, '', hash);
  }

  function move(metres) {
    const delta = metres - station;
    station = metres;
    const coordinate = overhead ? 'y' : transverse ? 'z' : 'x';
    orbit.target[coordinate] += delta;
    camera.position[coordinate] += delta;
    plane.constant = transverse ? station : -station;
    back.constant = (overhead ? 14 : 30) - station;
    for (const button of zones) {
      const zone = button.dataset.zone;
      const pressed = zone === 'magazine' ? focused : !focused && transverse && station === stations[zone];
      button.setAttribute('aria-pressed', String(pressed));
    }
    const flank = station > 0 ? 'starboard' : 'port';
    value.textContent = overhead ? (station - 31) + ' m above deck'
      : transverse ? station + ' m from stern'
      : station === 0 ? 'Centerline' : Math.abs(station) + ' m ' + flank;
    slice.setAttribute('aria-valuetext', value.textContent);
    label.value = '';
    updateBookmark();
  }

  function aim() {
    // Stand the bow upright on a narrow display. The longitudinal cut is
    // normal to X, so the same plane still clips both layers in world space.
    const upright = !transverse && canvas.clientWidth < canvas.clientHeight;
    assembly.rotation.x = upright ? -Math.PI / 2 : 0;
    if (overhead) {
      orbit.target.set(0, station, raisedZ * axialScale);
      camera.position.set(0, 1, .06);
    } else if (transverse) {
      orbit.target.set(0, focused ? 43 : 0, station);
      if (focused) camera.position.set(-.025, .115, 1);
      else camera.position.set(-.13, .17, 1);
    } else {
      orbit.target.set(station, 0, lengthM / 2).applyQuaternion(assembly.quaternion);
      camera.position.set(-1, .14, .18).applyQuaternion(assembly.quaternion);
    }
    camera.position.setLength(900).add(orbit.target);
    camera.zoom = 1;
    orbit.update();
  }

  function fit() {
    if (overhead) return {w:57, h:42};
    if (focused) return {w:66, h:47};
    if (transverse) {
      // Ease out to include the engine casings, the raised battery and, on
      // Pavonis, both cargo docks.
      const aft = 1 - MathUtils.smoothstep(station, 125, 185);
      const fore = MathUtils.smoothstep(station, 304, 342);
      const docks = heavy ? 0 : MathUtils.smoothstep(station, 198, 207) - MathUtils.smoothstep(station, 229, 238);
      const battery = heavy ? MathUtils.smoothstep(station, 175, 255) * (1-fore) : 0;
      // Leave room for the level spine and docking collar between the drives and battery.
      const h = Math.max(heavy ? 104 : 68, 68 + 82 * aft + 68 * fore + 54 * battery);
      return {w:68 + (heavy ? 160 : 82) * aft + 94 * docks + 52 * fore, h};
    }
    const upright = canvas.clientWidth < canvas.clientHeight;
    if (upright !== (assembly.rotation.x !== 0)) aim();
    return upright ? {w:171, h:510} : {w:510, h:171};
  }

  function positionSlice(metres) {
    slice.min = overhead ? 31 : transverse ? 1 : -halfBeam();
    slice.max = overhead ? 44 : transverse ? lengthM : halfBeam();
    // Use the slider's clamped value when switching to a narrower hull.
    slice.value = metres;
    move(slice.valueAsNumber);
  }

  function setPlane(across, metres = across ? stations.crew : 0, detail) {
    transverse = across;
    overhead = detail === 'carousel';
    focused = overhead || detail === 'magazine';
    plan.hidden = !focused;
    plan.textContent = overhead ? 'Turret section' : 'Carousel plan';
    traverse.hidden = !focused || overhead;
    carrier.hidden = !overhead;
    document.querySelector('#note').textContent = overhead
      ? 'The trays carry 406 mm rounds. The reserve racks and perimeter belt stay fixed as the trays turn.'
      : focused ? 'The bronze belt surrounds the ready rounds and reserve racks on all three tiers. Green cases hold PDC reloads.'
      : defaultNote;
    for (const button of axes) {
      button.setAttribute('aria-pressed', String(!overhead && (button.dataset.axis === 'transverse') === across));
    }
    document.querySelector('#from').textContent = overhead ? 'Deck' : across ? 'Stern' : 'Port';
    document.querySelector('#to').textContent = overhead ? 'Roof' : across ? 'Bow' : 'Stbd';
    slice.setAttribute('aria-label', overhead ? 'Height above magazine deck' : across ? 'Distance from stern' : 'Offset from centerline');
    plane.normal.set(across ? 0 : 1, overhead ? -1 : 0, across && !overhead ? -1 : 0);
    back.normal.copy(plane.normal).negate();
    renderer.clippingPlanes = across ? [plane, back] : [plane];
    positionSlice(metres);
    aim();
    frame();
  }

  function visit(zone) {
    setPlane(true, zone === 'carousel' ? carouselHeight : stations[zone], zone);
  }

  function show(ship, zone, note) {
    const active = !!ship;
    if (!active && !interior) return;
    panel.hidden = scale.hidden = !active;
    orbit.enablePan = active;
    orbit.minZoom = active ? .25 : .45;
    orbit.maxZoom = active ? 40 : 10;
    // The closed hull's cached shadow would darken the exposed decks.
    renderer.shadowMap.enabled = !active;
    interior?.removeFromParent();
    if (!active) {
      plan.hidden = traverse.hidden = carrier.hidden = true;
      renderer.clippingPlanes = [];
      interior = null;
      assembly.rotation.x = 0;
      return;
    }
    defaultNote = note;
    const previous = interior;
    if (!interiors.has(ship.name)) {
      const model = makeInterior(ship.name);
      model.scale.z = axialScale;
      interiors.set(ship.name, model);
    }
    interior = interiors.get(ship.name);
    heavy = ship.name === 'Acheron';
    panel.querySelector('[data-zone=cargo]').hidden = heavy;
    panel.querySelector('[data-zone=magazine]').hidden = !heavy;
    assembly.add(interior);
    if (heavy && ['crew', 'ops', 'magazine', 'carousel'].includes(zone)) visit(zone);
    else if (!previous) setPlane(false);
    else if (focused) setPlane(true, overhead ? magazine : station);
    else {
      // Keep the camera angle, pan and zoom when comparing a shared cut.
      if (previous !== interior) positionSlice(station);
      frame();
    }
  }

  function updateScale() {
    if (scale.hidden) return;
    const pixels = canvas.clientWidth * camera.zoom / (camera.right - camera.left);
    const limit = Math.min(128, canvas.clientWidth / 4) / pixels;
    const unit = 10 ** Math.floor(Math.log10(limit));
    const metres = unit * (limit >= 5 * unit ? 5 : limit >= 2 * unit ? 2 : 1);
    scale.style.width = metres * pixels + 'px';
    scale.textContent = metres + ' m';
  }

  // Index the load independently of the guns. The belt, racks, trunk,
  // roller bed and coolant manifold stay fixed to the hull.
  function indexCarrier(degrees) {
    interior.getObjectByName('Dorsal 2 · rail carousel').rotation.y = MathUtils.degToRad(degrees);
    rotation.value = degrees;
    rotation.nextElementSibling.textContent = degrees + '°';
    rotation.setAttribute('aria-valuetext', degrees + ' degrees');
  }
  rotation.oninput = () => {
    indexCarrier(rotation.valueAsNumber);
    frame();
  };

  plan.onclick = () => visit(overhead ? 'magazine' : 'carousel');
  for (const button of axes) button.onclick = () => setPlane(button.dataset.axis === 'transverse');
  for (const button of zones) {
    button.onclick = () => visit(button.dataset.zone);
  }
  slice.oninput = () => {
    // Keep the close-up while scrubbing the deckhouse. Outside it, return
    // to the full transverse frame so the rest of the ship stays visible.
    const metres = slice.valueAsNumber;
    if (focused && !overhead && Math.abs(metres / axialScale - raisedZ) > plateauHalf) {
      setPlane(true, metres);
      return;
    }
    move(metres);
    frame();
  };
  function reset() {
    if (!focused) return setPlane(transverse);
    indexCarrier(0);
    visit(overhead ? 'carousel' : 'magazine');
  }
  return { show, fit, updateScale, reset };
}

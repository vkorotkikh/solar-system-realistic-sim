import { MathUtils, Plane, Vector3 } from 'three';
import { axialScale, lengthM } from './model.mjs';
import { makeInterior } from './interior.mjs';
import { makeInterior as makePavonisInterior } from './pavonis/interior.mjs';

// All distances on the inspector, including the compartment shortcuts, are
// physical metres. Only the meshes use the original loft stations.
const stations = { plant:66, tanks:82, crew:261.5, ops:293 };

export function sections({ renderer, assembly, camera, orbit, canvas, label, frame }) {
  const panel = document.querySelector('#section');
  const axes = panel.querySelectorAll('[data-axis]');
  const zones = panel.querySelectorAll('[data-zone]');
  const slice = panel.querySelector('#slice');
  const value = panel.querySelector('#sliceValue');
  const scale = document.querySelector('#scale');
  const interiors = new Map();
  const plane = new Plane();
  // Keep a short slab behind the transverse plane. This leaves enough
  // depth to inspect machinery while hiding distant engine bells.
  const back = new Plane(new Vector3(0, 0, 1));
  let interior, transverse = false, station = 0, half = 46;

  function move(metres) {
    const delta = metres - station;
    station = metres;
    const coordinate = transverse ? 'z' : 'x';
    orbit.target[coordinate] += delta;
    camera.position[coordinate] += delta;
    plane.constant = transverse ? station : -station;
    back.constant = 30 - station;
    for (const button of zones) {
      button.setAttribute('aria-pressed', String(transverse && station === stations[button.dataset.zone]));
    }
    const flank = station > 0 ? 'starboard' : 'port';
    value.textContent = transverse ? station + ' m from stern'
      : station === 0 ? 'Centerline' : Math.abs(station) + ' m ' + flank;
    slice.setAttribute('aria-valuetext', value.textContent);
    label.value = '';
  }

  function aim() {
    // Stand the bow upright on a narrow display. The longitudinal cut is
    // normal to X, so the same plane still clips both layers in world space.
    const upright = !transverse && canvas.clientWidth < canvas.clientHeight;
    assembly.rotation.x = upright ? -Math.PI / 2 : 0;
    if (transverse) {
      orbit.target.set(0, 0, station);
      camera.position.set(-.13, .17, 1);
    } else {
      orbit.target.set(station, 0, lengthM / 2).applyQuaternion(assembly.quaternion);
      camera.position.set(-1, .14, .18).applyQuaternion(assembly.quaternion);
    }
    camera.position.setLength(900).add(orbit.target);
    camera.zoom = 1;
    orbit.update();
  }

  function fit() {
    if (transverse) {
      // Ease out to include the engine casings and the raised battery.
      const aft = 1 - MathUtils.smoothstep(station, 125, 185);
      const fore = MathUtils.smoothstep(station, 304, 342);
      return {w:68 + (half > 46 ? 160 : 82) * aft + 52 * fore, h:68 + 82 * aft + 68 * fore};
    }
    const upright = canvas.clientWidth < canvas.clientHeight;
    if (upright !== (assembly.rotation.x !== 0)) aim();
    return upright ? {w:171, h:510} : {w:510, h:171};
  }

  function setPlane(across, metres = across ? stations.crew : 0) {
    transverse = across;
    for (const button of axes) {
      button.setAttribute('aria-pressed', String((button.dataset.axis === 'transverse') === across));
    }
    document.querySelector('#from').textContent = across ? 'Stern' : 'Port';
    document.querySelector('#to').textContent = across ? 'Bow' : 'Stbd';
    slice.setAttribute('aria-label', across ? 'Distance from stern' : 'Offset from centerline');
    slice.min = across ? 1 : -half;
    slice.max = across ? lengthM : half;
    slice.value = metres;
    plane.normal.set(across ? 0 : 1, 0, across ? -1 : 0);
    renderer.clippingPlanes = across ? [plane, back] : [plane];
    move(metres);
    aim();
    frame();
  }

  function show(ship) {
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
      renderer.clippingPlanes = [];
      interior = null;
      assembly.rotation.x = 0;
      return;
    }
    const switching = !!interior;
    if (!interiors.has(ship.name)) {
      const model = (ship.name === 'Pavonis' ? makePavonisInterior : makeInterior)(ship.name);
      model.scale.z = axialScale;
      interiors.set(ship.name, model);
    }
    interior = interiors.get(ship.name);
    // Acheron's outer engines stand farther from the centerline.
    half = ship.getObjectByName('Outer drive 1') ? 76 : 46;
    assembly.add(interior);
    if (switching) {
      if (!transverse) {
        slice.min = -half;
        slice.max = half;
        slice.value = MathUtils.clamp(station, -half, half);
        move(slice.valueAsNumber);
      }
      frame();
    }
    else setPlane(false);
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

  for (const button of axes) button.onclick = () => setPlane(button.dataset.axis === 'transverse');
  for (const button of zones) {
    button.onclick = () => setPlane(true, stations[button.dataset.zone]);
  }
  slice.oninput = () => {
    move(slice.valueAsNumber);
    frame();
  };
  return { show, fit, updateScale, reset: () => setPlane(transverse) };
}

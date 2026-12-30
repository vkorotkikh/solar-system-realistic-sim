import * as T from 'three'
import { box, cable, cyl, group, label, mesh, ring, tube } from './kit.mjs'

const front = [Math.PI / 2, 0, 0]
const across = [0, 0, Math.PI / 2]
const sides = [-1, 1]

// Point the dish beyond the limb while the camera looks down the +Z axis.
function highGain(bus) {
  const boom = group(bus, 'Antenna gimbal')
  cyl(boom, 'steel', 0.32, 0.09, [-0.39, 0.92, -0.14])
  cyl(boom, 'silver', 0.24, 0.14, [-0.39, 1.02, -0.14])
  for (const side of sides) {
    const pivot = [-0.61, 1.88, -0.24 + side * 0.13]
    for (const x of [-0.54, -0.24]) {
      tube(boom, 'titanium', [x, 1.03, -0.14 + side * 0.13], pivot, 0.045)
    }
    cyl(boom, 'gold', 0.103, 0.065, pivot, front)
  }
  cyl(boom, 'steel', 0.14, 0.23, [-0.61, 1.88, -0.24], front)
  cable(boom, 'orange', [[-0.41, 0.96, 0.14], [-0.25, 1.19, 0.14],
    [-0.43, 1.51, 0.025], [-0.61, 1.88, -0.07]], 0.019)

  const dish = group(bus, 'X-band reflector', [-0.44, 2.01, -0.155], [-0.985, 0.83, 0])
  const radius = 1.30
  const focus = 1.06
  const depth = r => r * r / (4 * focus)
  const profile = Array.from({ length: 19 }, (_, i) => {
    const r = 0.12 + (radius - 0.12) * i / 18
    return new T.Vector2(r, depth(r))
  })
  mesh(dish, new T.LatheGeometry(profile.map(p => new T.Vector2(p.x, p.y - 0.04)), 72), 'silver', [0, 0, 0], front)
  mesh(dish, new T.LatheGeometry(profile.reverse(), 72), 'white', [0, 0, 0], front)
  ring(dish, 'titanium', radius, 0.025, [0, 0, depth(radius) - 0.02], undefined, 72)
  const seam = new T.LatheGeometry(profile, 1, 0, 0.006)
  cyl(dish, 'graphite', 0.19, 0.15, [0, 0, -0.105], front, 24, 0.30)
  cyl(dish, 'silver', 0.15, 0.082, [0, 0, -0.015], front)
  cyl(dish, 'gold', 0.085, 0.058, [0, 0, 0.052], front)
  for (let i = 0; i < 12; i++) {
    const a = Math.PI * (i + 0.5) / 6
    const point = (r, z) => [r * Math.cos(a), r * Math.sin(a), z]
    mesh(dish, seam, 'silver', [0, 0, 0.003], [Math.PI / 2, a, 0])
    for (let j = 0; j < 3; j++) {
      const r = 0.22 + 0.35 * j
      tube(dish, 'titanium', point(r, depth(r) - 0.058),
        point(r + 0.35, depth(r + 0.35) - 0.058), 0.02, 6)
    }
    if (i % 3 === 0) {
      cyl(dish, 'silver', 0.04, 0.034, point(1.16, depth(1.16) + 0.008), front, 10)
      tube(dish, 'graphite', point(1.16, depth(1.16)), point(0.064, focus), 0.015)
      tube(dish, 'titanium', point(1.16, depth(1.16)), point(1.04, 0.38), 0.025)
    }
  }
  cable(dish, 'gold', [[0, 0, 0.055], [0.016, 0, 0.24], [0.016, 0, 0.86], [0, 0, 0.96]], 0.018)
  cyl(dish, 'gold', 0.125, 0.19, [0, 0, focus - 0.028], front, 24, 0.069)
  cyl(dish, 'graphite', 0.105, 0.01, [0, 0, focus - 0.124], front)
  for (let i = 0; i < 3; i++) {
    cyl(dish, 'silver', 0.127 - 0.011 * i, 0.011, [0, 0, focus - 0.072 + 0.036 * i], front)
  }
  cyl(dish, 'steel', 0.089, 0.05, [0, 0, focus + 0.09], front)
  cyl(dish, 'white', 0.071, 0.043, [0, 0, focus + 0.13], front)
}

function camera(bus) {
  const scope = group(bus, 'Stereo mapping telescope', [0, -0.14, 0.90])
  cyl(scope, 'steel', 0.475, 0.18, [0, 0, 0.045], front, 12)
  cyl(scope, 'foil', 0.413, 0.42, [0, 0, 0.34], front, 32)
  cyl(scope, 'silver', 0.437, 0.06, [0, 0, 0.46], front, 40)
  cyl(scope, 'graphite', 0.424, 0.09, [0, 0, 0.545], front, 40)
  cyl(scope, 'glass', 0.346, 0.025, [0, 0, 0.599], front, 48)

  // Hollow stray-light baffle with a recessed mirror.
  const sleeve = new T.CylinderGeometry(0.405, 0.416, 0.58, 48, 1, true)
  mesh(scope, sleeve, 'white', [0, 0, 0.866], front)
  mesh(scope, new T.LatheGeometry([new T.Vector2(0.396, 1.16),
    new T.Vector2(0.405, 0.58)], 48), 'black', [0, 0, 0], front)
  for (const z of [0.71, 0.85, 0.99, 1.13]) {
    mesh(scope, new T.RingGeometry(0.358, 0.418 - 0.015 * z, 48), 'graphite', [0, 0, z])
  }
  ring(scope, 'titanium', 0.399, 0.018, [0, 0, 1.154], undefined, 48)
  ring(scope, 'orange', 0.412, 0.017, [0, 0, 1.091], undefined, 48)
  for (let i = 0; i < 3; i++) {
    const a = 2 * Math.PI * i / 3
    tube(scope, 'steel', [0, 0, 1.022], [0.402 * Math.cos(a), 0.402 * Math.sin(a), 1.022], 0.009, 6)
    const latch = group(scope, 'Baffle retainer', [0, 0, 0], [0, 0, a])
    box(latch, 'silver', [0.028, 0.075, 0.455], [0.416, 0, 0.81])
    for (const z of [0.64, 0.99]) {
      box(latch, 'steel', [0.037, 0.092, 0.094], [0.426, 0, z])
      cyl(latch, 'gold', 0.022, 0.022, [0.448, 0, z], across, 6)
    }
  }
  cyl(scope, 'graphite', 0.078, 0.085, [0, 0, 1.02], front)
  cyl(scope, 'silver', 0.045, 0.012, [0, 0, 1.068], front)
  for (const s of sides) {
    const head = group(scope, 'Stereo context camera', [s * 0.51, 0.37, 0.068], [0, s * 0.22, 0])
    box(head, 'foil', [0.19, 0.17, 0.162], [0, 0, 0], 0.017)
    cyl(head, 'steel', 0.087, 0.107, [0, 0, 0.12], front, 12)
    cyl(head, 'black', 0.081, 0.105, [0, 0, 0.202], front)
    cyl(head, 'glass', 0.064, 0.01, [0, 0, 0.255], front)
    ring(head, 'graphite', 0.071, 0.013, [0, 0, 0.266], undefined, 20)
    cable(scope, s < 0 ? 'black' : 'orange', [[0.47 * s, 0.23, 0.01], [0.48 * s, 0.22, 0.28],
      [0.42 * s, 0.144, 0.403], [0.4 * s, 0.121, 0.45]], 0.017)
    for (const t of sides) {
      cyl(scope, 'steel', 0.033, 0.019, [0.49 * s, 0.534 * t, 0.03], front, 6)
      box(scope, 'titanium', [0.075, 0.083, 0.061], [0.542 * s, 0.49 * t, 0.03], 0.01)
      tube(scope, 'silver', [0.56 * s, 0.49 * t, 0], [0.29 * s, 0.29 * t, 0.485], 0.028)
    }
  }
}

function wing(bus, s) {
  const array = group(bus, s < 0 ? 'Port solar wing' : 'Starboard solar wing',
    [0, 0, 0], [-1.18, 0, 0])
  cyl(array, 'graphite', 0.135, 0.43, [s * 1.091, 0, 0], across)
  for (const x of [1.005, 1.20, 1.27]) {
    cyl(array, 'silver', 0.158, 0.046, [s * x, 0, 0], across)
  }
  for (const t of sides) {
    tube(array, 'silver', [s * 1.26, 0.046 * t, 0], [s * 1.59, 0.91 * t, 0], 0.034)
    tube(array, 'steel', [s * 1.44, 0.51 * t, 0], [s * 1.6, 0, 0], 0.021)
    cyl(array, 'graphite', 0.05, 0.19, [s * 1.58, t * 0.91, 0], null, 12)
    cyl(array, 'gold', 0.055, 0.103, [s * 1.58, t * 0.91, 0], null, 12)
    tube(array, 'titanium', [s * 1.19, 0, 0.098 * t], [s * 1.59, 0, 0.03 * t], 0.037)
    cable(array, t > 0 ? 'orange' : 'graphite', [[s * 1.08, 0.1 * t, 0], [s * 1.32, 0.19 * t, -0.09],
      [s * 1.48, 0.27 * t, -0.11], [s * 1.72, 0.27 * t, -0.034]], 0.015)
  }
  for (let i = 0; i < 3; i++) {
    const panel = group(array, 'Photovoltaic panel ' + (i + 1), [s * (2.22 + 1.32 * i), 0, 0])
    box(panel, 'silver', [1.28, 2.48, 0.052], [0, 0, 0])
    box(panel, 'graphite', [1.244, 2.44, 0.02], [0, 0, 0.028])
    box(panel, 'gold', [1.24, 0.011, 0.009], [0, 0, 0.041])
    box(panel, 'silver', [0.012, 2.41, 0.012], [0, 0, 0.041])
    for (const t of sides) {
      for (const u of sides) {
        for (const y of [0.305, 0.903]) {
          box(panel, 'solar', [0.589, 0.579, 0.009], [u * 0.306, y * t, 0.041])
        }
        box(panel, 'silver', [0.056, 0.088, 0.02], [0.597 * u, 1.176 * t, 0.049])
        cyl(panel, 'graphite', 0.016, 0.009, [0.598 * u, 1.18 * t, 0.061], front, 6)
      }
      box(panel, 'gold', [1.20, 0.009, 0.007], [0, 1.212 * t, 0.043])
      box(panel, 'titanium', [0.026, 2.43, 0.025], [0.57 * t, 0, -0.037])
      tube(panel, 'steel', [0.57 * t, 1.19, -0.039], [0, 0, -0.039], 0.012, 6)
      tube(panel, 'steel', [0.57 * t, -1.19, -0.039], [0, 0, -0.039], 0.012, 6)
      if (i < 2) {
        box(panel, 'graphite', [0.121, 0.1, 0.066], [s * 0.66, t * 0.909, 0])
        cyl(panel, 'gold', 0.04, 0.166, [s * 0.66, t * 0.909, 0.028], undefined, 10)
      }
    }
    box(panel, 'graphite', [0.16, 0.24, 0.044], [0, 0, -0.055])
    box(panel, 'gold', [1.26, 0.014, 0.02], [0, 0, -0.043])
    if (i < 2) {
      cable(panel, 'black', [[s * 0.57, 0, -0.045], [s * 0.66, 0, -0.093],
        [s * 0.75, 0, -0.045]], 0.017)
    }
  }
}

function propulsion(bus) {
  const deck = group(bus, 'Mars capture engines', [0, -0.90, 0])
  cyl(deck, 'steel', 0.75, 0.13, [0, -0.06, 0], undefined, 16)
  cyl(deck, 'foil', 0.59, 0.12, [0, -0.17, 0], undefined, 16)
  ring(deck, 'silver', 0.274, 0.034, [0, -0.248, 0], [Math.PI / 2, 0, 0])
  cyl(deck, 'graphite', 0.21, 0.082, [0, -0.238, 0], null, 12)
  for (let i = 0; i < 6; i++) {
    const engine = group(deck, 'Thruster ' + (i + 1), [0, 0, 0], [0, i * Math.PI / 3, 0])
    cyl(engine, 'gold', 0.125, 0.23, [0, -0.225, 0.54], undefined, 12)
    cyl(engine, 'silver', 0.106, 0.067, [0, -0.34, 0.54], undefined, 16)
    tube(engine, 'steel', [0, -0.25, 0.27], [0, -0.25, 0.46], 0.023)
    box(engine, 'titanium', [0.077, 0.073, 0.066], [0, -0.25, 0.352])
    const bell = [[0.051, -0.35], [0.072, -0.42], [0.134, -0.55], [0.141, -0.60],
      [0.151, -0.60], [0.145, -0.55], [0.084, -0.42], [0.062, -0.35]]
    mesh(engine, new T.LatheGeometry(bell.map(([r, y]) => new T.Vector2(r, y)), 24), 'titanium', [0, 0, 0.54])
    cyl(engine, 'black', 0.067, 0.008, [0, -0.38, 0.54])
    cable(engine, 'steel', [[0.16, -0.05, 0.63], [0.16, -0.19, 0.63],
      [0.105, -0.28, 0.58], [0.052, -0.28, 0.54]], 0.02)
  }
  for (const s of sides) for (const t of sides) {
    const pod = group(bus, 'Attitude jets', [s * 0.81, -0.65, t * 0.69], [0, s * t * Math.PI / 4, 0])
    box(pod, 'graphite', [0.26, 0.24, 0.24], [0, 0, 0], 0.03)
    for (const d of sides) {
      cyl(pod, 'gold', 0.062, 0.087, [d * 0.148, 0, 0], across, 12)
      cyl(pod, 'titanium', 0.087, 0.135, [d * 0.25, 0, 0], [0, 0, d * Math.PI / 2], 16, 0.033)
      cyl(pod, 'black', 0.076, 0.006, [d * 0.318, 0, 0], across, 16)
    }
    tube(bus, 'steel', [s * 0.64, -0.86, t * 0.63], [s * 0.81, -0.65, t * 0.69], 0.036)
  }
}

function avionics(bus) {
  const bay = group(bus, 'Insulated avionics bay')
  const octagon = [0, Math.PI / 8, 0]
  cyl(bay, 'foil', 0.963, 1.68, [0, 0, 0], octagon, 8)
  for (const s of sides) {
    cyl(bay, 'graphite', 0.986, 0.074, [0, s * 0.824, 0], octagon, 8)
    cyl(bay, 'silver', 1.004, 0.058, [0, s * 0.869, 0], octagon, 8)
    for (const t of sides) {
      const face = group(bay, 'Thermal radiator', [s * 0.64, 0, t * 0.64],
        [0, Math.atan2(s, t), 0])
      box(face, 'graphite', [0.59, 0.86, 0.074], [0, 0.164, 0])
      for (let j = 0; j < 8; j++) {
        box(face, 'white', [0.52, 0.081, 0.023], [0, -0.193 + j * 0.101, 0.067], 0, [-0.48, 0, 0])
      }
      for (const d of sides) {
        box(face, 'silver', [0.027, 1.64, 0.034], [0.344 * d, 0, 0.007])
        box(face, 'titanium', [0.023, 0.86, 0.045], [0.269 * d, 0.164, 0.054])
        for (const y of [-0.223, 0.551]) {
          cyl(face, 'steel', 0.018, 0.027, [0.269 * d, y, 0.081], front, 6)
        }
      }
      box(face, 'steel', [0.45, 0.14, 0.075], [0, 0.694, 0])
      box(face, 'foil', [0.32, 0.105, 0.049], [0, 0.694, 0.054])
      cable(face, 'orange', [[0.154, 0.68, 0.07], [0.286, 0.652, 0.102],
        [0.304, 0.19, 0.103], [0.304, -0.3, 0.103], [0.12, -0.54, 0.14]], 0.012)
      cable(face, 'black', [[-0.16, 0.7, 0.041], [-0.298, 0.63, 0.079],
        [-0.305, 0, 0.076], [-0.29, -0.4, 0.072], [0, -0.59, 0.16]], 0.012)
    }
    for (const t of sides) {
      box(bay, 'steel', [0.085, 0.37, 0.66], [s * 0.898, 0.47 * t, 0], 0.015)
      box(bay, 'foil', [0.092, 0.346, 0.62], [s * 0.93, 0.47 * t, 0], 0.036)
    }
  }
  box(bay, 'foil', [0.59, 0.126, 0.39], [-0.06, 0.95, 0.46], 0.032)
  for (const s of sides) {
    box(bay, 'steel', [0.039, 0.133, 0.406], [0.157 * s - 0.06, 0.953, 0.46])
    cyl(bay, 'steel', 0.031, 0.049, [0.157 * s - 0.06, 0.954, 0.674], front, 8)
    cable(bay, 'orange', [[0.157 * s - 0.06, 0.954, 0.68], [0.157 * s - 0.06, 0.934, 0.769],
      [0.268 * s - 0.06, 0.877, 0.813]], 0.014)
  }
  box(bay, 'silver', [1.13, 1.21, 0.066], [0, -0.153, 0.892], 0.032)
  box(bay, 'white', [0.96, 0.35, 0.093], [0, 0.614, 0.901], 0.035)
  box(bay, 'orange', [0.066, 0.344, 0.012], [-0.342, 0.614, 0.947])
  label(bay, 'ARC  /  01', 0.59, 0.158, [0.062, 0.626, 0.95])
  for (const s of sides) {
    box(bay, 'steel', [0.8, 0.66, 0.085], [0, 0.383 * s, -0.901], 0.035)
    box(bay, 'white', [0.74, 0.605, 0.062], [0, 0.383 * s, -0.964], 0.019)
    for (const t of sides) {
      cyl(bay, 'graphite', 0.052, 0.088, [0.266 * t, 0.383 * s, -1.009], front, 8)
      cable(bay, 'gold', [[0.266 * t, 0.383 * s, -1.035], [0.275 * t, 0.3 * s, -1.13],
        [0.37 * t, 0.19 * s, -1.119], [0.44 * t, 0, -0.835]], 0.025)
    }
  }
}

function antenna(bus) {
  const relay = group(bus, 'Nadir UHF crossed dipole', [0, -1.038, 0.901])
  box(relay, 'steel', [0.294, 0.172, 0.095], [0, 0.128, 0], 0.019)
  cyl(relay, 'silver', 0.209, 0.038, [0, 0, 0.055], front, 12)
  cyl(relay, 'graphite', 0.174, 0.02, [0, 0, 0.084], front, 12)
  cyl(relay, 'foil', 0.047, 0.134, [0, 0, 0.153], front, 12)
  for (const s of sides) {
    tube(relay, 'silver', [-0.126, 0.126 * s, 0.216], [0.126, -0.126 * s, 0.216], 0.012)
  }
  const mast = group(bus, 'Low-gain antenna and star tracker', [0.51, 0.91, -0.25])
  box(mast, 'titanium', [0.36, 0.065, 0.43], [0, 0, 0], 0.017)
  tube(mast, 'silver', [0, 0, 0], [0.81, 0.81, -0.63], 0.033)
  tube(mast, 'graphite', [-0.14, 0, -0.17], [0.81, 0.81, -0.63], 0.019)
  cyl(mast, 'gold', 0.09, 0.23, [0.81, 0.857, -0.63])
  cyl(mast, 'white', 0.143, 0.18, [0.81, 1.026, -0.63], undefined, 20, 0.086)
  tube(mast, 'steel', [0.81, 1.096, -0.63], [0.81, 1.72, -0.63], 0.009)
  const tracker = group(mast, 'Star tracker', [-0.034, 0.094, 0.582], [-0.32, 1.26, 0])
  box(tracker, 'foil', [0.315, 0.221, 0.288], [0, 0, 0], 0.033)
  cyl(tracker, 'steel', 0.091, 0.164, [0, 0, 0.193], front)
  cyl(tracker, 'black', 0.12, 0.091, [0, 0, 0.303], front)
  cyl(tracker, 'glass', 0.096, 0.012, [0, 0, 0.349], front)
}

export function orbiter() {
  const root = group(null, 'Mars survey and relay orbiter')
  const bus = group(root, 'Flight assembly')
  avionics(bus)
  for (const s of sides) wing(bus, s)
  propulsion(bus)
  highGain(bus)
  camera(bus)
  antenna(bus)
  new T.Box3().setFromObject(bus, true).getCenter(bus.position).negate()
  return root
}

import * as T from 'three'
import { group, mesh, box, cyl, tube, cable, ring, label } from './kit.mjs'

const halfPi = Math.PI / 2
const across = [0, 0, halfPi]
const forward = [halfPi, 0, 0]
const sides = [-1, 1]
const deck = 2.31
const roof = deck + 3.60
const tiers = [0, 0.68, 1.36, 2.24, 2.92]

// The nozzle profile turns back into the bore so that the bells are hollow from below.
function engine(parent, angle) {
  const bay = group(parent, 'Descent engine', [0, 0, 0], [0, angle, 0])
  const bell = group(bay, 'Expansion bell', [0, 0.63, 1.23])
  const contour = [[0.116, 0.40], [0.135, 0.25], [0.195, 0.11], [0.235, 0.04],
    [0.236, 0], [0.254, 0], [0.25, 0.05], [0.208, 0.13], [0.146, 0.26], [0.13, 0.40]]
  mesh(bell, new T.LatheGeometry(contour.map(([r, y]) => new T.Vector2(r, y)), 20), 'graphite')
  cyl(bell, 'black', 0.12, 0.05, [0, 0.36, 0], null, 16)
  cyl(bell, 'silver', 0.16, 0.16, [0, 0.43, 0], null, 16)
  cyl(bell, 'gold', 0.19, 0.19, [0, 0.58, 0], null, 16)
  for (const [r, y] of [[0.25, 0.018], [0.154, 0.26], [0.164, 0.48]]) {
    ring(bell, 'steel', r, 0.012, [0, y, 0], forward, 16)
  }
  cable(bay, 'gold', [[0.18, 1.17, 1.23], [0.24, 1.04, 1.44],
    [0.23, 1.12, 1.66], [0.1, 1.44, 1.68]], 0.028)
  tube(bay, 'silver', [-0.16, 1.15, 1.27], [-0.3, 1.44, 1.71], 0.033)
}

// A pierced flange spans each face. The dark cell interiors share one backing.
function rim(parent) {
  const web = new T.Shape()
  web.moveTo(-0.795, -0.087)
  web.lineTo(0.795, -0.087)
  web.lineTo(0.795, 0.087)
  web.lineTo(-0.795, 0.087)
  web.closePath()
  for (let i = -6; i <= 6; i++) {
    const cell = new T.Path()
    for (let j = 0; j < 6; j++) {
      const a = Math.PI * (j + 0.5) / 3
      const x = i * 0.118 + 0.061 * Math.cos(a)
      const y = 0.061 * Math.sin(a)
      if (j === 0) cell.moveTo(x, y)
      else cell.lineTo(x, y)
    }
    cell.closePath()
    web.holes.push(cell)
  }
  mesh(parent, new T.ExtrudeGeometry(web, { depth: 0.028, bevelEnabled: false }),
    'titanium', [0, 2.17, 1.931])
  for (const y of [2.066, 2.272]) {
    box(parent, 'silver', [1.603, 0.038, 0.078], [0, y, 1.92])
  }
}

function propulsion(root) {
  const body = group(root, 'Octagonal propulsion deck')
  const octagon = [0, Math.PI / 8, 0]
  cyl(body, 'tile', 0.98, 0.28, [0, 1.09, 0], octagon, 8, 1.31)
  cyl(body, 'foil', 1.58, 0.42, [0, 1.37, 0], octagon, 8, 2)
  cyl(body, 'graphite', 1.98, 0.57, [0, 1.805, 0], octagon, 8)
  cyl(body, 'black', 2.087, 0.19, [0, 2.166, 0], octagon, 8)
  cyl(body, 'steel', 2.05, 0.05, [0, 2.285, 0], octagon, 8)
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4
    const frame = group(body, 'Shield segment', [0, 0, 0], [0, a, 0])
    rim(frame)
    box(frame, 'white', [1.49, 0.485, 0.124], [0, 1.798, 1.875], 0.04)
    box(frame, 'steel', [1.48, 0.05, 0.096], [0, 1.518, 1.867])
    for (const s of sides) {
      box(frame, 'titanium', [0.052, 0.448, 0.024], [s * 0.651, 1.795, 1.941])
      for (const y of [1.65, 1.95]) {
        cyl(frame, 'graphite', 0.025, 0.018, [s * 0.651, y, 1.96], forward, 6)
      }
      box(frame, 'orange', [0.102, 0.446, 0.011], [s * 0.54, 1.8, 1.939])
    }
    // Leave the lateral brackets free for the two solar array braces.
    for (const s of sides) {
      tube(frame, 'titanium', [s * 0.456, 1.156, 1.492], [s * 0.537, 1.491, 1.829], 0.04)
      tube(frame, 'gold', [s * 0.054, 1.132, 1.511], [s * 0.445, 1.15, 1.516], 0.022)
    }
    box(frame, 'steel', [0.173, 0.116, 0.095], [0, 1.156, 1.491], 0.012)
    if (i % 4 === 2) {
      for (const s of sides) {
        box(frame, 'steel', [0.21, 0.19, 0.111], [s * 0.31, 1.807, 1.96], 0.019)
        cyl(frame, 'titanium', 0.081, 0.145, [s * 0.31, 1.807, 1.998], forward, 8)
      }
    } else if (i % 4 === 0) {
      label(frame, 'T1', 0.54, 0.318, [0, 1.803, 1.941])
      for (const s of sides) {
        box(frame, 'graphite', [0.12, 0.115, 0.06], [s * 0.37, 1.81, 1.958])
        cyl(frame, s < 0 ? 'glass' : 'light', 0.042, 0.04, [s * 0.37, 1.81, 1.999], forward, 12)
      }
    }
    engine(body, a + Math.PI / 8)
  }
}

function leg(root, angle) {
  const leg = group(root, 'Articulated landing outrigger', [0, 0, 0], [0, angle, 0])
  const foot = group(leg, 'Crush pad and ankle bearing', [0, 0, 3.035])
  cyl(foot, 'graphite', 0.325, 0.052, [0, 0.026, 0], null, 16)
  cyl(foot, 'titanium', 0.355, 0.108, [0, 0.106, 0], null, 16, 0.177)
  cyl(foot, 'orange', 0.359, 0.033, [0, 0.07, 0], null, 16, 0.323)
  for (let j = 0; j < 8; j++) {
    const a = j * Math.PI / 4
    tube(foot, 'silver', [0.31 * Math.cos(a), 0.089, 0.31 * Math.sin(a)],
      [0.118 * Math.cos(a), 0.18, 0.118 * Math.sin(a)], 0.018, 6)
  }
  cyl(foot, 'steel', 0.13, 0.309, [0, 0.275, 0], across, 16)
  cyl(foot, 'silver', 0.082, 0.325, [0, 0.275, 0], across, 12)
  cyl(foot, 'graphite', 0.04, 0.338, [0, 0.275, 0], across, 6)

  box(leg, 'graphite', [0.55, 0.39, 0.198], [0, 1.786, 2.002], 0.053)
  cyl(leg, 'titanium', 0.155, 0.54, [0, 1.765, 2.094], across, 16)
  cyl(leg, 'orange', 0.093, 0.565, [0, 1.765, 2.094], across, 12)
  const knee = [0, 0.787, 2.72]
  tube(leg, 'silver', [0, 0.275, 3.035], knee, 0.084, 14)
  tube(leg, 'white', knee, [0, 1.765, 2.094], 0.141, 14)
  for (const [d, length, paint] of [[0, 0.14, 'steel'], [0.16, 0.103, 'orange'],
    [0.296, 0.03, 'orange'], [0.93, 0.135, 'titanium']]) {
    const point = t => [0, 0.787 + t * 0.842, 2.72 - t * 0.54]
    tube(leg, paint, point(d), point(d + length), 0.151, 14)
  }
  for (const s of sides) {
    const hinge = [0.655 * s, 1.385, 1.712]
    const tip = [0.14 * s, 0.37, 2.967]
    tube(leg, 'steel', hinge, tip, 0.052)
    tube(leg, 'silver', hinge, [0.35 * s, 0.783, 2.46], 0.072)
    tube(leg, 'gold', [0.15 * s, 1.73, 2.078], [0.46 * s, 0.998, 2.197], 0.037)
    cyl(leg, 'steel', 0.11, 0.156, hinge, across, 10)
    cable(leg, s > 0 ? 'gold' : 'rubber', [[s * 0.29, 1.695, 1.86],
      [s * 0.295, 1.504, 2.271], [s * 0.18, 0.867, 2.677], tip], 0.017)
  }
}

function solarWing(root, s, deployed) {
  const boom = group(root, s < 0 ? 'Port solar wing' : 'Starboard solar wing',
    [s * 1.72, 2.63, 0], [0, s > 0 ? 0 : Math.PI, 0])
  box(boom, 'graphite', [0.18, 0.37, 0.46], [-0.06, 0, 0], 0.045)
  cyl(boom, 'gold', 0.113, 0.47, [0.043, 0, 0], forward, 16)
  const blade = group(boom, 'Five folding leaves', [deployed ? 0.64 : 0.073, 0, 0],
    [deployed ? s * 0.19 : 0, 0, 0])
  if (deployed) {
    for (const z of sides) {
      tube(boom, 'silver', [0.036, 0, 0.14 * z], [0.75, -s * 0.124 * z - 0.06, 0.67 * z], 0.05)
      tube(boom, 'graphite', [0.32, -0.823, 0.31 * z], [1.83, -s * 0.124 * z - 0.074, 0.67 * z], 0.037)
      box(blade, 'silver', [4.98, 0.063, 0.054], [2.5, -0.066, 0.675 * z])
    }
    cable(boom, 'gold', [[0, 0.08, 0], [0.34, -0.14, 0.17], [0.69, -0.033, 0]], 0.018)
  }
  for (let i = 0; i < 5; i++) {
    const leaf = group(blade, 'Panel ' + (i + 1),
      deployed ? [i + 0.5, 0, 0] : [0.087 * i, 0.5, 0], deployed ? null : across)
    box(leaf, 'steel', [0.987, 0.049, 2.01], [0, 0, 0])
    for (const z of sides) {
      box(leaf, 'solar', [0.94, 0.012, 0.949], [0, 0.029, z * 0.489])
      box(leaf, 'silver', [0.984, 0.031, 0.025], [0, 0.027, z])
      box(leaf, 'gold', [0.935, 0.007, 0.008], [0, 0.036, z * 0.019])
      cyl(leaf, 'titanium', 0.04, 0.18, [-0.49, 0, z * 0.77], forward, 10)
      if (i === 4) box(leaf, 'orange', [0.074, 0.071, 0.21], [0.477, 0, z * 0.928])
    }
  }
}

function laneLift(parent, deployed, trim) {
  const lift = group(parent, 'Retractable gantry and lift')
  if (!deployed) {
    box(lift, 'silver', [1.51, 3.51, 0.07], [0, deck + 1.79, 1.132], 0.028)
    for (let i = 0; i < 6; i++) {
      const y = deck + 0.327 + 0.579 * i
      box(lift, 'white', [1.45, 0.55, 0.08], [0, y, 1.196], 0.039)
      box(lift, trim, [0.124, 0.545, 0.02], [-0.52, y, 1.243])
    }
    label(lift, 'ARC', 0.86, 0.37, [0.079, deck + 2.648, 1.243])
    for (const i of sides) {
      for (const y of [0.177, 1.469]) {
        box(lift, 'steel', [0.121, 0.158, 0.381], [i * 0.705, deck + y, 1.391], 0.013)
      }
    }
  }
  for (const s of sides) {
    const x = s * 0.715
    const reach = 2.27
    box(lift, 'steel', [0.117, 0.156, reach], [x, roof + 0.071, 1.19 - reach / 2])
    if (deployed) {
      box(lift, 'silver', [0.108, 0.125, 2.475], [x, roof + 0.064, 2.371])
      box(lift, trim, [0.11, 0.046, 0.42], [x, roof + 0.078, 3.32])
      tube(lift, 'steel', [x, roof - 0.586, 1.083], [x, roof, 2.02], 0.033)
      for (const z of [2.294, 3.53]) {
        cyl(lift, 'graphite', 0.122, 0.133, [x, roof + 0.071, z], across, 12)
        cyl(lift, 'gold', 0.061, 0.147, [x, roof + 0.071, z], across, 10)
        tube(lift, 'steel', [x, roof, z], [x, 0.175, z], 0.012, 6)
        tube(lift, trim, [x, 0.39, z], [x, 0.167, z], 0.022, 8)
      }
    }
  }

  // The ramp and its shallow lifting bed fold up together in front of the shutter.
  const bed = group(lift, 'Roll-off platform', deployed ? [0, 0.055, 2.912] : [0, deck + 0.81, 1.56],
    deployed ? null : [-halfPi, 0, 0])
  box(bed, 'graphite', [1.48, 0.04, 1.5], [0, 0.025, 0], 0.014)
  for (const s of sides) {
    box(bed, 'silver', [0.055, 0.022, 1.475], [s * 0.636, -0.006, 0])
    box(bed, 'steel', [0.047, 0.02, 1.265], [s * 0.32, -0.005, 0])
    for (const z of [-0.67, 0, 0.67]) {
      box(bed, trim, [0.13, 0.029, 0.116], [s * 0.638, -0.02, z])
      cyl(bed, 'black', 0.034, 0.018, [s * 0.638, -0.042, z], null, 6)
    }
    for (const z of [-0.339, 0.339]) {
      box(bed, 'titanium', [1.239, 0.02, 0.163], [0, -0.022, z])
      for (let k = -3; k <= 3; k++) {
        cyl(bed, 'graphite', 0.053, 0.008, [0.165 * k, -0.034, z], null, 10)
      }
    }
  }
  for (let i = 0; i < 16; i++) {
    box(bed, 'titanium', [1.32, 0.013, 0.072], [0, 0.045, (i - 7.5) * 0.093])
  }
  const toe = group(bed, 'Folding threshold', [0, 0.032, 0.75], [0.104, 0, 0])
  box(toe, 'silver', [1.39, 0.034, 0.6], [0, 0, 0.3])
  for (let i = -2; i <= 2; i++) {
    box(toe, 'steel', [0.035, 0.014, 0.538], [0.28 * i, -0.019, 0.3])
    cyl(toe, 'graphite', 0.025, 0.081, [i * 0.28, 0, 0.011], across, 10)
  }
  for (const s of sides) {
    box(bed, 'silver', [0.064, 0.134, 1.502], [s * 0.704, 0.072, 0])
    tube(bed, trim, [s * 0.714, 0.24, -0.619], [s * 0.714, 0.24, 0.619], 0.026, 8)
    for (const z of [-0.619, 0, 0.619]) {
      tube(bed, 'silver', [s * 0.714, 0.09, z], [s * 0.714, 0.24, z], 0.024, 8)
    }
    for (let n = 0; n < 6; n++) {
      box(toe, 'graphite', [0.478, 0.008, 0.055], [s * 0.35, 0.02, 0.05 + n * 0.091])
    }
    box(toe, trim, [0.053, 0.021, 0.6], [s * 0.652, 0.022, 0.3])
  }
}

function equipment(parent, trim, unloaded) {
  for (const y of tiers) {
    box(parent, 'steel', [1.517, 0.061, 2.137], [0, deck + y + 0.036, 0])
    box(parent, 'silver', [1.5, 0.043, 0.04], [0, deck + y + 0.041, 1.074])
  }
  const machine = group(parent, 'Stowed ground equipment', [0, deck + 0.072, 0.633])
  for (const s of sides) {
    const x = s * 0.368
    box(machine, 'white', [0.49, 0.241, 0.741], [x, 0.234, 0], 0.053)
    box(machine, 'foil', [0.48, 0.103, 0.607], [x, 0.384, -0.029], 0.026)
    box(machine, 'black', [0.298, 0.09, 0.13], [x, 0.433, 0.227], 0.022)
    for (const w of sides) {
      cyl(machine, 'glass', 0.034, 0.055, [x + w * 0.08, 0.432, 0.289], forward, 12)
      for (const z of [-0.22, 0.214]) {
        cyl(machine, 'rubber', 0.145, 0.089, [x + w * 0.282, 0.145, z], across, 12)
        cyl(machine, 'silver', 0.085, 0.024, [x + w * 0.327, 0.145, z], across, 10)
      }
    }
    if (unloaded) {
      // The empty charging docks remain when both power blankets are outside.
      for (const sign of sides) {
        box(parent, 'silver', [0.052, 0.046, 1.85], [x+sign*.27,deck+.788,0])
        box(parent, trim, [0.05, 0.046, .08], [x+sign*.27,deck+.789,.96])
      }
      if (s > 0) continue // radio hut has left this lane
    } else {
      const battery = group(parent, 'Solar power cartridge', [x, deck + 1.035, 0.256])
      box(battery, 'silver', [0.69, 0.55, 1.48], [0, 0, 0], 0.037)
      box(battery, 'graphite', [0.62, 0.435, 0.052], [0, 0.018, 0.738], 0.025)
      cyl(battery, 'gold', 0.164, 0.069, [0, 0.024, 0.775], forward, 16)
      cyl(battery, 'black', 0.131, 0.08, [0, 0.024, 0.778], forward, 16)
      cyl(battery, trim, 0.067, 0.09, [0, 0.024, 0.778], forward, 12)
      for (const t of sides) box(battery, trim, [0.042, 0.457, 0.04], [0.261 * t, 0, 0.779])
    }
    const radio = group(parent, s > 0 ? 'Radio hut' : 'Technician cradle', [x, deck + 1.818, 0])
    box(radio, s > 0 ? 'fabric' : 'foil', [0.687, 0.746, 1.966], [0, 0, 0], 0.058)
    box(radio, 'white', [0.49, 0.396, 0.073], [0, 0.058, 0.989], 0.034)
    for (const t of sides) {
      box(radio, 'steel', [0.058, 0.723, 0.083], [0.275 * t, 0, 0.989])
      box(radio, trim, [0.615, 0.072, 0.046], [0, 0.279 * t, 1.025])
    }
    label(radio, s > 0 ? 'RF' : 'BOT', 0.313, 0.176, [0, 0.045, 1.032])
  }
  for (const y of tiers.slice(3)) {
    for (let i = -1; i <= 1; i++) {
      const pod = group(parent, 'Flight case', [0.49 * i, deck + y + 0.356, 0])
      box(pod, 'titanium', [0.461, 0.531, 1.97], [0, 0, 0], 0.03)
      box(pod, i === 0 ? 'foil' : 'fabric', [0.424, 0.492, 0.106], [0, 0, 0.975], 0.047)
      box(pod, 'graphite', [0.046, 0.493, 0.019], [0, 0, 1.03])
      box(pod, 'silver', [0.188, 0.112, 0.038], [0, 0, 1.045])
      box(pod, trim, [0.111, 0.045, 0.02], [0, 0, 1.067])
    }
  }
}

function rack(root, s, deployed, unloaded) {
  const tray = group(root, s < 0 ? 'Primary relay tray' : 'Direct link tray', [0.813 * s, 0, 0])
  const trim = s < 0 ? 'orange' : 'teal'
  box(tray, 'graphite', [1.60, 3.59, 0.126], [0, deck + 1.795, -1.038])
  for (const i of sides) {
    box(tray, 'silver', [0.087, 3.6, 2.168], [i * 0.767, deck + 1.8, 0])
    box(tray, 'steel', [0.098, 3.6, 0.088], [i * 0.767, deck + 1.8, 1.09])
    for (const y of tiers) box(tray, trim, [0.099, 0.125, 0.035], [i * 0.767, deck + y + 0.073, 1.153])
  }
  const side = group(tray, 'Radiators and tie-downs', [s * 0.816, deck, 0], [0, s * halfPi, 0])
  for (const [y, h] of [[0.678, 1.307], [1.8, 0.823], [2.92, 1.286]]) {
    box(side, 'white', [2.077, h, 0.071], [0, y, 0], 0.035)
    for (const i of sides) {
      box(side, 'steel', [0.067, h - 0.037, 0.108], [0.867 * i, y, 0.049])
      for (const j of sides) {
        cyl(side, 'silver', 0.053, 0.031, [0.867 * i, y + j * (h / 2 - 0.098), 0.108], forward, 6)
      }
    }
  }
  box(side, 'steel', [1.316, 0.699, 0.04], [0, 0.838, 0.047], 0.018)
  for (const i of sides) {
    box(side, 'white', [0.606, 0.617, 0.04], [0.317 * i, 0.838, 0.073], 0.021)
    box(side, 'orange', [0.428, 0.053, 0.018], [0.317 * i, 1.058, 0.095])
    for (let l = 0; l < 5; l++) {
      box(side, 'graphite', [0.402, 0.031, 0.023], [0.317 * i, 0.666 + 0.065 * l, 0.095])
    }
  }
  box(side, 'graphite', [1.489, 0.58, 0.116], [0, 1.8, 0.069], 0.055)
  for (let i = -6; i <= 6; i++) box(side, 'silver', [0.041, 0.51, 0.099], [i * 0.105, 1.8, 0.126])
  box(side, trim, [2.08, 0.192, 0.022], [0, 2.458, 0.044])
  label(side, 'T1', 1.06, 0.783, [0, 3.035, 0.042])
  for (const i of sides) {
    cable(side, 'gold', [[i * 0.996, 0.87, 0], [i * 1.002, 1.45, 0.123],
      [i * 1.002, 2.146, 0.133], [i * 0.971, 2.64, 0.035]], 0.027)
  }
  for (const y of [0.897, 2.665]) {
    box(tray, 'fabric', [1.404, 1.644, 0.078], [0, deck + y, -1.118], 0.032)
    for (const i of sides) {
      tube(tray, 'steel', [0.67 * i, deck + y - 0.77, -1.162],
        [-0.67 * i, deck + y + 0.77, -1.162], 0.046, 8)
    }
  }
  box(tray, 'white', [1.615, 0.105, 2.25], [0, roof - 0.036, 0], 0.042)
  const beam = deployed ? 3.53 : 1.156
  box(tray, 'white', [1.306, 0.228, 0.171], [0, roof + 0.064, beam], 0.028)
  box(tray, trim, [1.231, 0.023, 0.015], [0, roof - 0.024, beam + 0.086])
  label(tray, s < 0 ? '01   RELAY' : '02   DIRECT', 1.036, 0.156, [0, roof + 0.083, beam + 0.09])
  if (deployed) equipment(tray, trim, unloaded)
  laneLift(tray, deployed, trim)
}

function navigation(root) {
  const nav = group(root, 'Navigation and tracking', [0, roof, 0])
  box(nav, 'silver', [1.013, 0.148, 1.815], [0, 0.066, 0], 0.044)
  for (const s of sides) {
    const tracker = group(nav, 'Star tracker', [s * 1.165, 0.183, 0.295], [0, s * 0.56, 0])
    box(tracker, 'foil', [0.471, 0.344, 0.399], [0, 0, 0], 0.046)
    box(tracker, 'steel', [0.492, 0.079, 0.41], [0, -0.131, 0], 0.023)
    box(tracker, 'graphite', [0.335, 0.08, 0.058], [0, 0.005, 0.206], 0.018)
    for (const t of sides) cyl(tracker, t > 0 ? 'indicator' : 'amber', 0.025, 0.02,
      [0.113 * t, 0.004, 0.237], forward, 8)
    const lens = group(tracker, 'Baffle', [0, 0.126, 0.093], [-0.53, 0, 0])
    cyl(lens, 'graphite', 0.13, 0.328, [0, 0, 0.132], forward, 20, 0.175)
    cyl(lens, 'glass', 0.129, 0.01, [0, 0, 0.3], forward, 20)
    ring(lens, 'silver', 0.157, 0.014, [0, 0, 0.301], null, 18)
    cyl(nav, 'steel', 0.082, 0.249, [s * 1.254, 0.126, -0.793], null, 14)
    cyl(nav, 'silver', 0.02, 0.881, [s * 1.254, 0.659, -0.793], null, 8)
    cyl(nav, 'orange', 0.035, 0.145, [s * 1.254, 1.069, -0.793], null, 8)
    cable(nav, 'rubber', [[s * 0.129, 0.164, 0], [s * 0.81, 0.207, -0.222],
      [s * 1.241, 0.26, -0.096], [s * 1.165, 0.186, 0.172]], 0.025)
  }
  cyl(nav, 'graphite', 0.257, 0.277, [0, 0.256, -0.18], null, 24)
  cyl(nav, 'orange', 0.233, 0.08, [0, 0.412, -0.18])
  cyl(nav, 'titanium', 0.102, 0.394, [0, 0.504, -0.18], across, 18)
  const dish = group(nav, 'Cruise antenna', [0, 0.607, -0.123], [0.719, 0, 0.37])
  cyl(dish, 'steel', 0.082, 0.212, [0, 0.034, 0], null, 12)
  const profile = [[0.043, 0.07], [0.248, 0.116], [0.411, 0.18], [0.509, 0.249],
    [0.512, 0.287], [0.41, 0.22], [0.24, 0.147], [0.041, 0.102]]
  mesh(dish, new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r, y)), 32), 'white')
  ring(dish, 'silver', 0.51, 0.014, [0, 0.27, 0], forward)
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3
    tube(dish, 'steel', [0.455 * Math.cos(a), 0.243, 0.455 * Math.sin(a)], [0, 0.561, 0], 0.012, 6)
  }
  cyl(dish, 'gold', 0.071, 0.145, [0, 0.547, 0], null, 14, 0.045)
}

export function lander(deployed = true, unloaded = false) {
  const root = group(null, 'T1 communications lander')
  propulsion(root)
  for (let i = 0; i < 4; i++) leg(root, Math.PI / 4 + i * halfPi)
  for (const s of sides) {
    rack(root, s, deployed, unloaded)
    solarWing(root, s, deployed)
  }
  navigation(root)
  return root
}

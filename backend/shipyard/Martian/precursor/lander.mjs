import * as T from 'three'
import { group, mesh, box, cyl, tube, cable, ring, label } from './kit.mjs'

const halfPi = Math.PI / 2
const across = [0, 0, halfPi]
const forward = [halfPi, 0, 0]
const sides = [-1, 1]
const deck = 2.31
const roof = deck + 3.60
const tiers = [0, 0.68, 1.36, 2.24, 2.92]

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

// Identical bays and legs share geometry in the unbatched GLB hierarchy.
function radialCopies(parent, prototype, count, offset) {
  for (let i = 0; i < count; i++) {
    const part = i ? prototype.clone() : prototype
    part.rotation.y = offset + i * 2 * Math.PI / count
    parent.add(part)
  }
}

// Keep the exit plane and axes coincident with the eight plumes in the descent shot.
function engine() {
  const bay = group(null, 'Descent engine')
  const bell = group(bay, 'Expansion bell', [0, 0.63, 1.23])
  // One continuous wall from the inner throat, around the rolled lip and up the skirt.
  const contour = [[0.078, 0.341], [0.089, 0.282], [0.133, 0.208], [0.198, 0.104],
    [0.236, 0], [0.252, 0], [0.252, 0.015], [0.244, 0.019], [0.212, 0.111],
    [0.147, 0.218], [0.102, 0.288], [0.098, 0.341]]
  mesh(bell, new T.LatheGeometry(contour.map(([r, y]) => new T.Vector2(r, y)), 24), 'graphite')
  cyl(bell, 'black', 0.079, 0.01, [0, 0.333, 0], null, 16)
  cyl(bell, 'titanium', 0.102, 0.063, [0, 0.3715, 0], null, 16, 0.144)
  cyl(bell, 'steel', 0.144, 0.154, [0, 0.48, 0], null, 16)
  cyl(bell, 'mli', 0.164, 0.137, [0, 0.62, 0], null, 16)
  for (const [r, y, h] of [[0.255, 0.01, 0.014], [0.219, 0.112, 0.013],
    [0.114, 0.293, 0.018], [0.157, 0.407, 0.021], [0.177, 0.556, 0.027]]) {
    mesh(bell, new T.CylinderGeometry(r, r, h, 24, 1, true), 'titanium', [0, y, 0])
  }
  for (const s of sides) {
    const pin = [s * 0.167, 1.095, 1.23]
    cyl(bay, 'silver', 0.061, 0.092, pin, across, 12)
    cyl(bay, 'graphite', 0.031, 0.034, [s * 0.218, 1.095, 1.23], across, 6)
    tube(bay, 'steel', pin, [s * 0.235, 1.414, 0.895], 0.029, 8)
    tube(bay, 'silver', pin, [s * 0.117, 1.451, 1.668], 0.026, 8)
    // Supply and return lines loop around the trunnions to a valve on the outer frame.
    cable(bay, s < 0 ? 'gold' : 'silver', [[s * 0.103, 1.192, 1.314],
      [s * 0.159, 1.182, 1.465], [s * 0.123, 1.231, 1.659],
      [s * 0.048, 1.371, 1.744]], 0.019)
    cyl(bay, 'steel', 0.037, 0.068, [s * 0.048, 1.369, 1.744], null, 6)
    box(bay, 'silver', [0.053, 0.61, 0.062], [s * 0.129, 1.777, 1.799])
  }
  box(bay, 'steel', [0.32, 0.087, 0.201], [0, 1.453, 1.731])
  box(bay, 'foil', [0.172, 0.218, 0.213], [0, 1.597, 1.757], 0.022)
  cyl(bay, 'gold', 0.053, 0.066, [0, 1.59, 1.886], forward, 8)
  cable(bay, 'rubber', [[0, 1.59, 1.91], [0, 1.616, 1.975], [0.052, 1.87, 1.981],
    [0.021, 2.078, 1.894]], 0.013)
  return bay
}

// Keep wrinkles at a similar scale on wide shutters and around tank circumferences.
function wrapBlanket(part, sheets, offset = 0) {
  const uv = part.geometry.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * sheets + offset)
}

// Foil-covered reservoirs sit behind each truss, leaving the engine bays between them.
function reservoir() {
  const frame = group(null, 'Shield segment')
  rim(frame)
  const tank = group(frame, 'Insulated reservoir', [0, 1.653, 1.49], across)
  const shape = [[0.037, -0.557], [0.182, -0.513], [0.316, -0.414], [0.383, -0.278],
    [0.39, 0.278], [0.316, 0.414], [0.182, 0.513], [0.037, 0.557]]
  const shell = new T.LatheGeometry(shape.map(([r, y]) => new T.Vector2(r, y)), 20)
  wrapBlanket(mesh(tank, shell, 'mli'), 2)
  for (const s of sides) {
    mesh(tank, new T.CylinderGeometry(0.396, 0.396, 0.041, 20, 1, true), 'steel', [0, s * 0.235, 0])
    cyl(tank, 'gold', 0.079, 0.093, [0, s * 0.57, 0], null, 10)
    tube(frame, 'titanium', [s * 0.678, 2.064, 1.91], [s * 0.542, 1.421, 1.734], 0.038, 8)
    tube(frame, 'silver', [s * 0.661, 2.056, 1.949], [s * 0.163, 1.473, 1.923], 0.025, 8)
    tube(frame, 'steel', [s * 0.519, 1.438, 1.753], [s * 0.16, 1.473, 1.923], 0.032, 8)
    box(frame, 'titanium', [0.146, 0.099, 0.104], [s * 0.67, 2.019, 1.922])
    cyl(frame, 'graphite', 0.028, 0.022, [s * 0.67, 2.017, 1.976], forward, 6)
    tube(frame, 'silver', [s * 0.551, 1.405, 1.732], [s * 0.369, 1.21, 0.836], 0.032, 8)
    cable(frame, 'gold', [[s * 0.602, 1.657, 1.49], [s * 0.627, 1.438, 1.547],
      [s * 0.47, 1.273, 1.635], [s * 0.175, 1.225, 1.58], [s * 0.082, 1.292, 1.494]], 0.017)
  }
  box(frame, 'silver', [1.202, 0.077, 0.096], [0, 1.424, 1.731])
  box(frame, 'steel', [0.361, 0.065, 0.075], [0, 1.477, 1.917])
  box(frame, 'steel', [0.2, 0.104, 0.13], [0, 1.269, 1.49], 0.012)
  return frame
}

function propulsion(root) {
  const body = group(root, 'Octagonal propulsion deck')
  const octagon = [0, Math.PI / 8, 0]
  cyl(body, 'tile', 0.804, 0.28, [0, 1.09, 0], octagon, 8, 0.973)
  cyl(body, 'foil', 0.97, 0.815, [0, 1.637, 0], octagon, 8, 1.159)
  cyl(body, 'graphite', 1.87, 0.055, [0, 2.054, 0], octagon, 8)
  cyl(body, 'black', 2.087, 0.19, [0, 2.166, 0], octagon, 8)
  cyl(body, 'steel', 2.05, 0.05, [0, 2.285, 0], octagon, 8)
  const radar = group(body, 'Doppler altimeter', [0, 0.958, 0])
  cyl(radar, 'steel', 0.525, 0.067, [0, 0, 0], null, 16)
  for (let i = 0; i < 3; i++) {
    const head = group(radar, 'Radar horn', [0, 0, 0], [0, i * 2 * Math.PI / 3, 0])
    cyl(head, 'titanium', 0.155, 0.153, [0, -0.08, 0.278], [-0.43, 0, 0], 14, 0.105)
    cyl(head, 'black', 0.126, 0.035, [0, -0.144, 0.308], [-0.43, 0, 0], 14)
  }
  radialCopies(body, engine(), 8, Math.PI / 8)
  radialCopies(body, reservoir(), 8, 0)
  for (const s of sides) {
    const frame = group(body, 'Landing cameras', [0, 0, 0], [0, s < 0 ? Math.PI : 0, 0])
    box(frame, 'silver', [0.512, 0.247, 0.068], [0, 1.665, 1.92], 0.016)
    label(frame, 'T1', 0.302, 0.177, [0, 1.671, 1.957])
    for (const t of sides) {
      box(frame, 'graphite', [0.125, 0.123, 0.13], [t * 0.339, 1.81, 1.956])
      cyl(frame, 'titanium', 0.058, 0.063, [t * 0.339, 1.81, 2.026], forward, 12)
      cyl(frame, t < 0 ? 'glass' : 'light', 0.043, 0.012, [t * 0.339, 1.81, 2.056], forward, 12)
    }
    const wing = group(body, 'Solar brace sockets', [0, 0, 0], [0, s * halfPi, 0])
    for (const t of sides) {
      tube(wing, 'titanium', [t * 0.31, 1.807, 1.958], [t * 0.17, 2.054, 1.944], 0.039, 8)
      box(wing, 'steel', [0.21, 0.19, 0.111], [t * 0.31, 1.807, 1.96], 0.019)
      cyl(wing, 'titanium', 0.081, 0.145, [t * 0.31, 1.807, 1.998], forward, 8)
    }
  }
}

function landingLeg() {
  const leg = group(null, 'Articulated landing outrigger')
  const foot = group(leg, 'Crush pad and ankle bearing', [0, 0, 3.035])
  cyl(foot, 'graphite', 0.313, 0.034, [0, 0.017, 0], null, 20, 0.355)
  cyl(foot, 'titanium', 0.355, 0.053, [0, 0.06, 0], null, 16, 0.359)
  cyl(foot, 'steel', 0.325, 0.021, [0, 0.092, 0], null, 16)
  cyl(foot, 'mli', 0.277, 0.049, [0, 0.127, 0], null, 16, 0.141)
  for (let j = 0; j < 8; j++) {
    const brace = group(foot, 'Pad rib', [0, 0, 0], [0, j * Math.PI / 4, 0])
    box(brace, 'silver', [0.015, 0.044, 0.251], [0, 0.133, 0.205], 0, [0.296, 0, 0])
    cyl(brace, 'graphite', 0.016, 0.018, [0, 0.108, 0.29], null, 6)
  }
  for (const s of sides) {
    box(foot, 'titanium', [0.053, 0.147, 0.165], [s * 0.095, 0.209, 0])
    cyl(foot, 'steel', 0.098, 0.076, [s * 0.098, 0.275, 0], across, 12)
  }
  cyl(foot, 'silver', 0.063, 0.322, [0, 0.275, 0], across, 12)
  cyl(foot, 'graphite', 0.033, 0.353, [0, 0.275, 0], across, 6)

  const pivot = [0, 1.765, 2.094]
  box(leg, 'titanium', [0.461, 0.287, 0.142], [0, 1.772, 1.967], 0.021)
  cyl(leg, 'steel', 0.12, 0.472, pivot, across, 16)
  cyl(leg, 'silver', 0.074, 0.57, pivot, across, 12)
  // Collinear ram and barrel, measured along the line between the two pivot pins.
  const ankle = [0, 0.275, 3.035]
  const damper = group(leg, 'Stroke sensor and accumulator', ankle,
    [Math.atan2(pivot[2] - ankle[2], pivot[1] - ankle[1]), 0, 0])
  for (const [finish, r, y, h] of [
    ['silver', 0.065, 0.331, 0.625], ['steel', 0.079, 0.2, 0.059],
    ['graphite', 0.088, 0.512, 0.083], ['titanium', 0.105, 1.13, 1.14],
    ['steel', 0.119, 0.608, 0.101], ['gold', 0.109, 0.696, 0.024],
    ['mli', 0.11, 1.173, 0.792], ['steel', 0.116, 1.583, 0.086],
  ]) cyl(damper, finish, r, h, [0, y, 0], null, 14)
  cyl(damper, 'steel', 0.041, 0.725, [0, 1.144, 0.17], null, 12)
  for (const y of [0.845, 1.443]) {
    cyl(damper, 'silver', 0.052, 0.043, [0, y, 0.17], null, 12)
    cyl(damper, 'silver', 0.117, 0.038, [0, y, 0], null, 14)
    box(damper, 'titanium', [0.053, 0.038, 0.087], [0, y, 0.133])
  }
  cable(damper, 'gold', [[0, 0.804, 0.17], [0.051, 0.732, 0.195],
    [0.088, 0.62, 0.166], [0.059, 0.605, 0.093]], 0.011)
  for (const s of sides) {
    const hinge = [0.592 * s, 1.424, 1.731]
    const tip = [0.142 * s, 0.275, 3.035]
    const point = t => hinge.map((v, i) => T.MathUtils.lerp(v, tip[i], t))
    tube(leg, 'silver', hinge, tip, 0.033, 10)
    tube(leg, 'steel', hinge, point(0.606), 0.049, 10)
    tube(leg, 'titanium', point(0.555), point(0.633), 0.056, 10)
    tube(leg, 'graphite', point(0.632), point(0.652), 0.05, 10)
    tube(leg, 'silver', point(0.367), [s * 0.208, 1.765, 2.094], 0.025, 8)
    cyl(leg, 'titanium', 0.068, 0.102, point(0.367), across, 10)
    cyl(leg, 'steel', 0.088, 0.145, hinge, across, 10)
    cyl(leg, 'graphite', 0.036, 0.172, hinge, across, 6)
    tube(leg, 'silver', [0.2 * s, 1.765, 2.094], [0.336 * s, 2.074, 1.938], 0.053, 8)
    cyl(leg, 'graphite', 0.041, 0.051, [0.296 * s, 1.765, 2.094], across, 6)
    cable(leg, s > 0 ? 'gold' : 'rubber', [[s * 0.29, 1.953, 1.919],
      [s * 0.315, 1.678, 2.216], [s * 0.188, 1.42, 2.392],
      [s * 0.131, 0.942, 2.663], [s * 0.098, 0.752, 2.743]], 0.014)
  }
  return leg
}

function solarWing(root, s, deployed) {
  const boom = group(root, s < 0 ? 'Port solar wing' : 'Starboard solar wing',
    [s * 1.72, 2.63, 0], [0, s > 0 ? 0 : Math.PI, 0])
  box(boom, 'graphite', [0.18, 0.37, 0.46], [-0.06, 0, 0], 0.045)
  cyl(boom, 'titanium', 0.113, 0.47, [0.043, 0, 0], forward, 16)
  const blade = group(boom, 'Five folding leaves', [deployed ? 0.64 : 0.073, 0, 0],
    [deployed ? s * 0.19 : 0, 0, 0])
  if (deployed) {
    for (const z of sides) {
      tube(boom, 'silver', [0.036, 0, 0.14 * z], [0.75, -s * 0.124 * z - 0.06, 0.67 * z], 0.05)
      tube(boom, 'graphite', [0.32, -0.823, 0.31 * z], [1.83, -s * 0.124 * z - 0.074, 0.67 * z], 0.037)
      const rail = group(blade, 'Telescoping rail', [0, -0.066, 0.675 * z])
      box(rail, 'silver', [4.98, 0.063, 0.054], [2.5, 0, 0])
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
      if (i === 4) {
        box(leaf, 'orange', [0.074, 0.071, 0.21], [0.477, 0, z * 0.928])
        box(leaf, 'silver', [0.046, 0.028, 1.959], [0.433 * z, -0.035, 0])
        tube(leaf, 'titanium', [-0.428, -0.042, z * 0.932], [0.428, -0.042, 0], 0.02, 6)
        box(leaf, 'graphite', [0.173, 0.048, 0.221], [-0.36, -0.042, z * 0.882])
        cable(leaf, 'gold', [[-0.29, -0.063, z * 0.842], [-0.185, -0.079, z * 0.691],
          [-0.228, -0.071, z * 0.35], [-0.39, -0.033, 0]], 0.013)
      }
    }
  }
}

function laneLift(parent, deployed, trim) {
  const lift = group(parent, 'Retractable gantry and lift')
  if (!deployed) {
    box(lift, 'silver', [1.51, 3.51, 0.07], [0, deck + 1.79, 1.132], 0.028)
    for (let i = 0; i < 6; i++) {
      const y = deck + 0.327 + 0.579 * i
      const panel = box(lift, 'mli', [1.45, 0.55, 0.08], [0, y, 1.196], 0.025)
      wrapBlanket(panel, 2.5, i * 0.37 + (trim === 'teal' ? 0.5 : 0))
      box(lift, trim, [0.046, 0.52, 0.02], [-0.52, y, 1.243])
      for (const t of sides) {
        box(lift, 'titanium', [1.425, 0.029, 0.037], [0, y + t * 0.247, 1.231])
        box(lift, 'steel', [0.053, 0.133, 0.034], [-0.52, y + t * 0.172, 1.241])
        cyl(lift, 'silver', 0.016, 0.018, [-0.52, y + t * 0.172, 1.267], forward, 6)
      }
      box(lift, 'steel', [0.105, 0.153, 0.026], [0.579, y, 1.243])
      for (const t of sides) cyl(lift, 'silver', 0.021, 0.023, [0.579, y + t * 0.043, 1.256], forward, 6)
    }
    box(lift, 'graphite', [0.722, 0.196, 0.032], [0.043, deck + 3.218, 1.241], 0.012)
    label(lift, '1 130 KG', 0.653, 0.154, [0.063, deck + 3.218, 1.259], null, '#eee8de')
    box(lift, 'white', [0.717, 0.313, 0.027], [0.043, deck + 2.648, 1.241], 0.01)
    label(lift, 'ARC', 0.531, 0.229, [0.043, deck + 2.648, 1.259])
    for (const i of sides) {
      for (const y of [0.177, 1.469]) {
        box(lift, 'steel', [0.121, 0.158, 0.381], [i * 0.705, deck + y, 1.391], 0.013)
      }
    }
  }
  for (const s of sides) {
    const x = s * 0.715
    const line = s * 0.782
    const reach = 2.27
    box(lift, 'steel', [0.117, 0.156, reach], [x, roof + 0.071, 1.19 - reach / 2])
    if (deployed) {
      box(lift, 'silver', [0.108, 0.125, 2.475], [x, roof + 0.064, 2.371])
      box(lift, trim, [0.11, 0.046, 0.42], [x, roof + 0.078, 3.32])
      tube(lift, 'steel', [x, roof - 0.586, 1.083], [x, roof, 2.02], 0.033)
      box(lift, 'graphite', [0.051, 0.041, 2.09], [x, roof + 0.127, 2.331])
      for (const z of [2.294, 3.53]) {
        cyl(lift, 'graphite', 0.122, 0.133, [x, roof + 0.071, z], across, 12)
        cyl(lift, 'gold', 0.061, 0.147, [x, roof + 0.071, z], across, 10)
        cyl(lift, 'silver', 0.034, 0.174, [x, roof + 0.071, z], across, 6)
        const drop = roof + 0.071 - 0.175
        const cable = group(lift, 'Lift cable', [line, roof + 0.071, z])
        cable.userData.drop = drop
        tube(cable, 'steel', [0, 0, 0], [0, -drop, 0], 0.012, 6)
        const ferrule = group(lift, 'Lift ferrule', [line, 0.167, z])
        tube(ferrule, trim, [0, 0.223, 0], [0, 0, 0], 0.022, 8)
      }
    }
  }

  // The ramp and its shallow lifting bed fold up together in front of the shutter.
  const bed = group(lift, 'Roll-off platform', deployed ? [0, 0.055, 2.912] : [0, deck + 0.81, 1.56],
    deployed ? null : [-halfPi, 0, 0])
  box(bed, 'graphite', [1.58, 0.04, 1.5], [0, 0.025, 0], 0.014)
  for (const s of sides) {
    box(bed, 'silver', [0.055, 0.022, 1.475], [s * 0.636, -0.006, 0])
    box(bed, 'steel', [0.047, 0.02, 1.265], [s * 0.32, -0.005, 0])
    for (const z of [-0.67, 0, 0.67]) {
      box(bed, trim, [0.096, 0.029, 0.096], [s * 0.638, -0.02, z])
      cyl(bed, 'black', 0.034, 0.018, [s * 0.638, -0.042, z], null, 6)
    }
    const z = s * 0.339
    box(bed, 'titanium', [1.239, 0.02, 0.163], [0, -0.022, z])
    for (let k = -3; k <= 3; k++) {
      cyl(bed, 'graphite', 0.053, 0.008, [0.165 * k, -0.034, z], null, 10)
    }
  }
  for (let i = 0; i < 16; i++) {
    box(bed, 'titanium', [1.514, 0.013, 0.072], [0, 0.045, (i - 7.5) * 0.093])
  }
  const toe = group(bed, 'Folding threshold', [0, 0.032, 0.75], [0.104, 0, 0])
  box(toe, 'titanium', [1.565, 0.034, 0.6], [0, 0, 0.3])
  for (let i = -2; i <= 2; i++) {
    box(toe, 'silver', [0.026, 0.014, 0.538], [0.28 * i, -0.019, 0.3])
    cyl(toe, 'graphite', 0.025, 0.081, [i * 0.28, 0, 0.011], across, 10)
  }
  for (const s of sides) {
    box(bed, 'silver', [0.049, 0.134, 1.502], [s * 0.782, 0.072, 0])
    tube(bed, trim, [s * 0.782, 0.24, -0.619], [s * 0.782, 0.24, 0.619], 0.026, 8)
    for (const z of [-0.619, 0, 0.619]) {
      tube(bed, 'silver', [s * 0.782, 0.09, z], [s * 0.782, 0.24, z], 0.024, 8)
    }
    for (let n = 0; n < 6; n++) {
      box(toe, 'graphite', [0.618, 0.008, 0.055], [s * 0.38, 0.02, 0.05 + n * 0.091])
    }
    box(toe, trim, [0.053, 0.021, 0.6], [s * 0.752, 0.022, 0.3])
  }
}

// Compact versions retain the wheelbase, stereo cameras and folded drive hardware.
function vehicle(parent, x, y, z, hauler = false) {
  const unit = group(parent, hauler ? 'Stowed service hauler' : 'Stowed micro rover', [x, y, z])
  const width = hauler ? 0.49 : 0.401
  const axle = hauler ? 0.338 : 0.244
  const r = hauler ? 0.159 : 0.125
  const top = hauler ? 0.415 : 0.292
  box(unit, 'silver', [width, top - 0.097, 2 * axle + 0.209], [0, (top + 0.097) / 2, 0], 0.034)
  box(unit, 'graphite', [width - 0.04, 0.058, 0.063], [0, 0.17, axle + 0.103])
  box(unit, 'mli', [width - 0.033, 0.042, axle * 2], [0, top + 0.021, -0.069])
  box(unit, 'black', [0.293, 0.098, 0.132], [0, top + 0.028, axle], 0.023)
  box(unit, 'silver', [0.137, 0.049, 0.025], [0, 0.168, axle + 0.138])
  box(unit, 'black', [0.093, 0.025, 0.01], [0, 0.168, axle + 0.148])
  if (hauler) {
    for (let k = -2; k <= 2; k++) box(unit, 'steel', [0.029, 0.104, 0.007], [k * 0.048, 0.3, axle + 0.105])
    box(unit, 'steel', [0.327, 0.085, 0.51], [0, 0.494, -0.121])
    box(unit, 'orange', [0.13, 0.116, 0.626], [0, 0.526, -0.128], 0.017)
  }
  for (const s of sides) {
    const offset = (hauler ? 0.29 : 0.24) * s
    cyl(unit, 'titanium', 0.043, 0.03, [s * 0.083, top + 0.028, axle + 0.073], forward, 10)
    cyl(unit, 'glass', 0.034, 0.025, [s * 0.083, top + 0.028, axle + 0.089], forward, 10)
    box(unit, 'light', [0.043, 0.018, 0.007], [s * 0.113, 0.226, axle + 0.106])
    box(unit, 'orange', [0.033, 0.108, 0.018], [s * (width / 2 - 0.044), top - 0.067, axle + 0.104])
    for (const end of sides) {
      cyl(unit, 'rubber', r, 0.09, [offset, r, end * axle], across, 16)
      cyl(unit, 'silver', r * 0.58, 0.018, [offset + s * 0.046, r, end * axle], across, 10)
    }
  }
}

function toolChest(parent, trim) {
  const chest = group(parent, 'Geology tool chest', [0.38, deck + 0.034, -0.52])
  box(chest, 'titanium', [0.694, 0.389, 0.93], [0, 0.195, 0], 0.036)
  box(chest, 'graphite', [0.68, 0.354, 0.032], [0, 0.202, 0.463])
  const pick = group(chest, 'Secured geology pick', [0, 0.194, 0.492])
  cyl(pick, 'orange', 0.021, 0.458, [0, 0, 0], across, 8)
  cyl(pick, 'rubber', 0.026, 0.156, [-0.184, 0, 0], across, 8)
  cyl(pick, 'steel', 0.042, 0.117, [0.216, -0.04, 0], null, 8)
  cyl(pick, 'silver', 0.04, 0.116, [0.216, 0.076, 0], null, 8, 0.004)
  for (const s of sides) box(pick, trim, [0.027, 0.085, 0.059], [s * 0.139, 0, 0])
}

function power(parent, trim, x) {
  const pod = group(parent, 'Solar power cartridge', [x, deck + tiers[1] + 0.034, 0.43])
  box(pod, 'silver', [0.714, 0.485, 1.17], [0, 0.29, -0.04], 0.035)
  box(pod, 'graphite', [0.694, 0.419, 0.058], [0, 0.289, 0.554], 0.022)
  cyl(pod, 'gold', 0.177, 0.048, [0, 0.297, 0.573], forward, 16)
  cyl(pod, 'black', 0.147, 0.05, [0, 0.297, 0.581], forward, 16)
  cyl(pod, trim, 0.078, 0.019, [0, 0.297, 0.608], forward, 12)
  label(pod, 'PV', 0.114, 0.07, [0, 0.297, 0.62], null, '#ffffff')
  for (const t of sides) {
    box(pod, trim, [0.038, 0.427, 0.023], [0.26 * t, 0.29, 0.588])
    for (const z of sides) cyl(pod, 'rubber', 0.082, 0.052, [0.341 * t, 0.082, 0.4 * z], across, 12)
    tube(pod, 'steel', [0.27 * t, 0.554, -0.52], [-0.27 * t, 0.554, 0.52], 0.024, 8)
    cyl(pod, 'silver', 0.043, 0.044, [0.26 * t, 0.291, 0.602], forward, 6)
  }
}

function container(parent, trim, name, code, x, tier, width, height, depth) {
  const pod = group(parent, name, [x, deck + tiers[tier] + 0.034 + height / 2, 1.059])
  const flyer = name === 'Flight case'
  box(pod, flyer ? 'steel' : 'titanium', [width, flyer ? height : height - 0.026, depth - 0.083], [0, flyer ? 0 : -0.013, -(depth + 0.083) / 2], 0.032)
  box(pod, flyer ? 'foil' : 'fabric', [width - 0.021, height - 0.043, 0.097], [0, 0, -0.084], 0.032)
  const plate = width - 0.185
  box(pod, 'graphite', [plate, 0.204, 0.047], [0, 0, -0.041], 0.022)
  label(pod, code, plate - 0.036, 0.139, [0, 0, -0.015], null, '#fbf8ef')
  for (const t of sides) {
    const strap = t * (width / 2 - 0.052)
    if (flyer) {
      box(pod, 'graphite', [0.197, 0.041, 0.034], [0, t * 0.158, -0.032])
      box(pod, 'silver', [0.13, 0.021, 0.021], [0, t * 0.155, -0.019])
    } else {
      box(pod, 'steel', [0.053, 0.022, depth - 0.26], [t * 0.219, height / 2 - 0.011, -(depth + 0.083) / 2])
      for (const y of sides) cyl(pod, 'graphite', 0.018, 0.019, [t * 0.264, y * (height / 2 - 0.07), -0.012], forward, 6)
    }
    box(pod, 'steel', [0.049, height - 0.015, 0.078], [strap, 0, -0.065])
    box(pod, 'silver', [0.062, 0.089, 0.039], [strap, 0, -0.02])
    box(pod, trim, [width - 0.018, 0.044, 0.037], [0, t * (height / 2 - 0.07), -0.027])
    cyl(pod, 'graphite', 0.017, 0.017, [strap, 0, -0.009], forward, 6)
  }
  if (name === 'Radio hut') {
    box(pod, 'steel', [0.373, 0.105, 0.052], [0, -0.209, -0.041])
    for (const t of sides) {
      cyl(pod, 'gold', 0.043, 0.031, [t * 0.119, -0.209, -0.022], forward, 10)
      cyl(pod, 'black', 0.028, 0.03, [t * 0.119, -0.209, -0.019], forward, 10)
      box(pod, 'graphite', [0.384, 0.024, 0.031], [0, 0.198 + t * 0.037, -0.026])
    }
  }
}

function equipment(parent, trim, unloaded) {
  const stationed = unloaded === true // The rolling phase only releases the lead rover and hauler.
  for (const y of tiers) {
    box(parent, 'steel', [1.528, 0.03, 2.114], [0, deck + y + 0.019, 0.018])
    box(parent, 'silver', [1.526, 0.028, 0.04], [0, deck + y + 0.019, 1.074])
  }
  // The first rover and hauler roll out before either station is lowered.
  const floor = deck + 0.034
  if (!unloaded) {
    vehicle(parent, -0.38, floor, 0.656)
    vehicle(parent, 0.38, floor, 0.56, true)
  }
  vehicle(parent, -0.38, floor, -0.51, true)
  toolChest(parent, trim)
  for (const s of sides) {
    const x = s * 0.38
    vehicle(parent, x, floor + tiers[1], -0.622)
    if (!stationed) power(parent, trim, x)
  }
  for (const y of [0, 0.406]) vehicle(parent, 0.38, floor + tiers[2] + y, -0.523)
  box(parent, 'steel', [0.759, 0.013, 0.936], [0.384, floor + tiers[2] + 0.3995, -0.576])
  if (stationed) {
    for (const x of [-0.64, -0.12, 0.12, 0.64]) {
      box(parent, 'silver', [0.032, 0.026, 1.254], [x, floor + tiers[1] + 0.013, 0.43])
      box(parent, trim, [0.046, 0.031, 0.081], [x, floor + tiers[1] + 0.016, 1.022])
    }
  } else {
    container(parent, trim, 'Radio hut', 'RF', 0.38, 2, 0.75, 0.8, 1)
    container(parent, trim, 'Technician cradle', 'B1  /  01', -0.38, 2, 0.75, 0.5, 2)
    container(parent, trim, 'Flight case', 'A1', 0.38, 3, 0.47, 0.6, 1.4)
  }
  container(parent, trim, 'Technician cradle', 'B1  /  02', -0.38, 3, 0.75, 0.5, 2)
  for (const i of [-1, 0, 1]) container(parent, trim, 'Flight case', 'A1', 0.5 * i, 4, 0.47, 0.6, 1.4)
}

function rack(root, s, deployed, unloaded) {
  const tray = group(root, s < 0 ? 'Primary relay tray' : 'Direct link tray', [0.813 * s, 0, 0])
  const trim = s < 0 ? 'orange' : 'teal'
  box(tray, 'graphite', [1.6, 3.59, 0.055], [0, deck + 1.795, -1.07])
  for (const i of sides) {
    box(tray, 'silver', [0.044, 3.6, 2.168], [i * 0.785, deck + 1.8, 0])
    box(tray, 'steel', [0.05, 3.6, 0.088], [i * 0.787, deck + 1.8, 1.09])
    for (const y of tiers) {
      box(tray, trim, [0.054, 0.125, 0.035], [i * 0.785, deck + y + 0.073, 1.147])
      cyl(tray, 'silver', 0.019, 0.026, [i * 0.785, deck + y + 0.07, 1.163], forward, 6)
    }
  }
  const side = group(tray, 'Radiators and tie-downs', [s * 0.816, deck, 0], [0, s * halfPi, 0])
  for (const [y, h] of [[0.678, 1.307], [1.8, 0.823], [2.92, 1.286]]) {
    wrapBlanket(box(side, 'mli', [2.077, h, 0.071], [0, y, 0], 0.028), 2.077 / h, y)
    for (const i of sides) {
      box(side, 'steel', [0.067, h - 0.037, 0.108], [0.867 * i, y, 0.049])
      for (const j of sides) {
        cyl(side, 'silver', 0.053, 0.031, [0.867 * i, y + j * (h / 2 - 0.098), 0.108], forward, 6)
      }
    }
  }
  box(side, 'steel', [1.316, 0.699, 0.04], [0, 0.838, 0.047], 0.018)
  for (const i of sides) {
    box(side, 'silver', [0.606, 0.617, 0.04], [0.317 * i, 0.838, 0.073], 0.021)
    box(side, trim, [0.428, 0.022, 0.018], [0.317 * i, 1.058, 0.095])
    for (let l = 0; l < 5; l++) {
      box(side, 'graphite', [0.402, 0.031, 0.023], [0.317 * i, 0.666 + 0.065 * l, 0.095])
    }
  }
  box(side, 'graphite', [1.489, 0.58, 0.116], [0, 1.8, 0.069], 0.055)
  for (let i = -6; i <= 6; i++) box(side, 'silver', [0.041, 0.51, 0.099], [i * 0.105, 1.8, 0.126])
  box(side, 'silver', [1.526, 0.831, 0.06], [0, 2.998, 0.058], 0.012)
  box(side, 'white', [1.473, 0.787, 0.031], [0, 2.998, 0.094], 0.013)
  box(side, trim, [1.456, 0.054, 0.012], [0, 2.664, 0.114])
  label(side, 'T1', 0.674, 0.452, [0, 3.044, 0.113])
  for (const i of sides) {
    for (const t of sides) {
      const x = i * (0.949 + t * 0.021)
      cable(side, t < 0 ? 'rubber' : 'gold', [[x, 0.87, 0], [x, 1.173, 0.089],
        [x, 2.146, 0.113], [x, 2.589, 0.107], [i * 0.854, 2.724, 0.035]], 0.013)
    }
    for (const y of [1.227, 1.838, 2.42]) {
      box(side, 'titanium', [0.131, 0.033, 0.046], [i * 0.908, y, 0.126])
    }
    for (const y of [2.76, 3.016, 3.283]) {
      cyl(side, 'steel', 0.019, 0.012, [i * 0.66, y, 0.112], forward, 6)
    }
  }
  for (const y of [0.897, 2.665]) {
    box(tray, 'mli', [1.404, 1.644, 0.078], [0, deck + y, -1.118], 0.032)
    box(tray, 'steel', [0.377, 0.293, 0.079], [0, deck + y, -1.198], 0.028)
    cyl(tray, trim, 0.112, 0.058, [0, deck + y, -1.231], forward, 12)
    cyl(tray, 'graphite', 0.077, 0.036, [0, deck + y, -1.252], forward, 6)
    for (const i of sides) {
      tube(tray, 'steel', [0.67 * i, deck + y - 0.77, -1.162],
        [-0.67 * i, deck + y + 0.77, -1.162], 0.046, 8)
    }
  }
  box(tray, 'titanium', [1.615, 0.05, 2.25], [0, roof - 0.01, 0], 0.022)
  const beam = deployed ? 3.53 : 1.156
  box(tray, 'titanium', [1.306, 0.214, 0.143], [0, roof + 0.064, beam], 0.014)
  box(tray, 'silver', [1.114, 0.173, 0.013], [0, roof + 0.076, beam + 0.079])
  for (const i of sides) {
    box(tray, 'steel', [0.084, 0.207, 0.163], [i * 0.598, roof + 0.064, beam])
    cyl(tray, 'silver', 0.027, 0.015, [i * 0.598, roof + 0.063, beam + 0.085], forward, 6)
  }
  box(tray, trim, [1.11, 0.021, 0.017], [0, roof - 0.024, beam + 0.079])
  label(tray, s < 0 ? '01   RELAY' : '02   DIRECT', 0.914, 0.134, [0, roof + 0.083, beam + 0.09])
  if (deployed) equipment(tray, trim, unloaded)
  laneLift(tray, deployed, trim)
}

function navigation(root) {
  const nav = group(root, 'Navigation and tracking', [0, roof, 0])
  box(nav, 'silver', [1.013, 0.148, 1.815], [0, 0.066, 0], 0.044)
  for (const s of sides) {
    box(nav, 'steel', [0.527, 0.096, 0.81], [s * 1.165, 0.047, -0.337], 0.022)
    box(nav, 'foil', [0.48, 0.11, 0.507], [s * 1.165, 0.116, -0.368], 0.022)
    for (const t of sides) box(nav, 'titanium', [0.037, 0.029, 0.521], [s * 1.165 + t * 0.167, 0.171, -0.368])
    const tracker = group(nav, 'Star tracker', [s * 1.165, 0.183, 0.295], [0, s * 0.56, 0])
    box(tracker, 'mli', [0.471, 0.344, 0.399], [0, 0, 0], 0.046)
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
    cyl(nav, 'gold', 0.031, 0.145, [s * 1.254, 1.069, -0.793], null, 8)
    cyl(nav, 'light', 0.036, 0.039, [s * 1.254, 1.121, -0.793], null, 8)
    cable(nav, 'rubber', [[s * 0.129, 0.164, 0], [s * 0.81, 0.207, -0.222],
      [s * 1.241, 0.26, -0.096], [s * 1.165, 0.186, 0.172]], 0.025)
  }
  cyl(nav, 'graphite', 0.257, 0.277, [0, 0.256, -0.18], null, 24)
  cyl(nav, 'titanium', 0.233, 0.08, [0, 0.412, -0.18])
  cyl(nav, 'titanium', 0.102, 0.394, [0, 0.504, -0.18], across, 18)
  const dish = group(nav, 'Cruise antenna', [0, 0.607, -0.123], [0.719, 0, 0.37])
  cyl(dish, 'steel', 0.082, 0.212, [0, 0.034, 0], null, 12)
  const profile = [[0.043, 0.07], [0.248, 0.116], [0.411, 0.18], [0.509, 0.249],
    [0.512, 0.287], [0.41, 0.22], [0.24, 0.147], [0.041, 0.102]]
  mesh(dish, new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r, y)), 32), 'white')
  ring(dish, 'silver', 0.51, 0.014, [0, 0.27, 0], forward)
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4
    tube(dish, 'titanium', [0, 0.016, 0], [0.49 * Math.cos(a), 0.233, 0.49 * Math.sin(a)], 0.012, 6)
  }
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3
    tube(dish, 'steel', [0.455 * Math.cos(a), 0.243, 0.455 * Math.sin(a)], [0, 0.561, 0], 0.012, 6)
  }
  cyl(dish, 'gold', 0.071, 0.145, [0, 0.547, 0], null, 14, 0.045)
}

export function lander(deployed = true, unloaded = false) {
  const root = group(null, 'T1 communications lander')
  propulsion(root)
  radialCopies(root, landingLeg(), 4, Math.PI / 4)
  for (const s of sides) {
    rack(root, s, deployed, unloaded)
    solarWing(root, s, deployed)
  }
  navigation(root)
  return root
}

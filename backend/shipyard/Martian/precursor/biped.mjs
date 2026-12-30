import * as T from 'three'
import { box, cable, cyl, group, label, mesh, tube } from './kit.mjs'

const across = [0, 0, Math.PI / 2]
const forward = [Math.PI / 2, 0, 0]

// Loft rounded rectangular sections defined by height, half width, half depth and Z offset.
// Flat central lands give the instrument panels and markings a mounting surface.
function shell(parent, finish, sections) {
  const vertices = [], indices = [], uv = []
  const count = 20
  sections.forEach(([y, w, d, z = 0], row) => {
    for (let i = 0; i < count; i++) {
      const angle = (Math.floor(i / 5) + i % 5 / 4) * Math.PI / 2
      const sx = i < 5 || i >= 15 ? 1 : -1
      const sz = i < 10 ? 1 : -1
      vertices.push(w * (.55 * sx + .45 * Math.cos(angle)), y, z + d * (.46 * sz + .54 * Math.sin(angle)))
      uv.push(i / count, row / (sections.length - 1))
      if (!row) continue
      const a = row * count + i, b = row * count + (i + 1) % count
      indices.push(a - count, a, b, a - count, b, b - count)
    }
  })
  const top = (sections.length - 1) * count
  for (let i = 1; i < count - 1; i++) {
    indices.push(0, i, i + 1, top, top + i + 1, top + i)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return mesh(parent, geometry, finish)
}

// Local -Y follows the limb, preserving a separate reference frame for each actuator.
function link(parent, name, start, end) {
  const pivot = group(parent, name, start)
  const direction = new T.Vector3(...end).sub(pivot.position)
  pivot.quaternion.setFromUnitVectors(new T.Vector3(0, -1, 0), direction.normalize())
  return pivot
}

function hinge(parent, name, pos, side, radius, width) {
  const joint = group(parent, name, pos)
  cyl(joint, 'rubber', radius, width, [0, 0, 0], across)
  const face = side * width / 2
  cyl(joint, 'silver', radius * .9, .012, [face, 0, 0], across)
  cyl(joint, 'graphite', radius * .73, .008, [face + side * .008, 0, 0], across)
  cyl(joint, 'orange', radius * .54, .006, [face + side * .012, 0, 0], across)
  cyl(joint, 'steel', radius * .43, .008, [face + side * .016, 0, 0], across, 12)
  cyl(joint, 'black', radius * .2, .004, [face + side * .02, 0, 0], across, 6)
  cyl(joint, 'steel', radius * .64, .007, [-face, 0, 0], across, 16)
  cyl(joint, 'graphite', radius * .41, .005, [-face - side * .004, 0, 0], across, 12)
  for (let i = 0; i < 6; i++) {
    const phase = i * Math.PI / 3
    cyl(joint, 'silver', radius * .051, .004,
      [face + side * .012, radius * .637 * Math.cos(phase), radius * .637 * Math.sin(phase)], across, 6)
  }
  return joint
}

function boot(parent, side, ankle) {
  const foot = group(parent, 'Split traction sole', [ankle[0], 0, ankle[2]], [0, side * .15, 0])
  for (let i = 0; i < 9; i++) {
    box(foot, 'rubber', [i === 0 || i === 8 ? .114 : .135, .018, .022], [0, .009, -.075 + i * .032])
  }
  shell(foot, 'graphite', [[.012, .064, .141, .054], [.02, .073, .149, .054], [.04, .073, .149, .054], [.048, .063, .143, .054]])
  shell(foot, 'white', [[.044, .066, .062, .137], [.06, .069, .062, .137], [.081, .057, .041, .118], [.086, .038, .025, .109]])
  shell(foot, 'titanium', [[.042, .065, .083, -.012], [.092, .065, .082, -.01], [.113, .053, .054, .002]])
  box(foot, 'orange', [.073, .01, .006], [0, .054, .199])
  for (const z of [.085, .098, .111]) {
    box(foot, 'graphite', [.07, .007, .006], [0, .085, z], .002)
  }
  box(foot, 'black', [.076, .032, .008], [0, .079, -.093])
  hinge(foot, 'Ankle bearing', [0, ankle[1], 0], side, .049, .122)
}

function leg(parent, side) {
  const hip = [.098 * side, .946, 0]
  // The staggered stance maintains 421 mm thighs and 424 mm shins.
  const knee = side > 0 ? [.13188, .52647, -.0092] : [-.13188, .54466, .12255]
  const ankle = [.166 * side, .123, side > 0 ? -.135 : .094]
  const leg = group(parent, side > 0 ? 'Left leg' : 'Right leg')
  boot(leg, side, ankle)
  hinge(leg, 'Hip drive', hip, side, .081, .162)
  const thigh = link(leg, 'Femoral actuator', hip, knee)
  cyl(thigh, 'graphite', .06, .32, [0, -.198, 0], undefined, 14, .079)
  shell(thigh, 'white', [[-.324, .059, .053, .018], [-.305, .07, .062, .023],
    [-.146, .085, .092, .012], [-.09, .079, .091, .01], [-.082, .071, .08, .01]])
  shell(thigh, 'orange', [[-.328, .06, .055, .018], [-.313, .067, .06, .022]])
  tube(thigh, 'steel', [0, -.08, -.075], [0, -.327, -.048], .023)
  cable(thigh, 'gold', [[side * .046, -.043, -.051], [side * .076, -.161, -.066],
    [side * .066, -.3, -.046], [side * .041, -.37, -.042]], .007)
  box(thigh, 'steel', [.006, .107, .024], [side * .081, -.195, .009], 0, [0, 0, -side * .095])
  const hatch = group(thigh, 'Manual release', [0, -.236, .094], [.118, 0, 0])
  box(hatch, 'titanium', [.082, .045, .007], [0, 0, 0], .003)
  box(hatch, 'white', [.077, .04, .005], [0, 0, .003], .002)
  label(hatch, side > 0 ? 'L  /  04' : 'R  /  04', .053, .015, [0, .001, .006])
  const joint = hinge(leg, 'Knee drive', knee, side, .078, .147)
  shell(joint, 'white', [[-.072, .037, .024, .066], [-.025, .068, .036, .073],
    [.035, .067, .034, .073], [.064, .054, .029, .06]])
  box(joint, 'graphite', [.062, .009, .005], [0, .006, .109])
  const calf = link(leg, 'Tibial actuator', knee, ankle)
  cyl(calf, 'graphite', .043, .363, [0, -.224, 0], undefined, 16, .059)
  shell(calf, 'white', [[-.355, .042, .024, .037], [-.332, .052, .03, .039],
    [-.152, .068, .053, .036], [-.091, .063, .05, .035], [-.081, .055, .04, .033]])
  box(calf, 'orange', [.013, .151, .004], [side * .014, -.228, .0795], 0, [.116, 0, 0])
  for (const x of [-.041, .041]) {
    tube(calf, 'titanium', [x, -.083, -.033], [x, -.249, -.053], .019)
    tube(calf, 'silver', [x, -.244, -.052], [x, -.373, -.025], .011)
  }
  cable(calf, 'gold', [[0, -.062, -.041], [0, -.148, -.079], [0, -.277, -.065], [0, -.38, -.024]], .008)
  cyl(calf, 'steel', .046, .019, [0, -.361, 0], undefined, 16)
}

function hand(forearm, side, length) {
  const wrist = group(forearm, 'Rotary wrist', [0, -length, 0])
  cyl(wrist, 'rubber', .038, .049, [0, 0, 0])
  cyl(wrist, 'silver', .04, .011, [0, -.017, 0])
  const palm = group(wrist, 'Tactile gripper', [0, -.022, 0], [0, -side * .22, -.08 * side])
  box(palm, 'graphite', [.045, .076, .087], [0, -.038, 0], .009)
  box(palm, 'white', [.015, .059, .078], [side * .023, -.036, 0], .007)
  for (const z of [-.026, -.009, .009, .026]) {
    box(palm, 'steel', [.004, .031, .004], [side * .031, -.047, z])
  }
  const names = ['Little', 'Ring', 'Middle', 'Index', 'Thumb']
  names.forEach((name, i) => {
    const thumb = i === 4
    const origin = thumb ? [-side * .012, -.022, .036] : [0, -.075, (i - 1.5) * .023]
    let digit = group(palm, name, origin, thumb ? [-1.07, 0, -side * .74] : [(1.5 - i) * .081, 0, 0])
    const reach = [.073, .092, .101, .094, .08][i]
    const curl = thumb ? .12 : (side > 0 ? .42 : .22) - i * .044
    for (const proportion of [.44, .32, .24]) {
      digit.rotation.z -= side * curl
      const segment = reach * proportion
      cyl(digit, 'steel', .01, .02, [0, 0, 0], forward, 10)
      box(digit, 'black', [.018, segment, .017], [0, -segment / 2, 0])
      box(digit, 'white', [.009, segment - .009, .018], [side * .008, -segment / 2, 0], .003)
      if (proportion > .25) digit = group(digit, 'Phalanx', [0, -segment, 0])
    }
  })
}

function arm(parent, side) {
  const arm = group(parent, side > 0 ? 'Left manipulator' : 'Right manipulator')
  const shoulder = [side * .234, .374, 0]
  const elbow = [side * .296, .074, -.043]
  const wrist = side > 0 ? [.291, -.033, .208] : [-.306, -.177, .064]
  const drive = hinge(arm, 'Shoulder drive', shoulder, side, .083, .197)
  shell(drive, 'white', [[.01, .097, .093], [.042, .098, .099], [.084, .079, .076],
    [.102, .046, .054], [.104, .031, .039]])
  shell(drive, 'orange', [[-.007, .095, .092], [.009, .098, .095]])
  box(drive, 'graphite', [.058, .015, .008], [0, .036, .098])
  box(drive, 'light', [.046, .007, .006], [0, .036, .104])
  const upper = link(arm, 'Upper arm', shoulder, elbow)
  cyl(upper, 'steel', .043, .21, [0, -.162, 0])
  shell(upper, 'white', [[-.235, .042, .047, .01], [-.226, .053, .056, .01],
    [-.111, .062, .066, .003], [-.095, .055, .061, .003]])
  for (const y of [-.185, -.17, -.155]) {
    box(upper, 'graphite', [.043, .006, .005], [0, y, .066])
  }
  cable(upper, 'gold', [[side * .029, -.057, -.036], [side * .052, -.139, -.063],
    [side * .044, -.231, -.066], [side * .04, -.294, -.03]], .007)
  hinge(arm, 'Elbow drive', elbow, side, .055, .114)
  const lower = link(arm, 'Wrist actuator', elbow, wrist)
  cyl(lower, 'graphite', .033, .23, [0, -.133, 0], undefined, 16, .045)
  shell(lower, 'white', [[-.229, .039, .043], [-.219, .047, .05],
    [-.116, .064, .068, .003], [-.072, .062, .066, .004], [-.061, .052, .055, .005]])
  cyl(lower, 'orange', .042, .011, [0, -.234, 0])
  tube(lower, 'titanium', [0, -.073, -.062], [0, -.216, -.046], .01)
  const panel = group(lower, 'Wrist telemetry', [side * .058, -.122, 0], [0, side * Math.PI / 2, -side * .117])
  box(panel, 'graphite', [.055, .072, .019], [0, 0, 0], .007)
  box(panel, 'glass', [.043, .05, .003], [0, .004, .01])
  for (const x of [-.011, 0, .011]) box(panel, x > 0 ? 'amber' : 'indicator', [.007, .004, .003], [x, -.026, .01])
  hand(lower, side, new T.Vector3(...wrist).distanceTo(lower.position))
}

function optics(parent) {
  const head = group(parent, 'Optical turret', [0, .52, .026], [-.048, .154, 0])
  shell(head, 'steel', [[.003, .059, .066, .005], [.034, .088, .089], [.145, .097, .104]])
  shell(head, 'white', [[.015, .062, .058, .031], [.039, .085, .08, .021],
    [.056, .096, .097, .011], [.064, .094, .096, .011]])
  shell(head, 'black', [[.063, .092, .094, .006], [.077, .102, .108, .005],
    [.139, .103, .108, .005], [.157, .095, .107]])
  shell(head, 'glass', [[.078, .096, .102, .009], [.085, .102, .111, .008],
    [.131, .102, .111, .008], [.141, .094, .102, .009]])
  shell(head, 'white', [[.147, .105, .117, .006], [.159, .108, .123, .005],
    [.195, .094, .104, -.004], [.213, .064, .072, -.015], [.217, .046, .051, -.018]])
  box(head, 'black', [.083, .023, .009], [0, .109, .119], .004)
  box(head, 'indicator', [.062, .004, .003], [0, .109, .124])
  for (const side of [-1, 1]) {
    const lens = group(head, 'Stereo camera', [.057 * side, .107, .117])
    cyl(lens, 'black', .022, .011, [0, 0, 0], forward)
    cyl(lens, 'silver', .017, .004, [0, 0, .006], forward)
    cyl(lens, 'glass', .014, .006, [0, 0, .008], forward)
    cyl(lens, 'black', .009, .003, [0, 0, .011], forward, 16)
    cyl(lens, 'indicator', .003, .002, [-.003, .004, .013], forward, 10)
    cyl(head, 'graphite', .048, .021, [.103 * side, .105, -.021], across)
    cyl(head, 'white', .042, .015, [.116 * side, .105, -.021], across)
    box(head, 'orange', [.006, .048, .014], [.124 * side, .105, -.021], .002)
    for (let i = 0; i < 3; i++) {
      box(head, 'graphite', [.004, .016, .007], [side * (.038 + i * .008), .049, .104], 0, [.31, 0, .3 * side])
    }
    cable(head, 'gold', [[side * .045, -.051, -.024], [side * .068, -.012, -.046], [side * .071, .054, -.024]], .005)
  }
}

function backpack(parent) {
  const pack = group(parent, 'Battery and thermal control', [0, .305, -.159])
  box(pack, 'graphite', [.235, .318, .11], [0, 0, 0], .021)
  box(pack, 'white', [.194, .282, .051], [0, .006, -.047], .02)
  box(pack, 'black', [.15, .114, .011], [0, .073, -.072], .005)
  for (let i = 0; i < 9; i++) {
    box(pack, 'silver', [.143, .005, .016], [0, .025 + .012 * i, -.078], 0, [.34, 0, 0])
  }
  label(pack, 'T1', .083, .045, [0, -.049, -.072], [0, Math.PI, 0])
  for (const side of [-1, 1]) {
    box(pack, 'white', [.041, .296, .091], [.108 * side, 0, 0], .015)
    box(pack, 'orange', [.043, .033, .093], [.108 * side, .066, 0], .006)
    cable(pack, 'gold', [[.12 * side, -.105, 0], [.14 * side, -.16, .033],
      [.115 * side, -.195, .085], [.095 * side, -.19, .132]], .009)
  }
  cyl(pack, 'black', .013, .048, [-.09, .165, 0])
  tube(pack, 'steel', [-.09, .18, 0], [-.092, .281, -.008], .005)
}

function torso(parent) {
  const core = group(parent, 'Spinal drive')
  shell(core, 'graphite', [[.878, .066, .056], [.933, .104, .093], [1.021, .141, .095], [1.064, .112, .079]])
  shell(core, 'white', [[.91, .055, .046, .054], [.972, .118, .063, .055],
    [1.027, .14, .08, .036], [1.049, .128, .08, .028]])
  box(core, 'black', [.104, .027, .009], [0, 1.009, .117], .004)
  box(core, 'orange', [.064, .007, .004], [0, 1.009, .122])
  for (let i = 0; i < 5; i++) {
    cyl(core, 'rubber', .089, .024, [0, 1.056 + i * .031, 0])
    cyl(core, 'titanium', .081, .01, [0, 1.071 + i * .031, 0])
  }
  const chest = group(parent, 'Instrument housing', [0, 1.06, 0], [.035, .104, 0])
  shell(chest, 'graphite', [[.115, .112, .094], [.165, .146, .104], [.338, .175, .108], [.443, .127, .077]])
  shell(chest, 'white', [[.168, .115, .109, .008], [.184, .138, .12, .009],
    [.313, .18, .136, .006], [.386, .175, .136, .006], [.433, .133, .106], [.446, .107, .091]])
  label(chest, 'ARC', .12, .048, [0, .348, .143])
  box(chest, 'graphite', [.143, .015, .009], [0, .294, .141], .004, [.117, 0, 0])
  box(chest, 'indicator', [.072, .005, .003], [0, .294, .146], 0, [.117, 0, 0])
  for (const side of [-1, 1]) {
    const ribs = group(chest, 'Side intake', [.122 * side, .298, .139], [.105, .38 * side, 0])
    box(ribs, 'graphite', [.046, .095, .019], [0, 0, 0], .005)
    for (let i = 0; i < 5; i++) box(ribs, 'steel', [.036, .007, .008], [0, .031 - .016 * i, .01])
    box(ribs, 'orange', [.045, .023, .021], [0, .064, -.004], .003)
    for (const y of [.214, .265]) {
      cyl(chest, 'steel', .004, .004, [.072 * side, y, .128 + .117 * (y - .184)], forward, 6)
    }
    tube(chest, 'silver', [side * .11, -.019, 0], [side * .126, .145, 0], .021)
    cable(chest, 'gold', [[side * .086, .005, .046], [side * .103, .061, .078],
      [side * .121, .134, .074], [side * .107, .192, .061]], .009)
  }
  const panel = group(chest, 'Service panel', [0, .237, .135], [.117, 0, 0])
  box(panel, 'titanium', [.112, .042, .005], [0, 0, 0], .002)
  box(panel, 'white', [.108, .038, .004], [0, 0, .002], .002)
  label(panel, 'T1  /  TECH', .068, .016, [0, .001, .005])
  for (let i = 0; i < 5; i++) {
    cyl(chest, i % 2 ? 'rubber' : 'steel', .074 - i * .005, .022, [0, .452 + i * .021, .019])
  }
  backpack(chest)
  optics(chest)
  arm(chest, -1)
  arm(chest, 1)
}

export function biped() {
  const robot = group(null, 'T1 humanoid technician')
  leg(robot, -1)
  leg(robot, 1)
  torso(robot)
  return robot
}

import * as T from 'three'
import { box, cable, cyl, group, label, mesh, tube } from './kit.mjs'

const across = [0, 0, Math.PI / 2]
const forward = [Math.PI / 2, 0, 0]

// The same loft gives soft profiles on the limbs and flatter lands for the sole and pick.
function shell(parent, finish, sections, flat = .12, taper = 0) {
  const vertices = [], indices = [], uv = []
  const count = 28
  sections.forEach(([y, w, d, z = 0], row) => {
    for (let i = 0; i < count; i++) {
      const angle = (Math.floor(i / 7) + i % 7 / 6) * Math.PI / 2
      const sx = i < 7 || i >= 21 ? 1 : -1
      const sz = i < 14 ? 1 : -1
      const x = flat * sx + (1 - flat) * Math.cos(angle)
      const depth = flat * sz + (1 - flat) * Math.sin(angle)
      vertices.push(w * x * (1 - taper * depth), y, z + d * depth)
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
  cyl(joint, 'steel', radius * .89, .009, [face, 0, 0], across)
  cyl(joint, 'black', radius * .82, .007, [face + side * .005, 0, 0], across)
  cyl(joint, 'graphite', radius * .48, .004, [face + side * .009, 0, 0], across)
  cyl(joint, 'steel', radius * .22, .005, [face + side * .011, 0, 0], across, 6)
  cyl(joint, 'black', radius * .14, .004, [face + side * .013, 0, 0], across, 6)
  cyl(joint, 'steel', radius * .58, .006, [-face, 0, 0], across, 16)
  for (let i = 0; i < 6; i++) {
    const phase = i * Math.PI / 3
    cyl(joint, 'titanium', radius * .04, .004,
      [face + side * .008, radius * .68 * Math.cos(phase), radius * .68 * Math.sin(phase)], across, 6)
  }
  return joint
}

function boot(parent, side, ankle) {
  const foot = group(parent, 'Split traction sole', [ankle[0], 0, ankle[2]], [0, side * .15, 0])
  for (let i = 0; i < 9; i++) {
    box(foot, 'rubber', [i === 0 || i === 8 ? .114 : .135, .018, .022], [0, .009, -.075 + i * .032])
  }
  shell(foot, 'graphite', [[.012, .064, .141, .054], [.02, .073, .149, .054], [.04, .073, .149, .054], [.048, .063, .143, .054]], .53)
  shell(foot, 'white', [[.044, .066, .062, .137], [.06, .069, .062, .137], [.081, .057, .041, .118], [.086, .038, .025, .109]], .53)
  shell(foot, 'titanium', [[.042, .065, .083, -.012], [.092, .065, .082, -.01], [.113, .053, .054, .002]], .53)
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
  hinge(leg, 'Hip drive', hip, side, .075, .133)
  const thigh = link(leg, 'Femoral actuator', hip, knee)
  cyl(thigh, 'black', .052, .31, [0, -.209, 0], undefined, 20, .067)
  shell(thigh, 'graphite', [[-.341, .038, .029, -.032], [-.252, .053, .036, -.045],
    [-.173, .061, .047, -.04], [-.082, .051, .047, -.036]])
  shell(thigh, 'white', [[-.357, .048, .048, .021], [-.338, .061, .066, .016],
    [-.255, .073, .073, .017], [-.154, .078, .081, .017], [-.095, .076, .079, .013],
    [-.066, .069, .077, .002], [-.057, .061, .068]])
  tube(thigh, 'graphite', [0, -.08, -.073], [0, -.327, -.051], .021)
  for (const x of [-.035, .035]) {
    tube(thigh, 'steel', [x, -.053, -.053], [x, -.257, -.076], .012)
    tube(thigh, 'silver', [x, -.254, -.076], [x, -.39, -.03], .008)
  }
  for (const y of [-.198, -.21, -.222]) {
    box(thigh, 'graphite', [.005, .004, .03], [side * .074, y, .004], .001)
  }
  const joint = hinge(leg, 'Knee drive', knee, side, .068, .127)
  shell(joint, 'black', [[-.062, .034, .026, .044], [-.025, .057, .037, .047],
    [.034, .059, .033, .047], [.058, .043, .022, .049]])
  const calf = link(leg, 'Tibial actuator', knee, ankle)
  cyl(calf, 'black', .038, .347, [0, -.222, 0], undefined, 20, .053)
  shell(calf, 'white', [[-.368, .037, .038, .006], [-.36, .043, .045, .009],
    [-.279, .048, .058, .008], [-.164, .062, .069, .008], [-.11, .063, .067, .011],
    [-.078, .059, .064, .012], [-.064, .046, .053, .017]])
  shell(calf, 'graphite', [[-.24, .042, .028, -.036], [-.156, .052, .049, -.035],
    [-.104, .05, .04, -.028], [-.063, .039, .033, -.02]])
  for (const x of [-.036, .036]) {
    tube(calf, 'graphite', [x, -.065, -.028], [x, -.223, -.056], .016)
    tube(calf, 'silver', [x, -.221, -.056], [x, -.384, -.024], .009)
  }
  cable(calf, 'black', [[0, -.051, -.032], [0, -.148, -.077], [0, -.278, -.065], [0, -.382, -.025]], .008)
  cyl(calf, 'steel', .039, .016, [0, -.368, 0], undefined, 20)
}

function geologyPick(palm) {
  // The shaft follows the finger row. Its origin sits inside the curled grip.
  const pick = group(palm, 'Geology pick', [-.037, -.071, 0], forward)
  cyl(pick, 'steel', .013, .326, [0, .099, 0], null, 12, .011)
  cyl(pick, 'orange', .017, .15, [0, .002, 0])
  for (let i = -5; i <= 5; i++) cyl(pick, 'rubber', .018, .009, [0, .013 * i, 0])
  cyl(pick, 'black', .021, .012, [0, -.077, 0])
  cyl(pick, 'orange', .016, .012, [0, .195, 0])
  cyl(pick, 'graphite', .016, .039, [0, .22, 0])
  const head = group(pick, 'Chipping point and flat striking face', [0, .252, 0], forward)
  shell(head, 'steel', [[-.144, .001, .001, .033], [-.105, .008, .007, .015],
    [-.067, .011, .012, .004], [-.03, .014, .018], [-.014, .02, .02], [.016, .02, .02],
    [.035, .015, .015], [.058, .016, .016], [.071, .02, .02]], .69)
  shell(head, 'silver', [[.07, .02, .02], [.078, .02, .02], [.081, .018, .018]], .72)
  cyl(pick, 'black', .012, .006, [0, .272, 0], null, 12)
  cyl(pick, 'silver', .007, .006, [0, .274, 0], null, 6)
}

function hand(forearm, side, length, tool) {
  const wrist = group(forearm, 'Rotary wrist', [0, -length, 0])
  cyl(wrist, 'rubber', .034, .049, [0, 0, 0])
  cyl(wrist, 'silver', .035, .009, [0, -.017, 0])
  const palm = group(wrist, 'Tactile gripper', [0, -.022, 0], [0, -side * .14, tool ? -.53 : -.08 * side])
  box(palm, 'black', [.038, .076, .087], [0, -.038, 0], .009)
  box(palm, 'white', [.014, .059, .075], [side * .021, -.036, 0], .007)
  if (tool) geologyPick(palm)
  const names = ['Little', 'Ring', 'Middle', 'Index', 'Thumb']
  names.forEach((name, i) => {
    const thumb = i === 4
    const origin = thumb ? [-side * .014, -.022, .039] : [0, -.075, (i - 1.5) * .023]
    const splay = tool ? 0 : (1.5 - i) * .067
    let digit = group(palm, name, origin, thumb ? [tool ? -.4 : -1.15, 0, -side * .5] : [splay, 0, 0])
    const reach = [.076, .09, .097, .093, .079][i]
    const curl = tool ? (thumb ? [1, -.78, -.87] : [.8, 1.12, .86]) : null
    for (const [j, proportion] of [.44, .32, .24].entries()) {
      digit.rotation.z -= side * (curl ? curl[j] : thumb ? .12 : .35 - i * .047)
      const segment = reach * proportion
      cyl(digit, 'steel', .009, .021, [0, 0, 0], forward, 12)
      cyl(digit, 'black', .005, .022, [0, 0, 0], forward, 8)
      box(digit, 'black', [.016, segment, .016], [0, -segment / 2, 0], .003)
      box(digit, j === 2 ? 'rubber' : 'white', [.008, segment - .008, .017], [side * .007, -segment / 2, 0], .003)
      if (j < 2) digit = group(digit, 'Phalanx', [0, -segment, 0])
    }
  })
}

function arm(parent, side, tool = false) {
  const arm = group(parent, side > 0 ? 'Left manipulator' : 'Right manipulator')
  const shoulder = [side * .224, .374, 0]
  const elbow = [side * .257, .072, -.043]
  const wrist = tool ? [.296, -.028, .205] : [side * .273, -.179, .064]
  const drive = group(arm, 'Shoulder drive', shoulder)
  cyl(drive, 'black', .059, .119, [-side * .044, 0, 0], across)
  const upper = link(arm, 'Upper arm', shoulder, elbow)
  cyl(upper, 'black', .04, .243, [0, -.152, 0])
  shell(upper, 'white', [[-.075, .058, .064], [-.067, .065, .071], [-.028, .072, .081],
    [.009, .073, .083], [.036, .067, .076], [.061, .051, .058], [.077, .028, .036], [.081, .014, .02]])
  cyl(upper, 'black', .059, .014, [0, -.078, 0])
  shell(upper, 'white', [[-.251, .04, .042, .013], [-.223, .049, .057, .007],
    [-.151, .057, .062, .001], [-.084, .058, .063]])
  for (const y of [-.107, -.162]) {
    cyl(upper, 'steel', .003, .004, [side * .057, y, .001], across, 8)
  }
  tube(upper, 'graphite', [0, -.102, -.049], [0, -.269, -.041], .013)
  hinge(arm, 'Elbow drive', elbow, side, .046, .093)
  const lower = link(arm, 'Wrist actuator', elbow, wrist)
  cyl(lower, 'black', .028, .219, [0, -.143, 0], undefined, 18, .045)
  shell(lower, 'white', [[-.218, .034, .04], [-.19, .042, .048],
    [-.114, .056, .061, .003], [-.078, .056, .06, .004], [-.055, .049, .055, .005]])
  for (const x of [-.023, .023]) {
    tube(lower, 'graphite', [x, -.067, -.039], [x, -.167, -.047], .013)
    tube(lower, 'silver', [x, -.164, -.047], [x * .77, -.248, -.022], .008)
  }
  cyl(lower, 'steel', .034, .011, [0, -.221, 0])
  cyl(lower, 'orange', .033, .005, [0, -.229, 0])
  hand(lower, side, new T.Vector3(...wrist).distanceTo(lower.position), tool)
}

const visor = new T.MeshStandardMaterial({ name: 'Smoked optical cover', color: 0x060a10, metalness: .54, roughness: .105 })

function optics(parent) {
  const head = group(parent, 'Optical housing', [0, .6157, .027], [.063, .12, 0])
  // Loft along the viewing axis so the visor and its light seal share a continuous rim.
  const face = group(head, 'Sealed visor', [0, 0, 0], forward)
  shell(face, 'black', [[-.104, .022, .034, -.021], [-.093, .05, .065, -.02],
    [-.07, .069, .091, -.016], [-.033, .081, .111, -.01], [.01, .084, .124, -.003],
    [.028, .083, .126]], .11, .25)
  shell(face, 'indicator', [[.027, .083, .126], [.033, .082, .125]], .11, .25)
  shell(face, visor, [[.033, .082, .125], [.045, .08, .123], [.069, .076, .113, .001],
    [.089, .065, .095, .004], [.102, .049, .072, .007], [.111, .027, .043, .009],
    [.114, .011, .018, .01], [.1145, .002, .004, .01]], .11, .25)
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

function torso(parent, tool) {
  const core = group(parent, 'Spinal drive')
  shell(core, 'black', [[.872, .054, .051], [.928, .094, .086], [1.002, .128, .092], [1.054, .114, .076]])
  shell(core, 'graphite', [[.906, .047, .046, .042], [.961, .08, .054, .048],
    [1.018, .108, .069, .036], [1.034, .094, .072, .029]])
  for (let i = 0; i < 5; i++) {
    cyl(core, 'rubber', .083, .024, [0, 1.055 + i * .031, 0])
    cyl(core, 'steel', .077, .01, [0, 1.07 + i * .031, 0])
  }
  const chest = group(parent, 'Instrument housing', [0, 1.06, 0], [.035, .104, 0])
  shell(chest, 'black', [[.11, .093, .086], [.173, .123, .099], [.339, .16, .099],
    [.414, .159, .091], [.446, .133, .082], [.467, .086, .07, .006],
    [.495, .063, .062, .014], [.561, .057, .054, .019]])
  shell(chest, 'white', [[.136, .103, .096, .005], [.145, .11, .103, .005],
    [.204, .121, .111, .006], [.273, .143, .122, .01], [.315, .153, .13, .012],
    [.351, .157, .129, .011], [.394, .157, .111, .009], [.406, .154, .102, .008]], .31)
  label(chest, 'B  1', .061, .021, [0, .33, .142], [-.056, 0, 0])
  box(chest, 'black', [.074, .008, .006], [0, .295, .138], .003, [.239, 0, 0])
  box(chest, 'indicator', [.045, .002, .003], [0, .295, .142], 0, [.239, 0, 0])
  for (const side of [-1, 1]) {
    cable(chest, 'graphite', [[side * .058, .136, .096], [side * .06, .145, .103],
      [side * .066, .182, .108], [side * .075, .208, .11], [side * .083, .218, .109],
      [side * .09, .222, .106], [side * .099, .221, .099], [side * .106, .216, .089],
      [side * .116, .194, .061], [side * .116, .187, .041]], .002)
    tube(chest, 'steel', [side * .087, -.02, 0], [side * .102, .137, 0], .014)
    tube(chest, 'black', [side * .094, .05, 0], [side * .106, .18, 0], .021)
    cable(chest, 'graphite', [[side * .065, -.03, .041], [side * .076, .052, .065],
      [side * .084, .136, .061], [side * .077, .185, .051]], .008)
  }
  backpack(chest)
  optics(chest)
  arm(chest, -1)
  arm(chest, 1, tool)
}

export function biped(tool = false) {
  const robot = group(null, 'T1 humanoid technician')
  leg(robot, -1)
  leg(robot, 1)
  torso(robot, tool)
  return robot
}

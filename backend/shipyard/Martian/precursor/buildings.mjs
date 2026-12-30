import * as T from 'three'
import { group, mesh, box, cyl, tube, cable, ring, label } from './kit.mjs'

const halfPi = Math.PI / 2
const across = [0, 0, halfPi]
const forward = [halfPi, 0, 0]
const upwards = [-halfPi, 0, 0]
const sides = [-1, 1]

function serviceFloor(root) {
  const deck = group(root, 'Roll-out floor and service strip')
  box(deck, 'rubber', [6, .022, 8], [0, .011, 0])
  box(deck, 'titanium', [5.7, .05, .96], [0, .046, 0])
  for (const end of sides) {
    const row = group(deck, end > 0 ? 'Front stalls' : 'Rear stalls', [0, 0, 0], [0, end > 0 ? 0 : Math.PI, 0])
    for (let bay = 0; bay < 3; bay++) {
      const id = (end > 0 ? 1 : 4) + bay
      const slot = group(row, 'Stall ' + id, [(bay - 1) * 2, 0, 2.25])
      box(slot, 'graphite', [1.95, .012, 3.45], [0, .026, 0])
      for (const s of sides) {
        box(slot, 'silver', [.034, .003, 3.19], [.885 * s, .034, 0])
        box(slot, 'orange', [.36, .004, .066], [.724 * s, .035, 1.61])
        box(slot, 'steel', [.31, .08, .14], [.51 * s, .072, -1.45])
        box(slot, 'orange', [.21, .01, .15], [.51 * s, .114, -1.45])
        box(slot, 'white', [.35, .004, .048], [.135 * s, .035, .92], 0, [0, -.6 * s, 0])
      }
      label(slot, '0' + id, .44, .26, [0, .04, 1.42], upwards, '#faf1de')
    }
  }
  const bench = group(deck, 'Insulated locker and charging bench')
  box(bench, 'steel', [4.8, .12, .71], [0, .17, 0])
  box(bench, 'white', [1.1, 1.2, .76], [0, .81, 0], .07)
  for (const s of sides) {
    const face = group(bench, 'Service face', [0, 0, 0], [0, s > 0 ? 0 : Math.PI, 0])
    box(face, 'graphite', [.97, .98, .05], [0, .82, .39], .02)
    box(face, 'silver', [.9, .9, .04], [0, .82, .42], .02)
    box(face, 'orange', [.07, .29, .065], [.36, .82, .46], .014)
    label(face, 'THERMAL', .56, .11, [-.05, 1.08, .446])
    box(face, 'indicator', [.24, .034, .02], [-.21, .93, .45])
    box(bench, 'blue', [1.65, .61, .66], [1.48 * s, .53, 0], .03)
    box(bench, 'silver', [1.76, .06, .75], [1.48 * s, .85, 0])
    for (const x of [-1.97, -1.5, -1, 1, 1.5, 1.97]) {
      cyl(face, 'orange', .1, .04, [x, .64, .34], forward, 12)
      cyl(face, 'black', .066, .08, [x, .64, .36], forward, 12)
      cable(face, 'rubber', [[x, .64, .4], [x, .39, .47], [x + .22, .26, .45], [x + .25, .52, .31]], .022)
    }
  }
}

// Pull the cloth slightly between the five folding ribs, with a raised hem at each end.
function awning(parent, side, [x0, y0], [x1, y1]) {
  const span = Math.hypot(x1 - x0, y1 - y0)
  const tilt = side * Math.atan2(y1 - y0, x1 - x0)
  const panel = group(parent, 'Tensioned membrane', [side * (x1 + x0) / 2, (y1 + y0) / 2, 0], [0, 0, tilt])
  const cloth = new T.BoxGeometry(span + .01, .026, 7.68, 1, 1, 48)
  const p = cloth.attributes.position
  for (let i = 0; i < p.count; i++) {
    p.setY(i, p.getY(i) - .052 * Math.sin(p.getZ(i) * Math.PI / 1.92) ** 2)
  }
  cloth.computeVertexNormals()
  mesh(panel, cloth, 'fabric')
  for (const z of [-3.84, -1.92, 0, 1.92, 3.84]) {
    box(panel, 'graphite', [span, .036, .13], [0, .018, z])
    box(panel, Math.abs(z) === 3.84 ? 'orange' : 'silver', [span, .04, .075], [0, .026, z])
  }
}

function depotFrame(root) {
  const shell = group(root, 'Folding ribs and weather shell')
  const profile = [[0, 3.17], [2.15, 2.86], [2.92, 2.09], [2.92, .12]]
  for (const s of sides) {
    for (let i = 1; i < profile.length; i++) awning(shell, s, profile[i - 1], profile[i])
    box(shell, 'steel', [.12, .19, 7.78], [2.93 * s, .18, 0])
    box(shell, 'orange', [.04, .065, 7.58], [2.976 * s, .36, 0])
    for (const z of [-2.88, -.96, .96, 2.88]) {
      tube(shell, 'steel', [2.985 * s, .31, z - .92], [2.985 * s, 1.98, z + .92], .017)
      tube(shell, 'steel', [2.975 * s, .31, z + .92], [2.975 * s, 1.98, z - .92], .017)
      box(shell, 'titanium', [.056, .17, .25], [2.983 * s, 1.145, z])
      cyl(shell, 'orange', .048, .082, [2.99 * s, 1.145, z], across, 8)
    }
    tube(shell, 'silver', [2.89 * s, 2.11, -3.93], [2.89 * s, 2.11, 3.93], .079)
    for (const z of [-3.84, -1.92, 0, 1.92, 3.84]) {
      const rib = group(shell, 'Cranked half-arch', [0, 0, z])
      box(rib, 'steel', [.28, .12, .31], [s * 2.84, .082, 0])
      box(rib, 'titanium', [.132, .29, .128], [s * 2.825, .31, 0])
      for (const y of [.41, 1.75]) box(rib, 'orange', [.154, .068, .155], [s * 2.83, y, 0])
      for (let i = 1; i < profile.length; i++) {
        const ends = [profile[i - 1], profile[i]].map(([x, y]) => [s * x * .969, y * .967, 0])
        tube(rib, 'silver', ...ends, .063, 8)
        const [x, y] = ends[1]
        cyl(rib, 'graphite', .112, .173, [x, y, 0], forward, 8)
        cyl(rib, 'orange', .081, .19, [x, y, 0], forward, 8)
        cyl(rib, 'silver', .044, .21, [x, y, 0], forward, 6)
      }
      tube(rib, 'steel', [s * 2.8, 1.78, 0], [s * 1.96, 2.76, 0], .026)
    }
  }
  box(shell, 'silver', [.13, .09, 7.84], [0, 3.18, 0])
  for (const s of sides) {
    const door = group(root, 'Furled dust curtain', [0, 0, 3.84 * s], [0, s > 0 ? 0 : Math.PI, 0])
    box(door, 'steel', [5.2, .13, .16], [0, 2.38, 0])
    cyl(door, 'fabric', .116, 5.02, [0, 2.242, .014], across)
    for (const x of [-2.47, -1.42, 0, 1.42, 2.47]) {
      cyl(door, 'graphite', .128, .114, [x, 2.242, .014], across, 14)
      cyl(door, 'orange', .134, .063, [x, 2.242, .014], across, 14)
    }
    for (const sign of sides) {
      box(door, 'graphite', [.2, .28, .23], [sign * 2.57, 2.25, 0], .032)
      const jamb = group(door, 'Curtain guide', [sign * 2.748, 0, .015])
      box(jamb, 'graphite', [.08, 2, .12], [0, 1.1, 0])
      box(jamb, 'silver', [.044, 1.95, .024], [0, 1.1, .064])
      box(jamb, 'white', [.135, .42, .15], [0, .72, .024], .017)
      box(jamb, 'orange', [.09, .057, .023], [0, .82, .098])
      cable(jamb, 'black', [[0, .54, .065], [-.07 * sign, .33, .09], [-.075 * sign, .106, .04], [0, .086, 0]], .013)
      box(door, 'amber', [.105, .068, .04], [sign * 2.57, 2.26, .122])
      box(door, 'light', [.54, .038, .075], [sign * 1.86, 2.37, .09])
      tube(door, 'steel', [sign * .91, 2.43, 0], [sign * 1.7, 2.83, 0], .038)
    }
    box(door, 'white', [2.01, .404, .13], [0, 2.635, 0], .038)
    label(door, 'ARC   /   DEPOT 01', 1.68, .206, [0, 2.635, .071])
    box(door, 'orange', [1.7, .043, .035], [0, 2.49, .058])
  }
}

export function depot() {
  const root = group(null, 'Maintenance depot')
  serviceFloor(root)
  depotFrame(root)
  return root
}

// Arc length along the barrel and end caps gives each fabric gore the same row spacing.
function blanket(shell) {
  const radius = 1.23
  const extent = .525 + radius * Math.PI / 3
  function skin(finish, lo, hi, start, sweep, offset, nu, nv) {
    const fabric = new T.PlaneGeometry(1, 1, nu, nv)
    const { position, uv } = fabric.attributes
    for (let i = 0; i < position.count; i++) {
      const a = start + sweep * uv.getX(i)
      const arc = lo + (hi - lo) * uv.getY(i)
      const bend = Math.max(0, Math.abs(arc) - .525) / radius
      const puff = .048 * (Math.sin(10 * a) * Math.sin(5 * Math.PI * arc / extent)) ** 2
      const r = radius + (offset ?? puff)
      const z = Math.min(.525, Math.abs(arc)) + r * Math.sin(bend)
      position.setXYZ(i, r * Math.cos(bend) * Math.cos(a), r * Math.cos(bend) * Math.sin(a), Math.sign(arc) * z)
    }
    fabric.computeVertexNormals()
    mesh(shell, fabric, finish)
  }
  skin('fabric', -extent, extent, 0, 2 * Math.PI, null, 160, 80)
  for (let j = 0; j < 10; j++) {
    const a = j * Math.PI / 5
    skin('silver', -extent, extent, a - .024, .048, .009, 1, 48)
  }
  for (let i = -4; i <= 4; i++) {
    const s = i * extent / 5
    skin(Math.abs(i) === 3 ? 'orange' : 'graphite', s - .026, s + .026, 0, Math.PI * 2, .016, 96, 2)
    if (Math.abs(i) === 1) {
      for (const sign of sides) {
        box(shell, 'steel', [.048, .155, .136], [sign * 1.25, 0, s], .012)
        box(shell, 'orange', [.028, .084, .112], [sign * 1.279, 0, s])
      }
    }
  }
}

function pressureCap(shell, sign) {
  const hatch = group(shell, sign > 0 ? 'Capped airlock interface' : 'Aft test manifold',
    [0, 0, sign * 1.58], [0, sign > 0 ? 0 : Math.PI, 0])
  cyl(hatch, 'foil', .824, .16, [0, 0, -.086], forward, 48, .69)
  cyl(hatch, 'graphite', .695, .11, [0, 0, .025], forward, 64)
  cyl(hatch, 'silver', .622, .136, [0, 0, .086], forward, 64)
  cyl(hatch, 'steel', .493, .046, [0, 0, .16], forward, 48)
  ring(hatch, 'rubber', .473, .022, [0, 0, .18], null, 56)
  cyl(hatch, 'white', .443, .06, [0, 0, .184], forward, 48)
  for (let i = 0; i < 16; i++) {
    const clamp = group(hatch, 'Seal clamp', [0, 0, 0], [0, 0, i * Math.PI / 8])
    box(clamp, 'titanium', [.16, .08, .114], [.615, 0, .133], .012)
    cyl(clamp, 'graphite', .024, .031, [.567, 0, .201], forward, 6)
    if (i % 4 === 0) box(clamp, 'orange', [.084, .1, .046], [.658, 0, .202])
  }
  if (sign > 0) {
    label(hatch, 'ARC  /  P-01', .558, .102, [0, .142, .217])
    label(hatch, 'PRESSURE TEST', .38, .05, [0, -.21, .217])
    for (const x of [-.116, .116]) cyl(hatch, 'steel', .049, .141, [x, -.041, .282], forward, 8)
    box(hatch, 'orange', [.316, .061, .057], [0, -.041, .3576], .017)
    box(hatch, 'amber', [.072, .027, .02], [0, .268, .218])
  } else {
    for (const x of [-.17, .17]) {
      cyl(hatch, 'gold', .096, .12, [x, 0, .252], forward, 8)
      cyl(hatch, 'blue', .071, .083, [x, 0, .316], forward, 12)
      cable(hatch, 'graphite', [[x, 0, .35], [x, -.29, .36], [x, -.72, .25], [x, -1.33, -.14]], .024)
    }
  }
}

function winchBase(root) {
  const frame = group(root, 'Rolling foundation and anchor winch')
  for (const s of sides) {
    box(frame, 'steel', [.208, .183, 3.17], [.78 * s, .31, 0], .018)
    box(frame, 'silver', [2.82, .135, .16], [0, .343, s * 1.25], .018)
    box(frame, 'graphite', [2.1, .085, .2], [0, .396, s * .36])
    for (const x of sides) {
      const shoe = group(frame, 'Screw jack', [x * 1.36, 0, s * 1.25])
      cyl(shoe, 'titanium', .186, .042, [0, .021, 0], null, 12, .147)
      cyl(shoe, 'silver', .042, .337, [0, .19, 0], null, 12)
      cyl(shoe, 'graphite', .089, .28, [0, .411, 0], null, 8)
      cyl(shoe, 'orange', .094, .087, [0, .54, 0], null, 8)
      cyl(shoe, 'steel', .043, .052, [0, .596, 0], null, 6)
      const hub = group(frame, 'Transit wheel', [x * .968, .205, s * .968])
      cyl(hub, 'rubber', .188, .169, [0, 0, 0], across)
      cyl(hub, 'silver', .132, .196, [0, 0, 0], across, 16)
      cyl(hub, 'steel', .068, .215, [0, 0, 0], across, 8)
      tube(frame, 'steel', [x * 1.36, .392, s * 1.25], [x * .78, .396, s * .61], .035)
      tube(frame, 'silver', [x * .78, .33, s * .36], [x * .825, .751, s * .36], .068)
      tube(frame, 'graphite', [x * .8, .4, s * .36], [x * .8, .4, s * 1.25], .026)
      const lug = [x * 1.055, .942, s * .36]
      box(frame, 'steel', [.096, .14, .13], lug, .012)
      tube(frame, 'titanium', [x * .965, .346, s * 1.251], lug, .025)
      tube(frame, 'orange', [x * .984, .472, s * 1.063], [x * 1.007, .622, s * .839], .039)
    }
    box(frame, 'graphite', [.14, .273, .32], [.302 * s, .278, 1.494], .02)
    cyl(frame, 'orange', .147, .036, [.232 * s, .283, 1.494], across)
    tube(frame, 'steel', [s * .312, .277, 1.546], [s * .8, .312, 1.546], .072, 8)
  }
  box(frame, 'steel', [1.63, .161, .259], [0, .295, -1.464], .018)
  cyl(frame, 'steel', .118, .472, [0, .283, 1.494], across)
  for (let i = -7; i <= 7; i++) {
    ring(frame, 'titanium', .119, .013, [i * .028, .283, 1.494], [0, halfPi, 0], 18)
  }
  box(frame, 'silver', [.68, .142, .094], [0, .255, 1.666], .021)
  box(frame, 'black', [.369, .066, .034], [0, .255, 1.71])
  ring(frame, 'orange', .057, .016, [0, .246, 1.776], [0, halfPi, 0], 16)
}

export function room() {
  const root = group(null, 'Expandable test room')
  winchBase(root)
  const shell = group(root, 'Quilted restraint shell', [0, 1.685, 0])
  blanket(shell)
  for (const sign of sides) pressureCap(shell, sign)
  return root
}

// The north and east dovetails nest in relieved sockets on the adjacent panel.
// Outer edges stay straight, including the four different corner pieces.
function paver(x, y) {
  const outline = new T.Shape()
  const keys = [y > 0 && -1, x < 5 && 1, y < 5 && 1, x > 0 && -1]
  const tangent = [[1, 0], [0, 1], [-1, 0], [0, -1]]
  outline.moveTo(-.222, -.243)
  for (let i = 0; i < 4; i++) {
    const [dx, dy] = tangent[i]
    const key = keys[i]
    const point = (s, d = .243) => outline.lineTo(dx * s + dy * d, dy * s - dx * d)
    if (i > 0) point(-.222)
    if (key) {
      const throat = key > 0 ? .04 : .054
      const tip = key > 0 ? .292 : .2
      point(-throat)
      point(-throat - .017, tip)
      point(throat + .017, tip)
      point(throat)
    }
    point(.222)
  }
  outline.closePath()
  return new T.ExtrudeGeometry(outline, { depth: .026, bevelSegments: 1, bevelThickness: .002, bevelSize: .002 })
}

function edgeInstruments(root, i) {
  const rail = group(root, 'Anchor and settlement gauge ' + (i + 1), [0, 0, 0], [0, i * halfPi, 0])
  box(rail, 'steel', [3.01, .105, .071], [0, .103, 1.54])
  box(rail, 'orange', [3.01, .028, .016], [0, .123, 1.58])
  for (let n = 0; n < 6; n++) {
    const x = (n - 2.5) * .5
    box(rail, 'graphite', [.16, .14, .08], [x, .091, 1.55], .012)
    box(rail, 'silver', [.098, .032, .184], [x, .195, 1.484], .007)
    cyl(rail, 'steel', .028, .018, [x, .218, 1.455], null, 6)
    cyl(rail, 'orange', .019, .068, [x, .158, 1.576], across, 10)
  }
  const probe = group(rail, 'Optical target', [1.531, 0, 1.531])
  cyl(probe, 'graphite', .1, .025, [0, .0125, 0], null, 8)
  cyl(probe, 'silver', .045, .22, [0, .13, 0], null, 12)
  box(probe, 'orange', [.148, .139, .145], [0, .273, 0], .017)
  box(probe, 'white', [.124, .031, .125], [0, .349, 0], .008)
  cyl(probe, 'rubber', .046, .036, [0, .279, .075], forward, 12)
  cyl(probe, 'glass', .033, .017, [0, .279, .095], forward, 16)
  box(probe, 'indicator', [.054, .026, .025], [0, .364, 0])
  cable(rail, 'black', [[1.53, .243, 1.59], [1.478, .118, 1.62], [1.355, .091, 1.607], [1.25, .08, 1.571]], .012)
  box(rail, 'white', [.383, .111, .031], [0, .088, 1.59], .008)
  label(rail, 'ARC  /  MAT 0' + (i + 1), .316, .051, [0, .088, 1.608])
}

export function pad() {
  const root = group(null, 'Instrumented paving trial')
  const bed = group(root, 'Compacted test bed')
  for (let i = 0; i < 3; i++) box(bed, 'titanium', [3, .05, 3], [0, .025 + i * .05, 0])
  box(bed, 'graphite', [2.996, .031, 2.996], [0, .1655, 0])
  const panels = group(root, 'Interlocking refractory panels')
  for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) {
    const tile = group(panels, 'Panel ' + (i + 1) + '/' + (j + 1), [(i - 2.5) * .5, 0, (2.5 - j) * .5])
    mesh(tile, paver(i, j), 'white', [0, .155, 0], upwards)
    for (const sign of sides) {
      const d = sign * .176
      cyl(tile, 'graphite', .019, .003, [d, .184, d], null, 10)
      cyl(tile, 'titanium', .012, .004, [d, .185, d], null, 6)
    }
    if (i < 5) {
      box(tile, 'steel', [.085, .006, .052], [.25, .185, .126], .002)
      box(tile, 'graphite', [.046, .003, .018], [.25, .189, .126])
    }
    if (j < 5) {
      box(tile, 'steel', [.052, .006, .085], [.126, .185, -.25], .002)
      box(tile, 'graphite', [.018, .003, .046], [.126, .189, -.25])
    }
    if (i === 0 || i === 5) box(tile, 'orange', [.026, .002, .3], [i ? .131 : -.131, .184, 0])
    if (j === 0 || j === 5) box(tile, 'orange', [.236, .002, .026], [0, .184, j ? -.131 : .131])
  }
  for (let i = 0; i < 4; i++) {
    edgeInstruments(root, i)
    const corner = group(root, 'Survey reference', [0, .184, 0], [0, halfPi * i, 0])
    box(corner, 'graphite', [.125, .002, .027], [.303, 0, .352])
    box(corner, 'graphite', [.027, .002, .094], [.352, 0, .291])
    box(corner, 'orange', [.077, .002, .077], [.112, 0, .112])
  }
  return root
}

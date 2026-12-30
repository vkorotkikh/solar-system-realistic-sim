import * as T from 'three'
import { group, mesh, box, cyl, tube, cable, ring, label, canvasMap, mat } from './kit.mjs'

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

const canopy = mat('fabric').clone()
canopy.name = 'Reinforced membrane'
if (typeof document !== 'undefined') {
  canopy.map = canvasMap(512, 512, (ctx, w) => {
    ctx.fillStyle = '#f7f6f4'
    ctx.fillRect(0, 0, w, w)
    ctx.fillStyle = '#81796222'
    for (let i = 0; i < w; i += 8) {
      ctx.fillRect(i, 0, 1, w)
      ctx.fillRect(0, i, w, 1)
    }
    for (const x of [3, 9, w - 10, w - 4]) {
      ctx.fillStyle = '#8b7e67'
      ctx.fillRect(x, 0, 1, w)
    }
  })
  canopy.map.wrapT = T.RepeatWrapping
  canopy.map.repeat.set(1, 4)
}

// Pull the cloth slightly between the five folding ribs, with a raised hem at each end.
function awning(parent, side, [x0, y0], [x1, y1]) {
  const span = Math.hypot(x1 - x0, y1 - y0)
  const tilt = side * Math.atan2(y1 - y0, x1 - x0)
  const panel = group(parent, 'Tensioned membrane', [side * (x1 + x0) / 2, (y1 + y0) / 2, 0], [0, 0, tilt])
  const cloth = new T.BoxGeometry(span + .01, .026, 7.68, 1, 1, 48)
  const p = cloth.attributes.position
  for (let i = 0; i < p.count; i++) {
    // Displace vertically in world space so adjacent faces still meet at each bend.
    const sag = .052 * Math.sin(p.getZ(i) * Math.PI / 1.92) ** 2
    p.setX(i, p.getX(i) - sag * Math.sin(tilt))
    p.setY(i, p.getY(i) - sag * Math.cos(tilt))
  }
  cloth.computeVertexNormals()
  mesh(panel, cloth, canopy)
  for (const z of [-3.84, -1.92, 0, 1.92, 3.84]) {
    box(panel, 'graphite', [span, .036, .13], [0, .018, z])
    box(panel, Math.abs(z) === 3.84 ? 'orange' : 'silver', [span, .04, .075], [0, .026, z])
  }
}

function skirt(shell, side) {
  const web = group(shell, 'Anchored dust skirt', [2.92 * side, 0, 0])
  box(web, 'rubber', [.14, .105, 7.8], [side * .01, .069, 0])
  box(web, 'fabric', [.032, .37, 7.79], [side * .082, .189, 0], 0, [0, 0, side * .42])
  box(web, 'graphite', [.145, .046, 7.82], [side * .155, .023, 0])
  for (let n = -4; n <= 4; n++) {
    const foot = group(web, 'Skirt anchor', [side * .165, 0, .95 * n])
    box(foot, 'titanium', [.153, .032, .156], [0, .059, 0])
    cyl(foot, 'orange', .057, .025, [0, .083, 0], null, 12)
    cyl(foot, 'steel', .035, .045, [0, .11, 0], null, 6)
    tube(foot, 'silver', [-side * .047, .081, 0], [-side * .118, .333, 0], .017, 8)
  }
}

function stormDoor(root, side, closed, profile) {
  const door = group(root, closed ? 'Sealed dust curtain' : 'Furled dust curtain',
    [0, 0, 3.84 * side], [0, side > 0 ? 0 : Math.PI, 0])
  // A permanent gable and two cheek panels close the space around the rectangular opening.
  const end = new T.Shape()
  end.moveTo(-2.92, .02)
  for (const [x, y] of profile.slice(0, 3).reverse()) end.lineTo(-x, y)
  for (const [x, y] of profile.slice(1, 3)) end.lineTo(x, y)
  end.lineTo(2.92, .02)
  end.lineTo(2.64, .02)
  end.lineTo(2.64, 2.11)
  end.lineTo(-2.64, 2.11)
  end.lineTo(-2.64, .02)
  end.closePath()
  mesh(door, new T.ExtrudeGeometry(end, { depth: .032, bevelEnabled: false }), 'fabric', [0, 0, -.045])
  box(door, 'steel', [5.2, .13, .16], [0, 2.38, 0])
  cyl(door, closed ? 'silver' : 'fabric', closed ? .082 : .116, 5.17, [0, 2.242, .014], across)
  for (const x of [-2.47, -1.42, 0, 1.42, 2.47]) {
    cyl(door, 'graphite', .128, .114, [x, 2.242, .014], across, 14)
    cyl(door, 'orange', .134, .063, [x, 2.242, .014], across, 14)
  }
  const rails = [.152, 1.117, 1.87]
  box(door, 'steel', [5.38, .022, .129], [0, .039, .036])
  for (const s of sides) {
    box(door, 'graphite', [.2, .28, .23], [s * 2.57, 2.25, 0], .032)
    box(door, closed ? 'amber' : 'indicator', [.105, .068, .04], [s * 2.57, 2.26, .122])
    box(door, 'light', [.54, .038, .075], [s * 1.86, 2.37, .09])
    tube(door, 'steel', [s * .91, 2.43, 0], [s * 1.7, 2.83, 0], .038)
    const jamb = group(door, 'Curtain guide', [s * 2.68, 0, .039])
    box(jamb, 'graphite', [.145, 2.17, .13], [0, 1.11, 0])
    box(jamb, 'silver', [.06, 2.03, .024], [.022 * s, 1.1, .069])
    box(jamb, 'rubber', [.055, 2.12, .061], [-.076 * s, 1.093, .026])
    box(jamb, 'white', [.137, .42, .152], [0, .72, .024], .017)
    box(jamb, 'orange', [.09, .057, .023], [0, .82, .098])
    cable(jamb, 'black', [[0, .54, .065], [.07 * s, .33, .09], [.075 * s, .106, .04], [0, .086, 0]], .013)
    for (const y of rails) {
      const latch = group(jamb, 'Over-centre latch', [0, y, .086])
      const arm = group(latch, 'Cam lever', null, [0, 0, closed ? 0 : -s * halfPi])
      box(arm, 'orange', [.24, .063, .047], [-s * .087, 0, .013], .012)
      box(arm, 'steel', [.062, .075, .086], [-s * .176, 0, -.023])
      cyl(latch, 'graphite', .048, .063, [0, 0, .014], forward, 12)
      cyl(latch, 'silver', .027, .077, [0, 0, .019], forward, 6)
    }
  }
  box(door, 'white', [2.01, .404, .13], [0, 2.635, 0], .038)
  label(door, 'ARC   /   DEPOT 01', 1.68, .206, [0, 2.635, .071])
  box(door, 'orange', [1.7, .043, .035], [0, 2.49, .058])
  if (!closed) return
  const seal = group(door, 'Perimeter seal', [0, 0, .036])
  box(seal, canopy, [5.32, 2.12, .038], [0, 1.16, 0])
  box(seal, 'rubber', [5.32, .064, .102], [0, 2.09, 0])
  box(seal, 'rubber', [5.32, .067, .11], [0, .075, 0])
  for (const y of rails) {
    box(seal, 'graphite', [5.25, .103, .064], [0, y, .026])
    box(seal, 'silver', [5.07, .048, .04], [0, y, .049])
  }
  for (const x of [-2.48, -1.42, 1.42, 2.48]) {
    box(seal, 'steel', [.095, 1.93, .023], [x, 1.107, .026])
    box(seal, 'orange', [.034, 1.93, .018], [x, 1.107, .036])
  }
  box(seal, 'orange', [5.21, .147, .018], [0, .35, .042])
  label(seal, 'STORM   /   LOCKED', 2.04, .265, [0, 1.49, .024])
  label(seal, 'KEEP CLEAR', 1.21, .145, [0, .77, .024])
}

function depotFrame(root, closed) {
  const shell = group(root, 'Folding ribs and weather shell')
  const profile = [[0, 3.17], [2.15, 2.86], [2.92, 2.09], [2.92, .12]]
  for (const s of sides) {
    for (let i = 1; i < profile.length; i++) awning(shell, s, profile[i - 1], profile[i])
    skirt(shell, s)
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
  for (const s of sides) stormDoor(root, s, closed, profile)
}

export function depot(closed = false) {
  const root = group(null, 'Maintenance depot')
  serviceFloor(root)
  depotFrame(root, closed)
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
  cyl(hatch, 'foil', .939, .205, [0, 0, -.081], forward, 64, .726)
  ring(hatch, 'steel', .854, .024, [0, 0, -.102], null, 64)
  ring(hatch, 'orange', .731, .018, [0, 0, .019], null, 64)
  cyl(hatch, 'graphite', .695, .11, [0, 0, .025], forward, 64)
  cyl(hatch, 'silver', .622, .136, [0, 0, .086], forward, 64)
  cyl(hatch, 'steel', .493, .046, [0, 0, .16], forward, 48)
  ring(hatch, 'rubber', .473, .022, [0, 0, .18], null, 56)
  cyl(hatch, 'white', .443, .06, [0, 0, .184], forward, 48)
  for (let i = 0; i < 16; i++) {
    const clamp = group(hatch, 'Seal clamp', [0, 0, 0], [0, 0, i * Math.PI / 8])
    box(clamp, 'titanium', [.16, .08, .114], [.615, 0, .133], .012)
    cyl(clamp, 'graphite', .029, .021, [.567, 0, .198], forward, 12)
    cyl(clamp, 'silver', .019, .011, [.567, 0, .212], forward, 6)
    cyl(clamp, 'steel', .013, .018, [.52, .098, .16], forward, 6)
    if (i % 4 === 0) box(clamp, 'orange', [.084, .1, .046], [.658, 0, .202])
  }
  if (sign > 0) {
    label(hatch, 'ARC  /  P-01', .558, .102, [0, .142, .217])
    label(hatch, 'PRESSURE TEST', .38, .05, [0, -.21, .217])
    for (const x of [-.116, .116]) cyl(hatch, 'steel', .049, .141, [x, -.041, .282], forward, 8)
    box(hatch, 'orange', [.316, .061, .057], [0, -.041, .3576], .017)
    box(hatch, 'amber', [.072, .027, .02], [0, .268, .218])
    for (const s of sides) {
      const port = group(hatch, 'Leak test coupling', [s * .312, -.036, .22])
      cyl(port, 'titanium', .079, .044, [0, 0, 0], forward, 8)
      cyl(port, 'black', .063, .043, [0, 0, .035], forward, 16)
      cyl(port, s < 0 ? 'blue' : 'orange', .052, .038, [0, 0, .066], forward, 12)
      cable(port, 'steel', [[0, -.054, .061], [.025 * s, -.122, .049], [.047 * s, -.09, -.006]], .006)
    }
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
  for (const s of sides) {
    const sensor = group(shell, 'Pressure and temperature logger', [s * 1.257, 0, 0], [0, s * halfPi, 0])
    box(sensor, 'graphite', [.25, .35, .09], [0, 0, 0], .022)
    box(sensor, 'white', [.224, .322, .048], [0, 0, .05], .012)
    box(sensor, 'blue', [.177, .107, .02], [0, .057, .077], .008)
    label(sensor, s > 0 ? 'PT-01' : 'PT-02', .13, .046, [0, .057, .09], null, '#f9f7ee')
    for (const x of [-.061, 0, .061]) box(sensor, 'indicator', [.035, .017, .014], [x, -.063, .076])
    for (const x of [-.064, .064]) {
      cyl(sensor, 'gold', .026, .05, [x, -.186, .018], null, 8)
      cable(sensor, 'black', [[x, -.204, .018], [x, -.424, -.037], [x, -.756, -.201], [x, -.978, -.47], [x, -1.315, -.468]], .012)
    }
  }
  for (const sign of sides) pressureCap(shell, sign)
  return root
}

const panelId = (x, y) => 'ABCDEF'[y] + (x + 1)
const soil = new T.MeshStandardMaterial({ name: 'Compacted fill', color: 0x96573b, roughness: 1 })
const ceramic = new T.MeshStandardMaterial({ name: 'Cast refractory', color: 0xc8bda8, roughness: .94, vertexColors: true })

// A shared map keeps the painted survey marks aligned across removable tiles.
function panelFaces(ctx, w) {
  let seed = 557
  const rand = () => (seed = Math.imul(16807, seed) >>> 0) / 4294967296
  const pitch = w / 6
  ctx.font = 'bold 15px monospace'
  for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) {
    const x = i * pitch, y = (5 - j) * pitch
    const tone = 64 + rand() * 13
    ctx.fillStyle = 'hsl(37 16% ' + tone + '%)'
    ctx.fillRect(x, y, pitch, pitch)
    ctx.strokeStyle = '#433f3740'
    ctx.lineWidth = 1
    ctx.strokeRect(x + 16, y + 16, pitch - 32, pitch - 32)
    ctx.fillStyle = '#554f46'
    const idY = y + (j < 3 ? 126 : 70)
    ctx.fillText(panelId(i, j), x + 86, idY)
    for (let d = 0; d < 5; d++) ctx.fillRect(x + 85 + 5 * d, idY + 4, 3, 2 + d % 2)
    ctx.fillStyle = '#2d231516'
    for (let k = 0; k < 6; k++) ctx.fillRect(x + 34, y + 76 + 7 * k, 27, 2)
  }
  ctx.translate(w / 2, w / 2)
  for (let n = 0; n < 4; n++) {
    ctx.fillStyle = '#e85b20'
    ctx.fillRect(-w / 2 + 39, -w / 2 + 39, w - 78, 11)
    ctx.fillRect(-7, -114, 14, 67)
    ctx.fillStyle = '#31373a'
    ctx.fillRect(-w / 2 + 54, -w / 2 + 54, w - 108, 3)
    ctx.fillRect(-9, -156, 18, 35)
    ctx.beginPath()
    ctx.arc(0, 0, 136, .13, halfPi - .13)
    ctx.lineWidth = 10
    ctx.strokeStyle = '#292e32'
    ctx.stroke()
    ctx.rotate(halfPi)
  }
  const image = ctx.getImageData(0, 0, w, w)
  const data = image.data
  for (let i = 0; i < data.length; i += 4) {
    const grain = (rand() - .5) * (rand() < .05 ? 155 : 48)
    for (let c = 0; c < 3; c++) data[i + c] += grain
  }
  ctx.putImageData(image, 0, 0)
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
  const slab = new T.ExtrudeGeometry(outline, { depth: .024, bevelSegments: 1, bevelThickness: .003, bevelSize: .003 })
  const { position, uv } = slab.attributes
  const color = new T.BufferAttribute(new Float32Array(uv.count * 3), 3)
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (x + .5 + 2 * position.getX(i)) / 6, (y + .5 + 2 * position.getY(i)) / 6)
    // Darken the deep joints even when realtime shadows are disabled.
    const value = position.getZ(i) > .026 ? 1 : .1
    color.setXYZ(i, value, value, value)
  }
  return slab.setAttribute('color', color)
}

function edgeInstruments(root, i) {
  const rail = group(root, 'Anchor and settlement gauge ' + (i + 1), [0, 0, 0], [0, i * halfPi, 0])
  box(rail, 'steel', [3.01, .105, .071], [0, .103, 1.54])
  box(rail, 'orange', [3.01, .028, .016], [0, .123, 1.58])
  for (let n = 0; n < 6; n++) {
    const x = (n - 2.5) * .5
    box(rail, 'graphite', [.16, .14, .08], [x, .091, 1.55], .012)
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
  for (const s of sides) box(probe, 'graphite', [.047, .006, .047], [s * .024, .367, s * .024])
  for (let k = 0; k < 3; k++) cyl(probe, 'graphite', .047, .008, [0, .06 + k * .031, 0], null, 12)
  cable(rail, 'black', [[1.53, .243, 1.59], [1.478, .118, 1.62], [1.355, .091, 1.607], [1.25, .08, 1.571]], .012)
  box(rail, 'white', [.383, .111, .031], [0, .088, 1.59], .008)
  label(rail, 'ARC  /  MAT 0' + (i + 1), .316, .051, [0, .088, 1.608])
}

function edgeShoe(tile, angle) {
  const shoe = group(tile, 'Edge restraint', [0, 0, 0], [0, angle, 0])
  box(shoe, 'silver', [.098, .032, .184], [0, .199, .234], .007)
  cyl(shoe, 'steel', .028, .018, [0, .222, .205], null, 6)
  box(shoe, 'graphite', [.085, .027, .072], [0, .172, .293])
}

function jointLock(tile, x, z, angle) {
  const lock = group(tile, 'Flush joint lock', [x, .183, z], [0, angle, 0])
  box(lock, 'graphite', [.104, .003, .053], [0, 0, 0])
  box(lock, 'steel', [.096, .003, .045], [0, .001, 0])
  for (const s of sides) cyl(lock, 'silver', .011, .003, [s * .03, .003, 0], null, 6)
}

export function pad() {
  const root = group(null, 'Instrumented paving trial')
  const bed = group(root, 'Compacted test bed')
  for (let i = 0; i < 3; i++) box(bed, soil, [3, .05, 3], [0, .025 + i * .05, 0], .004)
  box(bed, 'graphite', [2.996, .003, 2.996], [0, .1515, 0])
  if (typeof document !== 'undefined' && !ceramic.map) {
    ceramic.map = canvasMap(1152, 1152, panelFaces)
    ceramic.color.setHex(0xffffff)
  }
  for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) {
    const tile = group(root, 'Paver ' + panelId(i, j), [(i - 2.5) * .5, 0, (2.5 - j) * .5])
    mesh(tile, paver(i, j), ceramic, [0, .156, 0], upwards)
    for (const sign of sides) {
      const d = sign * .176
      cyl(tile, 'graphite', .019, .003, [d, .183, d], null, 12)
      cyl(tile, 'titanium', .013, .004, [d, .184, d], null, 6)
      cyl(tile, 'graphite', .006, .002, [d, .186, d], null, 6)
    }
    // Install each bridge with the second panel of its pair, in row order.
    if (i > 0) jointLock(tile, -.25, j < 3 ? .116 : -.116, 0)
    if (j > 0) jointLock(tile, i < 3 ? -.116 : .116, .25, halfPi)
    if (i === 0 || i === 5) edgeShoe(tile, i ? halfPi : -halfPi)
    if (j === 0 || j === 5) edgeShoe(tile, j ? Math.PI : 0)
  }
  for (let i = 0; i < 4; i++) edgeInstruments(root, i)
  return root
}

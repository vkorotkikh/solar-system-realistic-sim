import * as T from 'three'
import { group, mesh, box, cyl, tube, cable, label } from './kit.mjs'

const halfPi = Math.PI / 2
const axle = [0, 0, -halfPi]
const forward = [halfPi, 0, 0]
const sides = [-1, 1]

// Build once per vehicle and clone the drive so GLB instances share the metalwork.
function driveWheel(radius, width, ribs, accent) {
  const wheel = group(null, 'Drive wheel')
  const rim = [
    [.886, -.5], [.949, -.5], [.949, .5], [.886, .5], [.886, .46],
    [.921, .46], [.921, -.46], [.886, -.46], [.886, -.5],
  ].map(([r, p]) => new T.Vector2(r * radius, p * width))
  mesh(wheel, new T.LatheGeometry(rim, 48), 'graphite', [0, 0, 0], axle)
  mesh(wheel, new T.RingGeometry(radius * .886, radius * .947, 48), 'titanium',
    [width * .501, 0, 0], [0, halfPi, 0])

  // Shallow S-shaped grousers like Mars 2020. Keep every tip on the rolling circle.
  const height = radius * .066
  const tread = new T.BoxGeometry(width, height, radius * .022, 6)
  const pos = tread.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i) + .041 * radius * Math.sin(2 * Math.PI * pos.getX(i) / width)
    pos.setXYZ(i, pos.getX(i), Math.sqrt(radius ** 2 - z ** 2) + pos.getY(i) - height / 2, z)
  }
  tread.computeVertexNormals()
  for (let i = 0; i < ribs; i++) {
    mesh(wheel, tread, 'steel', null, [i * 2 * Math.PI / ribs, 0, 0]).name = 'Grouser'
  }

  const leaf = new T.Shape()
  leaf.moveTo(.27, -.046)
  leaf.quadraticCurveTo(.56, .45, .93, .018)
  leaf.lineTo(.93, .077)
  leaf.quadraticCurveTo(.56, .536, .27, .076)
  leaf.closePath()
  const spring = new T.ExtrudeGeometry(leaf, { depth: .135, curveSegments: 5, bevelEnabled: false })
  spring.scale(radius, radius, width)
  for (let i = 0; i < 6; i++) {
    const spoke = group(wheel, 'Paired titanium flexures', [0, 0, 0], [i * Math.PI / 3, 0, 0])
    mesh(spoke, spring, 'silver', [width * .136, 0, 0], [0, halfPi, halfPi])
    mesh(spoke, spring, 'titanium', [-width * .272, 0, 0], [Math.PI / 6, halfPi, halfPi])
    cyl(spoke, 'steel', radius * .035, width * .06, [width * .405, radius * .26, 0], axle, 6)
    box(spoke, 'titanium', [width * .18, radius * .069, radius * .126],
      [width * .22, radius * .899, radius * .048])
  }
  cyl(wheel, 'graphite', radius * .317, width * .98, [-width * .15, 0, 0], axle, 20)
  cyl(wheel, 'silver', radius * .35, width * .09, [width * .36, 0, 0], axle, 18)
  cyl(wheel, 'graphite', radius * .21, width * .11, [width * .434, 0, 0], axle, 12)
  cyl(wheel, 'titanium', radius * .158, width * .034, [width * .482, 0, 0], axle, 12)
  cyl(wheel, 'steel', radius * .093, width * .018, [width * .501, 0, 0], axle, 6)
  box(wheel, accent, [width * .018, radius * .048, radius * .104], [width * .5, radius * .916, 0])
  return (parent, side, x, z) => {
    const drive = wheel.clone()
    drive.position.set(side * x, radius, z)
    if (side < 0) drive.rotation.y = Math.PI
    parent.add(drive)
  }
}

function along(start, end) {
  const a = new T.Vector3(...start), b = new T.Vector3(...end)
  return t => a.clone().lerp(b, t).toArray()
}

function suspension(parent, side, wheel) {
  const rail = group(parent, side > 0 ? 'Right rocker and bogie' : 'Left rocker and bogie')
  const anchor = [side * .84, .827, .04]
  const hinge = [side * .903, .683, -.63]
  tube(rail, 'graphite', [side * .64, .827, .04], anchor, .12, 16)
  tube(rail, 'steel', anchor, hinge, .054)
  tube(rail, 'titanium', hinge, [side * .91, .285, -.16], .045)
  for (const [x, y, z] of [anchor, hinge, [side * .91, .285, -.16]]) {
    cyl(rail, 'graphite', .11, .148, [x, y, z], axle, 16)
    cyl(rail, 'silver', .082, .032, [x + side * .074, y, z], axle, 16)
    cyl(rail, 'graphite', .044, .04, [x + side * .085, y, z], axle, 8)
    for (let j = 0; j < 6; j++) {
      const a = j * Math.PI / 3
      cyl(rail, 'steel', .009, .016, [x + side * .093, y + .064 * Math.sin(a), z + .064 * Math.cos(a)], axle, 6)
    }
  }
  cable(rail, 'gold', [[side * .78, .88, .102], [side * .87, .927, -.16],
    [side * .91, .79, -.64], [side * .965, .53, -.49], [side * .955, .32, -.16]], .015)
  for (const z of [-1.19, -.16, 1.19]) {
    wheel(rail, side, 1.15, z)
    tube(rail, 'steel', [side * .9, .285, z], [side * 1.04, .285, z], .063)
    if (z === -.16) continue
    const pivot = z > 0 ? anchor : hinge
    const knee = [side * 1.09, .683, z]
    tube(rail, 'graphite', pivot, knee, .058, 16)
    const at = along(pivot, knee)
    for (const t of [.17, .63, .82]) {
      tube(rail, 'silver', at(t), at(t + .026), .069, 12)
    }
    cable(rail, 'titanium', [pivot, at(.19), at(.81), knee].map(([x, y, z]) =>
      [x + side * .036, y + .047, z]), .012)
    tube(rail, 'steel', [side * .9, .285, z], [side * .9, .635, z], .05)
    tube(rail, 'steel', [side * .9, .635, z], [side * 1.09, .635, z], .047)
    cyl(rail, 'graphite', .094, .122, knee, undefined, 16)
    cyl(rail, 'mli', .084, .026, [knee[0], .746, z], undefined, 16)
    cyl(rail, 'silver', .064, .045, [knee[0], .773, z], undefined, 12)
    cyl(rail, 'graphite', .033, .014, [knee[0], .799, z], undefined, 8)
    for (let j = 0; j < 12; j++) {
      const a = j * Math.PI / 6
      box(rail, 'titanium', [.008, .083, .013],
        [knee[0] + .094 * Math.sin(a), .683, z + .094 * Math.cos(a)], 0, [0, a, 0])
    }
    for (const dy of [.38, .424, .468, .512]) {
      cyl(rail, 'black', .06, .023, [side * .9, dy, z], undefined, 12)
    }
    cable(rail, 'black', [pivot, [side * .98, pivot[1] + .014, (pivot[2] + z) / 2],
      [side * 1.18, .704, z], [side * .86, .7, z + .05], [side * .84, .312, z], [side * .93, .28, z]], .017)
  }
}

function optic(parent, x, y, z, r) {
  cyl(parent, 'graphite', r, r * .86, [x, y, z], forward, 20)
  cyl(parent, 'titanium', r * .93, r * .092, [x, y, z + r * .44], forward, 20)
  cyl(parent, 'black', r * .85, r * .17, [x, y, z + r * .54], forward, 20)
  mesh(parent, new T.RingGeometry(.674 * r, .707 * r, 24), 'gold', [x, y, z + r * .63])
  const glass = new T.SphereGeometry(1, 20, 6, 0, 2 * Math.PI, 0, halfPi)
  mesh(parent, glass, 'glass', [x, y, z + r * .564], forward).scale.set(r * .646, r * .235, r * .646)
}

function instrumentMast(parent, accent, id, second) {
  const mast = group(parent, 'Stereo imaging and laser ranging', [.355, 1.08, .52])
  cyl(mast, 'graphite', .152, .1, [0, .058, 0])
  cyl(mast, 'mli', .119, .12, [0, .139, 0])
  cyl(mast, 'steel', .075, .705, [0, .51, 0])
  cyl(mast, 'mli', .079, .44, [0, .49, 0])
  for (const y of [.24, .55, .74]) {
    cyl(mast, 'graphite', .098, .024, [0, y, 0], null, 16)
    cyl(mast, 'silver', .099, .007, [0, y, 0], null, 16)
  }
  for (const s of sides) {
    tube(mast, 'titanium', [s * .16, .037, -.085], [s * .056, .312, -.046], .016)
    cyl(mast, 'steel', .031, .046, [s * .16, .044, -.085], undefined, 8)
  }
  box(mast, 'graphite', [.069, .243, .028], [0, .395, .077])
  label(mast, id, .203, .058, [0, .395, .092], [0, 0, halfPi], '#f4f6fa')
  cable(mast, 'gold', [[-.127, .058, -.15], [-.111, .22, -.04], [-.095, .68, 0],
    [-.16, .808, -.09], [0, .91, -.09]], .018)
  cyl(mast, 'graphite', .124, .091, [0, .814, 0])
  cyl(mast, 'silver', .1, .074, [0, .878, 0])
  const head = group(mast, 'Pan and tilt head', [0, .986, 0], [.085, second ? -.42 : .36, 0, 'YXZ'])
  // Broad ranging aperture above the stereo baseline. Recess the navigation pair
  // behind independent sun shades to keep direct light out of the small optics.
  box(head, 'steel', [.471, .184, .224], [0, .054, -.017], .016)
  box(head, 'mli', [.46, .17, .213], [0, .054, -.035], .021)
  box(head, 'white', [.493, .189, .053], [0, .056, .099], .015)
  box(head, 'silver', [.491, .009, .301], [0, .15, .011])
  box(head, accent, [.047, .01, .122], [-.171, .15, -.046])
  for (let i = -4; i <= 4; i++) {
    box(head, 'silver', [.009, .14, .042], [i * .038, .054, -.151])
  }
  optic(head, .127, .055, .137, .088)
  optic(head, -.161, .029, .125, .019)
  for (const y of [-.021, .129]) {
    for (const x of [-.22, .039, .218]) cyl(head, 'steel', .006, .009, [x, y, .126], forward, 6)
  }
  box(head, 'graphite', [.573, .034, .197], [0, -.048, .021])
  for (const s of sides) {
    cyl(head, 'steel', .058, .102, [s * .237, -.042, -.051], axle, 18)
    cyl(head, 'titanium', .043, .012, [s * .288, -.042, -.051], axle, 12)
    box(head, 'white', [.129, .106, .163], [s * .111, -.098, .044], .008)
    box(head, 'graphite', [.107, .078, .011], [s * .111, -.103, .124])
    optic(head, s * .111, -.103, .138, .034)
    box(head, 'mli', [.11, .09, .171], [s * .229, -.099, .037], .011)
    optic(head, s * .229, -.101, .138, .047)
    box(head, 'titanium', [.261, .009, .17], [s * .164, -.05, .094])
    cable(head, 'black', [[s * .24, -.084, -.018], [s * .218, -.138, -.087],
      [s * .158, -.074, -.115], [s * .145, .004, -.079]], .008)
  }
  const sensor = group(mast, 'Wind sensor boom', [.063, .51, 0], [0, Math.PI, 0])
  box(sensor, 'graphite', [.061, .053, .064], [-.018, 0, 0], .005)
  tube(sensor, 'silver', [0, 0, 0], [-.193, .024, 0], .015, 10)
  cyl(sensor, 'gold', .019, .04, [-.166, .021, 0], axle, 10)
  box(sensor, 'white', [.065, .034, .052], [-.22, .026, 0], .006)
  cable(mast, 'black', [[.125, .035, -.138], [.096, .25, -.048], [.087, .625, -.048],
    [.144, .784, -.076], [.088, .898, -.076]], .013)
}

function generator(parent) {
  const rtg = group(parent, 'Radioisotope generator and heat rejection fins', [0, .88, -.807], [.36, 0, 0])
  cyl(rtg, 'gold', .218, .135, [0, 0, -.053], forward)
  cyl(rtg, 'steel', .158, .565, [0, 0, -.36], forward)
  cyl(rtg, 'graphite', .135, .019, [0, 0, -.647], forward)
  cyl(rtg, 'titanium', .102, .02, [0, 0, -.657], forward, 16)
  for (const z of [-.27, -.36, -.45]) cyl(rtg, 'titanium', .166, .024, [0, 0, z], forward)
  for (let i = 0; i < 8; i++) {
    const angle = i * Math.PI / 4
    cyl(rtg, 'silver', .01, .016, [-Math.sin(angle) * .118, Math.cos(angle) * .118, -.658], forward, 6)
    box(rtg, 'graphite', [.022, .171, .477],
      [-Math.sin(angle) * .23, Math.cos(angle) * .23, -.36], 0, [0, 0, angle])
  }
  for (const z of [-.141, -.599]) cyl(rtg, 'silver', .178, .033, [0, 0, z], forward)
  for (const s of sides) {
    box(parent, 'steel', [.194, .25, .076], [s * .477, .801, -.782], .018)
    cyl(parent, 'graphite', .05, .075, [s * .513, .875, -.824], forward, 12)
    tube(parent, 'titanium', [s * .43, .696, -.733], [s * .13, .85, -1.12], .037)
    cable(parent, 'gold', [[s * .513, .875, -.845], [s * .365, 1, -.973],
      [s * .228, .961, -.924], [s * .165, .931, -.85]], .021)
  }
}

// A near-hemispherical relay pattern and two separate direct-to-Earth paths.
// The high-gain array rotates in azimuth at the base and elevation at the trunnion.
function radios(parent, second) {
  const high = group(parent, 'Steerable X-band high-gain antenna', [-.493, 1.116, -.216])
  cyl(high, 'steel', .104, .062, [0, .021, 0], null, 16)
  cyl(high, 'silver', .086, .024, [0, .063, 0], null, 16)
  const mount = group(high, 'Azimuth drive', [0, .075, 0], [0, second ? -.58 : .39, 0])
  cyl(mount, 'mli', .067, .098, [0, .047, 0], null, 12)
  cyl(mount, 'steel', .049, .157, [0, .185, 0], axle, 16)
  for (const s of sides) {
    tube(mount, 'titanium', [s * .042, .068, 0], [s * .086, .185, 0], .019, 8)
    cyl(mount, 'graphite', .038, .032, [s * .088, .185, 0], axle, 12)
    cyl(mount, 'silver', .025, .012, [s * .106, .185, 0], axle, 8)
  }
  const panel = group(mount, 'Elevation drive and hexagonal array', [0, .185, 0], [second ? -.88 : -.47, 0, 0])
  cyl(panel, 'foil', .067, .056, [0, 0, .048], forward, 6, .15)
  cyl(panel, 'silver', .162, .022, [0, 0, .086], forward, 6)
  cyl(panel, 'graphite', .149, .007, [0, 0, .097], forward, 6)
  cyl(panel, 'fabric', .145, .005, [0, 0, .102], forward, 6)
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3
    cyl(panel, 'steel', .0045, .006, [.15 * Math.sin(a), .15 * Math.cos(a), .099], forward, 6)
  }
  cable(mount, 'black', [[0, -.025, -.078], [.096, .017, -.096], [.129, .116, -.06],
    [.119, .191, -.044], [.086, .178, -.011]], .009)

  const relay = group(parent, 'UHF orbiter relay antenna', [.474, 1.115, -.521])
  cyl(relay, 'steel', .086, .026, [0, .012, 0], null, 12)
  cyl(relay, 'graphite', .045, .163, [0, .086, 0], null, 12)
  cyl(relay, 'mli', .048, .081, [0, .095, 0], null, 12)
  cyl(relay, 'white', .099, .239, [0, .28, 0], null, 24)
  for (const y of [.171, .393]) cyl(relay, 'titanium', .102, .009, [0, y, 0], null, 24)
  for (const s of sides) tube(relay, 'steel', [s * .095, .004, .066], [s * .03, .161, .023], .009, 8)
  cable(relay, 'black', [[-.061, .169, 0], [-.069, .034, 0], [-.12, .02, .092], [-.12, .001, .248]], .01)

  const low = group(parent, 'X-band low-gain receive antenna', [-.421, 1.115, -.603])
  cyl(low, 'titanium', .072, .035, [0, .017, 0], null, 12)
  cyl(low, 'white', .05, .089, [0, .078, 0], null, 12, .025)
  cyl(low, 'graphite', .022, .097, [0, .165, 0], null, 12)
  cyl(low, 'gold', .024, .011, [0, .213, 0], null, 12)
  cyl(low, 'white', .024, .046, [0, .239, 0], null, 16, .049)
  cyl(low, 'silver', .05, .009, [0, .264, 0], null, 16)
  cyl(low, 'white', .049, .041, [0, .288, 0], null, 16, .013)
}

function scienceArm(parent) {
  const arm = group(parent, 'Folding geotechnical arm')
  const shoulder = [-.49, .816, 1.11]
  const elbow = [-.165, .367, 1.256]
  const wrist = [.438, .54, 1.303]
  box(arm, 'graphite', [.24, .22, .179], [-.49, .816, 1.017], .025)
  tube(arm, 'mli', shoulder, elbow, .078, 12)
  tube(arm, 'titanium', elbow, wrist, .065, 12)
  tube(arm, 'silver', [-.415, .763, 1.053], [-.075, .431, 1.21], .026)
  tube(arm, 'steel', [-.165, .438, 1.256], [.425, .608, 1.303], .017)
  cable(arm, 'gold', [[-.52, .785, .98], [-.62, .689, 1.187], [-.296, .305, 1.351],
    [.021, .327, 1.355], [.316, .407, 1.373], [.508, .498, 1.29]], .019)
  cable(arm, 'black', [[-.55, .79, .971], [-.65, .686, 1.198], [-.312, .282, 1.351],
    [.021, .302, 1.355], [.316, .381, 1.373], [.516, .463, 1.29]], .014)
  for (const [from, to, radius] of [[shoulder, elbow, .086], [elbow, wrist, .073]]) {
    const at = along(from, to)
    for (const t of [.23, .69]) {
      tube(arm, 'graphite', at(t), at(t + .062), radius)
    }
  }
  // Strain relief holds the paired leads outside the moving joint covers.
  for (const [x, y, z] of [[-.62, .686, 1.185], [-.304, .294, 1.351], [.316, .395, 1.373]]) {
    box(arm, 'steel', [.029, .071, .057], [x, y, z], .005)
  }
  for (const [x, y, z] of [shoulder, elbow, wrist]) {
    cyl(arm, 'steel', .114, .196, [x, y, z], forward, 16)
    cyl(arm, 'graphite', .099, .027, [x, y, z + .101], forward, 16)
    cyl(arm, 'silver', .077, .04, [x, y, z + .115], forward, 12)
    cyl(arm, 'graphite', .034, .021, [x, y, z + .14], forward, 8)
    for (const dx of [-.04, .04]) {
      for (const dy of [-.04, .04]) cyl(arm, 'steel', .009, .012, [x + dx, y + dy, z + .137], forward, 6)
    }
  }
  const probe = group(arm, 'Penetrometer and close focus camera', [.438, .375, 1.303])
  const motor = group(probe, 'Probe feed and guide rails', [-.115, -.037, .029])
  cyl(motor, 'graphite', .043, .155, [0, 0, 0], null, 12)
  cyl(motor, 'foil', .045, .09, [0, 0, 0], null, 12)
  for (const s of sides) {
    cyl(probe, 'silver', .007, .13, [s * .049, -.161, .042], null, 8)
    box(probe, 'steel', [.025, .025, .059], [s * .049, -.209, .041])
  }
  box(probe, 'titanium', [.12, .013, .047], [0, -.21, .022])
  cyl(probe, 'silver', .135, .13, [0, .016, 0], undefined, 12)
  cyl(probe, 'graphite', .106, .061, [0, -.069, 0], undefined, 12)
  cyl(probe, 'gold', .057, .065, [0, -.114, 0])
  cyl(probe, 'steel', .018, .14, [0, -.198, 0], undefined, 10)
  for (let i = 0; i < 4; i++) {
    cyl(probe, 'graphite', .0195, .007, [0, -.17 - i * .024, 0], undefined, 12)
  }
  cyl(probe, 'titanium', 0, .052, [0, -.294, 0], undefined, 10, .026)
  box(probe, 'mli', [.107, .11, .096], [.135, .016, .057], .012)
  optic(probe, .135, .016, .115, .043)
}

function deckFittings(parent) {
  const deck = group(parent, 'Equipment covers and cable trays', [0, 1.106, 0])
  for (const s of sides) {
    for (const z of [-.424, .418]) {
      box(deck, 'steel', [.553, .012, .762], [.334 * s, .001, z])
      box(deck, 'white', [.531, .012, .74], [.334 * s, .006, z])
      for (const end of sides) {
        cyl(deck, 'titanium', .014, .014, [.565 * s, .014, z + end * .333], undefined, 6)
      }
    }
    const rear = group(deck, 'Rear hazard camera', [s * .536, .058, -.787], [-.147, Math.PI, 0])
    box(rear, 'graphite', [.138, .104, .107], [0, 0, 0], .018)
    optic(rear, 0, 0, .063, .044)
    box(rear, 'white', [.165, .013, .156], [0, .052, .019])
    cable(deck, 'black', [[s * .536, .047, -.76], [s * .57, .035, -.657],
      [s * .602, .032, -.479], [s * .586, .032, -.326], [s * .478, 0, -.295]], .012)
    for (const z of [-.603, -.446]) box(deck, 'titanium', [.055, .051, .02], [s * .592, .023, z])
    const latch = group(deck, 'Tie-down clevis', [s * .664, .015, .114])
    box(latch, 'graphite', [.074, .034, .168], [0, 0, 0])
    for (const end of sides) box(latch, 'steel', [.056, .058, .02], [0, .027, .052 * end])
    cyl(latch, 'silver', .014, .139, [0, .041, 0], forward, 10)
  }
  const differential = group(deck, 'Rocker differential', [0, .112, -.013])
  cyl(differential, 'steel', .066, .155, [0, -.036, 0], null, 16)
  cyl(differential, 'silver', .08, .019, [0, .047, 0], null, 16)
  cyl(differential, 'graphite', .04, .022, [0, .059, 0], null, 12)
  for (const s of sides) {
    const link = [s * .823, .009, -.013]
    box(differential, 'graphite', [.799, .045, .07], [s * .424, .01, 0])
    box(differential, 'titanium', [.721, .009, .029], [s * .425, .034, 0])
    tube(differential, 'steel', link, [s * .84, -.39, .053], .032)
    cyl(differential, 'silver', .053, .083, link, null, 12)
  }
  const target = group(deck, 'Mast camera calibration target', [-.046, .034, .795])
  cyl(target, 'graphite', .117, .104, [0, 0, 0])
  cyl(target, 'gold', .111, .019, [0, .058, 0])
  cyl(target, 'black', .103, .012, [0, .068, 0])
  const chips = ['white', 'silver', 'steel', 'graphite', 'red', 'gold', 'teal', 'blue']
  chips.forEach((finish, i) => {
    const a = i * Math.PI / 4
    cyl(target, finish, .022, .008, [.068 * Math.cos(a), .075, .068 * Math.sin(a)], undefined, 12)
  })
  cyl(target, 'white', .035, .012, [0, .079, 0])
  cyl(target, 'graphite', .009, .075, [0, .12, 0], undefined, 8)
}

export function survey(second = false) {
  const id = second ? 'R1/B' : 'R1/A'
  const accent = second ? 'teal' : 'orange'
  const root = group(null, id + ' terrain survey rover')
  const wheel = driveWheel(.285, .31, 48, accent)
  const body = group(root, 'Insulated avionics bay and instrument deck')
  box(body, 'graphite', [1.32, .463, 1.74], [0, .839, .076], .082)
  box(body, 'steel', [1.09, .035, 1.51], [0, .607, .077], .017)
  for (const x of [-.44, -.22, 0, .22, .44]) box(body, 'titanium', [.044, .039, 1.36], [x, .585, .077])
  box(body, 'mli', [1.355, .32, 1.72], [0, .862, .073], .052)
  box(body, 'titanium', [1.47, .068, 1.854], [0, 1.023, .08], .023)
  box(body, 'silver', [1.46, .083, 1.836], [0, 1.065, .08], .023)
  box(body, 'white', [1.298, .333, .073], [0, .844, .939], .03)
  label(body, id, .39, .165, [.184, .862, .978])
  box(body, accent, [.028, .224, .014], [.5, .839, .976])
  box(body, 'graphite', [.354, .013, .014], [.184, .76, .976])
  box(body, 'black', [.103, .103, .008], [.5, .839, .985])
  for (const s of sides) box(body, 'white', [.05, .05, .005], [.5 + s * .025, .839 + s * .025, .99])
  deckFittings(body)
  const service = group(body, 'Dust-capped sampling ports', [-.191, .829, .978])
  box(service, 'steel', [.263, .141, .021], [0, 0, 0], .009)
  for (const s of sides) {
    cyl(service, 'graphite', .05, .043, [.061 * s, 0, .018], forward, 12)
    cyl(service, 'titanium', .039, .019, [.061 * s, 0, .041], forward, 8)
    box(service, 'orange', [.014, .052, .009], [.061 * s, 0, .053])
    for (const y of [.732, .957]) {
      cyl(body, 'steel', .011, .009, [.601 * s, y, .978], forward, 6)
    }
    box(body, 'mli', [.053, .315, .734], [s * .685, .856, -.343], .019)
    box(body, 'white', [.053, .315, .672], [s * .685, .856, .531], .019)
    box(body, accent, [.019, .298, .036], [s * .711, .86, .769])
    label(body, 'SURVEY', .37, .091, [s * .714, .914, .45], [0, s * halfPi, 0])
    for (const z of [-.633, -.066, .259, .662]) {
      for (const y of [.745, .963]) cyl(body, 'titanium', .012, .01, [s * .712, y, z], axle, 6)
    }
    for (let i = 0; i < 7; i++) {
      box(body, 'steel', [.016, .154, .02], [s * .714, .881, -.63 + .06 * i])
    }
    for (const z of [-.65, -.19, .21, .684]) {
      cyl(body, 'steel', .023, .016, [s * .663, 1.11, z], undefined, 6)
      box(body, 'silver', [.068, .032, .061], [s * .717, 1.035, z])
    }
    for (const z of [-.71, .135, .881]) {
      box(body, 'steel', [.055, .335, .023], [s * .697, .849, z])
    }
    cable(body, 'black', [[s * .583, .783, .948], [s * .698, .69, .875],
      [s * .729, .705, .688], [s * .716, .679, .178], [s * .684, .637, -.315]], .013)
    cable(body, 'gold', [[s * .53, .673, -.666], [s * .667, .654, -.435],
      [s * .655, .634, .55], [s * .492, .725, .931]], .022)
    box(body, 'steel', [.193, .102, .126], [s * .534, 1.137, .921], .017)
    box(body, 'white', [.217, .015, .172], [s * .534, 1.186, .943])
    for (const dx of [-.045, .045]) optic(body, s * .534 + dx, 1.135, 1.003, .036)
    suspension(root, s, wheel)
  }
  box(body, 'mli', [.415, .097, .342], [-.313, 1.15, .452], .024)
  for (const x of [-.438, -.191]) box(body, 'titanium', [.032, .105, .352], [x, 1.15, .452])
  box(body, 'steel', [.381, .072, .501], [.335, 1.135, -.031], .02)
  for (let i = 0; i < 8; i++) box(body, 'silver', [.336, .024, .03], [.335, 1.18, -.237 + i * .058])
  cable(body, 'gold', [[-.266, 1.155, .312], [-.162, 1.14, .207], [-.029, 1.145, .149],
    [-.017, 1.145, -.173], [-.193, 1.143, -.28], [-.491, 1.133, -.28]], .014)
  cable(body, 'black', [[-.31, 1.166, .316], [-.209, 1.145, .175], [-.059, 1.145, .129],
    [-.052, 1.144, -.156], [-.249, 1.149, -.314], [-.367, 1.14, -.401], [-.414, 1.137, -.586]], .011)
  for (const z of [-.106, .082]) box(body, 'steel', [.069, .06, .025], [-.024, 1.133, z])
  cable(body, 'black', [[.317, 1.142, .28], [.227, 1.126, .345], [.234, 1.13, .605], [.347, 1.146, .619]], .013)
  instrumentMast(root, accent, id, second)
  generator(root)
  radios(root, second)
  scienceArm(root)
  return root
}

export function micro() {
  const root = group(null, 'R2 route scout')
  const wheel = driveWheel(.102, .09, 24, 'orange')
  const drive = group(root, 'Four wheel drive and battery')
  box(drive, 'graphite', [.36, .132, .61], [0, .162, -.016], .029)
  box(drive, 'steel', [.281, .034, .548], [0, .099, -.016], .012)
  for (const x of [-.102, -.051, 0, .051, .102]) {
    box(drive, 'titanium', [.016, .014, .485], [x, .082, -.016])
  }
  box(drive, 'foil', [.376, .094, .59], [0, .174, -.016], .014)
  box(drive, 'mli', [.383, .064, .584], [0, .206, -.016], .014)
  const dock = group(drive, 'Rear charging contacts', [0, .171, -.312], [0, Math.PI, 0])
  box(dock, 'steel', [.247, .079, .03], [0, 0, 0], .007)
  label(dock, 'R2', .062, .031, [0, 0, .016], undefined, '#f4f6fa')
  for (const s of sides) {
    cyl(dock, 'black', .029, .021, [s * .075, 0, .017], forward, 12)
    cyl(dock, 'gold', .02, .015, [s * .075, 0, .026], forward, 12)
    box(dock, 'orange', [.014, .052, .018], [s * .108, 0, .018])
    for (const z of [-.284, .284]) {
      wheel(drive, s, .244, z)
      cable(drive, 'black', [[s * .184, .16, z * .45], [s * .201, .123, z * .5],
        [s * .179, .091, z * .86], [s * .186, .101, z]], .004)
      cyl(drive, 'steel', .037, .092, [.171 * s, .102, z], axle, 12)
      tube(drive, 'titanium', [.183 * s, .161, z * .45], [.183 * s, .102, z], .017)
      cyl(drive, 'silver', .026, .023, [.189 * s, .161, z * .45], axle, 12)
      cyl(drive, 'graphite', .014, .013, [.204 * s, .161, z * .45], axle, 8)
      box(drive, 'steel', [.052, .052, .029], [.2 * s, .213, z * .59])
      cyl(drive, 'silver', .008, .008, [.226 * s, .213, z * .59], axle, 6)
    }
    box(drive, 'graphite', [.015, .076, .176], [.188 * s, .165, 0])
    for (let i = -3; i <= 3; i++) {
      box(drive, 'silver', [.018, .071, .008], [.197 * s, .165, i * .022])
    }
    cable(drive, 'gold', [[s * .183, .195, -.205], [s * .212, .152, -.061],
      [s * .216, .153, .085], [s * .185, .203, .19]], .006)
    tube(drive, 'titanium', [s * .129, .114, .239], [s * .129, .113, .325], .012)
    cyl(drive, 'graphite', .018, .037, [s * .129, .113, .328], axle, 8)
  }
  cyl(drive, 'silver', .011, .263, [0, .113, .328], axle, 10)
  const lid = group(root, 'Photovoltaic lid')
  box(lid, 'steel', [.526, .022, .576], [0, .248, -.075], .009)
  for (const s of sides) {
    box(lid, 'solar', [.246, .007, .552], [s * .128, .26, -.075])
    box(lid, 'silver', [.013, .027, .57], [s * .258, .25, -.075])
    box(lid, 'gold', [.003, .007, .554], [s * .006, .262, -.075])
    for (const z of [-.211, -.075, .061]) {
      box(lid, 'silver', [.247, .006, .003], [s * .128, .261, z])
      box(lid, 'steel', [.017, .027, .024], [s * .258, .251, z])
      cyl(lid, 'silver', .006, .005, [s * .258, .265, z], undefined, 6)
    }
    for (const z of [-.335, .186]) {
      box(lid, 'titanium', [.016, .029, .044], [s * .258, .251, z])
      cyl(lid, 'graphite', .005, .006, [s * .258, .266, z], undefined, 6)
    }
  }
  const radio = group(lid, 'Local link antenna', [.218, .264, -.321])
  box(radio, 'mli', [.074, .012, .055], [0, 0, 0], .004)
  cyl(radio, 'black', .019, .026, [0, .008, 0], null, 10)
  cyl(radio, 'titanium', .012, .017, [0, .024, 0], null, 8)
  cyl(radio, 'white', .006, .078, [0, .069, 0], null, 8, .004)
  cyl(radio, 'graphite', .005, .009, [0, .108, 0], null, 8)
  cable(radio, 'black', [[.011, .009, 0], [.031, .007, -.019],
    [.026, -.017, -.047], [-.039, -.046, -.029], [-.061, -.056, .027]], .003)

  const eyes = group(root, 'Stereo navigation bar and downward ranger', [0, .259, .285])
  box(eyes, 'steel', [.216, .126, .081], [0, -.049, 0], .011)
  box(eyes, 'mli', [.414, .102, .112], [0, .023, 0], .017)
  box(eyes, 'graphite', [.39, .076, .016], [0, .022, .055], .006)
  for (const s of sides) {
    optic(eyes, s * .15, .021, .075, .033)
    box(eyes, 'steel', [.076, .006, .059], [s * .15, .058, .067])
    cyl(eyes, 'steel', .031, .014, [s * .206, .023, 0], axle, 12)
    cyl(eyes, 'titanium', .02, .013, [s * .215, .023, 0], axle, 8)
    cyl(eyes, 'graphite', .012, .008, [s * .221, .023, 0], axle, 6)
    for (const y of [-.006, .051]) {
      cyl(eyes, 'silver', .004, .005, [s * .107, y, .064], forward, 6)
    }
    box(eyes, 'black', [.037, .021, .01], [s * .084, .024, .064])
    box(eyes, 'indicator', [.024, .009, .008], [s * .084, .024, .067])
  }
  label(eyes, 'T1 / R2', .113, .029, [0, .022, .065], undefined, '#f4f6fa')
  box(eyes, 'silver', [.267, .017, .139], [0, .074, .012], .005)
  for (const s of sides) {
    box(eyes, 'orange', [.011, .003, .111], [s * .091, .083, .011])
    cable(eyes, 'black', [[s * .171, .008, -.044], [s * .188, -.029, -.057],
      [s * .158, -.068, .015], [s * .098, -.057, .026]], .005)
    box(eyes, 'steel', [.021, .068, .051], [s * .118, -.046, .011], .003)
  }
  box(eyes, 'black', [.079, .004, .079], [0, .083, .012])
  for (const s of sides) {
    box(eyes, 'white', [.038, .003, .038], [s * .019, .085, .012 + s * .019])
    for (const z of [-.039, .063]) cyl(eyes, 'steel', .007, .006, [s * .115, .082, z], undefined, 6)
  }
  const ranger = group(eyes, 'Slope sensor', [0, -.078, .037], [.47, 0, 0])
  box(ranger, 'white', [.134, .057, .061], [0, 0, 0], .009)
  for (const s of sides) {
    optic(ranger, s * .036, 0, .037, .017)
    cyl(ranger, 'titanium', .018, .016, [s * .069, 0, 0], axle, 12)
    cyl(ranger, 'graphite', .009, .014, [s * .075, 0, 0], axle, 8)
  }
  return root
}

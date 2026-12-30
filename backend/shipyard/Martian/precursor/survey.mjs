import * as T from 'three'
import { group, mesh, box, cyl, tube, cable, label } from './kit.mjs'

const halfPi = Math.PI / 2
const axle = [0, 0, -halfPi]
const forward = [halfPi, 0, 0]
const sides = [-1, 1]

// Leave the rims open so the spring spokes and inner drive units are visible.
function wheel(parent, side, x, z, radius, width, ribs, accent = 'orange') {
  const wheel = group(parent, 'Drive wheel', [side * x, radius, z], [0, side < 0 ? Math.PI : 0, 0])
  const rim = [
    [.89, -.5], [.955, -.5], [.955, .5], [.89, .5], [.89, .46],
    [.925, .46], [.925, -.46], [.89, -.46], [.89, -.5],
  ].map(([r, p]) => new T.Vector2(r * radius, p * width))
  mesh(wheel, new T.LatheGeometry(rim, ribs * 2), 'graphite', [0, 0, 0], axle)
  mesh(wheel, new T.RingGeometry(radius * .89, radius * .949, ribs * 2), 'titanium',
    [width * .501, 0, 0], [0, halfPi, 0])
  for (let i = 0; i < ribs; i++) {
    const tread = group(wheel, 'Chevron', [0, 0, 0], [i * 2 * Math.PI / ribs, 0, 0])
    for (const s of sides) {
      box(tread, 'steel', [width * .503, radius * .065, radius * .046],
        [s * width * .24, radius * .9675, 0], 0, [0, side * s * .22, 0])
    }
  }
  // Two offset rows of folded leaf springs connect the hub to the tire.
  const leaf = new T.Shape([
    [.25, -.084], [.57, .135], [.935, .028], [.935, .096],
    [.57, .225], [.25, .085],
  ].map(([r, t]) => new T.Vector2(r * radius, t * radius)))
  const spring = new T.ExtrudeGeometry(leaf, { depth: width * .185, bevelEnabled: false })
  for (let i = 0; i < 6; i++) {
    const spoke = group(wheel, 'Spring spoke', [0, 0, 0], [i * Math.PI / 3, 0, 0])
    mesh(spoke, spring, 'silver', [width * .136, 0, 0], [0, halfPi, halfPi])
    mesh(spoke, spring, 'steel', [-width * .314, 0, 0], [Math.PI / 6, halfPi, halfPi])
    cyl(spoke, 'steel', radius * .037, width * .08, [width * .42, radius * .26, 0], axle, 6)
    box(spoke, i ? 'graphite' : accent, [width * .017, radius * .069, radius * .135],
      [width * .5, radius * .911, radius * .048])
  }
  cyl(wheel, 'black', radius * .32, width * .98, [-width * .15, 0, 0], axle, 16)
  cyl(wheel, 'silver', radius * .35, width * .09, [width * .36, 0, 0], axle, 16)
  cyl(wheel, 'graphite', radius * .21, width * .11, [width * .434, 0, 0], axle, 12)
  cyl(wheel, accent, radius * .158, width * .034, [width * .482, 0, 0], axle, 12)
  cyl(wheel, 'steel', radius * .093, width * .018, [width * .501, 0, 0], axle, 6)
}

function suspension(parent, side, accent) {
  const rail = group(parent, side > 0 ? 'Right rocker and bogie' : 'Left rocker and bogie')
  const anchor = [side * .84, .827, .04]
  const hinge = [side * .903, .683, -.63]
  tube(rail, 'graphite', [side * .64, .827, .04], anchor, .12, 16)
  tube(rail, 'silver', anchor, hinge, .065)
  tube(rail, 'steel', hinge, [side * .91, .285, -.16], .055)
  for (const [x, y, z] of [anchor, hinge, [side * .91, .285, -.16]]) {
    cyl(rail, 'graphite', .11, .148, [x, y, z], axle, 16)
    cyl(rail, 'silver', .082, .032, [x + side * .074, y, z], axle, 16)
    cyl(rail, accent, .044, .04, [x + side * .085, y, z], axle, 8)
  }
  cable(rail, 'gold', [[side * .78, .88, .102], [side * .87, .927, -.16],
    [side * .91, .79, -.64], [side * .965, .53, -.49], [side * .955, .32, -.16]], .015)
  for (const z of [-1.19, -.16, 1.19]) {
    wheel(rail, side, 1.15, z, .285, .31, 28, accent)
    tube(rail, 'steel', [side * .9, .285, z], [side * 1.04, .285, z], .063)
    if (z === -.16) continue
    const pivot = z > 0 ? anchor : hinge
    const knee = [side * 1.09, .683, z]
    tube(rail, 'silver', pivot, knee, .06, 12)
    tube(rail, 'steel', [side * .9, .285, z], [side * .9, .635, z], .05)
    tube(rail, 'steel', [side * .9, .635, z], [side * 1.09, .635, z], .047)
    cyl(rail, 'graphite', .094, .122, knee, undefined, 16)
    cyl(rail, accent, .084, .026, [knee[0], .746, z], undefined, 16)
    cyl(rail, 'silver', .064, .045, [knee[0], .773, z], undefined, 12)
    cyl(rail, 'graphite', .033, .014, [knee[0], .799, z], undefined, 8)
    for (const dy of [.38, .424, .468, .512]) {
      cyl(rail, 'black', .06, .023, [side * .9, dy, z], undefined, 12)
    }
    cable(rail, 'black', [pivot, [side * .98, pivot[1] + .014, (pivot[2] + z) / 2],
      [side * 1.18, .704, z], [side * .86, .7, z + .05], [side * .84, .312, z], [side * .93, .28, z]], .017)
  }
}

function optic(parent, x, y, z, r) {
  cyl(parent, 'graphite', r, r * .86, [x, y, z], forward, 20)
  cyl(parent, 'gold', r * .88, r * .092, [x, y, z + r * .44], forward, 20)
  cyl(parent, 'black', r * .79, r * .17, [x, y, z + r * .54], forward, 20)
  // The back of the lens sits entirely inside its barrel.
  const glass = new T.SphereGeometry(1, 20, 6, 0, 2 * Math.PI, 0, halfPi)
  mesh(parent, glass, 'glass', [x, y, z + r * .564], forward).scale.set(r * .646, r * .235, r * .646)
}

function instrumentMast(parent, accent, id, second) {
  const mast = group(parent, 'Stereo imaging and laser ranging', [.355, 1.08, .52])
  cyl(mast, 'graphite', .152, .1, [0, .058, 0])
  cyl(mast, 'white', .119, .12, [0, .139, 0])
  cyl(mast, 'steel', .075, .705, [0, .51, 0])
  cyl(mast, 'white', .079, .44, [0, .49, 0])
  for (const y of [.24, .55, .74]) cyl(mast, accent, .084, .029, [0, y, 0])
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
  const head = group(mast, 'Pan and tilt head', [0, 1.008, 0], [.074, second ? .58 : .13, 0])
  box(head, 'white', [.476, .252, .255], [0, 0, 0], .038)
  box(head, 'black', [.423, .207, .035], [0, -.004, .119], .014)
  box(head, 'silver', [.49, .019, .32], [0, .119, .022])
  box(head, accent, [.16, .021, .325], [-.097, .119, .022])
  box(head, 'steel', [.366, .175, .034], [0, -.012, -.126], .008)
  for (let i = -4; i <= 4; i++) {
    box(head, 'silver', [.014, .155, .042], [i * .038, -.012, -.155])
  }
  for (const y of [-.076, .076]) {
    for (const s of sides) cyl(head, 'silver', .009, .009, [s * .187, y, .138], forward, 6)
    box(head, 'indicator', [.029, .01, .009], [.024, y, .138])
  }
  optic(head, -.083, 0, .164, .092)
  optic(head, .102, .031, .154, .051)
  optic(head, .105, -.057, .154, .025)
  for (const s of sides) {
    cyl(head, 'steel', .091, .118, [s * .261, 0, 0], axle)
    box(head, 'white', [.15, .15, .194], [s * .326, 0, .007], .022)
    optic(head, s * .326, 0, .125, .058)
    box(head, 'graphite', [.142, .014, .153], [s * .326, .074, .095])
    cyl(head, accent, .048, .018, [s * .403, 0, 0], axle, 12)
    cyl(head, 'titanium', .033, .02, [s * .411, 0, 0], axle, 8)
    cable(head, 'black', [[s * .3, 0, -.071], [s * .304, -.033, -.119],
      [s * .239, -.075, -.146], [s * .187, -.073, -.095]], .009)
  }
}

function powerAndRadio(parent, accent) {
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

  const radio = group(parent, 'Steerable antenna and UHF relay', [-.35, 1.1, -.298])
  cyl(radio, 'silver', .117, .12, [0, .052, 0])
  cyl(radio, 'black', .062, .229, [0, .2, 0])
  cyl(radio, 'titanium', .078, .218, [0, .309, 0], axle)
  const panel = group(radio, 'High gain array', [0, .388, .034], [-.68, -.415, 0])
  cyl(panel, 'foil', .236, .102, [0, 0, -.033], forward, 12, .314)
  cyl(panel, 'steel', .319, .038, [0, 0, .029], forward, 12)
  cyl(panel, 'white', .302, .015, [0, 0, .055], forward, 12)
  for (const s of sides) {
    for (const x of [-.166, .166]) cyl(panel, 'steel', .012, .012, [x, .201 * s, .063], forward, 6)
  }
  box(panel, accent, [.065, .02, .012], [0, .268, .065])
  for (const s of sides) {
    tube(radio, 'steel', [s * .103, .307, 0], [s * .071, .436, -.069], .017)
    for (let i = 1; i <= 3; i++) {
      const span = 2 * Math.sqrt(.274 ** 2 - (.074 * i) ** 2)
      box(panel, 'silver', [span, .003, .003], [0, s * i * .074, .062])
      box(panel, 'silver', [.003, span, .003], [s * i * .074, 0, .062])
    }
  }
  cyl(radio, 'silver', .076, .105, [.812, .05, -.219])
  cyl(radio, 'graphite', .039, .212, [.812, .193, -.219])
  cyl(radio, 'white', .044, .321, [.812, .434, -.219])
  cyl(radio, accent, .045, .025, [.812, .602, -.219])
  cyl(radio, 'steel', .009, .267, [.812, .733, -.219], undefined, 8)
}

function scienceArm(parent, accent) {
  const arm = group(parent, 'Folding geotechnical arm')
  const shoulder = [-.49, .816, 1.11]
  const elbow = [-.165, .367, 1.256]
  const wrist = [.438, .54, 1.303]
  box(arm, 'graphite', [.24, .22, .179], [-.49, .816, 1.017], .025)
  tube(arm, 'white', shoulder, elbow, .078, 12)
  tube(arm, 'white', elbow, wrist, .065, 12)
  tube(arm, 'silver', [-.415, .763, 1.053], [-.075, .431, 1.21], .026)
  tube(arm, 'steel', [-.165, .438, 1.256], [.425, .608, 1.303], .017)
  cable(arm, 'gold', [[-.52, .785, .98], [-.62, .689, 1.187], [-.296, .305, 1.351],
    [.021, .327, 1.355], [.316, .407, 1.373], [.508, .498, 1.29]], .019)
  for (const [x, y, z] of [shoulder, elbow, wrist]) {
    cyl(arm, 'steel', .114, .196, [x, y, z], forward, 16)
    cyl(arm, accent, .099, .027, [x, y, z + .101], forward, 16)
    cyl(arm, 'white', .077, .04, [x, y, z + .115], forward, 12)
    cyl(arm, 'graphite', .034, .021, [x, y, z + .14], forward, 8)
    for (const dx of [-.04, .04]) {
      for (const dy of [-.04, .04]) cyl(arm, 'steel', .009, .012, [x + dx, y + dy, z + .137], forward, 6)
    }
  }
  const probe = group(arm, 'Penetrometer and close focus camera', [.438, .375, 1.303])
  cyl(probe, 'silver', .135, .13, [0, .016, 0], undefined, 12)
  cyl(probe, 'graphite', .106, .061, [0, -.069, 0], undefined, 12)
  cyl(probe, 'gold', .057, .065, [0, -.114, 0])
  cyl(probe, 'steel', .018, .14, [0, -.198, 0], undefined, 10)
  for (let i = 0; i < 4; i++) {
    cyl(probe, 'graphite', .0195, .007, [0, -.17 - i * .024, 0], undefined, 12)
  }
  cyl(probe, 'titanium', 0, .052, [0, -.294, 0], undefined, 10, .026)
  box(probe, 'white', [.107, .11, .096], [.135, .016, .057], .012)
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
  const body = group(root, 'Insulated avionics bay and instrument deck')
  box(body, 'graphite', [1.32, .463, 1.74], [0, .839, .076], .082)
  box(body, 'steel', [1.09, .035, 1.51], [0, .607, .077], .017)
  for (const x of [-.44, -.22, 0, .22, .44]) box(body, 'titanium', [.044, .039, 1.36], [x, .585, .077])
  box(body, 'foil', [1.355, .32, 1.72], [0, .862, .073], .052)
  box(body, 'titanium', [1.47, .068, 1.854], [0, 1.023, .08], .023)
  box(body, 'white', [1.46, .083, 1.836], [0, 1.065, .08], .023)
  box(body, 'white', [1.298, .333, .073], [0, .844, .939], .03)
  label(body, id, .39, .165, [.184, .862, .978])
  box(body, accent, [.126, .276, .014], [.5, .839, .976])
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
    box(body, 'white', [.053, .315, .734], [s * .685, .856, -.343], .019)
    box(body, 'white', [.053, .315, .672], [s * .685, .856, .531], .019)
    box(body, accent, [.019, .298, .094], [s * .711, .86, .769])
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
    cable(body, 'gold', [[s * .53, .673, -.666], [s * .667, .654, -.435],
      [s * .655, .634, .55], [s * .492, .725, .931]], .022)
    box(body, 'steel', [.193, .102, .126], [s * .534, 1.137, .921], .017)
    box(body, 'white', [.217, .015, .172], [s * .534, 1.186, .943])
    for (const dx of [-.045, .045]) optic(body, s * .534 + dx, 1.135, 1.003, .036)
    suspension(root, s, accent)
  }
  box(body, 'fabric', [.415, .097, .342], [-.313, 1.15, .452], .024)
  for (const x of [-.438, -.191]) box(body, 'titanium', [.032, .105, .352], [x, 1.15, .452])
  box(body, 'steel', [.381, .072, .501], [.335, 1.135, -.031], .02)
  for (let i = 0; i < 8; i++) box(body, 'silver', [.336, .024, .03], [.335, 1.18, -.237 + i * .058])
  cable(body, 'gold', [[-.266, 1.155, .312], [-.162, 1.14, .207], [-.029, 1.145, .149],
    [-.017, 1.145, -.173], [-.162, 1.143, -.28], [-.258, 1.158, -.282]], .014)
  for (const z of [-.106, .082]) box(body, 'steel', [.069, .06, .025], [-.024, 1.133, z])
  cable(body, 'black', [[.317, 1.142, .28], [.227, 1.126, .345], [.234, 1.13, .605], [.347, 1.146, .619]], .013)
  instrumentMast(root, accent, id, second)
  powerAndRadio(root, accent)
  scienceArm(root, accent)
  return root
}

export function micro() {
  const root = group(null, 'R2 route scout')
  const drive = group(root, 'Four wheel drive and battery')
  box(drive, 'graphite', [.36, .132, .61], [0, .162, -.016], .029)
  box(drive, 'steel', [.281, .034, .548], [0, .099, -.016], .012)
  for (const x of [-.102, -.051, 0, .051, .102]) {
    box(drive, 'titanium', [.016, .014, .485], [x, .082, -.016])
  }
  box(drive, 'foil', [.376, .094, .59], [0, .174, -.016], .014)
  box(drive, 'white', [.383, .064, .584], [0, .206, -.016], .014)
  const dock = group(drive, 'Rear charging contacts', [0, .171, -.312], [0, Math.PI, 0])
  box(dock, 'steel', [.247, .079, .03], [0, 0, 0], .007)
  label(dock, 'R2', .062, .031, [0, 0, .016], undefined, '#f4f6fa')
  for (const s of sides) {
    cyl(dock, 'black', .029, .021, [s * .075, 0, .017], forward, 12)
    cyl(dock, 'gold', .02, .015, [s * .075, 0, .026], forward, 12)
    box(dock, 'orange', [.014, .052, .018], [s * .108, 0, .018])
    for (const z of [-.284, .284]) {
      wheel(drive, s, .244, z, .102, .09, 20)
      cyl(drive, 'steel', .037, .092, [.171 * s, .102, z], axle, 12)
      tube(drive, 'titanium', [.183 * s, .161, z * .45], [.183 * s, .102, z], .017)
      cyl(drive, 'silver', .026, .023, [.189 * s, .161, z * .45], axle, 12)
      cyl(drive, 'graphite', .014, .013, [.204 * s, .161, z * .45], axle, 8)
      box(drive, 'steel', [.052, .052, .029], [.2 * s, .213, z * .59])
    }
    box(drive, 'graphite', [.015, .076, .176], [.188 * s, .165, 0])
    for (let i = -3; i <= 3; i++) {
      box(drive, 'silver', [.018, .071, .008], [.197 * s, .165, i * .022])
    }
    cable(drive, 'orange', [[s * .183, .195, -.205], [s * .212, .152, -.061],
      [s * .216, .153, .085], [s * .185, .203, .19]], .006)
    tube(drive, 'titanium', [s * .129, .114, .239], [s * .129, .113, .325], .012)
    cyl(drive, 'graphite', .018, .037, [s * .129, .113, .328], axle, 8)
  }
  cyl(drive, 'silver', .011, .263, [0, .113, .328], axle, 10)
  const lid = group(root, 'Photovoltaic lid and local antenna')
  box(lid, 'steel', [.526, .022, .576], [0, .248, -.075], .009)
  for (const s of sides) {
    box(lid, 'solar', [.246, .007, .552], [s * .128, .26, -.075])
    box(lid, 'white', [.013, .027, .57], [s * .258, .25, -.075])
    box(lid, 'gold', [.003, .007, .554], [s * .006, .262, -.075])
    for (const z of [-.211, -.075, .061]) {
      box(lid, 'silver', [.247, .006, .003], [s * .128, .261, z])
      box(lid, 'steel', [.017, .027, .024], [s * .258, .251, z])
      cyl(lid, 'silver', .006, .005, [s * .258, .265, z], undefined, 6)
    }
    for (const z of [-.335, .186]) {
      box(lid, 'orange', [.016, .029, .044], [s * .258, .251, z])
      cyl(lid, 'graphite', .005, .006, [s * .258, .266, z], undefined, 6)
    }
  }
  box(lid, 'graphite', [.074, .009, .055], [.218, .264, -.321])
  cyl(lid, 'black', .019, .026, [.218, .272, -.321], undefined, 10)
  cyl(lid, 'silver', .004, .093, [.218, .325, -.321], undefined, 8)
  cyl(lid, 'orange', .006, .009, [.218, .372, -.321], undefined, 8)

  const eyes = group(root, 'Stereo navigation bar and downward ranger', [0, .259, .285])
  box(eyes, 'steel', [.216, .126, .081], [0, -.049, 0], .011)
  box(eyes, 'white', [.414, .102, .112], [0, .023, 0], .017)
  box(eyes, 'graphite', [.39, .076, .016], [0, .022, .055], .006)
  for (const s of sides) {
    optic(eyes, s * .15, .021, .075, .033)
    box(eyes, 'steel', [.076, .006, .059], [s * .15, .058, .067])
    cyl(eyes, 'steel', .031, .014, [s * .206, .023, 0], axle, 12)
    cyl(eyes, 'orange', .02, .013, [s * .215, .023, 0], axle, 8)
    cyl(eyes, 'graphite', .012, .008, [s * .221, .023, 0], axle, 6)
    for (const y of [-.006, .051]) {
      cyl(eyes, 'silver', .004, .005, [s * .107, y, .064], forward, 6)
    }
    box(eyes, 'black', [.037, .021, .01], [s * .084, .024, .064])
    box(eyes, 'indicator', [.024, .009, .008], [s * .084, .024, .067])
  }
  label(eyes, 'T1 / R2', .113, .029, [0, .022, .065], undefined, '#f4f6fa')
  box(eyes, 'orange', [.267, .017, .139], [0, .074, .012], .005)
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

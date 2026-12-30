import * as T from 'three'
import { group, mesh, box, cyl, tube, cable, label, sphere } from './kit.mjs'

const halfPi = Math.PI / 2
const axle = [0, 0, -halfPi]
const forward = [halfPi, 0, 0]
const sides = [-1, 1]

// Leave the rims open so the spring spokes and inner drive units are visible.
function wheel(parent, side, x, z, radius, width, ribs) {
  const wheel = group(parent, 'Drive wheel', [side * x, radius, z], [0, side < 0 ? Math.PI : 0, 0])
  const rim = [
    [.89, -.5], [.955, -.5], [.955, .5], [.89, .5], [.89, .46],
    [.925, .46], [.925, -.46], [.89, -.46], [.89, -.5],
  ].map(([r, p]) => new T.Vector2(r * radius, p * width))
  mesh(wheel, new T.LatheGeometry(rim, ribs * 2), 'graphite', [0, 0, 0], axle)
  for (let i = 0; i < ribs; i++) {
    const tread = group(wheel, 'Chevron', [0, 0, 0], [i * 2 * Math.PI / ribs, 0, 0])
    for (const s of sides) {
      box(tread, 'steel', [width * .503, radius * .065, radius * .046],
        [s * width * .24, radius * .9675, 0], 0, [0, s * .22, 0])
    }
  }
  for (let i = 0; i < 6; i++) {
    const spoke = group(wheel, 'Spring spoke', [0, 0, 0], [i * Math.PI / 3, 0, 0])
    const bend = [width * .25, radius * .58, radius * .15]
    tube(spoke, 'titanium', [width * .27, radius * .22, 0], bend, radius * .052, 6)
    tube(spoke, 'silver', bend, [width * .36, radius * .924, radius * .12], radius * .05, 6)
    cyl(spoke, 'steel', radius * .037, width * .08, [width * .42, radius * .26, 0], axle, 6)
  }
  cyl(wheel, 'black', radius * .32, width * .98, [-width * .15, 0, 0], axle, 16)
  cyl(wheel, 'silver', radius * .35, width * .09, [width * .36, 0, 0], axle, 16)
  cyl(wheel, 'graphite', radius * .21, width * .11, [width * .434, 0, 0], axle, 12)
  cyl(wheel, 'orange', radius * .145, width * .05, [width * .485, 0, 0], axle, 8)
}

function suspension(parent, side) {
  const rail = group(parent, side > 0 ? 'Right rocker and bogie' : 'Left rocker and bogie')
  const anchor = [side * .84, .827, .04]
  const hinge = [side * .903, .683, -.63]
  tube(rail, 'graphite', [side * .64, .827, .04], anchor, .12, 16)
  tube(rail, 'silver', anchor, hinge, .065)
  tube(rail, 'steel', hinge, [side * .91, .285, -.16], .055)
  for (const [x, y, z] of [anchor, hinge, [side * .91, .285, -.16]]) {
    cyl(rail, 'graphite', .11, .148, [x, y, z], axle, 16)
    cyl(rail, 'silver', .082, .032, [x + side * .074, y, z], axle, 16)
    cyl(rail, 'orange', .044, .04, [x + side * .085, y, z], axle, 8)
  }
  cable(rail, 'gold', [[side * .78, .91, .12], [side * .87, .927, -.16],
    [side * .91, .79, -.64], [side * .965, .53, -.49], [side * .955, .32, -.16]], .015)
  for (const z of [-1.19, -.16, 1.19]) {
    wheel(rail, side, 1.15, z, .285, .31, 28)
    tube(rail, 'steel', [side * .9, .285, z], [side * 1.04, .285, z], .063)
    if (z === -.16) continue
    const pivot = z > 0 ? anchor : hinge
    const knee = [side * 1.09, .683, z]
    tube(rail, 'silver', pivot, knee, .06, 12)
    tube(rail, 'steel', [side * .9, .285, z], [side * .9, .635, z], .05)
    tube(rail, 'steel', [side * .9, .635, z], [side * 1.09, .635, z], .047)
    cyl(rail, 'graphite', .094, .122, knee, undefined, 16)
    cyl(rail, 'orange', .084, .026, [knee[0], .746, z], undefined, 16)
    cyl(rail, 'silver', .064, .045, [knee[0], .773, z], undefined, 12)
    cable(rail, 'black', [pivot, [side * .98, pivot[1] + .014, (pivot[2] + z) / 2],
      [side * 1.18, .704, z], [side * .86, .7, z + .05], [side * .84, .312, z], [side * .93, .28, z]], .017)
  }
}

function optic(parent, x, y, z, r) {
  cyl(parent, 'graphite', r, r * .86, [x, y, z], forward, 20)
  cyl(parent, 'gold', r * .88, r * .092, [x, y, z + r * .44], forward, 20)
  cyl(parent, 'black', r * .79, r * .17, [x, y, z + r * .54], forward, 20)
  sphere(parent, 'glass', [r * .646, r * .646, r * .235], [x, y, z + r * .564])
}

function instrumentMast(parent) {
  const mast = group(parent, 'Stereo imaging and laser ranging', [.355, 1.08, .52])
  cyl(mast, 'graphite', .152, .1, [0, .058, 0])
  cyl(mast, 'white', .119, .12, [0, .139, 0])
  cyl(mast, 'steel', .075, .705, [0, .51, 0])
  cyl(mast, 'white', .079, .44, [0, .49, 0])
  for (const y of [.24, .55, .74]) cyl(mast, 'orange', .084, .029, [0, y, 0])
  cable(mast, 'gold', [[-.127, .058, -.15], [-.111, .22, -.04], [-.095, .68, 0],
    [-.16, .808, -.09], [0, .91, -.09]], .018)
  cyl(mast, 'graphite', .124, .091, [0, .814, 0])
  cyl(mast, 'silver', .1, .074, [0, .878, 0])
  const head = group(mast, 'Pan and tilt head', [0, 1.008, 0], [.074, .13, 0])
  box(head, 'white', [.476, .252, .255], [0, 0, 0], .038)
  box(head, 'black', [.423, .207, .035], [0, -.004, .119], .014)
  box(head, 'silver', [.49, .019, .32], [0, .119, .022])
  box(head, 'orange', [.16, .021, .325], [-.097, .119, .022])
  optic(head, -.083, 0, .164, .092)
  optic(head, .102, .031, .154, .051)
  optic(head, .105, -.057, .154, .025)
  for (const s of sides) {
    cyl(head, 'steel', .091, .118, [s * .261, 0, 0], axle)
    box(head, 'white', [.15, .15, .194], [s * .326, 0, .007], .022)
    optic(head, s * .326, 0, .125, .058)
    box(head, 'graphite', [.142, .014, .153], [s * .326, .074, .095])
    cyl(head, 'orange', .039, .018, [s * .403, 0, 0], axle, 12)
  }
}

function powerAndRadio(parent) {
  const rtg = group(parent, 'Radioisotope generator and heat rejection fins', [0, .88, -.807], [.36, 0, 0])
  cyl(rtg, 'gold', .218, .135, [0, 0, -.053], forward)
  cyl(rtg, 'steel', .158, .565, [0, 0, -.36], forward)
  for (let i = 0; i < 8; i++) {
    const angle = i * Math.PI / 4
    box(rtg, 'graphite', [.022, .171, .477],
      [-Math.sin(angle) * .23, Math.cos(angle) * .23, -.36], 0, [0, 0, angle])
  }
  for (const z of [-.141, -.599]) cyl(rtg, 'silver', .178, .033, [0, 0, z], forward)
  for (const s of sides) {
    tube(parent, 'titanium', [s * .43, .696, -.733], [s * .13, .85, -1.12], .037)
    cable(parent, 'gold', [[s * .513, .875, -.754], [s * .365, 1, -.973],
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
  box(panel, 'orange', [.065, .02, .012], [0, .268, .065])
  cyl(radio, 'silver', .076, .105, [.812, .05, -.219])
  cyl(radio, 'graphite', .039, .212, [.812, .193, -.219])
  cyl(radio, 'white', .044, .321, [.812, .434, -.219])
  cyl(radio, 'orange', .045, .025, [.812, .602, -.219])
  cyl(radio, 'steel', .009, .267, [.812, .733, -.219], undefined, 8)
}

function scienceArm(parent) {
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
    cyl(arm, 'orange', .099, .027, [x, y, z + .101], forward, 16)
    cyl(arm, 'white', .077, .04, [x, y, z + .115], forward, 12)
    cyl(arm, 'graphite', .034, .021, [x, y, z + .14], forward, 8)
  }
  const probe = group(arm, 'Penetrometer and close focus camera', [.438, .375, 1.303])
  cyl(probe, 'silver', .135, .13, [0, .016, 0], undefined, 12)
  cyl(probe, 'graphite', .106, .061, [0, -.069, 0], undefined, 12)
  cyl(probe, 'gold', .057, .065, [0, -.114, 0])
  cyl(probe, 'steel', .018, .14, [0, -.198, 0], undefined, 10)
  cyl(probe, 'titanium', 0, .052, [0, -.294, 0], undefined, 10, .026)
  box(probe, 'white', [.107, .11, .096], [.135, .016, .057], .012)
  optic(probe, .135, .016, .115, .043)
}

export function survey() {
  const root = group(null, 'W1 terrain survey rover')
  const body = group(root, 'Insulated avionics bay and instrument deck')
  box(body, 'graphite', [1.32, .463, 1.74], [0, .839, .076], .082)
  box(body, 'foil', [1.355, .32, 1.72], [0, .862, .073], .052)
  box(body, 'titanium', [1.47, .068, 1.854], [0, 1.023, .08], .023)
  box(body, 'white', [1.46, .083, 1.836], [0, 1.065, .08], .023)
  box(body, 'white', [1.298, .333, .073], [0, .844, .939], .03)
  label(body, 'ARC  /  W1', .426, .103, [.175, .876, .978])
  box(body, 'orange', [.157, .276, .014], [.493, .839, .976])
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
    box(body, 'orange', [.019, .298, .094], [s * .711, .86, .769])
    label(body, 'SURVEY', .37, .091, [s * .714, .914, .45], [0, s * halfPi, 0])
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
    for (const dx of [-.045, .045]) optic(body, s * .534 + dx, 1.135, 1.003, .036)
    suspension(root, s)
  }
  box(body, 'fabric', [.415, .097, .342], [-.313, 1.15, .452], .024)
  for (const x of [-.438, -.191]) box(body, 'titanium', [.032, .105, .352], [x, 1.15, .452])
  box(body, 'steel', [.381, .072, .501], [.335, 1.135, -.031], .02)
  for (let i = 0; i < 8; i++) box(body, 'silver', [.336, .024, .03], [.335, 1.18, -.237 + i * .058])
  cyl(body, 'graphite', .117, .104, [-.052, 1.142, .795])
  cyl(body, 'gold', .089, .019, [-.052, 1.201, .795])
  cyl(body, 'graphite', .073, .012, [-.052, 1.216, .795])
  for (const dx of [-.026, .026]) {
    for (const dz of [-.026, .026]) cyl(body, 'silver', .018, .009, [dx - .052, 1.224, dz + .795], undefined, 8)
  }
  cable(body, 'black', [[.317, 1.142, .28], [.227, 1.126, .345], [.234, 1.13, .605], [.347, 1.146, .619]], .013)
  instrumentMast(root)
  powerAndRadio(root)
  scienceArm(root)
  return root
}

export function micro() {
  const root = group(null, 'T1 route scout')
  const drive = group(root, 'Four wheel drive and battery')
  box(drive, 'graphite', [.36, .132, .61], [0, .162, -.016], .029)
  box(drive, 'foil', [.376, .094, .59], [0, .174, -.016], .014)
  box(drive, 'white', [.383, .064, .584], [0, .206, -.016], .014)
  for (const s of sides) {
    for (const z of [-.284, .284]) {
      wheel(drive, s, .244, z, .102, .09, 16)
      cyl(drive, 'steel', .037, .092, [.171 * s, .102, z], axle, 12)
      tube(drive, 'titanium', [.183 * s, .161, z * .45], [.183 * s, .102, z], .017)
      cyl(drive, 'silver', .026, .023, [.189 * s, .161, z * .45], axle, 12)
    }
    cable(drive, 'orange', [[s * .183, .195, -.205], [s * .212, .152, -.061],
      [s * .216, .153, .085], [s * .185, .203, .19]], .006)
    cyl(drive, 'gold', .017, .025, [s * .063, .165, -.321], forward, 12)
  }
  const lid = group(root, 'Photovoltaic lid and local antenna')
  box(lid, 'steel', [.526, .022, .576], [0, .248, -.075], .009)
  for (const s of sides) {
    box(lid, 'solar', [.246, .007, .552], [s * .128, .26, -.075])
    box(lid, 'white', [.013, .027, .57], [s * .258, .25, -.075])
    for (const z of [-.335, .186]) box(lid, 'orange', [.016, .029, .044], [s * .258, .251, z])
  }
  cyl(lid, 'black', .019, .026, [.218, .272, -.321], undefined, 10)
  cyl(lid, 'silver', .004, .093, [.218, .325, -.321], undefined, 8)
  cyl(lid, 'orange', .006, .009, [.218, .372, -.321], undefined, 8)

  const eyes = group(root, 'Stereo navigation bar and downward ranger', [0, .259, .285])
  box(eyes, 'steel', [.216, .126, .081], [0, -.049, 0], .011)
  box(eyes, 'white', [.414, .102, .112], [0, .023, 0], .017)
  box(eyes, 'graphite', [.39, .076, .016], [0, .022, .055], .006)
  for (const s of sides) {
    optic(eyes, s * .15, .021, .075, .033)
    box(eyes, 'indicator', [.018, .009, .008], [s * .084, .024, .064])
  }
  label(eyes, 'T1', .083, .037, [0, .022, .065], undefined, '#f4f6fa')
  box(eyes, 'orange', [.267, .017, .139], [0, .074, .012], .005)
  const ranger = group(eyes, 'Slope sensor', [0, -.078, .037], [.47, 0, 0])
  box(ranger, 'white', [.134, .057, .061], [0, 0, 0], .009)
  for (const s of sides) optic(ranger, s * .036, 0, .037, .017)
  return root
}

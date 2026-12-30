import { box, cable, cyl, group, label, ring, tube } from './kit.mjs'

const quarter = Math.PI / 2
const across = [0, 0, quarter]
const forward = [quarter, 0, 0]
const sides = [-1, 1]

// The outer hub faces +X. Reuse the same tread and hub at both wheel sizes.
function wheel() {
  const rim = group(null, 'Sealed hub and chevron tread')
  cyl(rim, 'rubber', .131, .097, [0, 0, 0], across, 32)
  for (let i = 0; i < 16; i++) {
    const t = i * Math.PI / 8
    for (const side of sides) {
      box(rim, 'graphite', [.054, .012, .017],
        [side * .024, .135 * Math.cos(t), .135 * Math.sin(t)], 0, [t, side * .4, 0])
    }
  }
  cyl(rim, 'titanium', .095, .01, [.045, 0, 0], across)
  cyl(rim, 'graphite', .082, .009, [.047, 0, 0], across)
  for (let i = 0; i < 6; i++) {
    const t = i * Math.PI / 3
    box(rim, 'steel', [.009, .06, .018], [.049, .053 * Math.cos(t), .053 * Math.sin(t)], 0, [t, 0, 0])
    cyl(rim, 'silver', .006, .006, [.054, .068 * Math.cos(t), .068 * Math.sin(t)], across, 6)
  }
  cyl(rim, 'orange', .043, .008, [.05, 0, 0], across)
  cyl(rim, 'silver', .033, .008, [.054, 0, 0], across, 12)
  cyl(rim, 'steel', .018, .006, [.055, 0, 0], across, 6)
  return rim
}

function runningGear(parent, tire, stations, track, scale) {
  const gear = group(parent, 'Suspension and running gear')
  const y = .141 * scale
  for (const z of stations) {
    cyl(gear, 'steel', .038 * scale, 2 * track, [0, y, z], across, 12)
    for (const side of sides) {
      const hub = tire.clone()
      hub.position.set(side * track, y, z)
      hub.rotation.y = side < 0 ? Math.PI : 0
      hub.scale.setScalar(scale)
      gear.add(hub)
      const x = side * (track - .077 * scale)
      tube(gear, 'titanium', [x, y, z], [x, y * 1.86, z - .085], .018 * scale)
      tube(gear, 'silver', [x, y, z], [x, y * 1.86, z + .085], .012 * scale)
    }
  }
}

function chassis(parent) {
  const hull = group(parent, 'Battery enclosure and service deck')
  box(hull, 'graphite', [.43, .168, .83], [0, .214, 0], .03)
  box(hull, 'titanium', [.465, .037, .856], [0, .285, 0], .012)
  box(hull, 'white', [.485, .069, .87], [0, .325, .005], .019)
  box(hull, 'steel', [.407, .013, .692], [0, .361, -.02])
  for (const side of sides) {
    const x = side * .291
    box(hull, 'graphite', [.113, .022, .846], [x, .307, 0], .008)
    for (const end of sides) {
      const z = end * .292
      box(hull, 'white', [.117, .041, .267], [side * .29, .328, z], .009)
      box(hull, 'orange', [.12, .044, .038], [side * .29, .328, end * .373])
      for (const dx of [-.032, .032]) {
        cyl(hull, 'steel', .006, .005, [x + dx, .35, end * .195], null, 6)
      }
      box(hull, end > 0 ? 'light' : 'red', [.08, .017, .005], [x, .329, end * .427])
    }
    box(hull, 'white', [.12, .058, .302], [side * .289, .331, 0], .008)
    label(hull, 'ARC   /   T1', .202, .038, [.3495 * side, .331, 0], [0, side * quarter, 0])
    for (let i = -3; i <= 3; i++) {
      box(hull, 'steel', [.075, .004, .012], [x, .361, .035 * i])
    }
    tube(hull, 'silver', [side * .213, .366, -.385], [side * .213, .366, .381], .009)
  }

  const nose = group(parent, 'Stereo navigation and recovery bumper', [0, 0, .404])
  box(nose, 'white', [.412, .136, .079], [0, .234, .022], .022)
  box(nose, 'black', [.37, .09, .028], [0, .24, .059], .012)
  for (const side of sides) {
    const x = .119 * side
    cyl(nose, 'titanium', .041, .019, [x, .24, .076], forward)
    cyl(nose, 'black', .034, .012, [x, .24, .087], forward)
    cyl(nose, 'glass', .025, .006, [x, .24, .093], forward)
    ring(nose, 'teal', .026, .0015, [x, .24, .094], null, 20)
    box(nose, 'indicator', [.038, .006, .004], [side * .04, .24, .074])
    tube(nose, 'silver', [side * .159, .156, -.02], [side * .159, .156, .074], .014)
  }
  tube(nose, 'orange', [-.173, .156, .075], [.173, .156, .075], .017)
  label(nose, 'H–01', .155, .046, [0, .328, .037])
  for (let i = 0; i < 8; i++) {
    box(hull, 'graphite', [.142, .007, .012], [-.094, .37, .09 + i * .028])
  }
  box(hull, 'white', [.161, .039, .142], [-.095, .385, -.002], .01)
  label(hull, '50 kg', .125, .044, [-.095, .405, -.002], [-quarter, 0, 0])
}

function reel(parent) {
  const drum = group(parent, 'Powered umbilical reel', [-.094, .469, -.229])
  cyl(drum, 'black', .084, .211, [0, 0, 0], across)
  for (let i = -8; i <= 8; i++) {
    cyl(drum, 'orange', .089, .009, [.0115 * i, 0, 0], across)
  }
  for (const side of sides) {
    const x = .106 * side
    cyl(drum, 'silver', .106, .012, [x, 0, 0], across)
    cyl(drum, 'graphite', .076, .006, [side * .114, 0, 0], across)
    cyl(drum, 'orange', .038, .016, [side * .119, 0, 0], across)
    for (const end of sides) {
      tube(drum, 'steel', [side * .13, -.112, end * .084], [side * .13, 0, 0], .013)
    }
    cyl(drum, 'titanium', .024, .03, [side * .133, 0, 0], across, 8)
  }
  cable(drum, 'orange', [[-.042, 0, -.085], [-.042, -.018, -.162], [.005, -.096, -.202], [.052, -.156, -.201]], .006)
  box(drum, 'graphite', [.112, .033, .036], [.035, -.134, -.193], .006)
}

function socketArm(parent) {
  const arm = group(parent, 'Articulated anchor driver', [.148, 0, 0])
  cyl(arm, 'steel', .076, .035, [0, .378, -.247])
  cyl(arm, 'orange', .066, .017, [0, .402, -.247])
  const shoulder = [0, .434, -.247], elbow = [0, .536, .019], wrist = [0, .441, .221]
  tube(arm, 'white', shoulder, elbow, .036, 8)
  tube(arm, 'titanium', elbow, wrist, .026, 8)
  tube(arm, 'steel', [0, .417, -.239], [0, .458, -.061], .017)
  tube(arm, 'silver', [0, .458, -.061], [0, .509, .03], .009)
  for (const [x, y, z] of [shoulder, elbow, wrist]) {
    cyl(arm, 'graphite', .047, .098, [x, y, z], across)
    for (const side of sides) {
      cyl(arm, 'orange', .039, .012, [side * .05, y, z], across)
      cyl(arm, 'steel', .025, .012, [side * .057, y, z], across, 8)
      cyl(arm, 'silver', .012, .008, [side * .064, y, z], across, 6)
    }
  }
  cable(arm, 'gold', [[.025, .397, -.307], [.027, .504, -.21], [.02, .585, .018], [.023, .522, .157], [.02, .454, .257]], .006)
  cyl(arm, 'white', .034, .093, [0, .441, .29], forward)
  cyl(arm, 'graphite', .027, .035, [0, .441, .351], forward, 12)
  cyl(arm, 'silver', .021, .03, [0, .441, .381], forward, 8)
  cyl(arm, 'black', .014, .002, [0, .441, .396], forward, 6)
  for (const side of sides) {
    box(arm, 'steel', [.017, .028, .086], [side * .04, .441, .338])
    box(arm, 'orange', [.026, .03, .018], [side * .036, .441, .38])
  }
}

function hitch(parent, loaded) {
  const hitch = group(parent, 'Clevis and drawbar', [0, .214, -.464])
  box(hitch, 'steel', [.126, .099, .053], [0, 0, .054], .007)
  for (const side of sides) {
    box(hitch, 'titanium', [.09, .014, .084], [0, side * .031, .006], .006)
  }
  cyl(hitch, 'silver', .016, .103, [0, 0, 0], null, 12)
  cyl(hitch, 'orange', .025, .013, [0, .052, 0], null, 8)
  if (!loaded) return

  ring(hitch, 'steel', .024, .01, [0, 0, 0], forward, 16)
  tube(hitch, 'orange', [0, 0, -.026], [0, 0, -.117], .016)
  for (const side of sides) {
    tube(hitch, 'steel', [0, 0, -.099], [side * .219, 0, -.328], .017)
    tube(hitch, 'silver', [side * .219, 0, -.328], [side * .219, 0, -.298], .024)
  }
  cable(hitch, 'black', [[-.078, .014, .06], [-.103, -.045, -.138], [-.094, .022, -.279], [-.092, .117, -.311]], .008)
}

function powerCassette(parent, tire) {
  const sled = group(parent, '125 kg power cassette', [0, 0, -.62])
  runningGear(sled, tire, [-.46, .46], .332, .708)
  for (const side of sides) {
    box(sled, 'silver', [.085, .055, 1.21], [side * .28, .226, 0], .009)
    box(sled, 'titanium', [.75, .064, .071], [0, .217, side * .552], .009)
  }
  const battery = group(sled, 'Insulated 5 kWh battery', [-.158, 0, 0])
  box(battery, 'white', [.356, .262, 1.145], [0, .38, 0], .029)
  box(battery, 'graphite', [.365, .039, 1.15], [0, .501, 0], .014)
  box(battery, 'white', [.373, .075, 1.156], [0, .553, 0], .018)
  box(battery, 'steel', [.203, .008, .45], [0, .591, 0])
  for (let i = -6; i <= 6; i++) {
    box(battery, 'silver', [.184, .009, .018], [0, .595, .033 * i])
  }
  label(battery, 'PV 01   /   5 kWh', .422, .071, [-.18, .395, 0], [0, -quarter, 0])
  label(battery, '5 kWh', .247, .059, [0, .43, .574])
  for (const side of sides) {
    box(battery, 'orange', [.387, .333, .082], [0, .431, .494 * side], .012)
    box(battery, 'graphite', [.096, .02, .057], [0, .59, .494 * side])
    box(battery, 'silver', [.052, .01, .042], [0, .595, .494 * side])
    box(battery, 'graphite', [.02, .118, .053], [-.193, .432, .494 * side], .005)
    box(battery, 'silver', [.017, .06, .045], [-.205, .416, .494 * side], .004)
    cyl(battery, 'teal', .033, .023, [side * .066, .331, .582], forward, 16)
    cyl(battery, 'black', .025, .012, [side * .066, .331, .594], forward, 12)
  }

  box(battery, 'steel', [.237, .14, .023], [0, .389, -.576], .009)
  for (let i = -2; i <= 2; i++) {
    box(battery, 'graphite', [.189, .01, .013], [0, .389 + .023 * i, -.589])
  }
  box(battery, 'graphite', [.014, .129, .077], [-.179, .382, .345], .007)
  for (let i = 0; i < 4; i++) {
    box(battery, i === 3 ? 'steel' : 'indicator', [.005, .012, .047], [-.186, .346 + i * .024, .345])
  }

  const roller = group(sled, 'Secured 20 m² solar blanket', [.195, .422, 0])
  cyl(roller, 'solar', .137, 1, [0, 0, 0], forward, 40)
  cyl(roller, 'silver', .04, 1.25, [0, 0, 0], forward, 16)
  for (const side of sides) {
    const z = .54 * side
    box(roller, 'steel', [.132, .244, .048], [0, -.063, z], .012)
    cyl(roller, 'silver', .158, .016, [0, 0, .509 * side], forward, 32)
    cyl(roller, 'orange', .096, .03, [0, 0, .58 * side], forward)
    cyl(roller, 'titanium', .063, .012, [0, 0, .601 * side], forward, 8)
    cyl(roller, 'orange', .141, .046, [0, 0, .344 * side], forward, 40)
    box(roller, 'silver', [.037, .07, .055], [.131, .012, .344 * side], .006)
    cable(roller, 'orange', [[-.01, -.046, z], [-.097, -.126, .549 * side],
      [-.107, -.194, .462 * side], [-.218, -.18, .416 * side], [-.219, -.044, .414 * side]], .008)
  }
}

export function hauler(loaded = true) {
  const root = group(null, 'T1 service hauler')
  // Centre the 2.49 m assembly, including 0.24 m of drawbar clearance.
  const tractor = group(root, 'Six-wheel tractor', [0, 0, loaded ? .745 : 0])
  const tire = wheel()
  runningGear(tractor, tire, [-.315, 0, .315], .292, 1)
  chassis(tractor)
  reel(tractor)
  socketArm(tractor)
  hitch(tractor, loaded)
  if (loaded) powerCassette(root, tire)
  return root
}

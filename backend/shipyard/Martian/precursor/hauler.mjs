import { LatheGeometry, Vector2 } from 'three'
import { box, cable, cyl, group, label, mesh, ring, tube } from './kit.mjs'

const quarter = Math.PI / 2
const across = [0, 0, quarter]
const forward = [quarter, 0, 0]
const sides = [-1, 1]

// The outer hub faces +X. Reuse the same tread and hub at both wheel sizes.
function wheel() {
  const rim = group(null, 'Sealed hub and chevron tread')
  // A thin metal drum with rolled lips leaves the compliant spokes exposed.
  const section = [[.111, -.049], [.131, -.049], [.131, .049], [.111, .049],
    [.111, .043], [.125, .041], [.125, -.041], [.111, -.043], [.111, -.049]]
  mesh(rim, new LatheGeometry(section.map(p => new Vector2(...p)), 32), 'steel', null, across)
  for (let i = 0; i < 24; i++) {
    const t = i * Math.PI / 12
    for (const side of sides) {
      box(rim, 'titanium', [.054, .012, .006],
        [side * .024, .135 * Math.cos(t), .135 * Math.sin(t)], 0, [t, side * .37, 0])
    }
  }
  cyl(rim, 'graphite', .048, .092, [0, 0, 0], across, 16)
  for (let i = 0; i < 6; i++) {
    const t = i * Math.PI / 3
    const spoke = group(rim, 'Flexure', null, [t, 0, 0])
    for (const side of sides) {
      box(spoke, 'silver', [.016, .093, .008], [side * .032, .079, side * .02], 0, [side * .42, 0, 0])
    }
    cyl(spoke, 'graphite', .005, .009, [.048, .116, .036], across, 6)
    cyl(spoke, 'silver', .004, .007, [.051, .035, 0], across, 6)
  }
  cyl(rim, 'titanium', .043, .008, [.046, 0, 0], across, 16)
  cyl(rim, 'silver', .028, .008, [.051, 0, 0], across, 12)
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
      box(hull, 'titanium', [.12, .044, .024], [side * .29, .328, end * .373])
      for (const dx of [-.032, .032]) {
        cyl(hull, 'steel', .006, .005, [x + dx, .35, end * .195], null, 6)
      }
      box(hull, 'graphite', [.052, .005, .072], [x, .349, z], .002)
      for (const pin of sides) {
        cyl(hull, 'titanium', .009, .012, [x, .355, z + pin * .021], null, 8)
      }
      tube(hull, 'silver', [x, .362, z - .021], [x, .362, z + .021], .006, 8)
      box(hull, end > 0 ? 'light' : 'red', [.08, .017, .005], [x, .329, end * .427])
    }
    box(hull, 'white', [.12, .058, .302], [side * .289, .331, 0], .008)
    label(hull, 'ARC   /   H1', .144, .027, [.3495 * side, .331, 0], [0, side * quarter, 0])
    box(hull, 'black', [.086, .006, .247], [x, .36, 0])
    for (let i = -3; i <= 3; i++) {
      box(hull, 'titanium', [.078, .004, .022], [x, .365, .033 * i], 0, [.38, 0, 0])
    }
    tube(hull, 'silver', [side * .213, .366, -.385], [side * .213, .366, .381], .009)
    for (const z of [-.358, -.14, .14, .358]) {
      box(hull, 'graphite', [.032, .021, .013], [side * .213, .367, z])
      cyl(hull, 'silver', .004, .004, [side * .213, .378, z], null, 6)
    }
  }

  // Keep the short local whip clear of the driver and reel, below the stowed elbow.
  const radio = group(hull, 'Local radio antenna', [.288, .348, -.231])
  box(radio, 'graphite', [.056, .012, .048], [0, .005, 0], .004)
  cyl(radio, 'silver', .018, .022, [0, .02, 0], null, 8)
  cyl(radio, 'black', .013, .044, [0, .05, 0], null, 12, .007)
  cyl(radio, 'white', .007, .143, [0, .14, 0], null, 10, .005)
  cyl(radio, 'graphite', .0055, .009, [0, .212, 0], null, 10)
  cable(radio, 'black', [[-.012, .016, 0], [-.047, .015, 0], [-.055, .031, -.066],
    [-.094, .044, -.118], [-.114, .018, -.124]], .0035)
  cyl(radio, 'gold', .008, .014, [-.114, .023, -.124], null, 8)

  const nose = group(parent, 'Stereo navigation and recovery bumper', [0, 0, .404])
  box(nose, 'white', [.412, .136, .079], [0, .234, .022], .022)
  box(nose, 'black', [.37, .09, .028], [0, .24, .059], .012)
  for (const side of sides) {
    const x = .119 * side
    cyl(nose, 'titanium', .041, .019, [x, .24, .076], forward)
    cyl(nose, 'black', .034, .012, [x, .24, .087], forward)
    cyl(nose, 'glass', .025, .004, [x, .24, .092], forward)
    ring(nose, 'silver', .026, .0015, [x, .24, .094], null, 20)
    cyl(nose, 'black', .015, .001, [x, .24, .0945], forward, 16)
    cyl(nose, 'glass', .011, .001, [x, .24, .0955], forward, 16)
    box(nose, 'graphite', [.118, .03, .046], [x, .288, .059], .006)
    for (const dx of [-.036, 0, .036]) {
      box(nose, 'light', [.028, .012, .005], [x + dx, .29, .083])
    }
    box(nose, 'indicator', [.018, .005, .004], [side * .04, .24, .074])
    for (const dx of [-.044, .044]) {
      cyl(nose, 'silver', .004, .005, [x + dx, .214, .074], forward, 6)
    }
    tube(nose, 'silver', [side * .159, .156, -.02], [side * .159, .156, .074], .014)
    cyl(nose, 'steel', .021, .032, [side * .143, .156, .075], across, 10)
    tube(nose, 'graphite', [side * .159, .156, .067], [side * .207, .218, .011], .009)
  }
  box(nose, 'titanium', [.232, .086, .011], [0, .154, .034], .005, [.45, 0, 0])
  tube(nose, 'titanium', [-.173, .156, .075], [.173, .156, .075], .017)
  label(nose, 'H–01', .155, .046, [0, .328, .037])
  for (let i = 0; i < 8; i++) {
    box(hull, 'graphite', [.142, .007, .012], [-.094, .37, .09 + i * .028])
  }
  box(hull, 'white', [.161, .039, .142], [-.095, .385, -.002], .01)
  label(hull, '50 kg', .125, .044, [-.095, .405, -.002], [-quarter, 0, 0])
  const loom = group(hull, 'Protected driver harness', [.064, .367, 0])
  cable(loom, 'black', [[0, 0, -.308], [0, .014, -.245], [0, .014, .16],
    [.018, .017, .287], [.07, .008, .31]], .006)
  for (const z of [-.174, -.043, .088, .219]) {
    box(loom, 'titanium', [.032, .021, .011], [.004, .011, z])
    cyl(loom, 'graphite', .003, .005, [-.007, .022, z], null, 6)
  }
  cyl(loom, 'steel', .014, .021, [.07, .01, .31], null, 8)
}

function reel(parent) {
  const drum = group(parent, 'Powered umbilical reel', [-.094, .469, -.229])
  cyl(drum, 'black', .084, .211, [0, 0, 0], across)
  for (let i = -8; i <= 8; i++) {
    cyl(drum, 'graphite', .089, .009, [.0115 * i, 0, 0], across, 24)
  }
  for (const side of sides) {
    const x = .106 * side
    cyl(drum, 'silver', .106, .012, [x, 0, 0], across)
    cyl(drum, 'graphite', .076, .006, [side * .114, 0, 0], across)
    cyl(drum, 'titanium', .038, .016, [side * .119, 0, 0], across)
    for (const end of sides) {
      tube(drum, 'steel', [side * .13, -.112, end * .084], [side * .13, 0, 0], .013)
    }
    cyl(drum, 'titanium', .024, .03, [side * .133, 0, 0], across, 8)
  }
  cable(drum, 'graphite', [[-.042, 0, -.085], [-.042, -.018, -.162], [.005, -.096, -.202], [.052, -.156, -.201]], .006)
  box(drum, 'graphite', [.112, .033, .036], [.035, -.134, -.193], .006)
}

function geologyPick(parent, chuck) {
  const rack = group(parent, 'Geology tool cradle', [-.065, .409, .086])
  for (const z of [.056, .192]) {
    box(rack, 'graphite', [.076, .026, .03], [0, -.026, z], .005)
    for (const side of sides) {
      box(rack, 'orange', [.012, .031, .024], [side * .024, -.003, z], .004)
    }
  }
  box(rack, 'steel', [.211, .038, .045], [.03, -.031, .27], .007)
  // The same keyed tool travels flat on the deck and seats in the anchor socket.
  const pick = chuck
    ? group(chuck, 'Deployed geology pick and hammer', [0, 0, .15])
    : group(rack, 'Stowed geology pick and hammer', null, [0, 0, quarter])
  cyl(pick, 'silver', .014, .042, [0, 0, .021], forward, 6)
  cyl(pick, 'rubber', .019, .118, [0, 0, .091], forward, 12)
  for (let i = 0; i < 6; i++) {
    cyl(pick, 'graphite', .02, .006, [0, 0, .076 + .01 * i], forward, 12)
  }
  cyl(pick, 'steel', .021, .012, [0, 0, .155], forward, 12, .034)
  cyl(pick, 'orange', .034, .006, [0, 0, .164], forward, 12)
  for (const z of [.038, .143, .205]) {
    cyl(pick, 'orange', .021, .012, [0, 0, z], forward, 12)
  }
  cyl(pick, 'titanium', .014, .118, [0, 0, .207], forward, 8)
  cyl(pick, 'graphite', .021, .044, [0, 0, .233], forward, 8, .027)
  box(pick, 'steel', [.048, .062, .055], [0, 0, .27], .008)
  cyl(pick, 'titanium', .02, .033, [0, .044, .27], null, 8, .028)
  cyl(pick, 'silver', .028, .012, [0, .065, .27], null, 12)
  cyl(pick, 'steel', .014, .052, [0, -.052, .271], [-.04, 0, 0], 6, .023)
  cyl(pick, 'silver', .002, .056, [0, -.103, .28], [-.3, 0, 0], 6, .014)
  cyl(pick, 'graphite', .013, .051, [0, 0, .27], across, 12)
  cyl(pick, 'silver', .008, .055, [0, 0, .27], across, 6)
}

function socketArm(parent, deployed) {
  const arm = group(parent, 'Articulated anchor driver', [.148, 0, 0])
  cyl(arm, 'steel', .076, .035, [0, .378, -.247])
  cyl(arm, 'silver', .066, .017, [0, .402, -.247])
  const shoulder = [0, .434, -.247], elbow = [0, .536, .019]
  const wrist = deployed ? [0, .46, .43] : [0, .441, .221]
  tube(arm, 'mli', shoulder, elbow, .036, 8)
  for (const z of [-.186, -.045]) {
    const y = shoulder[1] + (z - shoulder[2]) * .102 / .266
    tube(arm, 'steel', [0, y, z], [0, y + .004, z + .01], .038, 8)
  }
  const dy = elbow[1] - wrist[1], dz = wrist[2] - elbow[2]
  const reach = Math.hypot(dy, dz)
  const slide = group(arm, 'Telescoping reach', elbow, [Math.atan2(dy, dz), 0, 0])
  cyl(slide, 'white', .037, .171, [0, 0, .091], forward, 8)
  cyl(slide, 'graphite', .039, .022, [0, 0, .17], forward, 8)
  cyl(slide, 'titanium', .03, .16, [0, 0, reach / 2], forward, 8)
  cyl(slide, 'orange', .032, .014, [0, 0, reach / 2 + .08], forward, 8)
  cyl(slide, 'silver', .022, .157, [0, 0, reach - .08], forward, 8)
  for (const side of sides) {
    box(slide, 'graphite', [.006, .023, .102], [side * .034, 0, .105])
    box(slide, 'silver', [.008, .007, .077], [side * .034, 0, .105])
  }
  tube(arm, 'steel', [0, .417, -.239], [0, .458, -.061], .017)
  tube(arm, 'silver', [0, .458, -.061], [0, .509, .03], .009)
  for (const [x, y, z] of [shoulder, elbow, wrist]) {
    cyl(arm, 'graphite', .047, .098, [x, y, z], across)
    for (const side of sides) {
      cyl(arm, 'titanium', .039, .012, [side * .05, y, z], across, 20)
      for (let i = 0; i < 6; i++) {
        const t = i * Math.PI / 3
        cyl(arm, 'graphite', .003, .005, [side * .057, y + .032 * Math.cos(t), z + .032 * Math.sin(t)], across, 6)
      }
      cyl(arm, 'steel', .025, .012, [side * .057, y, z], across, 8)
      cyl(arm, 'silver', .012, .008, [side * .064, y, z], across, 6)
    }
  }
  cable(arm, 'black', [[.025, .397, -.307], [.027, .504, -.21], [.02, .584, .018],
    [.023, .582 - dy / 2, .019 + dz / 2], [.02, wrist[1] + .042, wrist[2]]], .006)
  const chuck = group(arm, 'Socket and inspection camera', wrist, [deployed ? 1.1 : 0, 0, 0])
  cyl(chuck, 'white', .034, .093, [0, 0, .069], forward)
  cyl(chuck, 'graphite', .027, .035, [0, 0, .13], forward, 12)
  cyl(chuck, 'silver', .021, .03, [0, 0, .16], forward, 8)
  if (!deployed) cyl(chuck, 'black', .014, .002, [0, 0, .175], forward, 6)
  for (const side of sides) {
    box(chuck, 'steel', [.017, .028, .086], [side * .04, 0, .117])
    box(chuck, 'orange', [.026, .03, .018], [side * (deployed ? .032 : .036), 0, .159])
    cyl(chuck, 'silver', .008, .008, [side * .049, 0, .089], across, 6)
  }
  box(chuck, 'graphite', [.049, .027, .056], [0, .038, .087], .005)
  cyl(chuck, 'teal', .013, .01, [0, .038, .116], forward, 12)
  cyl(chuck, 'glass', .009, .008, [0, .038, .12], forward, 12)
  geologyPick(parent, deployed ? chuck : null)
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
  const frame = group(sled, 'Folded array supports and retracted feet')
  for (let i = 0; i < 4; i++) {
    const x = .062 + i * .049
    box(frame, 'steel', [.043, .069, 1.108], [x, .218, 0], .005)
    for (const z of [-.287, .287]) {
      cyl(frame, 'titanium', .024, .084, [x, .218, z], null, 10)
      cyl(frame, 'gold', .01, .088, [x, .218, z], null, 6)
    }
  }
  for (const side of sides) {
    box(sled, 'silver', [.085, .055, 1.21], [side * .28, .226, 0], .009)
    box(sled, 'titanium', [.75, .064, .071], [0, .217, side * .552], .009)
    box(frame, 'orange', [.245, .092, .043], [.135, .217, side * .198], .007)
    for (const end of sides) {
      const x = .227 * side, z = .575 * end
      cyl(frame, 'steel', .042, .017, [x, .108, z], null, 12, .031)
      cyl(frame, 'silver', .013, .08, [x, .152, z], null, 10)
      cyl(frame, 'orange', .024, .06, [x, .18, z], null, 8)
      tube(frame, 'graphite', [x, .18, z], [.28 * side, .222, .394 * end], .011, 8)
    }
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
    box(battery, 'mli', [.35, .009, .392], [0, .591, .341 * side], .004)
    box(battery, 'steel', [.387, .333, .06], [0, .431, .494 * side], .012)
    box(battery, 'graphite', [.096, .02, .057], [0, .59, .494 * side])
    box(battery, 'silver', [.052, .01, .042], [0, .595, .494 * side])
    box(battery, 'graphite', [.02, .118, .053], [-.193, .432, .494 * side], .005)
    box(battery, 'silver', [.017, .06, .045], [-.205, .416, .494 * side], .004)
    cyl(battery, 'steel', .011, .065, [-.203, .446, .494 * side], forward, 10)
    for (const dx of [-.129, .129]) {
      cyl(battery, 'steel', .01, .008, [dx, .592, .494 * side], null, 6)
    }
    box(battery, 'graphite', [.014, .006, .43], [.129 * side, .591, 0])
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
  cyl(roller, 'silver', .04, 1.224, [0, 0, 0], forward, 16)
  box(roller, 'silver', [.032, .022, .987], [.095, .103, 0], .004, [0, 0, -.74])
  tube(roller, 'titanium', [.129, -.109, -.54], [.129, -.109, .54], .017, 16)
  tube(frame, 'black', [.332, .225, -.525], [.332, .225, .525], .011)
  for (const z of [-.507, -.24, 0, .24, .507]) {
    box(frame, 'steel', [.041, .044, .032], [.325, .225, z], .006)
  }
  for (const side of sides) {
    const z = .54 * side
    box(roller, 'steel', [.132, .244, .048], [0, -.063, z], .012)
    tube(roller, 'steel', [0, 0, z], [.129, -.109, z], .025, 8)
    cyl(roller, 'silver', .019, .054, [.129, -.109, z], forward, 8)
    cyl(roller, 'gold', .138, .009, [0, 0, .474 * side], forward, 40)
    cyl(roller, 'silver', .158, .016, [0, 0, .509 * side], forward, 32)
    cyl(roller, 'graphite', .136, .008, [0, 0, .52 * side], forward, 32)
    cyl(roller, 'steel', .096, .03, [0, 0, .58 * side], forward)
    cyl(roller, 'titanium', .063, .012, [0, 0, .601 * side], forward, 8)
    cyl(roller, 'steel', .045, .009, [0, 0, .611 * side], forward, 12)
    cyl(roller, 'graphite', .028, .011, [0, 0, .6195 * side], forward, 6)
    for (let i = 0; i < 8; i++) {
      const t = i * Math.PI / 4
      box(roller, 'steel', [.023, .094, .014], [.09 * Math.sin(t), .09 * Math.cos(t), .527 * side], 0, [0, 0, -t])
      cyl(roller, 'silver', .008, .008, [.078 * Math.sin(t), .078 * Math.cos(t), .596 * side], forward, 6)
    }
    cyl(roller, 'black', .14, .056, [0, 0, .344 * side], forward, 40)
    cyl(roller, 'titanium', .141, .046, [0, 0, .344 * side], forward, 40)
    box(roller, 'silver', [.037, .07, .055], [.131, .012, .344 * side], .006)
    box(roller, 'graphite', [.013, .044, .04], [.152, .012, .344 * side], .004)
    cyl(roller, 'steel', .009, .064, [.157, .03, .344 * side], forward, 10)
    box(roller, 'orange', [.042, .036, .065], [.095, .104, .344 * side], .004, [0, 0, -.74])
    cable(roller, 'orange', [[-.01, -.046, z], [-.097, -.126, .549 * side],
      [-.107, -.194, .462 * side], [-.218, -.18, .416 * side], [-.219, -.044, .414 * side]], .008)
  }
}

export function hauler(loaded = true, tool = false) {
  const root = group(null, 'T1 service hauler')
  // Centre the 2.49 m assembly, including 0.24 m of drawbar clearance.
  const tractor = group(root, 'Six-wheel tractor', [0, 0, loaded ? .745 : 0])
  const tire = wheel()
  runningGear(tractor, tire, [-.315, 0, .315], .292, 1)
  chassis(tractor)
  reel(tractor)
  socketArm(tractor, !loaded && tool)
  hitch(tractor, loaded)
  if (loaded) powerCassette(root, tire)
  return root
}

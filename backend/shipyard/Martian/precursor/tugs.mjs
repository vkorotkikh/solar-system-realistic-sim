import * as T from 'three'
import { group, mesh, box, cyl, tube, cable, ring, label } from './kit.mjs'

const axial = [0, 0, -Math.PI / 2]
const endOn = [0, Math.PI / 2, 0]
const front = [Math.PI / 2, 0, 0]
const sides = [-1, 1]

// Arrange the rails on the same polygon as the cross-bracing.
function lattice(parent, start, end, radius, bays, chords = 8) {
  const frame = group(parent, 'Braced thrust frame')
  const pitch = (end - start) / bays
  for (let i = 0; i < chords; i++) {
    const a = 2 * Math.PI * (i + 0.5) / chords
    const b = a + 2 * Math.PI / chords
    const point = (x, angle) => [x, radius * Math.sin(angle), radius * Math.cos(angle)]
    tube(frame, 'silver', point(start, a), point(end, a), 0.115, 8)
    for (let j = 0; j <= bays; j++) {
      const x = start + j * pitch
      tube(frame, 'steel', point(x, a), point(x, b), 0.097, 8)
      if (j < bays) tube(frame, 'white', point(x, a), point(x + pitch, b), 0.078, 6)
    }
  }
}

function thermalDrive(ship) {
  const aft = group(ship, 'Thermal engine cluster and aft shield', [-67, 0, 0])
  cyl(aft, 'graphite', 4.25, 1.25, [0, 0, 0], axial, 40)
  cyl(aft, 'titanium', 3.62, 1.05, [-1.05, 0, 0], axial, 40, 4.24)
  cyl(aft, 'foil', 4.1, 0.45, [0.78, 0, 0], axial, 40)
  ring(aft, 'orange', 4.21, 0.09, [0.35, 0, 0], endOn)
  // Revolve both walls to leave the flared exhausts open at the aft end.
  const bell = new T.LatheGeometry([
    [1.66, -4.6], [1.57, -3.6], [1.35, -2.5], [0.93, -1.25], [0.58, -0.55],
    [0.48, -0.25], [0.48, 0], [0.35, 0],
  ].map(p => new T.Vector2(...p)), 36)
  const liner = new T.LatheGeometry([
    [0.35, 0], [0.36, -0.28], [0.8, -1.25],
    [1.23, -2.5], [1.46, -3.6], [1.53, -4.6], [1.66, -4.6],
  ].map(p => new T.Vector2(...p)), 36)
  for (let i = 0; i < 3; i++) {
    const a = i * 2 * Math.PI / 3
    const nozzle = group(aft, 'Gimballed nozzle ' + (i + 1), [-4.9, 2.16 * Math.cos(a), 2.16 * Math.sin(a)])
    mesh(nozzle, bell, 'titanium', [0, 0, 0], axial)
    mesh(nozzle, liner, 'graphite', [0, 0, 0], axial)
    for (const [x, r] of [[-4.56, 1.66], [-3.56, 1.56], [-2.48, 1.35], [-1.2, 0.91]]) {
      ring(nozzle, 'graphite', r, 0.065, [x, 0, 0], endOn, 28)
    }
    cyl(nozzle, 'steel', 0.58, 3.6, [1.7, 0, 0], axial, 24, 1.22)
    for (const x of [0.35, 1, 2.9]) cyl(nozzle, 'gold', 0.77 + x * 0.18, 0.19, [x, 0, 0], axial)
    cyl(nozzle, 'white', 1.06, 1.27, [2.05, 0, 0], axial)
    for (const s of sides) {
      tube(nozzle, 'steel', [0.1, s * 0.65, 0], [3.5, s * 1.46, 0], 0.11)
      tube(nozzle, 'silver', [1.52, s * 0.99, 0], [3.2, s * 1.39, 0], 0.19)
      cyl(nozzle, 'graphite', 0.23, 0.38, [0.21, s * 0.7, 0], front, 12)
      cyl(nozzle, 'silver', 0.114, 0.44, [0.21, s * 0.7, 0], front, 6)
      cable(nozzle, 'gold', [[0.3, 0, s * 0.55], [1.1, 0, s * 1.21], [3.4, 0, s * 1.36]], 0.097)
      cable(nozzle, 'steel', [[-2.52, 0, s * 1.37], [-1.32, 0, s * 1.09],
        [-0.26, 0, s * 0.7], [0.3, 0, s * 0.7]], 0.075)
      box(nozzle, 'titanium', [0.71, 0.51, 0.36], [0.49, 0, s * 0.79])
    }
  }
}

function cryoTanks(ship) {
  for (const x of [-51, -23]) {
    const tank = group(ship, x < -37 ? 'Aft hydrogen tank' : 'Forward hydrogen tank', [x, 0, 0])
    mesh(tank, new T.CapsuleGeometry(4, 18.3, 10, 48), 'silver', [0, 0, 0], axial)
    for (let i = -5; i <= 5; i++) {
      cyl(tank, 'titanium', 4.012, 0.046, [i * 1.65, 0, 0], axial, 48)
    }
    for (const s of sides) {
      cyl(tank, 'white', 4.06, 1.2, [s * 8.6, 0, 0], axial, 48)
      cyl(tank, 'orange', 4.07, 0.42, [s * 7.72, 0, 0], axial, 48)
      ring(tank, 'steel', 4.13, 0.17, [s * 9.15, 0, 0], endOn, 40)
      box(tank, 'steel', [18.4, 0.48, 0.54], [0, s * 4.08, 0])
      tube(tank, 'white', [-9.15, s * 4.35, 0], [9.15, s * 4.35, 0], 0.14)
      for (const u of [-8, -4, 0, 4, 8]) box(tank, 'gold', [0.22, 0.61, 0.66], [u, s * 4.21, 0])
    }
    box(tank, 'graphite', [7.2, 1.84, 0.25], [0, 0, 3.98], 0.08)
    box(tank, 'white', [6.89, 1.64, 0.18], [0, 0, 4.09])
    label(tank, x < -37 ? 'ARC   NTR' : 'LH2   02', 5.99, 1.26, [0, 0, 4.2])
    for (const s of sides) {
      tube(tank, 'steel', [-9.2, 2.86, s * 2.86], [9.2, 2.86, s * 2.86], 0.1)
      const rail = group(tank, 'Insulated transfer line', [0, 0, 0], [s * 0.42, 0, 0])
      tube(rail, 'steel', [-9.15, 0, 4.2], [9.15, 0, 4.2], 0.161)
      tube(rail, 'gold', [-9.15, 0.28, 4.11], [9.15, 0.28, 4.11], 0.085)
      for (const u of [-8.66, -5.3, -2.5, 0, 2.5, 5.3, 8.66]) {
        box(rail, 'silver', [0.21, 0.67, 0.45], [u, 0.07, 4.15])
        cyl(rail, 'graphite', 0.079, 0.07, [u, 0, 4.4], front, 6)
      }
      const port = group(tank, 'Transfer coupling', [s * 5.3, 0, 4])
      box(port, 'steel', [1.38, 1.6, 0.44], [0, 0, 0], 0.105)
      cyl(port, 'foil', 0.6, 0.31, [0, 0, 0.31], front, 12)
      cyl(port, 'graphite', 0.48, 0.23, [0, 0, 0.53], front, 16)
      cyl(port, 'steel', 0.31, 0.23, [0, 0, 0.59], front, 12)
      ring(port, 'orange', 0.38, 0.058, [0, 0, 0.65], undefined, 16)
      for (const v of sides) {
        cable(port, 'titanium', [[0, v * 0.6, 0.08], [0, v * 1.16, 0.07],
          [0, v * 1.72, -0.09]], 0.134)
        box(port, 'white', [0.25, 0.96, 0.25], [v * 0.67, 0, 0.25])
      }
    }
  }
  for (const [a, b] of [[-66.5, -60.15], [-41.85, -32.15], [-13.85, -8]]) {
    lattice(ship, a, b, 4.18, 2)
    cyl(ship, 'steel', 0.84, b - a, [(a + b) / 2, 0, 0], axial)
    for (const s of sides) {
      cable(ship, 'gold', [[a, s * 4.35, 0], [a + 1, s * 4.32, 0.5], [b - 1, s * 4.32, 0.5], [b, s * 4.35, 0]], 0.15)
    }
  }

  const power = group(ship, 'Cryocooler solar wings', [-37, 0, 0], [-0.36, 0, 0])
  cyl(power, 'titanium', 0.39, 11.2, [0, 0, 0])
  for (const s of sides) {
    cyl(power, 'gold', 0.69, 0.99, [0, s * 4.65, 0])
    for (const edge of sides) {
      tube(power, 'silver', [0, s * 5.33, 0], [edge * 2.52, s * 6.3, 0], 0.115)
      box(power, 'silver', [0.16, 11.8, 0.16], [edge * 2.6, s * 12.12, 0])
      cable(power, 'graphite', [[0, s * 4.8, edge * 0.48], [edge * 0.7, s * 5.56, 0.49],
        [edge * 2.4, s * 6.46, 0.08]], 0.08)
    }
    for (let i = 0; i < 5; i++) {
      const y = s * (7.4 + i * 2.36)
      for (const edge of sides) {
        box(power, 'solar', [2.5, 2.25, 0.09], [edge * 1.3, y, 0])
        if (i < 4) cyl(power, 'gold', 0.12, 0.57, [edge * 1.9, y + s * 1.16, 0], axial, 8)
      }
      box(power, 'steel', [5.27, 0.1, 0.13], [0, y + s * 1.16, 0])
    }
    box(power, 'gold', [0.1, 11.9, 0.14], [0, s * 12.1, 0])
  }
}

function electricDrive(ship) {
  const aft = group(ship, 'Electric power and propulsion', [-67, 0, 0])
  cyl(aft, 'foil', 2.65, 5.8, [0, 0, 0], axial, 16)
  cyl(aft, 'white', 2.84, 3.6, [0, 0, 0], axial, 16)
  cyl(aft, 'steel', 3.35, 0.85, [2.85, 0, 0], axial, 32)
  cyl(aft, 'graphite', 2.85, 1.2, [-3.27, 0, 0], axial, 16, 3.26)
  ring(aft, 'titanium', 2.58, 0.16, [-3.87, 0, 0], endOn)
  cyl(aft, 'steel', 1.85, 0.22, [-3.95, 0, 0], axial, 12)
  ring(aft, 'graphite', 1.54, 0.076, [-4.07, 0, 0], endOn, 24)
  cyl(aft, 'titanium', 0.71, 0.34, [-4.14, 0, 0], axial, 12, 1.25)
  cyl(aft, 'graphite', 0.58, 0.16, [-4.34, 0, 0], axial, 12)
  for (let i = 0; i < 12; i++) {
    const angle = i * Math.PI / 6
    cyl(aft, 'gold', 0.11, 0.18, [-3.93, 2.14 * Math.sin(angle), 2.14 * Math.cos(angle)], axial, 8)
  }
  label(aft, 'ARC  NEP', 3.25, 0.92, [0, 0, 2.87])
  for (const s of sides) {
    const converter = group(aft, 'Power converter', [0, 0, 0], [s * 0.68, 0, 0])
    box(converter, 'graphite', [3.31, 1.29, 0.51], [0, 0, 2.93], 0.1)
    for (let i = -4; i <= 4; i++) {
      box(converter, 'silver', [0.186, 1.13, 0.27], [i * 0.34, 0, 3.18])
    }
    for (const edge of sides) {
      cable(converter, 'gold', [[1.43, edge * 0.45, 3], [2.12, edge * 0.52, 3.48],
        [3.21, edge * 0.49, 3.39], [3.5, edge * 0.26, 1.67]], 0.103)
    }
    const bank = group(aft, 'Hall thruster bank', [-3, s * 7.7, 0])
    box(bank, 'white', [1.7, 6.99, 3], [0, 0, 0], 0.26)
    box(bank, 'steel', [0.2, 6.72, 2.86], [-0.85, 0, 0])
    box(bank, 'teal', [1.77, 0.47, 3.05], [0, s * 2.88, 0])
    for (const z of sides) {
      tube(aft, 'steel', [-3.25, s * 2.2, z * 0.9], [-3.25, s * 4.82, z * 0.9], 0.27)
      tube(aft, 'silver', [1.7, s * 2, z], [-2.25, s * 7.8, z], 0.18)
      cable(aft, 'gold', [[0.2, s * 2, z * 1.4], [-0.7, s * 4, z], [-2.2, s * 5.1, z]], 0.14)
      box(bank, 'steel', [1.18, 5.23, 0.23], [0, 0, z * 1.49])
      tube(bank, 'gold', [0.52, -2.56, z * 1.62], [0.52, 2.56, z * 1.62], 0.077)
      for (let i = -2; i <= 2; i++) {
        const y = i * 1.33
        box(bank, 'titanium', [0.64, 0.89, 0.26], [-0.21, y * 0.8, z * 1.56])
        box(bank, 'graphite', [0.48, 0.59, 0.15], [-0.21, y * 0.8, z * 1.68])
        box(bank, 'teal', [0.29, 0.119, 0.09], [-0.21, y * 0.8, z * 1.76])
        cyl(bank, 'graphite', 0.63, 1.12, [-1.46, y, z * 0.68], axial, 18, 0.52)
        cyl(bank, 'silver', 0.64, 0.19, [-1.83, y, z * 0.68], axial, 18)
        cyl(bank, 'black', 0.55, 0.09, [-2.02, y, z * 0.68], axial, 18)
        ring(bank, 'indicator', 0.43, 0.06, [-2.04, y, z * 0.68], endOn, 16)
        cyl(bank, 'titanium', 0.22, 0.13, [-2.06, y, z * 0.68], axial, 12)
        cyl(bank, 'graphite', 0.129, 0.03, [-2.13, y, z * 0.68], axial, 12)
        cyl(bank, 'gold', 0.071, 0.3, [-1.99, y + 0.43, z * 1.118], axial, 8)
      }
    }
  }

  lattice(ship, -64, -22, 2.18, 10, 6)
  for (const s of sides) {
    tube(ship, 'gold', [-64, 0, s * 0.72], [-21.75, 0, s * 0.72], 0.33)
    tube(ship, 'silver', [-64, s * 0.6, 0], [-21.75, s * 0.6, 0], 0.26)
  }
  const cooling = group(ship, 'Deployable heat rejection panels', [-43, 0, 0], [-0.29, 0, 0])
  for (let k = 0; k < 4; k++) {
    const span = k % 2 ? 4 : 12
    const wing = group(cooling, 'Radiator wing ' + (k + 1), [0, 0, 0], [k * Math.PI / 2, 0, 0])
    cyl(wing, 'gold', 0.22, 39.6, [0, 2.4, 0], axial, 10)
    box(wing, 'silver', [39.6, 0.16, 0.2], [0, 2.63 + span, 0])
    for (let i = -3; i <= 3; i++) {
      const x = i * 5.61
      const y = 2.6 + span / 2
      box(wing, 'black', [5.43, span, 0.15], [x, y, 0])
      box(wing, 'steel', [0.18, span, 0.24], [x, y, 0])
      for (const s of sides) {
        box(wing, 'titanium', [0.105, span, 0.22], [x + s * 2.65, y, 0])
        for (const offset of [0.46, 1.18, 1.9]) {
          box(wing, 'gold', [0.061, span - 0.64, 0.192], [x + s * offset, y, 0])
        }
        // Close each heat pipe circuit at the two headers.
        for (const edge of sides) {
          box(wing, 'gold', [1.97, 0.082, 0.19], [x + s * 0.985, y + edge * (span / 2 - 0.34), 0])
        }
        cyl(wing, 'steel', 0.269, 1.13, [x + s * 1.44, 2.4, 0], axial, 10)
        box(wing, 'titanium', [0.38, 0.7, 0.41], [x + s * 1.44, 2.73, 0])
        box(wing, 'graphite', [0.32, 0.32, 0.27], [x + s * 1.44, 2.43 + span, 0])
      }
      for (let j = 1; j < span / 2; j++) {
        box(wing, 'graphite', [5.36, 0.083, 0.2], [x, 2.6 + j * 2, 0])
      }
      cyl(wing, 'steel', 0.31, 2.41, [x, 1.4, 0], null, 8)
      box(wing, 'orange', [0.85, 0.45, 0.6], [x, 2.4, 0])
      cyl(wing, 'silver', 0.191, 0.72, [x, 2.4, 0], front, 8)
      box(wing, 'white', [0.68, 0.29, 0.29], [x, span + 2.6, 0])
    }
  }

  const propellant = group(ship, 'Xenon tank cradle', [-15, 0, 0])
  ring(propellant, 'titanium', 3.83, 0.115, [-7.09, 0, 0], endOn, 24)
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6
    cyl(propellant, 'silver', 0.137, 0.18, [-7.16, 3.47 * Math.sin(a), 3.47 * Math.cos(a)], axial, 6)
  }
  for (const s of sides) {
    cyl(propellant, 'steel', 4.18, 0.62, [s * 6.8, 0, 0], axial, 12)
    for (const z of sides) {
      const y = s * 1.62
      mesh(propellant, new T.CapsuleGeometry(1.49, 10.1, 5, 20), 'titanium', [0, y, z * 1.62], axial)
      for (const x of [-4.8, -3.6, 3.6, 4.8]) {
        cyl(propellant, Math.abs(x) > 4 ? 'white' : 'teal', 1.53, 0.48, [x, y, z * 1.62], axial, 20)
      }
      tube(propellant, 'silver', [-6.65, s * 2.83, z * 2.83], [6.65, s * 2.83, z * 2.83], 0.16)
      tube(propellant, 'gold', [-6.65, s * 1.54, z * 3.23], [6.65, s * 1.54, z * 3.23], 0.081)
      for (const x of [-4.8, 4.8]) {
        box(propellant, 'steel', [0.51, 0.43, 0.47], [x, s * 1.62, z * 3.17])
        tube(propellant, 'steel', [x, s * 1.62, z * 3.26], [x, s * 2.83, z * 2.83], 0.117)
        cyl(propellant, 'teal', 0.162, 0.23, [x, s * 1.62, z * 3.43], front, 8)
      }
    }
  }
  box(propellant, 'white', [6.32, 1.4, 0.3], [0, 0, 3.12], 0.08)
  label(propellant, 'XENON', 4.37, 1.01, [0, 0, 3.285])
  for (const x of [-2.75, 2.75]) box(propellant, 'steel', [0.21, 3.8, 0.25], [x, 0, 3.02])
}

function serviceBus(ship) {
  const bus = group(ship, 'Guidance, navigation and communications', [-4, 0, 0])
  cyl(bus, 'steel', 4.3, 0.6, [-3.87, 0, 0], axial, 32)
  cyl(bus, 'foil', 2.65, 7.3, [0, 0, 0], axial, 16)
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI / 5
    const anchor = [-3.55, 3.93 * Math.sin(a), 3.93 * Math.cos(a)]
    cyl(bus, 'silver', 0.234, 0.18, anchor, axial, 8)
    tube(bus, 'titanium', anchor, [-2.78, 2.73 * Math.sin(a), 2.73 * Math.cos(a)], 0.128)
  }
  for (const s of sides) {
    cyl(bus, 'white', 3.02, 0.68, [s * 3.35, 0, 0], axial, 24)
    ring(bus, 'graphite', 2.91, 0.18, [s * 2.99, 0, 0], endOn)
    for (let i = 0; i < 5; i++) {
      const plate = group(bus, 'Avionics enclosure', [0, 0, 0], [i * 2 * Math.PI / 5, 0, 0])
      box(plate, 'white', [2.55, 2.58, 0.68], [s * 1.45, 0, 2.72], 0.16)
      box(plate, 'steel', [2.16, 1.54, 0.16], [s * 1.45, 0, 3.08])
      for (let j = -2; j <= 2; j++) box(plate, 'silver', [2, 0.12, 0.1], [s * 1.45, j * 0.26, 3.17])
      box(plate, i === 0 ? 'indicator' : 'orange', [0.68, 0.16, 0.1], [s * 1.98, 1, 3.06])
      cable(plate, 'gold', [[s * 0.58, -1.02, 3], [s * 0.46, -1.32, 3.14],
        [s * 0.75, -1.67, 2.81], [s * 1.42, -1.71, 2]], 0.065)
    }
    tube(bus, 'steel', [s * 2.9, 2.4, 0], [0, 4.53, 0], 0.16)
  }
  for (let i = 0; i < 5; i++) {
    const pod = group(bus, 'Attitude control pod', [2.16, 0, 0], [(i + 0.5) * 2 * Math.PI / 5, 0, 0])
    box(pod, 'foil', [1.17, 0.79, 1.27], [0, 0, 3.12], 0.09)
    box(pod, 'graphite', [1.07, 0.94, 0.62], [0, 0, 3.82])
    for (const s of sides) {
      cyl(pod, 'titanium', 0.139, 0.52, [0, s * 0.72, 3.91], [0, 0, s < 0 ? Math.PI : 0], 12, 0.292)
      cyl(pod, 'black', 0.246, 0.024, [0, s * 0.98, 3.91], null, 12)
      cyl(pod, 'steel', 0.122, 0.39, [s * 0.27, 0, 4.31], front, 12, 0.219)
      cyl(pod, 'black', 0.18, 0.024, [s * 0.27, 0, 4.51], front, 12)
    }
  }
  const dish = group(bus, 'Telemetry antenna', [0, 4.5, 0], [0.45, 0, -0.51])
  const focus = 1.72
  const profile = Array.from({ length: 12 }, (_, i) => {
    const radius = 0.17 + i * 0.16
    return new T.Vector2(radius, radius * radius / (4 * focus))
  })
  mesh(dish, new T.LatheGeometry(profile, 36), 'titanium', [0, -0.065, 0])
  mesh(dish, new T.LatheGeometry(profile.slice().reverse(), 36), 'white')
  ring(dish, 'silver', 1.93, 0.07, [0, 0.51, 0], front, 36)
  cyl(dish, 'graphite', 0.41, 0.59, [0, -0.23, 0])
  cyl(dish, 'gold', 0.24, 0.16, [0, 0.11, 0])
  for (let i = 0; i < 3; i++) {
    const a = i * 2 * Math.PI / 3
    tube(dish, 'graphite', [1.84 * Math.sin(a), 0.48, 1.84 * Math.cos(a)], [0, 1.69, 0], 0.055)
  }
  cyl(dish, 'gold', 0.26, 0.46, [0, focus, 0], null, 16, 0.14)
  cyl(dish, 'steel', 0.21, 0.09, [0, 1.97, 0])
}

function cargoRack(ship) {
  const rack = group(ship, 'Detachable 40 t orbital freight rack')
  cyl(rack, 'graphite', 2.44, 1.26, [0, 0, 0], axial)
  ring(rack, 'gold', 2.47, 0.13, [0, 0, 0], endOn)
  for (let i = 0; i < 8; i++) {
    const latch = group(rack, 'Release clamp', [0, 0, 0], [i * Math.PI / 4, 0, 0])
    box(latch, 'steel', [0.9, 0.54, 0.4], [0.02, 0, 2.73])
    cyl(latch, 'orange', 0.214, 0.77, [0.03, 0, 2.96], null, 10)
    box(latch, 'titanium', [0.48, 0.44, 0.23], [0.215, 0, 3.12])
  }
  const lab = group(rack, 'Stowed instrument module', [4.14, 0, 0])
  cyl(lab, 'fabric', 3.42, 7.16, [0, 0, 0], axial, 32)
  for (const s of sides) {
    cyl(lab, 'orange', 3.5, 0.43, [s * 2.67, 0, 0], axial, 32)
    cyl(lab, 'graphite', 3.61, 0.35, [s * 3.53, 0, 0], axial, 32)
    for (let i = 0; i < 8; i++) {
      const mount = group(lab, 'Tie-down', [0, 0, 0], [(i + 0.5) * Math.PI / 4, 0, 0])
      box(mount, 'silver', [3.4, 0.18, 0.28], [s * 1.7, 0, 3.5])
      box(mount, 'gold', [0.48, 0.51, 0.44], [s * 3.17, 0, 3.56], 0.055)
    }
  }
  box(lab, 'white', [4.74, 1.7, 0.32], [0, 0, 3.42], 0.1)
  label(lab, 'LAB  01', 4.1, 1.2, [0, 0, 3.6])
  const hold = group(rack, 'Palletized stores', [10.37, 0, 0])
  box(hold, 'steel', [5.35, 0.16, 5.33], [0, 0, 0])
  for (const s of sides) {
    for (const x of [-1.88, 0, 1.88]) {
      box(hold, 'silver', [0.16, 0.28, 5.59], [x, 2.63 * s, 0])
      box(hold, 'titanium', [0.26, 0.1, 5.57], [x, 2.96 * s, 0])
    }
    box(hold, 'steel', [5.35, 0.24, 5.66], [0, s * 2.82, 0])
    for (const v of sides) {
      box(hold, 'silver', [5.35, 0.22, 0.22], [0, s * 2.65, v * 2.65])
      box(hold, 'orange', [0.26, 5.68, 0.33], [s * 2.45, 0, v * 2.7])
      for (const u of sides) {
        const crate = group(hold, 'Latching case', [1.16 * u, 1.29 * s, 1.27 * v])
        box(crate, s === u ? 'foil' : 'white', [2.18, 2.41, 2.37], [0, 0, 0], 0.15)
        for (const edge of sides) box(crate, 'steel', [0.12, 2.45, 2.44], [0.73 * edge, 0, 0])
        box(crate, 'graphite', [0.92, 0.46, 0.14], [0, 0, v * 1.19], 0.06)
        box(crate, 'orange', [0.56, 0.14, 0.08], [0, 0, v * 1.27])
      }
    }
  }
  const port = group(rack, 'Forward robotic capture port', [13.2, 0, 0])
  box(port, 'white', [0.61, 5.85, 5.85], [0, 0, 0], 0.27)
  cyl(port, 'steel', 2.44, 0.65, [0.59, 0, 0], axial, 24, 1.97)
  cyl(port, 'black', 1.69, 0.95, [1, 0, 0], axial)
  ring(port, 'silver', 1.7, 0.17, [1.46, 0, 0], endOn)
  ring(port, 'gold', 1.22, 0.086, [1.48, 0, 0], endOn)
  cyl(port, 'steel', 1.09, 0.06, [1.5, 0, 0], axial, 12)
  cyl(port, 'graphite', 0.84, 0.05, [1.55, 0, 0], axial, 12)
  box(port, 'white', [0.02, 1.31, 0.075], [1.58, 0, 0])
  box(port, 'white', [0.02, 0.075, 1.31], [1.58, 0, 0])
  cyl(port, 'black', 0.26, 0.031, [1.6, 0, 0], axial)
  cyl(port, 'glass', 0.175, 0.02, [1.62, 0, 0], axial)
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3
    box(port, 'orange', [0.5, 0.38, 0.36], [1.38, -1.77 * Math.sin(a), 1.77 * Math.cos(a)], 0.06, [a, 0, 0])
    const hinge = group(port, 'Capture guide', [0, 0, 0], [a, 0, 0])
    tube(hinge, 'silver', [0.51, 0, 2.23], [1.42, 0, 1.83], 0.095)
    cyl(hinge, 'graphite', 0.161, 0.64, [1.4, 0, 1.83], null, 12)
    cyl(hinge, 'gold', 0.083, 0.72, [1.4, 0, 1.83], null, 6)
  }
  for (const s of sides) for (const v of sides) {
    cyl(port, 'graphite', 0.34, 0.36, [0.4, s * 2.4, v * 2.4], axial, 12)
    cyl(port, 'indicator', 0.2, 0.1, [0.59, s * 2.4, v * 2.4], axial, 12)
  }
}

export function tug(electric = false) {
  const root = group(null, electric ? 'Nuclear electric tug' : 'Nuclear thermal tug')
  const ship = group(root, 'Orbital freighter')
  if (electric) electricDrive(ship)
  else {
    thermalDrive(ship)
    cryoTanks(ship)
  }
  serviceBus(ship)
  cargoRack(ship)
  ship.position.copy(new T.Box3().setFromObject(ship).getCenter(new T.Vector3())).negate()
  return root
}

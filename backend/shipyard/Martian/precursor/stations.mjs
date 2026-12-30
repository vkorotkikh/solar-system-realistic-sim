import * as T from 'three'
import { group, mesh, box, cyl, tube, cable, ring, label, mat, canvasMap } from './kit.mjs'

const halfPi = Math.PI / 2
const alongX = [0, 0, halfPi]
const alongZ = [halfPi, 0, 0]
const sides = [-1, 1]

function skid(root, powerSide, stripe) {
  const frame = group(root, 'Roll-down skid and tow eye')
  box(frame, 'graphite', [0.78, 0.106, 0.66], [0, 0.178, 0], 0.022)
  box(frame, 'silver', [1, 0.061, 0.75], [0, 0.236, 0], 0.015)
  box(frame, 'steel', [0.14, 0.056, 0.1], [0, 0.172, 0.348])
  ring(frame, 'titanium', 0.046, 0.012, [0, 0.172, 0.429], alongZ, 18)
  const inlet = group(frame, 'Shrouded solar inputs', [0, 0.156, 0])
  box(inlet, 'steel', [0.065, 0.093, 0.232], [powerSide * 0.414, 0, 0], 0.012)
  box(inlet, 'graphite', [0.083, 0.012, 0.239], [powerSide * 0.45, 0.045, 0])
  for (const s of sides) {
    const socket = group(inlet, s < 0 ? 'PV 1' : 'PV 2', [powerSide * 0.5, 0, s * 0.06])
    cyl(socket, 'black', 0.042, 0.05, [-powerSide * 0.034, 0, 0], alongX, 12)
    cyl(socket, s < 0 ? 'titanium' : 'orange', 0.038, 0.016, [-powerSide * 0.008, 0, 0], alongX)
    cyl(socket, 'rubber', 0.03, 0.003, [0, 0, 0], alongX)
    box(frame, 'black', [0.58, 0.018, 0.004], [0, 0.233, s * 0.375])
    for (const t of sides) {
      const wheel = group(frame, 'Transport wheel', [s * 0.43, 0.109, t * 0.211])
      cyl(wheel, 'rubber', 0.088, 0.099, [0, 0, 0], alongX)
      for (let i = 0; i < 16; i++) {
        const a = i * Math.PI / 8
        box(wheel, 'graphite', [0.102, 0.009, 0.015],
          [0, 0.09 * Math.cos(a), 0.09 * Math.sin(a)], 0, [a, 0, 0])
      }
      cyl(wheel, 'steel', 0.067, 0.009, [s * 0.05, 0, 0], alongX)
      cyl(wheel, 'black', 0.05, 0.01, [s * 0.052, 0, 0], alongX)
      cyl(wheel, 'silver', 0.026, 0.015, [s * 0.058, 0, 0], alongX, 8)

      const jack = group(root, 'Outrigger and captive screw jack', [s * 0.5, 0, t * 0.5])
      tube(jack, 'steel', [-s * 0.13, 0.231, -t * 0.19], [0, 0.231, 0], 0.034, 8)
      tube(jack, 'silver', [-s * 0.07, 0.318, -t * 0.202], [0, 0.252, 0], 0.014)
      cyl(jack, 'rubber', 0.08, 0.012, [0, 0.006, 0], undefined, 16)
      cyl(jack, 'titanium', 0.08, 0.025, [0, 0.024, 0], undefined, 16, 0.038)
      cyl(jack, 'steel', 0.017, 0.169, [0, 0.119, 0], undefined, 12)
      for (let i = 0; i < 9; i++) {
        cyl(jack, 'silver', 0.022, 0.008, [0, 0.052 + i * 0.015, 0], undefined, 12)
      }
      cyl(jack, 'graphite', 0.042, 0.11, [0, 0.235, 0], undefined, 12)
      cyl(jack, stripe, 0.045, 0.031, [0, 0.269, 0], undefined, 16)
      cyl(jack, 'silver', 0.026, 0.029, [0, 0.304, 0], undefined, 6)
      cyl(jack, 'black', 0.014, 0.003, [0, 0.319, 0], undefined, 6)
      cyl(jack, 'graphite', 0.031, 0.016, [0, 0.043, 0], undefined, 8)
      for (let i = 0; i < 4; i++) {
        const a = i * halfPi
        cyl(jack, 'steel', 0.007, 0.017, [0.053 * Math.cos(a), 0.023, 0.053 * Math.sin(a)], undefined, 6)
      }
    }
  }
}

function enclosure(root, backup, stripe) {
  const hut = group(root, 'Insulated avionics cabinet')
  box(hut, 'graphite', [0.92, 0.46, 0.654], [0, 0.49, 0], 0.029)
  box(hut, 'silver', [0.961, 0.031, 0.717], [0, 0.706, 0], 0.01)
  box(hut, 'blue', [0.978, 0.078, 0.728], [0, 0.761, 0], 0.023)
  box(hut, stripe, [0.954, 0.022, 0.005], [0, 0.759, 0.364])
  box(hut, 'rubber', [0.76, 0.01, 0.65], [0, 0.799, 0], 0.004)
  box(hut, 'steel', [0.733, 0.009, 0.626], [0, 0.802, 0], 0.004)
  for (const s of sides) {
    const door = group(hut, 'Dust-sealed service hatch', [s * 0.221, 0.482, 0.325])
    box(door, 'rubber', [0.434, 0.413, 0.019], [0, 0, 0], 0.009)
    box(door, 'white', [0.422, 0.403, 0.034], [0, 0, 0.021], 0.016)
    for (const t of sides) {
      const y = t * 0.125
      box(door, 'steel', [0.049, 0.071, 0.012], [s * 0.196, y, 0.04])
      cyl(door, 'silver', 0.013, 0.09, [s * 0.218, y, 0.047], undefined, 12)
      box(door, 'graphite', [0.045, 0.082, 0.013], [-s * 0.174, y, 0.044])
      box(door, 'titanium', [0.032, 0.065, 0.014], [-s * 0.174, y, 0.056])
      box(door, 'orange', [0.04, 0.018, 0.016], [-s * 0.174, y - 0.019, 0.066])
      cyl(door, 'silver', 0.009, 0.047, [-s * 0.174, y + 0.016, 0.059], alongX, 10)
      for (const end of sides) {
        cyl(door, 'graphite', 0.015, 0.012, [s * 0.218, y + end * 0.041, 0.047], undefined, 12)
        cyl(door, 'steel', 0.007, 0.005, [end * 0.174, t * 0.18, 0.039], alongZ, 6)
      }
    }
    const side = group(hut, 'Radiator shutters', [s * 0.46, 0.478, 0], [0, s * halfPi, 0])
    box(side, 'white', [0.637, 0.405, 0.029], [0, 0, 0], 0.014)
    box(side, 'steel', [0.48, 0.296, 0.012], [0, 0, 0.019])
    box(side, 'black', [0.455, 0.272, 0.008], [0, 0, 0.025])
    for (let i = -4; i <= 4; i++) {
      box(side, 'titanium', [0.443, 0.026, 0.009], [0, i * 0.029, 0.039], 0, [-0.66, 0, 0])
      box(side, 'silver', [0.443, 0.004, 0.004], [0, i * 0.029 - 0.009, 0.047])
    }
    for (const t of sides) {
      box(side, 'graphite', [0.014, 0.278, 0.02], [t * 0.223, 0, 0.036])
      box(side, stripe, [0.02, 0.292, 0.002], [t * 0.265, 0, 0.015])
      cyl(side, 'titanium', 0.011, 0.006, [t * 0.282, -0.17, 0.015], alongZ, 6)
      cyl(side, 'titanium', 0.011, 0.006, [t * 0.282, 0.17, 0.015], alongZ, 6)
    }
    box(hut, 'titanium', [0.065, 0.416, 0.039], [s * 0.415, 0.479, -0.326])
    box(hut, 'white', [0.369, 0.402, 0.018], [s * 0.192, 0.483, -0.333], 0.009)
    for (const t of sides) {
      cyl(hut, 'steel', 0.012, 0.009, [s * 0.415, 0.479 + t * 0.166, -0.347], alongZ, 6)
      box(hut, 'steel', [0.044, 0.051, 0.022], [s * 0.192 + t * 0.09, 0.61, -0.352])
    }
    cable(hut, 'titanium', [-1, -0.85, 0.85, 1].map(t =>
      [s * 0.192 + t * 0.09, 0.61, Math.abs(t) === 1 ? -0.35 : -0.392]), 0.012)
    box(hut, 'steel', [0.243, 0.146, 0.012], [s * 0.192, 0.43, -0.345])
    for (let i = -2; i <= 2; i++) {
      box(hut, 'graphite', [0.211, 0.014, 0.015], [s * 0.192, 0.43 + i * 0.026, -0.355], 0, [-0.48, 0, 0])
    }
    box(hut, 'graphite', [0.038, 0.02, 0.625], [s * 0.381, 0.797, 0])
    box(hut, 'silver', [0.024, 0.022, 0.566], [s * 0.381, 0.808, 0])
    for (const t of sides) {
      cyl(hut, 'steel', 0.01, 0.006, [s * 0.381, 0.82, t * 0.25], undefined, 6)
    }
    // Each half-width transit lid folds back on itself to clear the mast.
    const lid = group(hut, 'Folded mast cover', [s * 0.381, 0.827, 0], [0, 0, -s * 0.51])
    box(lid, 'silver', [0.02, 0.185, 0.636], [0, 0.094, 0], 0.006)
    box(lid, 'blue', [0.021, 0.186, 0.636], [s * 0.025, 0.094, 0], 0.006)
    box(lid, 'fabric', [0.006, 0.142, 0.59], [-s * 0.011, 0.094, 0])
    box(lid, stripe, [0.004, 0.022, 0.614], [s * 0.036, 0.15, 0])
    for (const z of [-0.25, 0, 0.25]) {
      cyl(lid, 'graphite', 0.016, 0.085, [0, 0, z], alongZ, 16)
      cyl(lid, 'steel', 0.014, 0.075, [s * 0.012, 0.185, z], alongZ, 16)
      box(lid, 'steel', [0.009, 0.159, 0.024], [-s * 0.016, 0.094, z])
      box(lid, 'titanium', [0.01, 0.127, 0.027], [s * 0.037, 0.119, z])
    }
    tube(hut, 'silver', [s * 0.248, 0.807, 0.25], [s * 0.424, 0.929, 0.25], 0.007)
    cyl(hut, 'graphite', 0.018, 0.02, [s * 0.248, 0.814, 0.25], undefined, 12)
  }

  label(hut, backup ? 'T1-B' : 'T1-P', 0.243, 0.112, [-0.22, 0.536, 0.364])
  box(hut, stripe, [0.239, 0.014, 0.004], [-0.22, 0.463, 0.364])
  label(hut, backup ? 'X-BAND' : 'UHF RELAY', 0.221, 0.039, [-0.22, 0.42, 0.364])
  const panel = group(hut, 'Power and telemetry sockets', [0.222, 0.482, 0.364])
  box(panel, 'graphite', [0.26, 0.219, 0.014], [0, 0, 0], 0.007)
  box(panel, 'steel', [0.278, 0.014, 0.072], [0, 0.132, 0.032], 0.005, [0.15, 0, 0])
  for (const s of sides) {
    box(panel, 'titanium', [0.009, 0.218, 0.05], [s * 0.128, 0.021, 0.025])
    cyl(panel, 'titanium', 0.049, 0.02, [s * 0.059, -0.023, 0.017], alongZ, 8)
    cyl(panel, 'black', 0.037, 0.03, [s * 0.059, -0.023, 0.029], alongZ, 16)
    cyl(panel, s < 0 ? 'orange' : 'steel', 0.026, 0.02, [s * 0.059, -0.023, 0.048], alongZ, 12)
    box(panel, s < 0 ? 'indicator' : 'amber', [0.065, 0.008, 0.006], [s * 0.059, 0.043, 0.01])
    label(panel, s < 0 ? 'DC' : 'DATA', 0.079, 0.029, [s * 0.059, 0.068, 0.008], undefined, '#ffffff')
    box(panel, 'silver', [0.029, 0.007, 0.005], [s * 0.059, -0.023, 0.059])
    cyl(panel, 'steel', 0.01, 0.011, [s * 0.104, -0.087, 0.012], alongZ, 6)
    cable(panel, 'rubber', [[s * 0.059, -0.046, 0.051], [s * 0.047, -0.105, 0.051],
      [s * 0.079, -0.13, 0.036], [s * 0.104, -0.087, 0.017]], 0.004)
  }
}

function pedestal(root, stripe) {
  const base = group(root, 'Mast hinge and deployment struts')
  box(base, 'titanium', [0.376, 0.022, 0.32], [0, 0.81, -0.065], 0.01)
  for (const s of sides) {
    box(base, 'graphite', [0.046, 0.088, 0.167], [s * 0.093, 0.853, -0.065], 0.012)
    cyl(base, 'silver', 0.052, 0.055, [s * 0.098, 0.885, -0.065], alongX)
    cyl(base, 'gold', 0.029, 0.017, [s * 0.129, 0.885, -0.065], alongX, 8)
    box(base, 'silver', [0.093, 0.03, 0.107], [s * 0.29, 0.812, 0.142], 0.01)
    tube(base, 'steel', [s * 0.29, 0.82, 0.16], [s * 0.142, 0.992, 0.026], 0.02)
    tube(base, 'silver', [s * 0.145, 0.988, 0.028], [s * 0.044, 1.104, -0.064], 0.012)
    cyl(base, stripe, 0.027, 0.077, [s * 0.287, 0.837, 0.157], alongX, 12)
    cyl(base, 'steel', 0.015, 0.088, [s * 0.287, 0.837, 0.157], alongX, 6)
    tube(base, 'graphite', [s * 0.152, 0.98, 0.035], [s * 0.136, 0.999, 0.021], 0.023, 16)
    for (const t of sides) {
      cyl(base, 'steel', 0.011, 0.009, [s * 0.161, 0.825, -0.065 + t * 0.132], undefined, 6)
    }
    cyl(base, 'silver', 0.018, 0.053, [s * 0.291, 0.823, -0.263], undefined, 10)
  }
  cyl(base, 'steel', 0.068, 0.185, [0, 0.886, -0.065], alongX)
  cyl(base, 'white', 0.061, 0.189, [0, 1.02, -0.065])
  cyl(base, 'graphite', 0.067, 0.032, [0, 1.105, -0.065])
  cyl(base, stripe, 0.064, 0.021, [0, 1.056, -0.065])
  cable(base, 'gold', [[-0.291, 0.84, -0.263], [-0.237, 0.856, -0.21],
    [-0.154, 0.86, -0.154], [-0.073, 0.997, -0.12], [0, 1.011, -0.101]], 0.01)
  const local = group(root, 'Local mesh antenna', [0.291, 0.84, -0.263])
  cyl(local, 'graphite', 0.025, 0.05, [0, 0.028, 0], undefined, 12)
  cyl(local, 'white', 0.013, 0.198, [0, 0.15, 0], undefined, 12, 0.009)
  cyl(local, 'orange', 0.01, 0.019, [0, 0.255, 0], undefined, 12)
}

function relay(root) {
  const mast = group(root, 'Telescoping UHF mast', [0, 0, -0.065])
  cyl(mast, 'silver', 0.043, 0.295, [0, 1.258, 0])
  cyl(mast, 'graphite', 0.051, 0.043, [0, 1.394, 0])
  cyl(mast, 'titanium', 0.028, 0.227, [0, 1.527, 0])
  cyl(mast, 'orange', 0.036, 0.022, [0, 1.628, 0])
  for (const y of [1.365, 1.421]) {
    cyl(mast, 'steel', 0.048, 0.014, [0, y, 0], undefined, 32)
  }
  box(mast, 'steel', [0.038, 0.025, 0.045], [0.052, 1.393, 0.013], 0.005)
  cyl(mast, 'silver', 0.008, 0.009, [0.071, 1.393, 0.013], alongX, 6)
  for (let i = 0; i < 9; i++) {
    box(mast, 'graphite', [i % 4 ? 0.011 : 0.021, 0.003, 0.003], [0, 1.16 + i * 0.02, 0.043])
  }
  cable(mast, 'rubber', [[0.047, 1.11, 0], [0.076, 1.188, 0.027], [0.06, 1.38, 0.017],
    [0.045, 1.473, 0.017], [0.036, 1.621, 0.01], [0, 1.668, 0]], 0.008)

  const head = group(mast, 'Quadrifilar helix relay antenna', [0, 1.63, 0])
  cyl(head, 'graphite', 0.051, 0.046, [0, 0.027, 0], undefined, 24, 0.113)
  cyl(head, 'white', 0.127, 0.044, [0, 0.07, 0], undefined, 48)
  cyl(head, 'steel', 0.133, 0.01, [0, 0.088, 0], undefined, 48)
  cyl(head, 'graphite', 0.129, 0.006, [0, 0.054, 0], undefined, 48)
  cyl(head, 'blue', 0.035, 0.262, [0, 0.22, 0])
  for (const y of [0.112, 0.222, 0.326]) {
    cyl(head, 'white', 0.043, 0.014, [0, y, 0])
  }
  cyl(head, 'silver', 0.052, 0.023, [0, 0.346, 0])
  cyl(head, 'white', 0.049, 0.021, [0, 0.366, 0], undefined, 24, 0.021)
  for (let i = 0; i < 4; i++) {
    const arm = group(head, 'Helical conductor', [0, 0, 0], [0, i * halfPi, 0])
    cyl(arm, 'white', 0.017, 0.013, [0.11, 0.098, 0], undefined, 16)
    cyl(arm, 'gold', 0.013, 0.01, [0.11, 0.108, 0], undefined, 6)
    cyl(arm, 'steel', 0.011, 0.018, [-0.11, 0.342, 0], alongX, 12)
    const path = Array.from({ length: 13 }, (_, j) => {
      const a = j * Math.PI / 12
      return [0.111 * Math.cos(a), 0.102 + j * 0.02, 0.111 * Math.sin(a)]
    })
    cable(arm, 'gold', [...path, [-0.033, 0.342, 0]], 0.008)
    tube(arm, 'white', [0, 0.222, 0.033], [0, 0.222, 0.111], 0.005)
    cyl(arm, 'white', 0.013, 0.02, [0, 0.222, 0.104], alongZ, 12)
  }
}

let reflector
function reflectorSkin() {
  if (reflector) return reflector
  reflector = mat('white').clone()
  reflector.name = 'Reflector panels'
  // Lathe UVs run around the aperture horizontally and from hub to rim vertically.
  if (typeof document !== 'undefined') reflector.map = canvasMap(1024, 256, (ctx, w, h) => {
    for (let i = 0; i < 8; i++) {
      const x = i * w / 8
      ctx.fillStyle = i % 2 ? '#edeff0' : '#fafafa'
      ctx.fillRect(x, 0, w / 8, h)
      ctx.fillStyle = '#9ba4ac'
      ctx.fillRect(x, 0, 1.2, h)
      for (const offset of [7, 121]) ctx.fillRect(x + offset, h - 8, 2, 3)
    }
    ctx.fillRect(0, h - 14, w, 1)
  })
  return reflector
}

function earthLink(root) {
  const yoke = group(root, 'X-band azimuth and elevation drive', [0, 0, -0.065])
  cyl(yoke, 'silver', 0.052, 0.094, [0, 1.163, 0])
  cyl(yoke, 'graphite', 0.09, 0.06, [0, 1.232, 0])
  cyl(yoke, 'teal', 0.091, 0.012, [0, 1.24, 0])
  box(yoke, 'white', [0.279, 0.053, 0.103], [0, 1.279, 0], 0.017)
  for (const s of sides) {
    box(yoke, 'white', [0.046, 0.159, 0.091], [s * 0.115, 1.36, 0], 0.013)
    cyl(yoke, 'steel', 0.063, 0.072, [s * 0.118, 1.435, 0], alongX)
    cyl(yoke, 'foil', 0.043, 0.029, [s * 0.161, 1.435, 0], alongX)
    cyl(yoke, 'graphite', 0.024, 0.011, [s * 0.177, 1.435, 0], alongX, 8)
    cyl(yoke, 'silver', 0.012, 0.015, [s * 0.181, 1.435, 0], alongX, 6)
    for (let i = 0; i <= 12; i++) {
      const a = i * Math.PI / 12
      box(yoke, i === 2 ? 'teal' : 'white', [0.003, 0.011, 0.003],
        [s * 0.155, 1.435 + 0.053 * Math.sin(a), 0.053 * Math.cos(a)], 0, [halfPi - a, 0, 0])
    }
  }
  cyl(yoke, 'titanium', 0.035, 0.229, [0, 1.435, 0], alongX)
  cable(yoke, 'rubber', [[0, 1.17, -0.048], [-0.084, 1.218, -0.104],
    [-0.146, 1.33, -0.072], [-0.12, 1.421, -0.041]], 0.01)

  // Local +Y follows the boresight, 30 degrees above the horizon.
  const dish = group(yoke, '600 mm parabolic reflector', [0, 1.435, 0], [Math.PI / 3, 0, 0])
  cyl(dish, 'graphite', 0.066, 0.127, [0, 0.062, 0], undefined, 24, 0.092)
  const vertex = group(dish, 'Reflector surface and feed', [0, 0.13, 0])
  const focalLength = 0.25
  const sag = r => r * r / (4 * focalLength)
  const profile = Array.from({ length: 25 }, (_, i) => {
    const r = 0.30 * i / 24
    return new T.Vector2(r, sag(r))
  })
  mesh(vertex, new T.LatheGeometry(profile, 96), 'steel', [0, -0.009, 0])
  mesh(vertex, new T.LatheGeometry(profile.slice().reverse(), 96), reflectorSkin())
  ring(vertex, 'silver', 0.297, 0.006, [0, sag(0.30) - 0.005, 0], alongZ, 96)
  cyl(vertex, 'silver', 0.039, 0.007, [0, 0.001, 0], undefined, 32)
  cyl(vertex, 'white', 0.029, 0.005, [0, 0.006, 0], undefined, 32)
  for (let i = 0; i < 8; i++) {
    const rib = group(vertex, 'Reflector rib', [0, 0, 0], [0, i * Math.PI / 4, 0])
    cable(rib, 'silver', [0.052, 0.12, 0.19, 0.245, 0.296].map(r => [r, sag(r) - 0.012, 0]), 0.006)
    if (i % 2 === 0) {
      tube(rib, 'graphite', [0.262, sag(0.262), 0], [0.024, focalLength + 0.038, 0], 0.005)
      cyl(rib, 'steel', 0.014, 0.017, [0.262, sag(0.262), 0], undefined, 12)
      cyl(rib, 'silver', 0.008, 0.026, [0.262, sag(0.262) + 0.009, 0], alongZ, 8)
    }
  }
  const horn = group(vertex, 'Prime focus feed horn', [0, focalLength, 0])
  const flare = [[0.019, 0.052], [0.046, 0], [0.051, 0], [0.025, 0.052]]
  mesh(horn, new T.LatheGeometry(flare.map(p => new T.Vector2(...p)), 48), 'gold')
  cyl(horn, 'black', 0.02, 0.004, [0, 0.053, 0])
  for (let i = 0; i < 4; i++) {
    cyl(horn, 'foil', 0.037, 0.005, [0, 0.05 + i * 0.01, 0], undefined, 32)
  }
  cyl(horn, 'steel', 0.028, 0.035, [0, 0.067, 0])
  cyl(horn, 'silver', 0.032, 0.009, [0, 0.087, 0])
  cyl(horn, 'teal', 0.018, 0.003, [0, 0.093, 0], undefined, 12)
  cable(vertex, 'gold', [[0, -0.03, -0.064], [0, 0, -0.153], [0, 0.032, -0.228],
    [0, 0.071, -0.262], [0, 0.185, -0.149], [0, 0.285, -0.024]], 0.004)
}

export function station(backup = false) {
  const root = group(null, backup ? 'T1-B Earth terminal' : 'T1-P relay terminal')
  const stripe = backup ? 'teal' : 'orange'
  skid(root, backup ? 1 : -1, stripe)
  enclosure(root, backup, stripe)
  pedestal(root, stripe)
  if (backup) earthLink(root)
  else relay(root)
  return root
}

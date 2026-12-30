import { CylinderGeometry } from 'three';
import { box, cable, cyl, group, label, mesh, ring, sphere, tube } from './kit.mjs';

const halfPi = Math.PI / 2;
const sides = [-1, 1];
const rotorRadius = 0.625;

// Shape each paint band on the same twisted, swept airfoil. The advancing edge
// changes sides between decks, so both rotors generate lift in the same direction.
function bladeBand(start, end, direction) {
  const geometry = new CylinderGeometry(1, 1, 1, 16, Math.ceil((end - start) * 80), end < rotorRadius);
  const points = geometry.attributes.position;
  for (let i = 0; i < points.count; i++) {
    const r = start + (points.getY(i) + 0.5) * (end - start);
    const v = points.getZ(i) * direction;
    const tip = Math.max(0, (r - 0.50) / 0.125);
    const root = Math.max(0, (0.20 - r) / 0.14);
    const chord = 0.044 - 0.029 * root ** 2 - 0.010 * r - 0.020 * tip ** 4;
    const z = chord * v + 0.017 * tip ** 2;
    const y = chord * (-points.getX(i) * (0.12 - 0.055 * v) - v * (0.42 - 0.5 * r));
    points.setXYZ(i, Math.sqrt(r * r - z * z), y, z * direction);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function rotor(parent, height, direction) {
  const upper = direction > 0;
  const hub = group(parent, upper ? 'Upper rotor' : 'Lower rotor', [0, height, 0]);
  hub.userData.dynamic = true;
  cyl(hub, 'graphite', 0.021, 0.034, [0, 0, 0]);
  cyl(hub, 'silver', 0.026, 0.005, [0, 0.012, 0], [0, 0, 0], 8);
  cyl(hub, 'gold', 0.023, 0.006, [0, -0.015, 0]);
  const bands = [
    [0.06, 0.51, 'graphite'], [0.51, 0.53, 'white'], [0.53, 0.54, 'black'],
    [0.54, 0.602, upper ? 'orange' : 'white'], [0.602, rotorRadius, upper ? 'white' : 'orange'],
  ].map(([a, b, finish]) => [bladeBand(a, b, direction), finish]);
  for (const side of sides) {
    const arm = group(hub, 'Pitch grip', [0, 0, 0], [0, side > 0 ? 0 : Math.PI, 0]);
    tube(arm, 'steel', [0.016, 0, 0], [0.064, 0, 0], 0.009);
    box(arm, 'silver', [0.047, 0.013, 0.029], [0.06, 0, 0], 0.003);
    for (const x of [0.047, 0.074]) cyl(arm, 'black', 0.0038, 0.016, [x, 0, 0], [0, 0, 0], 6);
    tube(arm, 'titanium', [0.015, -0.016, 0.014], [0.057, 0, 0.013], 0.0025);
    for (const [geometry, finish] of bands) mesh(arm, geometry, finish);
  }
  return hub;
}

function spindle(parent) {
  const mast = group(parent, 'Coaxial drive');
  cyl(mast, 'steel', 0.053, 0.018, [0, 0.267, 0], [0, 0, 0], 12, 0.041);
  cyl(mast, 'graphite', 0.038, 0.031, [0, 0.288, 0]);
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    box(mast, 'gold', [0.009, 0.019, 0.005], [0.038 * Math.sin(a), 0.289, 0.038 * Math.cos(a)], 0, [0, a, 0]);
  }
  cyl(mast, 'silver', 0.04, 0.006, [0, 0.302, 0]);
  cyl(mast, 'titanium', 0.011, 0.196, [0, 0.402, 0]);
  for (const y of [0.321, 0.416]) {
    cyl(mast, 'graphite', 0.016, 0.025, [0, y - 0.005, 0]);
    cyl(mast, 'silver', 0.026, 0.006, [0, y, 0]);
    ring(mast, 'orange', 0.017, 0.002, [0, y - 0.007, 0], [halfPi, 0, 0]);
  }
}

function solarLid(parent) {
  const lid = group(parent, 'Solar charger and whip', [0, 0.506, 0]);
  box(lid, 'silver', [0.263, 0.009, 0.175], [0, 0, 0], 0.003);
  box(lid, 'blue', [0.256, 0.002, 0.168], [0, 0.005, 0]);
  for (const s of sides) {
    for (const z of sides) {
      tube(lid, 'graphite', [0, -0.029, 0], [s * 0.11, -0.005, z * 0.07], 0.003);
      box(lid, 'solar', [0.123, 0.002, 0.078], [s * 0.063, 0.0065, z * 0.041]);
    }
    box(lid, 'orange', [0.016, 0.011, 0.008], [s * 0.103, 0.001, 0.086]);
  }
  cyl(lid, 'graphite', 0.008, 0.009, [0, 0.011, 0]);
  cyl(lid, 'titanium', 0.0013, 0.05, [0, 0.036, 0], [0, 0, 0], 8, 0.0007);
}

function optics(parent) {
  const sensor = group(parent, 'Oblique survey camera and rangefinder', [0, 0.175, 0.083], [0.18, 0, 0]);
  box(sensor, 'white', [0.139, 0.066, 0.027], [0, 0, 0], 0.009);
  box(sensor, 'black', [0.127, 0.055, 0.011], [0, 0, 0.011], 0.005);
  for (const s of sides) {
    const x = 0.028 * s;
    const r = s === -1 ? 0.024 : 0.016;
    cyl(sensor, 'titanium', r, 0.014, [x, 0, 0.021], [halfPi, 0, 0]);
    ring(sensor, 'graphite', r * 0.85, 0.003, [x, 0, 0.029]);
    sphere(sensor, 'glass', [r * 0.78, r * 0.78, r * 0.29], [x, 0, 0.026]);
    ring(sensor, 'teal', r * 0.67, 0.0009, [x, 0, 0.0305]);
  }
  box(sensor, 'indicator', [0.004, 0.011, 0.003], [0.053, 0.002, 0.017]);
  const nadir = group(parent, 'Optical flow camera', [0, 0.121, 0.009]);
  cyl(nadir, 'steel', 0.025, 0.015, [0, -0.005, 0]);
  cyl(nadir, 'black', 0.018, 0.011, [0, -0.016, 0]);
  sphere(nadir, 'glass', [0.014, 0.007, 0.014], [0, -0.02, 0]);
}

function chassis(parent) {
  const pod = group(parent, 'Insulated flight computer');
  box(pod, 'foil', [0.168, 0.13, 0.15], [0, 0.19, 0], 0.012);
  box(pod, 'titanium', [0.17, 0.009, 0.155], [0, 0.125, 0], 0.004);
  box(pod, 'white', [0.192, 0.018, 0.172], [0, 0.251, 0], 0.007);
  box(pod, 'white', [0.135, 0.028, 0.009], [0, 0.231, 0.076], 0.003);
  label(pod, 'ARC   01', 0.092, 0.019, [0, 0.23, 0.081]);
  for (const s of sides) {
    box(pod, 'orange', [0.011, 0.029, 0.01], [s * 0.060, 0.231, 0.076]);
    for (const z of sides) {
      box(pod, 'white', [0.018, 0.124, 0.014], [s * 0.078, 0.188, z * 0.069], 0.003);
      tube(pod, 'silver', [s * 0.077, 0.259, z * 0.061], [s * 0.031, 0.289, z * 0.021], 0.003);
    }
    box(pod, 'white', [0.008, 0.086, 0.059], [s * 0.085, 0.197, -0.006], 0.003);
    label(pod, '01', 0.035, 0.027, [s * 0.09, 0.214, -0.006], [0, s * halfPi, 0]);
    for (let i = 0; i < 4; i++) {
      box(pod, 'steel', [0.011, 0.003, 0.038], [s * 0.086, 0.167 + i * 0.007, -0.006]);
    }
    cable(pod, 'orange', [[s * 0.083, 0.146, 0.022], [s * 0.091, 0.172, 0.041],
      [s * 0.094, 0.232, 0.043], [s * 0.079, 0.263, 0.031], [s * 0.036, 0.27, 0.024]], 0.002);
  }
  box(pod, 'fabric', [0.11, 0.097, 0.006], [0, 0.19, -0.075], 0.003);
  for (const s of sides) cyl(pod, 'gold', 0.007, 0.009, [s * 0.025, 0.157, -0.08], [halfPi, 0, 0]);
}

function landingGear(parent) {
  for (const x of sides) for (const z of sides) {
    const strut = group(parent, 'Folding carbon leg');
    const hip = [x * 0.088, 0.223, z * 0.075];
    const knee = [x * 0.148, 0.149, z * 0.134];
    const ankle = [x * 0.213, 0.013, z * 0.199];
    cyl(strut, 'steel', 0.012, 0.027, hip, [0, 0, halfPi], 12);
    cyl(strut, 'orange', 0.007, 0.030, hip, [0, 0, halfPi], 10);
    tube(strut, 'graphite', hip, knee, 0.006);
    tube(strut, 'silver', [x * 0.074, 0.132, z * 0.067], knee, 0.003);
    tube(strut, 'graphite', knee, ankle, 0.0047);
    tube(strut, 'orange', knee, [x * 0.155, 0.134, z * 0.141], 0.0065);
    tube(strut, 'silver', [x * 0.198, 0.044, z * 0.184], ankle, 0.0056);
    cyl(strut, 'rubber', 0.019, 0.005, [ankle[0], 0.0025, ankle[2]], [0, 0, 0], 12);
    cyl(strut, 'titanium', 0.018, 0.009, [ankle[0], 0.009, ankle[2]], [0, 0, 0], 12, 0.007);
  }
}

export function flyer() {
  const scout = group(null, 'Aerial scout');
  chassis(scout);
  landingGear(scout);
  optics(scout);
  spindle(scout);
  solarLid(scout);
  const upper = rotor(scout, 0.446, 1);
  const lower = rotor(scout, 0.351, -1);
  lower.rotation.y = halfPi;
  scout.userData.update = (t) => {
    // Display speed avoids temporal aliasing of the two-blade rotors.
    upper.rotation.y = 8 * t;
    lower.rotation.y = halfPi - 8 * t;
  };
  return scout;
}

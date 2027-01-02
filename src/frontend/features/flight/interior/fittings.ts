import {
  BoxGeometry, BufferGeometry, CanvasTexture, Color, CylinderGeometry, Euler, Float32BufferAttribute,
  Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry,
  SphereGeometry, SRGBColorSpace, Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { arsia } from '../vehicles';
import { commandLevels, isCommandDeck } from './commandLayout';
import { sheet } from './deck';
import { outerHatch } from './pressure';
import type { Obstacle } from './crew';

const black = 0x10161e, rubber = 0x222a35, graphite = 0x414d59, steel = 0x687986, silver = 0xb3c1c8;
const ivory = 0xe0ded4, rust = 0x9f3527, orange = 0xe98142, teal = 0x31767d;
const amber = 0xffad53, white = 0xfff2d8, cyan = 0x92edff;
const sides = [-1, 1];
const halfPi = Math.PI / 2;

// All eight instrument faces share one atlas. A deck can also be built headlessly for navigation.
function instruments(deck: number, rooms: string[]) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  rooms.forEach((room, i) => {
    ctx.save();
    ctx.translate(i % 2 * 512, Math.floor(i / 2) * 256);
    ctx.fillStyle = '#091827';
    ctx.fillRect(0, 0, 512, 256);
    // Reserve the bottom strip for the numbered suit stations in this sector.
    ctx.fillStyle = '#ffe3b6';
    ctx.font = 'bold 19px monospace';
    for (let n = 0; n < 8; n++) ctx.fillText(`${'ABCDEFGH'[i]}-${n + 1}`, n * 64 + 15, 246);
    ctx.scale(1, 224 / 256);
    ctx.fillStyle = '#215064';
    for (let x = 18; x < 500; x += 18) ctx.fillRect(x, 54, 1, 180);
    for (let y = 54; y < 240; y += 18) ctx.fillRect(18, y, 477, 1);
    ctx.fillStyle = '#8ee8f5';
    ctx.font = 'bold 22px monospace';
    ctx.fillText(room.toUpperCase(), 18, 35, 324);
    ctx.font = 'bold 16px monospace';
    ctx.fillStyle = '#ffad53';
    ctx.fillText(`${arsia.name.toUpperCase()} / ${String(deck).padStart(2, '0')}.${'ABCDEFGH'[i]}`, 350, 33, 144);
    const medical = deck === 17;
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#73cdda';
    if (medical || deck >= 24) {
      for (let line = 0; line < 3; line++) {
        ctx.beginPath();
        for (let x = 0; x < 300; x++) {
          const t = x / 14 + i + line;
          const pulse = medical ? [0, -6, 5, -25, 15, 0, -4][Math.floor(x % 89 / 5)] ?? 0 : 13 * Math.sin(t / 2);
          ctx.lineTo(20 + x, 88 + line * 55 + pulse + 2 * Math.sin(t * 4));
        }
        ctx.stroke();
      }
    } else {
      for (let r = 1; r <= 4; r++) {
        ctx.beginPath();
        ctx.ellipse(165, 144, r * 33, r * 20, .1, 0, Math.PI * 2);
        ctx.stroke();
        const a = r * 4 + i;
        ctx.fillRect(161 + Math.cos(a) * r * 33, 140 + Math.sin(a) * r * 20, 8, 8);
      }
      ctx.beginPath();
      ctx.moveTo(34, 219);
      ctx.bezierCurveTo(129, 154, 99, 56 + i * 15, 306, 78);
      ctx.strokeStyle = '#ffad53';
      ctx.stroke();
    }
    ctx.fillStyle = '#102534';
    ctx.fillRect(335, 50, 164, 190);
    ['LINK', 'POWER', 'TEMP', 'LOAD'].forEach((key, n) => {
      ctx.fillStyle = '#c4f2ff';
      ctx.fillText(key, 348, 80 + 42 * n);
      ctx.fillStyle = n === 3 ? '#ffad53' : '#5cc4d5';
      for (let j = 0; j < 6 + (deck + i + 3 * n) % 12; j++) ctx.fillRect(348 + 8 * j, 87 + 42 * n, 6, 6);
    });
    ctx.restore();
  });
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

// Darken the floor just under each fixture. A single soft-edged plane is instanced for
// the whole deck, so the mobile inspection light needs no shadow map.
function contactShadows(obstacles: Obstacle[]) {
  const plane = new PlaneGeometry(1, 1, 4, 4);
  const colors: number[] = [];
  for (let y = -2; y <= 2; y++) {
    for (let x = -2; x <= 2; x++) {
      const alpha = Math.max(0, 1 - .25 * (x * x + y * y));
      colors.push(0, 0, 0, alpha * .66);
    }
  }
  plane.setAttribute('color', new Float32BufferAttribute(colors, 4));
  const shadows = new InstancedMesh(plane, new MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false,
  }), obstacles.length);
  const matrix = new Matrix4();
  obstacles.forEach(({ x, y, hx, hy, angle }, i) => {
    matrix.makeRotationZ(angle).scale(new Vector3(2 * hx + .94, 2 * hy + .82, 1)).setPosition(x, y, .004);
    shadows.setMatrixAt(i, matrix);
  });
  return shadows;
}

// Parts use metre dimensions, Z up, -Y toward the observer. Keep the draw count independent
// of the number of lockers, straps, controls etc. Only the UVs vary per instrument panel.
function batches(deck: number) {
  const root = new Group();
  const obstacles: Obstacle[] = [];
  const frame = new Matrix4();
  const panels: BufferGeometry[] = [];
  const metal = new MeshStandardMaterial({ map: sheet(), metalness: .17, roughness: .58 });
  const light = new MeshBasicMaterial({ toneMapped: false });
  const finish: (() => void)[] = [];
  let sector = 0, suitNumber = 0, berths = 0;
  function shape(geometry: BufferGeometry, material: MeshBasicMaterial | MeshStandardMaterial = metal) {
    const instances: Matrix4[] = [];
    const colors: number[] = [];
    finish.push(() => {
      if (!instances.length) return;
      const mesh = new InstancedMesh(geometry, material, instances.length);
      const color = new Color();
      instances.forEach((matrix, i) => {
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, color.setHex(colors[i]));
      });
      root.add(mesh);
    });
    return (color: number, x: number, y: number, z: number, w: number, d: number, h: number, rx = 0, ry = 0, rz = 0) => {
      const part = new Matrix4().makeRotationFromEuler(new Euler(rx, ry, rz, 'ZYX'));
      instances.push(part.scale(new Vector3(w, d, h)).setPosition(x, y, z).premultiply(frame));
      colors.push(color);
    };
  }

  const kit = {
    box: shape(new BoxGeometry()),
    pad: shape(new RoundedBoxGeometry(1, 1, 1, 1, .17)),
    drum: shape(new CylinderGeometry(.5, .5, 1, 16).rotateX(halfPi)),
    ball: shape(new SphereGeometry(.5, 16, 10)),
    lamp: shape(new BoxGeometry(), light),
    glow: shape(new SphereGeometry(.5, 12, 8), light),
    screen(x: number, y: number, z: number, w: number, h: number, tilt = halfPi) {
      panel(x, y, z, w, h, tilt, 0, 32, 512, 224);
    },
    suitTag(x: number, y: number, z: number) {
      panel(x, y, z, .307, .135, halfPi, 64 * suitNumber++, 0, 64, 32);
    },
  };
  function panel(
    x: number, y: number, z: number, w: number, h: number, tilt: number,
    u: number, v: number, width: number, height: number,
  ) {
    const plane = new PlaneGeometry(w, h).rotateX(tilt).translate(x, y, z).applyMatrix4(frame);
    const uv = plane.getAttribute('uv');
    const left = sector % 2 * 512 + u, bottom = (3 - Math.floor(sector / 2)) * 256 + v;
    for (let j = 0; j < uv.count; j++) {
      uv.setXY(j, (left + width * uv.getX(j)) / 1024, (bottom + height * uv.getY(j)) / 1024);
    }
    panels.push(plane);
  }
  function place(item: Fixture, i: number, x: number, y: number, yaw: number) {
    if (item === bunks) berths += bunkHeights.length;
    if (sector !== i) suitNumber = 0;
    sector = i;
    const axis = i * Math.PI / 4;
    const angle = axis + yaw;
    const center = new Vector3(x, y, 0).applyMatrix4(new Matrix4().makeRotationZ(axis));
    obstacles.push({ x: center.x, y: center.y, hx: item.width / 2, hy: item.depth / 2, angle });
    frame.makeRotationZ(angle).setPosition(center);
    item.draw(kit);
  }

  function build(rooms: string[]) {
    finish.forEach(addMesh => addMesh());
    root.add(contactShadows(obstacles));
    if (panels.length) {
      const map = instruments(deck, rooms);
      root.add(new Mesh(mergeGeometries(panels), new MeshBasicMaterial({
        map, color: map ? 0xffffff : 0x4592af, toneMapped: false,
      })));
    }
    root.name = `${arsia.name} deck ${deck} fittings`;
    return { root, rooms, obstacles, berths };
  }
  return { kit, place, build };
}

type Kit = ReturnType<typeof batches>['kit'];
type Fixture = { width: number; depth: number; draw: (kit: Kit) => void };
function fixture(width: number, depth: number, draw: Fixture['draw']): Fixture {
  return { width, depth, draw };
}

const lockers = fixture(2.24, .82, ({ box, lamp }) => {
  box(rubber, 0, .03, 1.31, 2.24, .75, 2.62);
  box(orange, 0, -.35, 2.51, 2.2, .032, .046);
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 3; col++) {
      const x = (col - 1) * .716, z = .45 + row * .58;
      box((row + col) % 4 === 2 ? graphite : steel, x, -.349, z, .692, .038, .552);
      box(black, x, -.372, z + .024, .234, .013, .082);
      box(silver, x, -.389, z + .05, .205, .034, .029);
      box(ivory, x - .232, -.372, z - .181, .106, .01, .033);
      lamp(row === col ? amber : cyan, x + .252, -.372, z + .202, .04, .014, .015);
    }
  }
});

const bench = fixture(2.08, .62, ({ box, pad }) => {
  for (const s of sides) {
    box(steel, s * .83, 0, .205, .1, .5, .41);
    box(rubber, s * .83, 0, .032, .24, .6, .064);
    pad(graphite, s * .5, 0, .464, .978, .61, .124);
  }
  box(black, 0, 0, .37, 2.08, .575, .08);
  box(orange, 0, -.291, .371, 1.99, .012, .029);
  box(steel, 0, 0, .13, 1.67, .49, .035);
});

const suits = fixture(2.28, .95, ({ box, lamp, pad, ball, drum, suitTag }) => {
  box(graphite, 0, .403, 1.3, 2.28, .124, 2.6);
  box(steel, 0, 0, .085, 2.28, .93, .17);
  box(rubber, 0, 0, 2.505, 2.28, .93, .19);
  for (const x of [-1.08, 0, 1.08]) {
    box(steel, x, 0, 1.29, .115, .89, 2.46);
    box(rust, x, -.45, 1.26, .046, .022, 2.15);
  }
  for (const x of [-.54, .54]) {
    lamp(0xb1ccdb, x, .331, 1.29, .96, .024, 2.26);
    lamp(white, x, -.41, 2.404, .876, .063, .047);
    suitTag(x, -.468, 2.51);
    for (const side of sides) lamp(amber, x + side * .293, -.464, 2.51, .187, .015, .023);
    box(rubber, x, -.101, .175, .672, .624, .023);
    for (const side of sides) lamp(white, x + side * .472, .261, 1.318, .033, .043, 2.125);
    pad(steel, x, .236, 1.47, .51, .24, .78);
    // Pressure shell, visor, hard collar and life support controls.
    ball(graphite, x, -.012, 2.052, .422, .425, .449);
    ball(0x0c1724, x, -.124, 2.06, .384, .292, .304);
    lamp(0x85b6cb, x - .036, -.244, 2.133, .12, .014, .015);
    drum(black, x, 0, 1.892, .358, .355, .059);
    drum(silver, x, 0, 1.841, .345, .343, .074);
    pad(black, x, 0, 1.494, .537, .376, .65);
    pad(graphite, x, -.145, 1.59, .461, .15, .306);
    box(orange, x, -.229, 1.674, .34, .019, .048);
    box(black, x, -.232, 1.536, .183, .057, .118);
    lamp(cyan, x, -.263, 1.556, .119, .012, .019);
    pad(steel, x, 0, 1.215, .543, .418, .133);
    box(black, x, -.183, 1.249, .297, .131, .127);
    box(silver, x, -.249, 1.249, .083, .023, .072);
    pad(rubber, x, 0, 1.09, .521, .364, .219);
    for (const s of sides) {
      const leg = x + s * .142, arm = x + s * .371;
      box(rubber, leg, -.175, 1.566, .061, .113, .405);
      box(silver, leg, -.211, 1.493, .077, .056, .051);
      pad(black, leg, 0, .918, .232, .354, .387);
      ball(graphite, leg, -.068, .707, .225, .343, .224);
      pad(black, leg, 0, .517, .224, .311, .323);
      drum(steel, leg, 0, .408, .238, .318, .059);
      pad(rubber, leg, -.043, .283, .255, .443, .199);
      pad(black, arm, 0, 1.464, .18, .287, .378, 0, -.14 * s);
      ball(steel, arm - .03 * s, 0, 1.683, .238, .325, .268);
      drum(orange, arm, 0, 1.572, .244, .334, .067);
      drum(steel, arm, -.092, 1.075, .185, .273, .044, -.25);
      pad(rubber, arm, -.045, 1.196, .174, .247, .312, -.25, .095 * s);
      pad(black, arm - .018 * s, -.11, .982, .168, .219, .218);
    }
  }
});

const display = fixture(2.22, .56, ({ box, screen, lamp }) => {
  box(graphite, 0, .1, 1.238, 2.22, .36, 2.476);
  box(black, 0, -.104, 1.705, 2.118, .092, 1.119);
  screen(0, -.154, 1.705, 2.01, 1.012);
  box(steel, 0, -.156, 1.043, 2.166, .235, .064);
  lamp(cyan, 0, -.233, 1.009, 1.618, .048, .014);
  for (const s of sides) {
    box(steel, s * .533, -.097, .543, .992, .044, .811);
    for (let n = 0; n < 7; n++) box(rubber, s * .533, -.119, .221 + n * .046, .742, .015, .018);
  }
});

// Standing worktop for the deep corner bays. The low angled screen can be
// read from the aisle or from the plan and shares the room's instrument atlas.
const worktop = fixture(1.88, .92, ({ box, screen, lamp }) => {
  box(rubber, 0, 0, .055, 1.62, .75, .11);
  box(graphite, 0, .04, .536, 1.53, .62, .86);
  for (const s of sides) {
    const x = s * .375;
    for (const z of [.302, .662]) {
      box(steel, x, -.289, z, .715, .05, .334);
      box(black, x, -.325, z + .073, .31, .025, .072);
      box(silver, x, -.339, z + .094, .29, .027, .027);
    }
  }
  const tilt = .22;
  box(rubber, 0, .25, .996, 1.42, .15, .123);
  box(steel, 0, 0, 1.02, 1.88, .89, .105, tilt);
  box(black, 0, -.013, 1.079, 1.43, .8, .019, tilt);
  screen(0, -.016, 1.091, 1.34, .69, tilt);
  for (const s of sides) {
    box(rubber, s * .814, -.013, 1.079, .133, .8, .019, tilt);
    for (let j = -2; j <= 2; j++) {
      lamp(j === 2 ? amber : cyan, s * .814, .143 * j - .016, 1.091 + .143 * j * Math.tan(tilt), .055, .093, .01, tilt);
    }
  }
});

// A seated operator looks out toward the bulkhead. Side displays cant in around the seat.
const consoleSeat = fixture(2.18, 1.91, ({ box, drum, pad, lamp, screen }) => {
  for (const s of sides) {
    box(graphite, s * .866, .475, .438, .325, .756, .876);
    box(steel, s * .866, .091, .45, .279, .043, .642);
    box(orange, s * .866, .064, .697, .212, .018, .04);
    const turn = s * .4;
    box(black, s * .821, .61, 1.328, .451, .082, .51, 0, 0, -turn);
    for (let n = 0; n < 6; n++) {
      const lampY = .572;
      lamp(n === 1 ? amber : cyan, s * .79, lampY, 1.476 - n * .064, .281 - (n % 3) * .066, .016, .024, 0, 0, -turn);
    }
    box(steel, s * .82, .641, 1.023, .324, .112, .182, 0, 0, -turn);
  }
  box(rubber, 0, .79, .729, 2.044, .274, 1.458);
  box(steel, 0, .434, .859, 2.17, .958, .107);
  box(black, 0, .182, .925, 1.69, .354, .048, .11);
  screen(0, .176, .955, .562, .263, .11);
  for (const s of sides) {
    for (let n = 0; n < 7; n++) {
      const x = s * (.356 + .069 * n);
      box(steel, x, .125, .956, .052, .121, .022, .11);
      lamp(n < 3 ? cyan : amber, x, .237, .972, .046, .034, .014, .11);
    }
  }
  box(black, 0, .673, 1.336, 1.196, .134, .689);
  screen(0, .602, 1.336, 1.11, .587);
  drum(black, 0, -.516, .068, .616, .616, .136);
  drum(steel, 0, -.516, .267, .211, .211, .295);
  pad(rubber, 0, -.513, .473, .608, .628, .161);
  pad(graphite, 0, -.774, .817, .612, .201, .836, .103);
  pad(rubber, 0, -.838, 1.305, .457, .192, .253, .103);
  pad(rubber, 0, -.884, .87, .494, .077, .558, .103);
  for (let j = 0; j < 4; j++) box(steel, 0, -.928, .981 - .046 * j, .281, .028, .016);
  for (const s of sides) {
    box(orange, s * .17, -.674, .867, .054, .029, .582, .103);
    box(steel, s * .322, -.579, .609, .053, .104, .264);
    pad(rubber, s * .322, -.509, .738, .115, .412, .075);
  }
});

const plot = fixture(1.7, 1.7, ({ box, drum, glow, ball, screen }) => {
  drum(rubber, 0, 0, .095, 1.147, 1.147, .19);
  drum(steel, 0, 0, .423, .842, .842, .681);
  drum(orange, 0, 0, .731, 1.179, 1.179, .087);
  drum(graphite, 0, 0, .871, 1.692, 1.692, .211);
  drum(black, 0, 0, .982, 1.536, 1.536, .02);
  screen(0, 0, .995, 1.297, .661, 0);
  // Suspended projection of Mars with two inclined orbital tracks.
  ball(orange, 0, 0, 1.331, .36, .36, .36);
  for (let n = 0; n < 32; n++) {
    const a = n * Math.PI / 16;
    for (const s of sides) {
      const radius = .552 + s * .102;
      const size = n === 8 + 5 * s ? .067 : .017;
      glow(cyan, radius * Math.cos(a), .5 * Math.sin(a), 1.331 + s * .212 * Math.sin(a), size, size, size);
    }
  }
  for (const s of sides) box(silver, 0, s * .682, .995, .418, .08, .024);
});

const servers = fixture(2.17, .87, ({ box, lamp }) => {
  box(black, 0, .041, 1.37, 2.17, .782, 2.74);
  for (const s of sides) {
    box(silver, s * .998, -.382, 1.377, .085, .091, 2.641);
    for (let n = 0; n < 9; n++) {
      const z = .268 + n * .269;
      box(graphite, s * .478, -.362, z, .872, .072, .232);
      box(rubber, s * .543, -.398, z, .592, .024, .119);
      lamp((n + s) % 5 ? cyan : amber, s * .154, -.402, z, .064, .022, .043);
      for (let j = 0; j < 6; j++) box(steel, s * (.332 + .08 * j), -.413, z, .028, .016, .097);
    }
  }
});

const bunkHeights = [.15, 1.13, 2.11];
const bunks = fixture(2.28, 1.08, ({ box, pad, lamp, drum }) => {
  box(graphite, 0, .47, 1.51, 2.28, .14, 3.02);
  for (const s of sides) box(steel, s * 1.08, 0, 1.51, .12, 1.061, 3.02);
  for (const z of bunkHeights) {
    box(rubber, 0, 0, z, 2.148, 1.04, .137);
    pad(ivory, 0, -.046, z + .136, 2.034, .869, .143);
    pad(0x719498, .238, -.041, z + .22, 1.464, .881, .122);
    pad(ivory, -.777, -.045, z + .263, .41, .71, .161, 0, .1);
    box(graphite, .718, -.5, z + .135, .539, .048, .319);
    lamp(white, -.534, .373, z + .82, .828, .059, .039);
    for (const x of [-.255, .42]) box(rubber, x, -.041, z + .285, .072, .89, .021);
  }
  box(steel, 0, 0, 3.024, 2.28, 1.071, .132);
  for (const x of [.627, 1.069]) drum(orange, x, -.501, 1.435, .062, .062, 2.807);
  for (let n = 0; n < 8; n++) {
    drum(silver, .852, -.5, .236 + n * .287, .055, .055, .454, 0, halfPi);
  }
});

const cot = fixture(2.28, 1.07, ({ box, pad, drum, screen }) => {
  box(graphite, 0, 0, .087, 1.66, .789, .174);
  box(steel, 0, 0, .357, 1.074, .576, .436);
  pad(ivory, 0, 0, .571, 2.238, 1.004, .163);
  pad(teal, .29, -.035, .723, 1.569, .877, .153);
  pad(teal, -.767, -.035, .84, .628, .877, .153, 0, .414);
  pad(ivory, -.843, -.035, .998, .35, .73, .126, 0, .414);
  for (const s of sides) {
    box(silver, .09, s * .494, .884, 1.142, .058, .074);
    for (const x of [-.447, .627]) box(steel, x, s * .494, .762, .066, .056, .232);
  }
  drum(steel, -.797, .471, 1.17, .039, .039, 1.173);
  box(ivory, -.797, .411, 1.485, .647, .139, .411);
  screen(-.797, .339, 1.485, .582, .334);
  box(ivory, 0, -.306, .353, .486, .066, .327);
  box(rust, 0, -.346, .353, .215, .018, .075);
  box(rust, 0, -.347, .353, .075, .018, .217);
});

const mess = fixture(2.19, 1.56, ({ box, drum, pad }) => {
  box(steel, 0, 0, .345, .227, .911, .69);
  pad(ivory, 0, 0, .747, .977, 1.538, .114);
  for (const s of sides) {
    box(graphite, s * .816, 0, .191, .345, 1.315, .382);
    pad(rubber, s * .813, 0, .408, .481, 1.457, .139);
    pad(rust, s * 1.021, 0, .679, .136, 1.457, .638);
    for (const seat of sides) {
      pad(steel, s * .267, seat * .373, .817, .301, .474, .029);
      drum(ivory, s * .275, seat * .368, .852, .239, .239, .041);
      drum(rubber, s * .303, seat * .667, .89, .079, .079, .176);
      drum(silver, s * .303, seat * .667, .973, .083, .083, .023);
    }
  }
});

const galley = fixture(2.22, .94, ({ box, lamp, drum }) => {
  box(graphite, 0, .031, .45, 2.127, .863, .9);
  box(silver, 0, 0, .926, 2.22, .94, .068);
  box(steel, 0, .403, 1.673, 2.21, .101, 1.597);
  for (const s of sides) {
    for (let n = 0; n < 3; n++) {
      box(steel, s * .528, -.413, .22 + n * .256, 1.013, .047, .233);
      box(black, s * .528, -.445, .272 + n * .256, .276, .036, .039);
    }
    box(ivory, s * .552, .191, 2.138, 1.088, .529, .662);
    box(black, s * .552, -.084, 2.146, .956, .048, .516);
    box(graphite, s * .552, -.103, 2.12, .806, .038, .262);
    lamp(amber, s * .552, -.122, 2.301, .557, .022, .02);
    lamp(white, s * .552, .041, 1.793, .901, .104, .041);
  }
  box(graphite, -.503, -.047, .966, .838, .523, .015);
  drum(silver, -.512, .251, 1.111, .062, .062, .313);
  drum(silver, -.512, .129, 1.244, .056, .057, .299, halfPi);
  box(black, .541, -.047, .967, .793, .542, .017);
  for (const s of sides) {
    drum(steel, .541 + s * .177, -.041, 1.079, .288, .288, .208);
    drum(rubber, .541 + s * .177, -.041, 1.19, .308, .308, .027);
  }
});

const tanks = fixture(2.17, 1.04, ({ box, drum, ball, lamp }) => {
  box(rubber, 0, 0, .152, 2.17, 1.04, .304);
  box(graphite, 0, .379, 1.46, 2.148, .274, 2.553);
  drum(silver, 0, .045, 2.624, .124, .124, 1.74, 0, halfPi);
  for (const s of sides) {
    const x = s * .479;
    drum(steel, x, .037, 1.225, .801, .801, 1.87);
    ball(steel, x, .037, 2.138, .793, .793, .511);
    drum(silver, x, .04, 2.457, .109, .109, .385);
    for (const z of [.463, 1.953]) drum(orange, x, .037, z, .845, .845, .142);
    drum(graphite, x + s * .481, -.317, 1.387, .142, .142, 2.352);
    box(rubber, x, -.376, 1.243, .207, .172, 1.051);
    lamp(cyan, x, -.47, 1.224, .04, .022, .852);
    for (let n = 0; n < 8; n++) box(ivory, x + .052, -.47, .824 + n * .113, .046, .024, .016);
  }
});

const pallet = fixture(2.21, 1.17, ({ box, pad }) => {
  box(black, 0, 0, .063, 2.21, 1.17, .126);
  for (const s of sides) {
    for (let row = 0; row < (s > 0 ? 2 : 1); row++) {
      const x = s * .534, z = row * .607 + .425;
      pad(row ? rust : steel, x, 0, z, 1.001, 1.025, .598);
      box(rubber, x, 0, z + .167, 1.031, 1.047, .073);
      box(ivory, x, -.519, z - .029, .264, .044, .124);
      for (const edge of sides) box(orange, x + .343 * edge, 0, z, .076, 1.075, .608);
    }
  }
});

const tools = fixture(2.22, .89, ({ box, lamp, drum }) => {
  box(steel, 0, .38, 1.165, 2.22, .121, 2.33);
  box(black, 0, .306, 1.675, 2.077, .078, 1.074);
  for (const s of sides) {
    box(graphite, s * .737, 0, .46, .68, .799, .92);
    for (let n = 0; n < 4; n++) box(silver, s * .737, -.398, .197 + n * .177, .509, .079, .059);
  }
  box(silver, 0, 0, .961, 2.22, .89, .112);
  box(graphite, 0, .104, 2.298, 2.22, .634, .111);
  lamp(white, 0, -.134, 2.241, 1.947, .081, .023);
  for (let i = 0; i < 9; i++) {
    const x = -.862 + .143 * i;
    drum(silver, x, .201, 1.748, .037, .037, .657 - i * .021);
    drum(i % 2 ? rust : orange, x, .201, 1.548, .073, .073, .294 - i * .018);
  }
  box(steel, .688, -.087, 1.136, .372, .385, .237);
  for (const s of sides) box(rust, .688 + s * .161, -.122, 1.272, .094, .409, .134);
  drum(graphite, .527, -.087, 1.163, .078, .078, .813, 0, halfPi);
});

const fabricator = fixture(2.16, 1.14, ({ box, lamp, drum, screen }) => {
  box(rubber, 0, 0, .465, 2.16, 1.12, .93);
  box(graphite, 0, .475, 1.603, 2.14, .166, 1.477);
  box(steel, 0, 0, .959, 2.111, 1.078, .097);
  for (const s of sides) {
    box(steel, s * .941, 0, 1.691, .248, 1.086, 1.399);
    box(orange, s * .941, -.54, 1.69, .126, .037, 1.259);
    drum(silver, 0, s * .181, 2.023, .095, .095, 1.733, 0, halfPi);
  }
  box(graphite, 0, 0, 2.436, 2.146, 1.114, .141);
  lamp(white, 0, -.441, 2.347, 1.539, .102, .052);
  box(rubber, -.155, 0, 1.954, .576, .586, .464);
  drum(steel, -.155, 0, 1.547, .223, .223, .372);
  drum(orange, -.155, 0, 1.406, .263, .263, .082);
  lamp(cyan, -.155, 0, 1.239, .02, .02, .252);
  drum(steel, 0, 0, 1.075, .687, .687, .143);
  screen(.446, -.563, .534, .859, .418);
});

// Each side has two inner and three outer built-ins. The longer diagonal
// sectors have room for a second low island before the perimeter walk.
type Layout = [
  near: Fixture, facing: Fixture, far: Fixture, end: Fixture, utility: Fixture, island: Fixture, corner: Fixture,
];
const watch: Layout = [display, consoleSeat, consoleSeat, servers, display, bench, worktop];
const command: Layout = [display, consoleSeat, display, consoleSeat, lockers, plot, worktop];
const comms: Layout = [servers, consoleSeat, servers, display, lockers, consoleSeat, worktop];
const briefing: Layout = [display, bench, display, lockers, display, mess, bench];
const ready: Layout = [lockers, suits, suits, lockers, display, bench, bench];
const ward: Layout = [cot, lockers, cot, cot, display, bench, cot];
const triage: Layout = [display, cot, lockers, consoleSeat, lockers, cot, worktop];
const kitchen: Layout = [galley, lockers, galley, galley, lockers, pallet, pallet];
const dining: Layout = [galley, mess, lockers, galley, display, mess, mess];
const plant: Layout = [tanks, consoleSeat, tanks, tanks, display, pallet, worktop];
const repair: Layout = [tools, lockers, tools, display, lockers, pallet, pallet];
const machine: Layout = [display, fabricator, tools, fabricator, tools, pallet, worktop];
const storage: Layout = [lockers, pallet, lockers, lockers, display, pallet, pallet];
const service: Layout = [display, tools, tanks, tools, display, bench, worktop];

type Room = [name: string, port: Layout, starboard?: Layout];
type Deck = [Room, Room, Room, Room, Room, Room, Room, Room];
function quarters(team: string, common: number, duty: number): Deck {
  // Four racks on either wall and a ninth rack in alternate sectors.
  // Keep common and duty fixtures on the remaining islands, clear of the aisles.
  const racks = (island: Fixture): Layout => [bunks, bunks, bunks, bunks, lockers, island, bench];
  function room(i: number, label: string): Room {
    const name = i === common ? `${team} lounge` : i === duty ? 'Duty station' : label;
    const extra = i === common ? mess : i === duty ? consoleSeat : lockers;
    return [name, racks(i % 2 ? bench : bunks), racks(extra)];
  }
  const deck: Deck = [
    room(0, `${team} bunks`), room(1, `${team} leads`), room(2, 'Blue watch'), room(3, 'Relief bunks'),
    room(4, 'Gold watch'), room(5, 'Officers'), room(6, 'Red watch'), room(7, 'Reserve cabins'),
  ];
  return deck;
}

// Sector A starts on +X. The deck ranges follow backend/shipyard/Martian/arsia.py.
// Individual departments and fitting locations within each range are illustrative.
const decks: Record<number, Deck> = {
  1: [
    ['Bow sensors', watch, comms], ['Radar array', comms], ['Optical track', watch], ['Mast service', service],
    ['Sensor fusion', command], ['Infrared watch', watch], ['Telemetry', comms], ['Array repair', repair],
  ],
  2: [
    ['Signals analysis', comms], ['Spectrum watch', watch], ['Signal archive', comms], ['Laser relay', watch],
    ['Array control', watch, command], ['Data processing', comms], ['Relay service', service], ['Radio room', comms],
  ],
  3: [
    ['Navigation', command], ['Chart room', briefing, command], ['Inertial watch', watch], ['Star trackers', watch],
    ['Astrometry', comms], ['Trajectory', command], ['Ephemeris lab', comms, watch], ['Route briefing', briefing],
  ],
  4: [
    ['Flight control', command], ['Launch watch', watch], ['Recovery watch', watch], ['Boat telemetry', comms],
    ['Flight briefing', briefing], ['Traffic control', command, watch], ['Beacon control', comms], ['Pilot ready', ready],
  ],
  5: [
    ['Shuttle control', watch], ['Docking', command], ['Approach radar', comms], ['Crew briefing', briefing],
    ['Boat crew', ready], ['Rescue watch', watch], ['Rescue suits', ready, service], ['Launch supplies', storage],
  ],
  6: [
    ['Flight training', briefing], ['Simulator one', watch], ['Simulator two', watch], ['Flight review', command],
    ['Drone control', watch, comms], ['Drone workshop', repair], ['Flight suits', ready], ['Training aids', storage],
  ],
  7: [
    ['Flight readiness', ready, watch], ['Vacuum gear', ready], ['Suit repair', service], ['Pilot stores', storage],
    ['Flight planning', command], ['Deck crews', ready, briefing], ['Line service', repair], ['Operations', watch],
  ],
  8: quarters('Pilots', 6, 2),
  9: quarters('Flight crew', 3, 4),
  10: quarters('Navigation', 1, 7),
  11: quarters('Signals', 4, 3),
  12: [
    ['Main galley', kitchen], ['Preparation', kitchen, dining], ['Cold storage', storage], ['Dairy stores', kitchen, storage],
    ['Hot line', kitchen], ['Bakery', kitchen, dining], ['Pantry', storage, kitchen], ['Serving line', dining],
  ],
  13: [
    ['Crew mess', dining], ['Breakfast room', dining], ['Night watch mess', dining, kitchen], ['Coffee station', kitchen],
    ['Wardroom', dining, briefing], ['Watch lounge', briefing], ['Mess annex', dining], ['Tray return', kitchen, dining],
  ],
  17: [
    ['Triage', triage], ['Surgery', triage, ward], ['Intensive care', ward], ['Recovery', ward, triage],
    ['Diagnostics', triage, watch], ['Medical stores', storage], ['Pharmacy', storage, triage], ['Sickbay', ward],
  ],
  18: quarters('Command', 5, 1),
  19: quarters('Medical', 7, 6),
  20: quarters('Marines', 2, 5),
  21: quarters('Engineers', 1, 2),
  22: quarters('Technicians', 6, 4),
  23: quarters('Recon', 3, 1),
  24: [
    ['Atmosphere', plant], ['Oxygen plant', plant, service], ['Nitrogen', plant], ['Mix control', watch],
    ['Air filters', service, plant], ['Scrubbers', plant], ['Gas analysis', watch, plant], ['Spare filters', storage],
  ],
  25: [
    ['Water recovery', plant, watch], ['Potable water', plant], ['Sterilisation', service], ['Water reserve', plant],
    ['Condensate', plant], ['Sampling lab', watch], ['Pump repair', repair], ['Manifold', service, plant],
  ],
  26: [
    ['Thermal control', watch, plant], ['Heat exchange', plant], ['Coolant loop', plant, service], ['Loop inspection', service],
    ['Waste recovery', plant], ['Processing', service], ['Pump controls', watch], ['Plumbing stores', storage],
  ],
  27: [
    ['Fabrication', machine], ['Feedstock', storage], ['Print shop', machine], ['Metrology', service],
    ['Inspection', watch, repair], ['Tool room', repair], ['Cutting shop', machine, repair], ['Finished parts', storage],
  ],
  28: [
    ['Avionics repair', repair, watch], ['Wiring', repair], ['Electronics', service], ['Circuit printing', machine],
    ['Calibration', watch], ['Spare modules', storage], ['Actuator lab', machine, repair], ['Quality control', watch, service],
  ],
  29: [
    ['Maintenance', service], ['Hull repair', ready, repair], ['Welding bay', machine], ['Machine shop', machine, repair],
    ['Service control', watch], ['Power tools', repair], ['Spares', storage], ['Repair suits', ready],
  ],
  30: [
    ['Hangar logistics', watch, storage], ['Cargo staging', storage], ['Freight watch', watch], ['Load gear', repair],
    ['Boat supply', storage], ['Tether stores', storage, service], ['Cargo suits', ready], ['Dispatch', watch, briefing],
  ],
  31: [
    ['Boat maintenance', repair], ['Service carts', storage, repair], ['Launch gear', service], ['Ground crew', ready],
    ['Bay systems', watch], ['Service tanks', plant], ['Fittings', storage], ['Hull patching', repair, ready],
  ],
  32: [
    ['EVA suit lockers', ready], ['EVA stores', storage, ready], ['Airlock service', service, ready], ['Rescue suits', ready],
    ['Hangar stores', storage], ['Pressure checks', plant, service], ['EVA tools', repair, storage], ['EVA staging', ready, briefing],
  ],
};

// Both Walk and the longitudinal cut use these metre marks. Built-ins are
// measured along a sloping wall. The other fixtures use sector coordinates.
export const fixturePositions = {
  near: 8.65, far: 18.8, end: 22.48, utility: 25.8, wallInset: .32,
  facingBack: outerHatch - .565, facingInset: 1.36,
  islandX: 20.45, islandInset: 1.33, cornerX: 27, cornerY: 3.5,
} as const;

export function createFittings(number: number) {
  // The protected levels have their own stations, crossings and collision geometry.
  if (isCommandDeck(number)) {
    return { root: new Group(), rooms: [commandLevels[number].room], obstacles: [], berths: 0 };
  }
  const deck = decks[number];
  if (!deck) throw new RangeError(arsia.name + ' has decks 1 through 32');
  const { place, build } = batches(number);
  const positions = fixturePositions;
  const half = Math.PI / 8, c = Math.cos(half), s = Math.sin(half);
  deck.forEach(([, port, starboard = port], i) => {
    for (const side of sides) {
      const [near, facing, far, end, utility, island, corner] = side === 1 ? port : starboard;
      const yaw = side === 1 ? 0 : Math.PI;
      // Measure along the sloping partition and then inward along its normal.
      function againstWall(item: Fixture, along: number) {
        const inset = positions.wallInset + item.depth / 2;
        place(item, i, along * c + inset * s, side * (along * s - inset * c), yaw + side * half);
      }
      // Leave clearance at the return from the straight inner wall.
      againstWall(near, positions.near);
      // Duty stations and suit lockers face the cross-deck aisle.
      place(facing, i, positions.facingBack - facing.depth / 2, side * (positions.facingInset + facing.width / 2), -halfPi);
      againstWall(far, positions.far);
      againstWall(end, positions.end);
      againstWall(utility, positions.utility);
      place(island, i, positions.islandX, side * (positions.islandInset + island.depth / 2), yaw);
      if (i % 2) place(corner, i, positions.cornerX, side * positions.cornerY, yaw);
    }
  });
  return build(deck.map(([name]) => name));
}

import {
  BoxGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, Euler, InstancedMesh, Matrix4, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace, Vector3, type BufferGeometry, type Group,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { arsia } from '../vehicles';
import { cheek, endPlate, front, landing, lobby, rear } from './cic';
import { commandOffset } from './commandLayout';
import type { Obstacle } from './crew';
import { roomSpawn } from './squareRooms';

const carbon = 0x10161c, leather = 0x232b33, slate = 0x34424e, edge = 0x687884, alloy = 0x98acb9;
const oxide = 0xa3402b, ice = 0xc4edfc, amber = 0xff733c, sides = [-1, 1];

// D16 in the same local metres as the pod and lift lobby. Ship +Y points up.
function deckChart(ctx: CanvasRenderingContext2D, [white, gold, red, peach]: string[]) {
  const wall = '#7ba1ae';
  ctx.scale(6.25, 6.25);
  // Centre the belt on the ship axis before switching to lobby coordinates.
  ctx.beginPath();
  const radius = 22.57 / Math.cos(Math.PI / 8);
  for (let i = 0; i < 8; i++) {
    const a = (i + .5) * Math.PI / 4;
    ctx.lineTo(radius * Math.cos(a), radius * Math.sin(a));
  }
  ctx.closePath();
  ctx.strokeStyle = red;
  ctx.lineWidth = 1.06;
  ctx.stroke();
  ctx.translate(commandOffset, 0);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 2.6px monospace';
  ctx.lineWidth = .24;
  ctx.strokeStyle = wall;
  ctx.strokeRect(-6.7, -15.4, 30.8, 30.8);
  ctx.strokeRect(lobby, -11.65, 24.1 - lobby, 23.3);

  function room(i: number, x: number, width: number, height: number, color: string) {
    const { y } = roomSpawn(i);
    ctx.fillStyle = color + '22';
    ctx.fillRect(x, -y - height / 2, width, height);
    ctx.strokeStyle = color;
    ctx.strokeRect(x, -y - height / 2, width, height);
    ctx.fillStyle = color;
    ctx.fillText('ABCDEFGH'[i], x + width / 2, -y);
    ctx.fillRect(x - .24, -1 - y, .48, 2);
  }
  // Signed widths put each hatch on the lobby side of the room.
  for (let i = 2; i <= 6; i++) room(i, 2.25, -8.95, 6.1, i === 4 ? gold : wall);
  for (const i of [1, 7]) room(i, lobby, 24.1 - lobby, 3.75, wall);
  room(0, front - endPlate, rear - front + 2 * endPlate, 2 * cheek, white);
  ctx.strokeRect(landing, -6.9, 23.75 - landing, 13.8);
  ctx.strokeRect(lobby, -1.1, landing - lobby, 2.2);
  for (const x of [lobby, rear + endPlate]) ctx.fillRect(x - .24, -1, .48, 2);
  for (const s of sides) {
    ctx.fillStyle = s > 0 ? red : peach;
    ctx.fillRect(2.745, -s * 17.05 - 1.65, 3.1, 3.3);
  }
}

// Printed reference plots for the training range, the ship and the two Martian moons.
// The same atlas drives the tilted solid instruments and their transparent repeaters.
function charts() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 1536;
  canvas.height = 768;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const red = '#ff593e', gold = '#ffa663', white = '#d7ebed';
  const legendColors = [white, gold, red, '#ebb591'];
  const titles = ['RANGE  /  CONTACTS', 'COMMAND  /  DECK 16', 'MARS  /  PHOBOS', 'MARS  /  DEIMOS'];
  // MAR099 semi-major axes and rounded periods from src/data/moons.json.
  const legends = [
    [arsia.name, 'Echo', 'Talon', 'Vega'], ['Tactical plot', 'Fleet command', 'Lift A', 'Lift B'],
    ['Mars', 'Phobos', '9 375 km', '7 h 39 min'], ['Mars', 'Deimos', '23 457 km', '30 h 18 min'],
  ];
  titles.forEach((title, i) => {
    ctx.save();
    ctx.translate(i % 2 * 768, Math.floor(i / 2) * 384);
    ctx.fillStyle = '#06101bee';
    ctx.fillRect(0, 0, 768, 384);
    ctx.fillStyle = '#26303a';
    for (let x = 25; x < 510; x += 25) ctx.fillRect(x, 58, 1, 302);
    for (let y = 59; y < 360; y += 25) ctx.fillRect(25, y, 482, 1);
    ctx.fillStyle = '#b03829';
    ctx.fillRect(24, 45, 720, 3);
    ctx.fillRect(524, 58, 2, 302);
    ctx.font = 'bold 21px monospace';
    ctx.fillStyle = red;
    ctx.fillText(title, 24, 34);
    ctx.fillText(arsia.name.toUpperCase() + ' / 16 A', 540, 34, 204);
    legends[i].forEach((label, j) => {
      ctx.fillStyle = legendColors[j];
      ctx.fillRect(545, 95 + j * 66, 9, 9);
      ctx.fillText(label, 570, 107 + j * 66);
      ctx.fillStyle = '#5d2d32';
      ctx.fillRect(545, 123 + j * 66, 195, 2);
    });
    ctx.translate(265, 210);
    const circle = (r: number, ry = r) => {
      ctx.beginPath();
      ctx.ellipse(0, 0, r, ry, 0, 0, 2 * Math.PI);
      ctx.stroke();
    };
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#a44135';
    if (i === 0) {
      for (const radius of [42, 84, 126]) circle(radius);
      for (let k = 0; k < 80; k++) {
        ctx.fillStyle = k % 10 ? '#a44135' : gold;
        ctx.fillRect(142, -1, k % 10 ? 4 : 12, 2);
        ctx.rotate(Math.PI / 40);
      }
      const marks = [[0, 0], [-92, 54], [32, -53], [111, -23]];
      marks.forEach(([x, y], k) => {
        ctx.fillStyle = legendColors[k];
        ctx.fillRect(x - 5, y - 5, 10, 10);
        ctx.fillText(legends[i][k].toUpperCase(), x + 12, y + 6, 105);
      });
    } else if (i === 1) {
      deckChart(ctx, legendColors);
    } else {
      const planet = i === 2 ? 78 : 31;
      const angle = i === 2 ? -.29 : .32;
      ctx.rotate(angle);
      ctx.strokeStyle = gold;
      circle(216, 83);
      ctx.fillStyle = gold;
      ctx.fillRect(211, -5, 10, 10);
      ctx.strokeStyle = red;
      circle(planet);
      ctx.fillStyle = '#491e26';
      ctx.fill();
      for (let k = 1; k <= 4; k++) {
        circle(planet, planet * k / 5);
        circle(planet * k / 5, planet);
      }
      ctx.rotate(-angle);
      ctx.fillStyle = '#06101bcc';
      ctx.fillRect(-30, -13, 60, 26);
      ctx.fillStyle = white;
      ctx.textAlign = 'center';
      ctx.fillText('MARS', 0, 7);
      ctx.fillStyle = gold;
      ctx.textAlign = 'right';
      ctx.fillText(legends[i][1].toUpperCase(), 216 * Math.cos(angle) - 14, 216 * Math.sin(angle) + 6);
    }
    ctx.restore();
  });
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

export function addCicStations(root: Group, obstacles: Obstacle[]): void {
  const frame = new Matrix4();
  const metal = new MeshStandardMaterial({ metalness: .36, roughness: .43 });
  const finish: (() => void)[] = [];
  function parts(geometry: BufferGeometry, material: MeshStandardMaterial | MeshBasicMaterial = metal) {
    const matrices: Matrix4[] = [], colors: Color[] = [];
    finish.push(() => {
      const mesh = new InstancedMesh(geometry, material, matrices.length);
      matrices.forEach((matrix, i) => {
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, colors[i]);
      });
      root.add(mesh);
    });
    return (color: number, x: number, y: number, z: number, w: number, d: number, h: number, tilt = 0, roll = 0) => {
      const matrix = new Matrix4().makeRotationFromEuler(new Euler(tilt, roll, 0));
      matrices.push(matrix.scale(new Vector3(w, d, h)).setPosition(x, y, z).premultiply(frame));
      colors.push(new Color(color));
    };
  }
  const box = parts(new BoxGeometry()), lamp = parts(new BoxGeometry(), new MeshBasicMaterial());
  const shell = parts(new RoundedBoxGeometry(1, 1, 1, 1, .12));
  const pad = parts(new RoundedBoxGeometry(1, 1, 1, 2, .21), new MeshStandardMaterial({ roughness: .84 }));
  const pin = parts(new CylinderGeometry(.5, .5, 1, 12).rotateX(Math.PI / 2));
  const panels: PlaneGeometry[] = [], glass: PlaneGeometry[] = [];
  function screen(i: number, x: number, y: number, z: number, w: number, tilt: number, clear = false) {
    const plane = new PlaneGeometry(w, w / 2).rotateX(tilt).translate(x, y, z).applyMatrix4(frame);
    const uv = plane.attributes.uv;
    for (let j = 0; j < uv.count; j++) {
      uv.setXY(j, (i % 2 + uv.getX(j)) / 2, (1 - Math.floor(i / 2) + uv.getY(j)) / 2);
    }
    (clear ? glass : panels).push(plane);
  }

  // Local +Y points outboard. The two banks face each other across a clear axial aisle.
  function mount(x: number, y: number, angle: number, hx: number, hy: number) {
    obstacles.push({ x, y, angle, hx, hy });
    frame.makeRotationZ(angle).setPosition(x, y, 0);
  }
  function watch(i: number) {
    // Raised sill around a recessed seat track, gimballed cradle and segmented back.
    shell(slate, 0, -.06, .034, 1.24, 1.79, .068);
    box(carbon, 0, -.06, .069, 1.12, 1.67, .01);
    lamp(ice, 0, -.925, .067, .81, .02, .005);
    pin(edge, 0, -.47, .13, .49, .49, .12);
    pin(carbon, 0, -.47, .22, .4, .4, .11);
    shell(slate, 0, -.52, .285, .74, .76, .17);
    pad(leather, 0, -.465, .378, .57, .605, .138);
    shell(carbon, 0, -.745, .796, .62, .207, 1.01, .22);
    shell(slate, 0, -.862, .822, .438, .058, .668, .22);
    for (let k = 0; k < 5; k++) box(carbon, 0, -.939 + .01 * k, 1.01 - k * .046, .29, .047, .021, .22);
    for (let k = 0; k < 4; k++) pad(leather, 0, -.568 - k * .038, .521 + k * .165, .52, .14, .17, .22);
    pad(leather, 0, -.766, 1.216, .397, .185, .248, .22);
    for (const s of sides) {
      box(oxide, s * .185, -.549, .782, .051, .032, .66, .22);
      box(edge, s * .161, -.839, .59, .038, .052, .27, .22);
      shell(carbon, s * .318, -.712, 1.013, .125, .21, .4, .22, -.16 * s);
      pad(leather, s * .224, -.747, 1.241, .072, .29, .283, .22);
      pin(edge, s * .379, -.568, .432, .183, .183, .063, 0, Math.PI / 2);
      shell(slate, s * .354, -.416, .49, .08, .427, .29, -.28);
      pad(carbon, s * .354, -.363, .636, .142, .552, .085);
      pin(carbon, s * .354, -.147, .721, .06, .06, .185, -.16);
      pin(oxide, s * .354, -.13, .81, .046, .046, .019, -.16);
      box(slate, s * .695, .688, .666, .19, .392, 1.332);
      for (let k = 0; k < 6; k++) box(carbon, s * .695, .489, .28 + k * .052, .13, .015, .028);
    }

    // A folding arm carries the clear repeater between the hand controls and main display.
    shell(carbon, 0, .613, .782, 1.334, .663, .128, .15);
    for (const s of sides) {
      pin(slate, s * .648, .818, 1.462, .093, .093, .452);
      box(carbon, s * .314, .615, .86, .554, .375, .051, .15);
      for (let k = 0; k < 7; k++) {
        const x = s * (.083 + k * .075);
        box(slate, x, .554, .887, .055, .187, .056, .15);
        lamp(k === 1 ? amber : ice, x, .707, .906, .043, .034, .015, .15);
      }
    }
    pin(alloy, -.548, .733, 1.084, .045, .045, .381);
    box(slate, -.618, .73, 1.252, .213, .08, .083);
    pin(edge, -.548, .506, 1.189, .054, .054, .48, Math.PI / 2);
    pin(carbon, -.548, .289, 1.189, .109, .109, .146);
    box(slate, -.435, .289, 1.189, .217, .04, .061);
    box(edge, -.333, .289, 1.189, .025, .026, .37);
    screen((i + 2) % 4, 0, .289, 1.189, .66, Math.PI / 2, true);
    shell(slate, 0, .754, 1.921, 1.773, .226, .966, .19);
    shell(carbon, 0, .71, 1.913, 1.758, .202, .944, .19);
    screen(i, 0, .602, 1.894, 1.526, Math.PI / 2 + .19);
    box(slate, 0, .629, 2.388, 1.237, .115, .046);
    lamp(ice, 0, .569, 2.386, .84, .012, .014);
  }

  function plot(i: number) {
    shell(carbon, 0, 0, .038, 1.466, .829, .076);
    shell(slate, 0, 0, .089, 1.31, .746, .061);
    shell(carbon, 0, 0, .491, 1.07, .538, .917);
    for (let k = -5; k <= 5; k++) box(slate, k * .084, -.27, .482, .035, .055, .718);
    for (const s of sides) {
      box(leather, s * .6, 0, .523, .056, .53, .969, 0, s * .281);
      box(slate, s * .625, 0, .53, .022, .32, .79, 0, s * .281);
      for (let k = -1; k <= 1; k++) {
        const x = (.711 + .013 * k) * s;
        box(carbon, x, 0, .779 + .044 * k, .024, .243, .026, 0, s * .281);
      }
      box(leather, s * .927, 0, 1.127, .065, 1.015, .176, .483);
      box(carbon, s * .959, 0, 1.127, .012, .844, .095, .483);
      lamp(amber, s * .964, -.298, .97, .003, .102, .024, .483);
      for (let k = 0; k < 6; k++) {
        const y = -.325 + k * .114;
        box(slate, s * .84, y, 1.209 + y * .524, .085, .103, .032, .483);
        lamp(k === 1 ? amber : ice, s * .84, y, 1.229 + y * .524, .05, .018, .01, .483);
      }
    }
    shell(carbon, 0, 0, 1.106, 1.895, 1.031, .204, .483);
    screen(i, 0, -.051, 1.203, 1.538, .483);
    box(slate, 0, .441, 1.408, 1.8, .093, .101, .483);
    box(leather, 0, -.437, .936, 1.814, .091, .112, .483);
  }

  // Standing repeaters face the entrance. The lower ledge carries illuminated
  // switches and a restraint rail, leaving the centerline and both turns clear.
  function repeater(i: number) {
    box(carbon, 0, .184, 1.179, 2.406, .431, 2.358);
    shell(edge, 0, -.015, 1.779, 2.366, .167, 1.213);
    shell(carbon, 0, -.086, 1.779, 2.322, .105, 1.175);
    screen(i, 0, -.144, 1.779, 2.145, Math.PI / 2);
    lamp(ice, 0, .012, 2.39, 1.728, .055, .021);
    shell(slate, 0, -.15, 1.018, 2.366, .444, .172, .184);
    pin(alloy, 0, -.44, .884, .045, .045, 2.064, 0, Math.PI / 2);
    for (const s of sides) {
      box(edge, s * .998, -.36, .913, .065, .214, .089);
      shell(slate, s * .563, -.042, .475, 1.1, .16, .827);
      box(carbon, s * .563, -.122, .719, .594, .033, .105);
      box(edge, s * .563, -.147, .719, .426, .051, .048);
      for (let j = 0; j < 8; j++) {
        const x = s * (.092 + .132 * j);
        box(carbon, x, -.216, 1.098, .111, .183, .043, .184);
        lamp(j === 7 ? amber : ice, x, -.177, 1.13, .065, .026, .009, .184);
      }
    }
  }

  // Secured avionics bays opposite the standing displays.
  function racks() {
    box(slate, 0, 0, 1.18, 2.42, .63, 2.36);
    for (const s of sides) {
      const x = s * .58;
      shell(carbon, x, -.303, 1.18, 1.126, .113, 2.216);
      for (let i = 0; i < 6; i++) {
        const z = .301 + i * .354;
        box(i === 4 ? edge : slate, x, -.364, z, 1.026, .083, .32);
        for (const t of sides) {
          pin(alloy, x + t * .434, -.441, z, .024, .024, .213);
          for (const h of sides) box(carbon, x + t * .434, -.418, z + h * .097, .042, .064, .044);
        }
        for (let j = -2; j <= 2; j++) box(carbon, x - .106, -.404, z + j * .043, .452, .019, .025);
        box(carbon, x + .26, -.404, z, .146, .032, .223);
        lamp(i === 4 ? amber : ice, x + .26, -.426, z + .043, .079, .017, .034);
      }
    }
  }

  for (const s of sides) {
    const angle = s > 0 ? 0 : Math.PI;
    mount(17 - s * .34, s * 1.444, angle, .966, .522);
    plot(s > 0 ? 0 : 1);
    for (const t of sides) {
      mount(17 + t * 1.22, s * 3.445, angle, .895, .975);
      watch((s > 0 ? 1 : 0) + (t > 0 ? 2 : 0));
    }
    mount(rear - .59, s * 2.97, -Math.PI / 2, 1.21, .47);
    repeater(s > 0 ? 0 : 1);
    mount(front + .5, s * 2.97, Math.PI / 2, 1.21, .46);
    racks();
  }
  finish.forEach(build => build());
  const map = charts();
  for (const faces of [panels, glass]) {
    const clear = faces === glass;
    root.add(new Mesh(mergeGeometries(faces), new MeshBasicMaterial({
      map, color: map ? 0xffffff : 0x71231a, side: DoubleSide,
      transparent: clear, opacity: clear ? .75 : 1, depthWrite: !clear,
    })));
  }
}

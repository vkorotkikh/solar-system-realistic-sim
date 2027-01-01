import { Group, LatheGeometry, Matrix4, Mesh, Vector2, Vector3 } from 'three';
import { block, loft, drum, material } from '../battlecruiser-precursor/forms.mjs';
import { aftJet } from './jetLayout.mjs';
import { pointDefense } from './battery.mjs';
import layout from './layout.json' with { type: 'json' };

// Local position before the nacelle rotates into its place in the cross.
export const aftPdc = [layout.driveCaseRadiusM, 0, 6.1];
const sides = [-1, 1];
const forward = new Vector3(0, 0, 1);

function radial(parent, angle) {
  const group = new Group();
  group.rotation.z = angle;
  parent.add(group);
  return group;
}

function strut(parent, paint, a, b, width, depth = width) {
  const start = new Vector3(...a);
  const delta = new Vector3(...b).sub(start);
  const mid = start.addScaledVector(delta, .5);
  const beam = block(parent, paint, mid.x, mid.y, mid.z, width, depth, delta.length());
  beam.quaternion.setFromUnitVectors(forward, delta.normalize());
}

// The ribbed liner flares aft from the throat. The rim sits exactly on the
// flight model's plume plane, while the faceted shroud stops short of it.
function bell(pod) {
  const lip = layout.nozzleRadiusM;
  const ion = material('ion').clone();
  ion.color.setHex(0x14366a);
  ion.emissive.setHex(0x409eff);
  const alongZ = new Matrix4().set(1,0,0,0, 0,0,-1,0, 0,1,0,0, 0,0,0,1);
  function turn(finish, profile) {
    const points = profile.map(([r,z]) => new Vector2(r,z));
    const geometry = new LatheGeometry(points, 48).applyMatrix4(alongZ);
    pod.add(new Mesh(geometry, finish === 'ion' ? ion : material(finish)));
  }
  turn('black', [[7.56,.4], [7.32,3], [7.8,8], [7.8,13]]);
  turn('steel', [[lip,0], [7.61,0], [7.7,.19], [7.7,.54], [7.5,.69]]);
  // Split the liner at the luminous windings. Their edges share stations
  // with the metal on each side, so a glancing view never sees two skins.
  turn('slate', [[2.4,10], [2.72,9.39]]);
  turn('ion', [[2.72,9.39], [2.93,8.99]]);
  turn('slate', [[2.93,8.99], [3.45,8], [5.1,5.8], [5.87,4.12]]);
  turn('ion', [[5.87,4.12], [6.03,3.77]]);
  turn('slate', [[6.03,3.77], [6.2,3.4], [lip,0]]);
  for (const [z,r] of [[1.2,6.72],[3.4,6.2],[5.8,5.1],[8,3.45]]) {
    turn('plate', [[r+.04,z+.22], [r-.16,z+.07], [r-.11,z-.12], [r+.17,z-.21]]);
  }
  turn('black', [[1.92,11.7], [2.17,11], [2.15,10.4], [2.4,10]]);
  drum(pod, 'ion', 0,0,12, 1.92,.6,48).material = ion;
  for (let i = 0; i < 24; i++) {
    const rib = radial(pod, i*Math.PI/12);
    strut(rib,'plate', [lip,0,.09], [6.2,0,3.4], .13,.12);
    strut(rib,'plate', [5.79,0,4.29], [5.1,0,5.8], .13,.12);
    block(rib,'edge', 7.57,0,.52, .29,.78,.94);
    block(rib,'slate', 7.8,0,5.4, .95,.48,9.6);
    if (i % 3 === 0) block(rib,'oxide', 7.27,0,.15, .32,.49,.27);
  }
}

// Hyperion-style saddle on each side of the engine. Each heat shield
// encloses a flared recess. Keep the mouths round in the body frame by
// attaching the banks to the pod after the casing has been resized.
function steeringJets(pod) {
  const { station, offsets, radius, lip } = aftJet;
  const saddle = new Group();
  loft(saddle, 'slate', [
    [-.1,0,0,2.38,.94,.32], [.1,0,0,2.38,.94,.32], [.17,0,0,2.29,.86,.27],
  ]);
  function ring(finish, profile) {
    const points = profile.map(([r,z]) => new Vector2(r,z));
    const geometry = new LatheGeometry(points, 8).rotateX(Math.PI/2).toNonIndexed();
    geometry.computeVertexNormals();
    for (const x of offsets) {
      const nozzle = new Mesh(geometry, material(finish));
      nozzle.position.x = x;
      saddle.add(nozzle);
    }
  }
  ring('steel', [[.66,.16], [.66,.31], [.6,lip]]);
  ring('edge', [[.6,lip], [radius,lip]]);
  ring('black', [[radius,lip], [.31,.2]]);
  for (const x of offsets) drum(saddle, 'black', x,0,.18, .31,.04,8);
  for (const side of sides) {
    const bank = side < 0 ? saddle.clone() : saddle;
    bank.rotation.x = -side * Math.PI/2;
    bank.position.set(0, side * layout.driveCaseRadiusM, station);
    pod.add(bank);
  }
}

// Build the skirt in eight separate flats so the bell remains open. Offset
// the aft edges of alternate plates to expose the cooling jacket below.
function casing(pod) {
  drum(pod,'black', 0,0,25, 9.54,23,16);
  for (let i = 0; i < 8; i++) {
    const flat = radial(pod, i*Math.PI/4);
    const aft = i % 2 === 0 ? 1.5 : 6.7;
    block(flat,'black', 9,0,22, 1.6,7.65,34);
    for (const [start,end,finish] of [
      [aft,12,'plate'], [12.12,28.3,i % 2 ? 'slate' : 'plate'],
      [28.45,32,'oxide'], [32.14,35.1,'steel'],
    ]) {
      loft(flat,finish, [
        [start,9.48,0,.75,3.88,.27], [start+.27,9.52,0,.98,4.11,.31],
        [end-.27,9.52,0,.98,4.11,.31], [end,9.48,0,.75,3.88,.27],
      ]);
    }
    if (i === 0 || i === 2 || i === 6) {
      block(flat,'black', 10.5,0,23.3, .22,5.65,6.8);
      for (let row = 0; row < 10; row++) {
        block(flat,'steel', 10.66,0,20.54+row*.61, .49,5,.27).rotation.y = -.35;
      }
      for (const y of [-2.5,2.5]) block(flat,'cream', 10.5,y,29.34, .12,.8,1.46);
    } else if (i === 1 || i === 7) {
      for (const s of sides) block(flat,'steel', 10.48,s*3.45,19.86, .38,.43,17.2);
      block(flat,'black', 10.51,0,16, .2,3.76,5.36);
      block(flat,'plate', 10.63,0,16, .18,3.24,4.8);
      block(flat,'cream', 10.76,0,17.38, .11,1.9,.42);
      block(flat,'lamp', 10.53,0,9.26, .19,1.12,.28);
      // Paired stencils rake forward on both outboard shoulders.
      for (const z of [22.3,24.35]) {
        block(flat,'cream', 10.51,0,z, .07,5.7,.73).rotation.x = i === 1 ? .34 : -.34;
      }
    }
    // The raised corners taper to the exposed thrust frame.
    loft(flat, 'plate', [
      [35.16,9.49,0,.86,4,.31], [36.1,9.42,0,.97,4,.31],
      [i%2 ? 40 : 43,8.44,0,.86,3.52,.32],
    ]);
  }
  // Aft-facing navigation light recessed into the flat below the mount.
  block(pod,'black', 9.48,0,1.5, 1.04,2.14,.22);
  block(pod,'lamp', 9.48,0,1.36, .46,1.54,.13);
}

function aftGun(pod) {
  const gun = pointDefense();
  gun.position.set(...aftPdc);
  gun.rotation.set(0,Math.PI,-Math.PI/2, 'ZYX');
  pod.add(gun);
}

function coupling(pod) {
  // Local +X runs outboard. The load paths converge toward the centerline
  // where the short carrier hull meets the cross-shaped drive cluster.
  drum(pod,'slate', 0,0,38.8, 8.02,7.8,16);
  drum(pod,'steel', 0,0,42.8, 7.7,1.15,16);
  drum(pod,'black', 0,0,43.65, 6.2,.82,16);
  for (const s of sides) {
    strut(pod,'steel', [4,s*3,43], [-5,s*6,53], 1.57,1.48);
    strut(pod,'plate', [-5,s*4,43], [-4,s*6,53], 1.47,1.32);
    strut(pod,'steel', [3,s*3,43], [-10,s*6,51], .72);
    strut(pod,'oxide', [-1,s*2.5,43], [-8,s*3,53], .66);
    strut(pod,'edge', [-2,s*2.5,43], [-9,s*3,53], .41);
  }
  loft(pod,'slate', [[43,-.5,0,3.12,2,1], [53,-8,0,3.18,2.8,1]]);
}

function thrustFrame(ship) {
  const frame = new Group();
  frame.name = 'Thrust frame';
  ship.add(frame);
  loft(frame,'slate', [[4,0,0,8.5,8.5,4], [7,0,0,9,9,4], [53,0,0,9,9,4]]);
  drum(frame,'steel', 0,0,4, 8.55,1.3,8);
  drum(frame,'black', 0,0,3.25, 6.72,.66,24);
  drum(frame,'plate', 0,0,2.96, 5.75,.74,24);
  drum(frame,'slate', 0,0,2.58, 4.87,.18,16);
  drum(frame,'black', 0,0,2.43, 3.5,.28,16);
  drum(frame,'steel', 0,0,2.3, 2.86,.59,16);
  // Three mitred sides of the central hatch stencil.
  const triangle = [[1.75,2.005],[1.75,1.89],[2.73,1.89],[2.73,2.005]];
  const stencil = new LatheGeometry(triangle.map(([r,z]) => new Vector2(r,z)), 3);
  frame.add(new Mesh(stencil.rotateX(Math.PI/2).rotateZ(Math.PI), material('cream')));
  for (let i = 0; i < 12; i++) {
    const clamp = radial(frame,i*Math.PI/6);
    block(clamp,'steel', 5.01,0,2.36, 1.94,.81,.62);
    block(clamp,'edge', 4.89,0,2.06, .48,.54,.23);
  }
  for (let i = 0; i < 4; i++) {
    const arm = radial(frame, i*Math.PI/2);
    for (const z of [9,23,38]) block(arm,'steel', 10.3,0,z, 4.7,6.4,3);
    block(arm,'oxide', 7.36,0,3.35, .7,2.84,.35);
    block(arm,'lamp', 7.36,0,3.14, .32,1.22,.13);
    const corner = radial(frame, (i+.5)*Math.PI/2);
    for (const z of [11,34]) {
      strut(corner,'steel', [9,0,z], [19,0,z], 2.2,2.37);
      block(corner,'slate', 18,0,z, 4,13,2.8);
    }
    block(corner,'black', 18.8,0,22.6, 2.84,12.62,24);
    for (const side of sides) {
      drum(corner,'steel', 20.47,side*.37,22.66, .26,22.6,8);
      block(corner,'plate', 20.18,side*3.36,22.6, .86,5.03,23.23);
      block(corner,'steel', 20.68,side*5.29,22.6, .42,.68,23.37);
      block(corner,'oxide', 20.67,side*3.36,30.2, .25,4.87,3.42);
    }
  }
}

export function addDrives(ship) {
  const pod = new Group();
  bell(pod);
  // Tuck the outer flats behind the forward chines. Keep the 7 m bell,
  // gun and coupling at full size so the exhaust and mount stay clear.
  const jacket = new Group();
  const scale = layout.driveCaseRadiusM / 10.5;
  jacket.scale.set(scale, scale, 1);
  pod.add(jacket);
  casing(jacket);
  steeringJets(pod);
  aftGun(pod);
  coupling(pod);
  layout.nozzles.forEach(([x,y],i) => {
    const drive = i === 0 ? pod : pod.clone();
    drive.name = 'Drive ' + (i + 1);
    drive.position.set(x,y,0);
    drive.rotation.z = Math.atan2(y,x);
    ship.add(drive);
  });
  thrustFrame(ship);
}

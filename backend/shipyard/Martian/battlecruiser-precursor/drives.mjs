import { Group, LatheGeometry, Matrix4, Mesh, Vector2 } from 'three';
import { block, drum, loft, material } from './forms.mjs';

// A nacelle's local X points out through the clipped corner of the keel.
// Rotate fittings onto each flat without changing the thrust axis.
function facet(parent, angle) {
  const group = new Group();
  group.rotation.z = angle;
  parent.add(group);
  return group;
}

function nozzle(drive) {
  // Revolve the inner liner back towards the lip, then the windings towards
  // the bow. Swap the lathe axes exactly to keep the entire rim at z = 0.
  const alongZ = new Matrix4().set(1,0,0,0, 0,0,-1,0, 0,1,0,0, 0,0,0,1);
  function turn(finish, points) {
    const profile = points.map(([r, z]) => new Vector2(r, z));
    const geometry = new LatheGeometry(profile, 48).applyMatrix4(alongZ);
    drive.add(new Mesh(geometry, material(finish)));
  }
  turn('slate', [[5,20], [9,16], [14,9], [16.8,0]]);
  turn('edge', [[16.8,0], [18.5,0], [18.5,1.2], [18.2,1.5], [17.1,1.8]]);
  turn('black', [[17.6,1.2], [15.5,14], [15.5,20]]);
  for (const [z, r] of [[4,17.1], [8,16.5], [12,15.8], [16,15.6]]) {
    turn('steel', [[r-.4,z-1], [r+.6,z-.8], [r+.9,z-.5], [r+.9,z+.7], [r-.4,z+1]]);
  }
  for (let i = 0; i < 24; i++) {
    const flute = facet(drive, i * Math.PI / 12);
    block(flute, 'edge', 16.63, 0, 8, 1.36, .54, 13.2).rotation.y = -.16;
    block(flute, 'plate', 12, 0, 11.8, .52, .36, 8.6).rotation.y = -.62;
  }
  turn('ion', [[15.1,5.6], [14.86,5.3], [15.3,5.1]]);
  turn('ion', [[8.5,16.7], [8.3,16.3], [9.3,15.8]]);
  drum(drive, 'ion', 0, 0, 20, 5.8, 1, 48);
  drum(drive, 'lamp', 0, 0, 19.5, 3.3, .2, 32);
}

// Each band has its own beveled edge and bears on the pressure shell.
function casing(drive) {
  function band(finish, ...stations) {
    loft(drive, finish, stations.map(([z, r]) => [z, 0, 0, r, r, .586 * r]));
  }
  band('steel', [20,16], [21,18], [30,18], [31,17]);
  band('slate', [30,17], [116,17], [124,16], [136,13]);
  band('oxide', [30,17.4], [31,18.2], [33,18.2], [33.6,17.4]);
  band('steel', [114,17.2], [115,18], [117,18], [118,17.5]);
  band('oxide', [118,17.5], [123,17.5], [126,16.4]);
  band('plate', [126,16.4], [131,15], [136,13.8]);

  for (let i = 0; i < 8; i++) {
    const face = facet(drive, i * Math.PI / 4);
    block(face, 'plate', 18, 0, 25.5, 1.1, 12.8, 8.2);
    block(face, 'black', 18.5, 0, 25.5, .38, 11.6, 7.1);
    for (let y = -4.5; y <= 4.5; y += 1.5) {
      block(face, 'steel', 18.8, y, 25.5, .56, .62, 6.4);
    }
    if (i === 1 || i === 7) radiator(face);
    if (i === 2 || i === 6) armour(face);
    if (i === 3 || i === 5) coolantReturns(face);
  }
}

function radiator(face) {
  // A pair of continuous headers ties four replaceable banks together.
  for (const side of [-1, 1]) {
    block(face, 'steel', 17.5, side * 6.1, 74, 1.6, 1.1, 80);
    block(face, 'oxide', 18.3, side * 6.1, 74, .36, .5, 78);
  }
  for (const z of [44, 64, 84, 104]) {
    block(face, 'black', 17.1, 0, z, 1, 11.2, 19.6);
    for (let i = -5; i <= 5; i++) {
      block(face, 'plate', 17.7, 0, z + i * 1.63, .41, 11.1, .42);
    }
    for (const y of [-2, 2]) block(face, 'steel', 17.9, y, z, .27, .23, 19);
    block(face, 'oxide', 17.6, 0, z - 9.4, 1.1, 11.4, 1.1);
  }
}

function armour(face) {
  block(face, 'black', 17, 0, 74, 1, 13, 80);
  for (const [z, length] of [[41,13], [60,24], [80,14], [94,12], [107,12]]) {
    loft(face, 'plate', [
      [z - length/2, 17.4, 0, .6, 5.3, .45],
      [z - length/2 + 1, 17.7, 0, .9, 6.2, .5],
      [z + length/2 - 1, 17.7, 0, .9, 6.2, .5],
      [z + length/2, 17.4, 0, .6, 5.3, .45],
    ]);
  }
  for (const z of [41, 107]) {
    block(face, 'black', 18.6, 0, z, .3, 9, 8);
    for (let i = -2; i <= 2; i++) block(face, 'steel', 18.8, 0, z + 1.4*i, .4, 8.7, .6);
  }
  for (const z of [54, 58]) block(face, 'cream', 18.61, 0, z, .12, 11, 2);
}

function coolantReturns(face) {
  block(face, 'plate', 17.1, 0, 74, .9, 10.5, 79);
  for (const y of [-2.3, 0, 2.3]) drum(face, 'steel', 17.6, y, 74, .8, 78, 8);
  for (const z of [36, 55, 75, 95, 112]) block(face, 'oxide', 18, 0, z, 1.45, 8, 1.4);
}

function blades(drive) {
  block(drive, 'oxide', 17.3, 0, 74, 1.4, 9, 80);
  block(drive, 'slate', 17.8, 0, 74, 1.7, 6.6, 78);
  for (const side of [-1, 1]) {
    const fin = facet(drive, side * .31);
    fin.position.set(17, side * 5.6, 0);
    block(fin, 'steel', .6, 0, 66, 3, 2.8, 64);
    loft(fin, 'black', [
      [35, 1, 0, 1.5, .53, .3],
      [42, 6, 0, 6.5, .53, .3],
      [82, 6, 0, 6.5, .53, .3],
      [97, 1, 0, 1.5, .53, .3],
    ]);
    loft(fin, 'plate', [
      [35, 1.8, 0, 1, .85, .3],
      [42, 12, 0, 1, .85, .3],
      [82, 12, 0, 1, .85, .3],
      [97, 1.8, 0, 1, .85, .3],
    ]);
    for (const x of [4, 7, 10]) {
      const aft = 35 + (x - 2) * 7 / 10;
      const fore = 97 - (x - 2) * 15 / 10;
      block(fin, 'slate', x, 0, (aft+fore)/2, .5, 1.35, fore-aft);
    }
    for (const z of [43, 56, 69, 81]) block(fin, 'steel', 6.6, 0, z, 9.6, 1.38, .67);
    block(fin, 'oxide', 12.1, 0, 44, 2.3, 1.86, 4);
    block(fin, 'hot', 13.3, 0, 42.5, .6, 1.1, 1.1);
  }
  for (const z of [43, 92]) {
    block(drive, 'black', 18.7, 0, z, .44, 5.7, 10.4);
    for (const y of [-1.5, 0, 1.5]) block(drive, 'plate', 19, y, z, .56, .73, 8.8);
  }
  for (let z = 99; z <= 111; z += 2) block(drive, 'edge', 18.7, 0, z, .45, 5, .64);
}

function shoulder(drive) {
  // The keel's corner plane is at x = -31 / sqrt(2) in this frame.
  // Embed the web on both sides, under the engine and inside the keel.
  loft(drive, 'slate', [
    [36, -19, 0, 6.8, 6.4, 2],
    [43, -19, 0, 7.5, 8, 2],
    [111, -19, 0, 7.5, 8, 2],
    [136, -15, 0, 11.5, 9, 2],
    [183, -22, 0, 5, 6.5, 2],
    [190, -26.5, 0, 4, 5, 1.5],
  ]);
  for (const z of [43, 76, 109]) {
    block(drive, 'plate', -19, 0, z, 11, 17.8, 4);
    block(drive, 'steel', -19, 0, z, 10.8, 18.5, 1.8);
  }

  // Seen from above, the outer flat runs from x≈51 at station 140 to
  // x≈35 at 187. The short final bend seats the tip inside the keel.
  const sweep = .32, taper = .1;
  const centre = z => -sweep * (z - 136);
  const radius = z => 12.75 - taper * (z - 136);
  function section(z, extra = 0) {
    const r = radius(z) + extra;
    return [z, centre(z), 0, r, r, .586 * r];
  }
  loft(drive, 'steel', [section(135), section(187), [194,-31,0,3,3,1.9]]);
  for (const z of [138, 160, 182]) {
    loft(drive, 'plate', [section(z-2,.2), section(z-1,1), section(z+1,1), section(z+2,.2)]);
    loft(drive, z === 160 ? 'edge' : 'oxide', [section(z-.5,1.2), section(z+.5,1.2)]);
  }

  for (const side of [-1, 1]) {
    for (const [start, end] of [[141,149], [150,157], [163,174], [175,179]]) {
      loft(drive, 'plate', [start, end].map(z =>
        [z, centre(z), side * radius(z), radius(z) * .39, .78, .44]));
    }
    // Project the inspection doors and cooling slots onto the angled flats.
    const flank = facet(drive, side * Math.PI / 4);
    function plate(finish, start, end, depth, width) {
      loft(flank, finish, [start, end].map(z => {
        const shift = centre(z) * Math.SQRT1_2;
        return [z, shift + radius(z) + depth - .5, -side * shift, .5, width/2, .28];
      }));
    }
    plate('black', 141, 157, .37, 8.3);
    plate('plate', 142, 148, .86, 7.2);
    plate('oxide', 144, 145.5, 1, 6.7);
    plate('steel', 149, 156.7, .77, 7.1);
    plate('black', 149.5, 156.2, .91, 5.6);
    for (let i = 0; i < 8; i++) plate('plate', 150+i*.78, 150.35+i*.78, 1.2, 5.6);
    plate('slate', 163, 179, .58, 6.2);
    plate('plate', 163.5, 170, .95, 5.4);
    plate('plate', 171, 178.5, .95, 5.4);
    for (const z of [165, 166.5]) plate('cream', z, z+.6, 1.08, 4.5);

    const track = facet(drive, 0);
    track.position.set(13, 2.4 * side, 136);
    track.rotation.y = -Math.atan(sweep + taper);
    block(track, 'black', 0, 0, 27, .9, 2.7, 52);
    drum(track, 'steel', .72, 0, 27, .76, 51, 8);
    for (const z of [7, 18, 35, 46]) block(track, 'oxide', .91, 0, z, 1.44, 2.2, .9);
  }
}

export function addDrives(root) {
  const pod = new Group();
  nozzle(pod);
  casing(pod);
  blades(pod);
  shoulder(pod);
  const sites = [[39,36], [-39,36], [-39,-36], [39,-36]];
  sites.forEach(([x,y], i) => {
    const drive = i === 0 ? pod : pod.clone();
    drive.name = 'Drive ' + (i + 1);
    drive.position.set(x, y, 0);
    drive.rotation.z = (2*i + 1) * Math.PI / 4;
    root.add(drive);
  });
}

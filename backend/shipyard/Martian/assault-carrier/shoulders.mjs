import { Group, Mesh, MeshStandardMaterial, RingGeometry, SphereGeometry } from 'three';
import { block, drum, loft } from '../battlecruiser-precursor/forms.mjs';
import { shell, stencil, strip } from './panels.mjs';
import { flankPoint, flankTilt, railgunSeat } from './section.mjs';

// The socket and its gun share a frame. Local Y is the outward normal to
// the armor and local Z is the bore axis. The bearing sits at Y = 0.
export function placeBearing(group, side) {
  const { t, depth, z } = railgunSeat;
  group.position.set(...flankPoint(side, t, depth), z);
  group.rotation.z = flankTilt(side);
}

const glass = new MeshStandardMaterial({
  name:'Railgun optics', color:0x183d56, emissive:0x041928, metalness:.52, roughness:.19,
});
const dome = new SphereGeometry(1,20,5,0,2*Math.PI,0,Math.PI/2).rotateX(Math.PI/2);

// Shared by the fixed rangefinder on the pedestal and the sight on the
// gun. The glass sits behind the rim, with a black well around the lens.
export function aperture(parent, x, y, z, radius) {
  const cell = new Group();
  cell.position.set(x,y,z);
  cell.scale.setScalar(radius);
  parent.add(cell);
  drum(cell,'black',0,0,.07,1,.32,20);
  const rim = drum(cell,'edge',0,0,.29,.97,.24,20,.93,true);
  const lip = new Mesh(new RingGeometry(.8,.93,20), rim.material);
  lip.position.z = .41;
  cell.add(lip);
  for (let i=0; i<6; i++) {
    const a = Math.PI*i/3;
    drum(cell,'black',.86*Math.cos(a),.86*Math.sin(a),.41,.04,.02,6);
  }
  drum(cell,'black',0,0,.25,.82,.12,20);
  const lens = new Mesh(dome,glass);
  lens.scale.set(.66,.66,.14);
  lens.position.z = .24;
  cell.add(lens);
  drum(cell,'lamp',-.28,.23,.36,.075,.035,10);
}

export function addShoulders(hull, side) {
  const arm = new Group();
  placeBearing(arm, side);
  hull.add(arm);

  // Spread the load along the sloping hull. Taper the armor at both ends
  // of the ship, leaving a full-width flat beneath the rotating race.
  const root = -railgunSeat.depth - .55;
  const heel = 8.4, crown = -10.25, half = 5.4;
  const ring = (z, h, w, foot = heel, neck = crown) => [
    [side*foot,root,z], [side*w,h,z], [-side*w,h,z], [side*neck,root,z],
  ];
  const rings = [
    ring(-19,-3,3.6,6.8,-8), ring(-16,-1.3,4.55), ring(-10,0,half),
    ring(9,0,half), ring(12,-.85,4.9), ring(15.5,-3.2,3.65,7.3,-9),
  ];
  shell(arm, rings, ['plate','slate','steel','slate'], .32, side < 0);
  for (const end of [-1,1]) {
    const face = end < 0 ? rings[0] : rings.at(-1);
    strip(arm,'slate',...(end*side > 0 ? face : face.toReversed()),[0,0,end*.32]);
  }

  // Reinforced end plates face the drive cluster, with a dark gasket
  // surrounding the smaller armored access hatch.
  const hatch = (root - 3) / 2;
  loft(arm,'steel',[[-19.5,0,hatch,4.27,3.3,1.12],[-18.96,0,hatch,4.54,3.55,1.25]]);
  loft(arm,'black',[[-19.62,0,hatch,3.22,2.17,.98],[-19.4,0,hatch,3.22,2.17,.98]]);
  loft(arm,'plate',[[-19.9,0,hatch,2.35,1.6,.8],[-19.6,0,hatch,2.61,1.78,.88]]);
  for (const u of [-1,1]) {
    block(arm,'edge',u*2.7,hatch,-19.65,.32,1.8,.2);
    for (const v of [-1,1]) drum(arm,'edge',u*3.37,hatch+v*2.24,-19.53,.14,.18,6);
  }

  // The rangefinder sits high on the forward bulkhead, above the bow
  // sensor pod and inboard of the firing line.
  const eye = new Group();
  eye.position.set(-side*1.48,-5.28,15.5);
  arm.add(eye);
  loft(eye,'steel',[[-.2,0,0,2.15,1.58,.57],[.45,0,0,1.91,1.36,.52]]);
  loft(eye,'black',[[.42,0,0,1.75,1.2,.47],[.53,0,0,1.75,1.2,.47]]);
  aperture(eye,-side*.53,0,.53,1.04);
  aperture(eye,side*1,.24,.53,.55);
  block(eye,'hot',side*1,-.54,.55,.57,.13,.06);

  // Place the number on the lower cheek and a recessed feed tray on top.
  function cheek(base, tip) {
    const panel = new Group();
    panel.position.set(side*(base+tip)/2,root/2,0);
    panel.rotation.z = side*Math.atan2(base-tip,-root);
    arm.add(panel);
    return panel;
  }
  const lower = cheek(heel,half);
  block(lower,'slate',side*.035,0,0,.17,10.1,17.5);
  block(lower,'plate',side*.16,0,0,.16,9.75,17.1);
  block(lower,'oxide',side*.26,0,-5.65,.08,9.75,2.2);
  stencil(lower,'32',4.45,side*.28,.2,1.1,side);
  for (const z of [-7.65,7.15]) {
    block(lower,'black',side*.3,0,z,.14,5.6,1.33);
    for (let i=-4; i<=4; i++) block(lower,'steel',side*.4,i*.58,z,.17,.3,1.2);
  }
  const upper = cheek(crown,-half);
  block(upper,'slate',-side*.045,0,0,.18,9.8,17.8);
  block(upper,'black',-side*.12,0,0,.1,4.38,15.5);
  for (const y of [-1.4,0,1.4]) {
    drum(upper,'steel',-side*.29,y,0,.36,15.5,12);
    for (const z of [-7,6]) drum(upper,'edge',-side*.29,y,z,.44,.65,12);
  }
  for (const z of [-8.1,8.1]) block(upper,'oxide',-side*.23,0,z,.25,9.75,1.32);
}

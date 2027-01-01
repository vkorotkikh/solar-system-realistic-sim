import { CylinderGeometry, DoubleSide, Group, LatheGeometry, Mesh, RingGeometry, TorusGeometry, Vector2 } from 'three';
import { block, drum, material } from '../battlecruiser-precursor/forms.mjs';
import { batch } from '../battlecruiser-precursor/model.mjs';
import layout from './layout.json' with { type: 'json' };

// All dimensions here use the same drawing units as the thrust frame.
const { stations, majorRadius, tubeRadius, terminalRadius } = layout.reactors;
const mid = (stations[0]+stations[1])/2;
const shell = 7.6, bore = majorRadius - tubeRadius;
const quarter = Math.PI/2;

function radial(parent, angle) {
  const mount = new Group();
  mount.rotation.z = angle;
  parent.add(mount);
  return mount;
}

// The plasma, liner and vacuum vessel each follow a complete toroidal path.
// Sixteen separate coils leave radial gaps for the mounts and power takeoffs.
function windings(g) {
  const jacket = tubeRadius-.41;
  function torus(finish, r, arc = 2*Math.PI, start = 0, steps = 64) {
    const tube = new Mesh(new TorusGeometry(majorRadius,r,20,steps,arc), material(finish));
    tube.rotation.z = start;
    g.add(tube);
  }
  torus('ion', .66);
  torus('black', .94);
  torus('oxide', 1.09);
  torus('slate', jacket);
  const pitch = quarter/4;
  for (let i=0; i<16; i++) {
    const angle = (i+.5)*pitch;
    torus('oxide', tubeRadius, .052, angle-.026, 1);
    const clamp = radial(g, angle);
    for (const side of [-1,1]) {
      // Windings between the two clamp cheeks, with an axial locking pin.
      torus('plate', tubeRadius, .084, angle+(side<0 ? -.11 : .026), 2);
      block(clamp,'black',majorRadius,0,side*(tubeRadius-.08),1.15,.53,.2);
      block(clamp,'edge',majorRadius,0,side*(tubeRadius+.055),1.02,.4,.09);
      for (const x of [-.35,.35]) drum(clamp,'steel',majorRadius+x,0,side*(tubeRadius+.12),.105,.06,6);
      const end = angle+side*.11;
      const face = new Mesh(new RingGeometry(jacket,tubeRadius,20), material('edge'));
      face.rotation.x = quarter;
      face.position.x = majorRadius;
      radial(g, end).add(face);
    }
  }
}

// The terminal face carries the drive connection plus the smaller service
// leads. Keep the lever and telltale inboard of the cable exit.
function disconnect(g) {
  function collar(finish, r, length, radius) {
    drum(g,finish,r,0,0,radius,length,16).rotation.y = quarter;
  }
  const outer = majorRadius + tubeRadius;
  collar('steel',outer-.23,.61,.39);
  collar('edge',outer,.14,.47);
  collar('black',outer+.35,.61,.34);
  collar('oxide',outer+.34,.35,.39);
  collar('plate',terminalRadius-.22,.3,.54);
  collar('edge',terminalRadius-.07,.14,.6);
  block(g,'black',outer+.33,0,.48,.62,.55,.32);
  block(g,'cream',outer+.34,0,.65,.5,.4,.08);
  block(g,'oxide',outer+.42,0,.78,.12,.56,.22);
  block(g,'lamp',outer+.21,0,.71,.08,.25,.04);
}

function reactorUnit() {
  const unit = new Group();
  windings(unit);
  for (let i=0; i<4; i++) {
    disconnect(radial(unit, i*quarter));
    // Diagonal feet span the gap between the jacket and the thrust frame liner.
    const shoe = radial(unit, (i+.5)*quarter);
    block(shoe,'steel',6.42,0,0,1.9,.73,.71);
    block(shoe,'plate',5.9,0,0,.67,.82,1.13);
    block(shoe,'black',7.35,0,0,.45,1.77,1.85);
    for (const side of [-1,1]) {
      block(shoe,'edge',6.74,0,side*.56,1.12,.61,.25).rotation.y = -side*.37;
      drum(shoe,'oxide',7.33,side*.51,0,.13,1.99,8);
    }
  }
  batch(unit);
  return unit;
}

// The stepped shields and the divider share a clear central service bore.
// Trace each section once so adjacent plates have no coincident faces.
function housing() {
  const frame = new Group();
  frame.name = 'Reactor housing';
  function turn(finish, profile) {
    const geometry = new LatheGeometry(profile.map(([r,z]) => new Vector2(r,z)),64)
      .rotateX(quarter).toNonIndexed();
    geometry.computeVertexNormals();
    frame.add(new Mesh(geometry,material(finish)));
  }
  turn('steel', [[shell,-.135],[bore,-.135],[bore,.135],[shell,.135]]);

  for (const side of [-1,1]) {
    const end = (finish,profile) => turn(finish,profile.map(([r,z]) => [r,side*z]));
    end('plate', [[shell,13.5],[shell,15.5],[5.6,15.5],[5.6,18.1],
      [bore,18.1],[bore,13.5],[shell,13.5]]);
    end('steel', [[3.05,13.5],[3.05,13.21],[5.93,13.21],[6.25,13.5]]);
    end('oxide', [[bore,13.5],[bore,12.97],[2.93,12.97],[3.05,13.21]]);
    end('edge', [[bore,.135],[bore,.33],[2.6,.33],[2.75,.135]]);
    for (let i=0; i<12; i++) {
      const lock = radial(frame, (i+.5)*Math.PI/6);
      block(lock,'slate',4.52,0,side*13.04,2.18,.71,.34);
      block(lock,'plate',4.36,0,side*12.83,1.63,.54,.15);
      for (const r of [3.8,4.96]) drum(lock,'edge',r,0,side*12.69,.16,.15,8);
      drum(lock,'oxide',2.95,0,side*.21,.145,.15,8);
    }
    // Leave four ports at each station. Each small harness runs through a
    // gap in the liner before entering the adjacent arm of the thrust frame.
    const z = (stations[1]-stations[0])/2;
    const gap = .72, margin = quarter/16;
    for (const [from,to] of [[.135,z-gap],[z+gap,13.5]]) {
      drum(frame,'slate',0,0,side*(from+to)/2,shell,to-from,64,shell,true);
    }
    for (let i=0; i<4; i++) {
      const panel = new CylinderGeometry(shell,shell,2*gap,14,1,true,
        i*quarter+margin,quarter-2*margin);
      frame.add(new Mesh(panel.rotateX(quarter).translate(0,0,side*z),material('slate')));
    }
  }
  batch(frame);
  return frame;
}

// Preserve the viewer's single placement and scale. Each ring owns its
// materials so a damaged ring can dim independently of its sister.
export function createReactor() {
  const reactor = new Group();
  reactor.name = 'Reactor';
  reactor.position.z = mid;
  const unit = reactorUnit();
  stations.forEach((station,i) => {
    const ring = unit.clone();
    ring.name = 'Reactor '+(i+1);
    ring.position.z = station-mid;
    reactor.add(ring);
  });
  reactor.add(housing());
  for (const assembly of reactor.children) for (const part of assembly.children) {
    part.name = assembly.name+' · '+part.material.name;
    part.material = part.material.clone();
    part.material.side = DoubleSide;
    if (part.material.name === 'ion') {
      part.material.color.setHex(0x183f74);
      part.material.emissive.setHex(0x2689de);
    }
  }
  return reactor;
}

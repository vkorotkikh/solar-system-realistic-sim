import { Group, Mesh, RingGeometry, TorusGeometry } from 'three';
import { block, drum, material } from '../battlecruiser-precursor/forms.mjs';
import layout from './layout.json' with { type: 'json' };

const { aftM: aft, lengthM: length, radiusM: radius } = layout.nacelleTank;
const mid = aft + length / 2, fore = aft + length;
const jacket = radius + .52;
// Interior faces of the throat shield and the forward coupling in drives.mjs.
const throat = 13.5, coupling = 34.9;

const liner = material('edge').clone();
liner.name = 'CO₂ liner';
liner.color.setHex(0x4f9cbd);
const insulation = material('plate').clone();
insulation.name = 'CO₂ insulation';
insulation.color.setHex(0x40888f);

function ring(g, finish, z, inner, outer) {
  const face = new Mesh(new RingGeometry(inner, outer, 32), material(finish));
  face.position.z = z;
  g.add(face);
}

function vessel(g) {
  // Leave a stand-off between the pressure vessel and the armored jacket.
  drum(g, 'edge', 0,0,mid, radius,length,32).material = liner;
  drum(g, 'slate', 0,0,mid, jacket,length+.4,32,jacket,true);
  drum(g, 'plate', 0,0,mid, .32,length,16).material = insulation;
  for (const z of [aft-.2,fore+.2]) {
    ring(g, 'steel', z, .52,jacket);
    drum(g, 'edge', 0,0,z, .56,.42,16);
  }
  for (let i=0; i<=4; i++) {
    const z = aft + i*length/4;
    drum(g, 'steel', 0,0,z, radius+.15,.29,32,radius+.15,true);
    ring(g, 'plate', z, radius+.15,jacket);
    if (i>0 && i<4) {
      drum(g, 'edge', 0,0,z-.09, radius,.18,32,radius*.76,true);
      drum(g, 'plate', 0,0,z, radius*.76,.18,32,radius*.76,true);
      drum(g, 'steel', 0,0,z, .42,.32,12);
    }
  }
}

// The winding packs bear on the outer jacket. Leave the gaps between
// them open for coolant and the insulated return to the head manifold.
function windings(g) {
  for (let i=0; i<8; i++) {
    const pack = new Group();
    pack.rotation.z = (i+.5)*Math.PI/4;
    g.add(pack);
    block(pack, 'slate', 4.72,0,mid, 1.29,2.28,length-.6);
    for (const [base,end] of [[throat,aft],[fore,coupling]]) {
      block(pack, 'plate', 4.52,0,(base+end)/2, 1.07,1.53,end-base);
    }
    for (const z of [aft+.3,mid-.3,fore-.3]) {
      block(pack, 'steel', 4.47,0,z, 1.74,2.54,.6);
      block(pack, 'edge', 5.41,0,z, .16,1.16,.33);
      for (const side of [-1,1]) block(pack, 'edge', 4.64,side*.83,z+.32, .55,.33,.06);
    }
    for (let j=0; j<8; j++) {
      const z = aft + (j+.5)*length/8;
      block(pack, 'oxide', 4.72,0,z, 1.4,2.43,.46);
    }
    block(pack, 'plate', 5.45,0,mid, .09,.51,length-1.2);
  }
}

function plumbing(g) {
  // A short axial suction path feeds the pump behind the throat shield.
  // The forward isolation valve sits against the drive coupling.
  const pump = aft-1.24, inlet = fore+1.66;
  drum(g, 'steel', 0,0,pump, 1.08,1.14,20);
  const outlet = pump-.57;
  drum(g, 'plate', 0,0,(throat+outlet)/2, .58,outlet-throat,16,.92);
  drum(g, 'plate', 0,0,pump+.72, .91,.31,16,.4);
  drum(g, 'slate', 0,0,(fore+coupling)/2+.18, .61,coupling-fore-.36,16);
  for (const z of [pump,inlet]) {
    const r = z===pump ? 1.12 : .68;
    for (const side of [-1,1]) drum(g, 'edge', 0,0,z+side*.41, r,.12,16);
    drum(g, 'oxide', 0,0,z, r,.28,16,r,true);
  }
  block(g, 'steel', -.78,0,inlet, .55,.69,.56);
  block(g, 'oxide', -1.1,0,inlet, .21,.89,.78);

  const x = 4.6, elbow = .55, bore = .21;
  for (const [z,side] of [[pump,1],[inlet,-1]]) {
    const reach = x-elbow, start = z===pump ? 1.01 : .57;
    const pipe = drum(g, 'plate', (reach+start)/2,0,z, bore,reach-start,12,bore,true);
    pipe.rotation.y = Math.PI/2;
    pipe.material = insulation;
    const bend = new Mesh(new TorusGeometry(elbow,bore,12,6,Math.PI/2), insulation);
    bend.rotation.x = -side*Math.PI/2;
    bend.position.set(reach,0,z+side*elbow);
    g.add(bend);
    for (const u of [1.46,3.64]) drum(g, 'edge', u,0,z, .29,.17,12).rotation.y = Math.PI/2;
  }
  drum(g, 'plate', x,0,(pump+inlet)/2, bore,inlet-pump-2*elbow,12,bore,true).material = insulation;
  for (const z of [aft+.3,mid,fore-.3]) {
    block(g, 'plate', 4.04,0,z, .82,.32,.35);
    drum(g, 'edge', x,0,z, .31,.38,12);
  }
}

export function nacelleTanks(g) {
  const unit = new Group();
  vessel(unit);
  windings(unit);
  plumbing(unit);
  layout.nozzles.forEach(([x,y],i) => {
    const tank = i === 0 ? unit : unit.clone();
    tank.position.set(x,y,0);
    tank.rotation.z = Math.atan2(y,x);
    g.add(tank);
  });
}

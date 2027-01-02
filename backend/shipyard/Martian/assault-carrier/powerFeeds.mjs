import { Mesh, SphereGeometry, Vector3 } from 'three';
import { block, drum, material } from '../battlecruiser-precursor/forms.mjs';
import { dorsalRun } from './dorsalPlant.mjs';
import layout from './layout.json' with { type:'json' };
import { hullScale as scale } from './scale.mjs';
import { flankPoint, railgunSeat } from './section.mjs';

const { reactors, deckOffsetM, nacelleTank } = layout;
const terminal = reactors.terminalRadius * scale;
const socket = .375 * scale;
const sideName = side => side < 0 ? 'P' : 'S';

// These centre lines also drive the damage drill. All points and outer
// radii are in physical metres from the stern, including the branches.
function route(source, target, radius, points) {
  return { id:source+'-'+target, source, target, radius, points };
}

export const powerRoutes = reactors.stations.flatMap((station, i) => {
  const source = 'reactor'+(i+1), z = station*scale;
  const side = i ? 1 : -1;
  // Opposite inboard winding packs on each nacelle. Land on the exposed
  // edge of a clamp, outside the insulated CO₂ jacket and the return line.
  const drives = layout.nozzles.map(([x,y], j) => {
    const span = Math.hypot(x,y);
    const at = (r,t,h) => [(r*x-t*y)/span,(r*y+t*x)/span,h];
    const angle = Math.PI/8, reach = 5.49;
    const clamp = nacelleTank.aftM + nacelleTank.lengthM*(i ? 1 : .5) - .3;
    return route(source,'drive'+(j+1),.23,[
      at(terminal,0,z), at(10.9,0,z),
      at((span-reach*Math.cos(angle))*scale,side*reach*Math.sin(angle)*scale,clamp*scale),
    ]);
  });

  // Fan out behind the aft tank lids, then pass above the two risers.
  // Separate shoes on the shoulder keep the jackets apart up to the race.
  const guns = [-1,1].map(s => {
    const { t, depth, z:seat } = railgunSeat;
    const bearing = (d,offset=0) => flankPoint(s,t+offset,d).map(n => n*scale);
    const foot = bearing(-1.4,-.75*i), riser = bearing(i ? 3.5 : 4.4);
    const level = seat*scale + side*.55;
    const lane = i ? 3.45 : 4.8;
    return route(source,'railgun'+sideName(s),.14,[
      [s*terminal,socket,z], [s*10.9,socket,z],
      [s*10.9,lane,z+2.5], [s*10.9,lane,68.25+i],
      [s*22.7,15.6-.9*i,layout.tankAftM*scale-1.1+.7*i],
      [...foot,78.7+i], [...riser,81.7+i], [...riser,level], [...bearing(depth),level],
    ]);
  });

  // Leave the reactor bay through separate penetrations, then follow
  // the underside of the dorsal skin to the D20 switchgear terminals.
  const ship = route(source,'ship'+sideName(side),.16,[
    [side*socket,terminal,z], [side*socket,10.9,z],
    [side*2,10.9,z+2.5], [side*2,10.9,68.25],
    [side*2,20.75,78.25], [side*2,20.75,deckOffsetM+85],
  ]);
  return [...drives,...guns,ship];
});

// Short spurs are downstream of their ship feed. Their taps lie on the
// final straight, so a hit on that common line isolates the whole side.
export const powerTaps = [-1,1].flatMap(side => {
  const suffix = sideName(side), source = 'ship'+suffix;
  const x = side*dorsalRun.x*scale;
  const y = (dorsalRun.y-dorsalRun.height/2)*scale;
  const z = deckOffsetM + layout.aftDecks[2].z + 2;
  return [
    route(source,'dorsal'+suffix,.11,[
      [side*2,20.75,81.5], [x,21.55,81.5], [x,y,81.5],
    ]),
    route(source,'D23'+suffix,.16,[
      [side*2,20.75,z], [side*3.65,19.1,z], [side*3.65,layout.aftRoom.spanY,z],
    ]),
  ];
});

const axis = new Vector3(0,0,1);
const deck = ([x,y,z]) => new Vector3(x,y,z-deckOffsetM);
const elbow = new SphereGeometry(1,10,6);

function insulation(name, color) {
  const paint = material('plate').clone();
  paint.name = name;
  paint.color.setHex(color);
  paint.emissive.copy(paint.color);
  paint.emissiveIntensity = .38;
  return paint;
}
const copper = insulation('Reactor 1 feed',0xff8947);
const blue = insulation('Reactor 2 feed',0x52caff);

// Rigid jacket between sealed bends. Ferrules and smaller support bands
// share the same local axis even on the diagonals through the shoulders.
function harness(g,{id,source,radius,points}) {
  const jacket = source==='reactor1' || source==='shipP' ? copper : blue;
  let a = deck(points[0]);
  for (let i=1; i<points.length; i++) {
    const b = deck(points[i]);
    const direction = b.clone().sub(a);
    const length = direction.length();
    direction.normalize();
    function part(finish, distance, r, h) {
      const c = a.clone().addScaledVector(direction,distance);
      const mesh = drum(g,finish,c.x,c.y,c.z,r,h,10);
      mesh.quaternion.setFromUnitVectors(axis,direction);
      return mesh;
    }
    const cable = part('plate',length/2,radius,length);
    cable.name = id;
    cable.material = jacket;
    for (const d of [radius*1.6,length-radius*1.6]) {
      part('steel',d,radius*1.21,radius*1.9);
      part('edge',d,radius*1.27,radius*.47);
    }
    const spans = Math.ceil(length/6);
    for (let j=1; j<spans; j++) {
      const d = j*length/spans;
      part('slate',d,radius*1.4,.32);
      part('edge',d,radius*1.43,.086);
    }
    if (i<points.length-1) {
      const fitting = new Mesh(elbow,material('edge'));
      fitting.position.copy(b);
      fitting.scale.setScalar(radius*1.04);
      g.add(fitting);
    }
    a = b;
  }
}

// Contactors and removable covers bolt up to the inner face of the
// dorsal liner. The isolation handles face toward the central service gap.
function disconnect(g,point) {
  const {x,y,z} = deck(point);
  const side = Math.sign(x);
  block(g,'steel',x,y+.45,z,.4,.26,.72);
  block(g,'slate',x,y,z,.64,.68,.94);
  for (const d of [-.38,.38]) block(g,'edge',x,y,z+d,.68,.7,.07);
  block(g,'plate',x-side*.33,y,z,.07,.61,.62);
  block(g,'black',x-side*.38,y,z,.06,.41,.48);
  block(g,'oxide',x-side*.44,y-.06,z,.08,.13,.3);
  block(g,side<0 ? 'hot' : 'ion',x-side*.42,y+.103,z,.04,.056,.24);
}

export function powerFeeds(g) {
  for (const line of powerRoutes) {
    harness(g,line);
    if (line.target.startsWith('ship')) disconnect(g,line.points.at(-1));
  }
  for (const tap of powerTaps) {
    harness(g,tap);
    disconnect(g,tap.points[0]);
  }
}

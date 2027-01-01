import {
  BufferGeometry, Color, DoubleSide, Group, InstancedMesh, LineBasicMaterial, LineLoop, Matrix4, Mesh,
  MeshBasicMaterial, PlaneGeometry, Shape, ShapeGeometry, Vector2,
} from 'three';
import { block } from '../battlecruiser-precursor/forms.mjs';
import { carrierDecks, flankLifts, isAftDeck } from './deckTour.mjs';
import { aftRoom } from './aftHull.mjs';
import { dorsalRoom, dorsalOutline } from './dorsalRooms.mjs';
import { clipSector, pressureZones, sectorPlans } from './compartments.mjs';
import layout from './layout.json' with { type: 'json' };
import { marineHall } from './marineHallLayout.mjs';

const slab = .24, aftHatch = 4.14;
const zoneIndex = deck => pressureZones.findIndex(zone => zone.decks.includes(deck.id));
const zoneEnd = deck => pressureZones[zoneIndex(deck)].decks.at(-1) === deck.id;

// The transverse slabs already isolate adjacent decks. At a zone boundary
// fit a second seal around each lift. The split leaves retract into the
// sill, inside the shaft casing but short of the guides and car shoes.
function collars(g, deck) {
  const z = deck.z-slab/2;
  // On the aft landings the black door backs already bridge the slab.
  const run = isAftDeck(deck) ? 3.71 : 3.90;
  for (const {side, width} of flankLifts) {
    const half = width/2 + .32;
    for (const [paint,u,d,h] of [['steel',.03,.04,.21],['oxide',.005,.01,.13]]) {
      block(g,paint,side*(1.95+u),0,z,d,run,h);
      block(g,paint,0,side*(1.95+u),z,4,d,h);
    }
    for (const hand of [-1,1]) {
      block(g,'steel',side*21.84,hand*(half+.24),z,2.22,.22,.22);
      block(g,'oxide',side*21.84,hand*(half+.11),z,2,.04,.14);
    }
    block(g,'oxide',side*23.53,0,z,.06,2*half,.14);
  }
}

// Apertures along a sector cut, in deck metres. Span only the open lanes.
// The cabin walls, equipment bays and armored CIC already have partitions.
function passages(deck, cut) {
  const center = half => [[-half,half]];
  const wings = (a,b) => [[-b,-a],[a,b]];
  if (isAftDeck(deck)) return center(aftHatch);
  switch (deck.id) {
    case 'D01': return [...center(5.4), ...wings(6.6,19.38)];
    case 'D02': return center(cut < 0 ? 3.86 : 19.38);
    case 'D05': return cut < 0 ? [[-14.27,11.4]] : [[-2.38,13.5]];
    case 'D06': return [...center(3.2), ...wings(16.38,19.38)];
    case 'D07': return center(19.38);
    case 'D08': return center(3.18);
    case 'D09': {
      const lobby = [-4.58,-2.19];
      return cut < 0 ? [lobby,[5.46,6.94]] : [lobby];
    }
    case 'D10': return cut < 0 ? center(19.38) : [...center(3.7), ...wings(4.23,19.38)];
    case 'D11': case 'D12': return [...center(2.08), ...wings(4.14,7.98)];
    case 'D13': return [[-4.49,cut < 0 ? 2.08 : 9.7]];
    case 'D19': return [[-2.16,cut < 0 ? 3.96 : 12.18]];
    case 'D20': return [[-14.26,-7.06],[-4.98,2.2]];
    default: return [...center(1.72), ...wings(7.11,9.09)];
  }
}

// The aft arms are open stores. Fixed returns carry the jambs on the
// inboard faces. Leave the live D23 feeder in its original roof gland.
function aftReturns(g,deck,y) {
  const {armX} = layout.aftRoom, top = deck.height-slab;
  for (const s of [-1,1]) {
    const wall = (a,b,lo,hi) =>
      block(g,'steel',s*(a+b)/2,y,deck.z+(lo+hi)/2,b-a,.14,hi-lo);
    if (deck.id === 'D23') {
      wall(aftHatch,armX,0,2.942);
      wall(aftHatch,4.49,2.942,top);
      wall(4.81,armX,2.942,top);
    } else wall(aftHatch,armX,0,top);
    const x = s*(aftHatch+.14);
    block(g,'slate',x,y,deck.z+top/2,.28,.32,top);
    for (const f of [-1,1]) {
      block(g,'oxide',x,y+f*.17,deck.z+1.44,.12,.02,2.68);
      block(g,'black',x,y+f*.19,deck.z+1.37,.22,.03,.41);
      block(g,'ion',x,y+f*.21,deck.z+1.47,.12,.01,.054);
    }
  }
}

const shutterHead = deck => deck.id === 'D09' ? 2.68 : deck.height-slab;

// A pressure shutter rolls down from each cassette into the recessed
// black channel. The CIC uses the underside of its own lower armored roof.
function shutter(g, deck, axis, cut, a, b) {
  const alongX = axis === 'y', mid = (a+b)/2, span = b-a;
  const head = shutterHead(deck);
  const rail = (paint, u, v, h, width, depth, thickness) =>
    block(g,paint,alongX ? u : cut+v,alongX ? cut+v : u,deck.z+h,
      alongX ? width : depth,alongX ? depth : width,thickness);
  // Narrow the sill beside the raised cabin passage treads.
  const cabin = layout.watchDecks.includes(deck.z) || layout.crewDecks.includes(deck.z);
  const tread = cabin && Math.abs(mid)>7 ? .09 : .2;
  // The D20 catwalk has an existing crossing strip at y = −2.71 m.
  const runs = deck.id === 'D20' && b > 0 ? [[a,-2.745],[-2.675,b]] : [[a,b]];
  for (const [lo,hi] of runs) {
    const center = (lo+hi)/2;
    rail('steel',center,0,.003,hi-lo,tread,.006);
    rail('black',center,0,.008,hi-lo,tread*.45,.004);
    for (const s of [-1,1]) rail('oxide',center,s*tread*.38,.008,hi-lo,tread*.15,.004);
  }
  rail('slate',mid,0,head-.076,span,.244,.152);
  rail('black',mid,0,head-.161,span,.106,.018);
  for (const side of [-1,1]) {
    rail('edge',mid,side*.085,head-.166,span,.056,.028);
    const end = mid + side*(span/2-.16);
    rail('steel',end,0,head-.105,.32,.26,.21);
    rail('ion',end,0,head-.218,.18,.095,.016);
  }
}

export function pressureSeals(g, pressureRoom) {
  // Retain the exact beveled outline for the optional inspector layer.
  g.userData.pressureRoom = pressureRoom;
  for (const deck of carrierDecks) {
    if (zoneEnd(deck) && deck !== carrierDecks.at(-1)) collars(g,deck);
    const {axis,cuts} = sectorPlans[deck.id];
    for (const cut of cuts) {
      if (isAftDeck(deck)) aftReturns(g,deck,cut);
      for (const [a,b] of passages(deck,cut)) shutter(g,deck,axis,cut,a,b);
    }
  }
}

const cool = [0x55beff, 0x50e9c1, 0xa895ff, 0x8fddff];
const shut = 0xffb348, breach = 0xff4239;
const fill = {transparent:true, depthTest:false, depthWrite:false};
const paint = (opacity, color) => new MeshBasicMaterial({
  ...fill, opacity, color, side:DoubleSide, forceSinglePass:true,
});

// Diagnostics render through the contents of a room, but obey the viewer's
// clipping planes. They never become targets for picking or wireframes.
function layer(parent, mesh, order) {
  mesh.raycast = () => {};
  mesh.renderOrder = order;
  mesh.userData.sealOverlay = true;
  parent.add(mesh);
  return mesh;
}

function outlines(deck, room) {
  const {axis,cuts,dorsal,hall} = sectorPlans[deck.id];
  const coordinate = axis === 'x' ? 0 : 1;
  let rest = room.map(p => p.toArray());
  const faces = [];
  for (const cut of cuts) {
    faces.push(clipSector(rest,coordinate,cut,-1));
    rest = clipSector(rest,coordinate,cut,1);
  }
  faces.push(rest);
  const shapes = faces.map(face => face.map(([x,y]) => new Vector2(x,y)));
  if (dorsal) shapes.push(dorsalOutline);
  if (hall.length) {
    // Follow the starboard edges inboard, then return along the port edges.
    const side = hall.flatMap(({points}) => points.slice(1,3));
    const port = side.toReversed().map(([x,y]) => [-x,y]);
    shapes.push([...side,...port].map(([x,y]) => new Vector2(x,y)));
  }
  return shapes;
}

function planLayer(parent, deck, shapes) {
  const plan = new Group();
  plan.position.z = deck.z+.025;
  parent.add(plan);
  const faces = shapes.map((outline,i) => {
    const face = layer(plan,new Mesh(new ShapeGeometry(new Shape(outline)),paint(.26,cool[i])),10);
    face.name = deck.id+'-'+(i+1);
    const border = new LineLoop(new BufferGeometry().setFromPoints(outline),
      new LineBasicMaterial({...fill,color:cool[i]}));
    layer(face,border,11);
    return {face,border};
  });
  return {plan,faces};
}

// Locate the visible span on the actual port/starboard slice. Each arm
// of the aft cross narrows as soon as the plane leaves the lift aisle.
function spanAt(outline, x) {
  let low = Infinity, high = -Infinity;
  for (const [i,a] of outline.entries()) {
    const b = outline[(i+1)%outline.length];
    if (a.x === b.x || (a.x-x)*(b.x-x) > 0) continue;
    const y = a.y + (b.y-a.y)*(x-a.x)/(b.x-a.x);
    low = Math.min(low,y);
    high = Math.max(high,y);
  }
  return [low,high];
}

export function createSealOverlay(decks) {
  const hull = decks.getObjectByName('Pressure decks and lift');
  const overlay = new Group();
  overlay.name = 'Pressure zones';
  overlay.visible = false;
  hull.add(overlay);
  const levels = carrierDecks.map(deck => {
    const room = isAftDeck(deck) ? aftRoom : hull.userData.pressureRoom;
    const shapes = outlines(deck,room);
    const {axis,dorsal,cuts,hall} = sectorPlans[deck.id];
    // Port, midships and starboard project onto the same side elevation.
    // Report all three there, even if the breach is behind the cut plane.
    const rows = axis === 'y' ? shapes.map((outline,i) => ({outline,start:i,end:i+1}))
      : [{outline:room,start:0,end:cuts.length+1}];
    if (dorsal) rows.push({outline:dorsalOutline,start:cuts.length+1,end:shapes.length});
    for (const {points,height} of hall) {
      const outline = points.map(([x,y]) => new Vector2(x,y));
      rows.push({outline,height,start:shapes.length-1,end:shapes.length});
    }
    return {deck,shapes,rows,color:cool[zoneIndex(deck)%cool.length]};
  });

  // Batch the side elevation and its seam lines. One hit can change
  // several decks at once, without changing any of the Walk colliders.
  const count = levels.reduce((n,level) => n+level.rows.length,0);
  const plane = new PlaneGeometry();
  const band = layer(overlay,new InstancedMesh(plane,paint(.24,0xffffff),count),10);
  const rim = layer(overlay,new InstancedMesh(plane,paint(.94,0xffffff),count),11);
  const matrix = new Matrix4(), color = new Color();
  for (const mesh of [band,rim]) mesh.frustumCulled = false;
  const gate = paint(.68,shut);
  const shutters = [];
  for (const {deck} of levels) {
    const {axis,cuts,dorsal,hall} = sectorPlans[deck.id];
    const add = (axis,cut,a,b,height,left,right) => {
      const door = layer(overlay,new Mesh(plane,gate),12);
      door.scale.set(b-a,height,1);
      const mid = (a+b)/2;
      const alongX = axis === 'y';
      door.position.set(alongX ? mid : cut,alongX ? cut : mid,deck.z+height/2);
      door.rotation.set(Math.PI/2,0,alongX ? 0 : Math.PI/2,'ZYX');
      const sill = layer(overlay,new Mesh(plane,gate),12);
      sill.scale.set(alongX ? b-a : .24,alongX ? .24 : b-a,1);
      sill.position.set(door.position.x,door.position.y,deck.z+.026);
      shutters.push({deck,door,sill,left:deck.id+'-'+left,right:deck.id+'-'+right});
    };
    for (const [i,cut] of cuts.entries()) {
      for (const [a,b] of passages(deck,cut)) {
        add(axis,cut,a,b,shutterHead(deck),i+1,i+2);
      }
    }
    if (dorsal) add('y',dorsalRoom.wallY+.16,-1.2,1.2,2.78,2,4);
    if (hall.length) {
      const {innerY,gateHalf,gateHead,dockY,dockHalf,dockHead} = marineHall;
      add('y',(innerY-dorsalRoom.wallY)/2,-gateHalf,gateHalf,gateHead,2,4);
      add('y',dockY,-dockHalf,dockHalf,dockHead,4,4);
    }
  }

  function show(mode, model, x = 0) {
    overlay.visible = !!mode;
    if (!mode) return;
    const states = new Map(model?.isolation?.sectors.map(s => [s.id,s]));
    const section = mode === 'section';
    band.visible = rim.visible = section;
    band.count = rim.count = 0;
    function stripe(mesh,a,b,z,height,hex) {
      matrix.makeRotationY(Math.PI/2).scale({x:height,y:b-a,z:1}).setPosition(x+.005,(a+b)/2,z);
      mesh.setMatrixAt(mesh.count,matrix);
      mesh.setColorAt(mesh.count++,color.setHex(hex));
    }
    for (const level of levels) {
      const {deck,shapes,rows,color} = level;
      if (level.plan) level.plan.visible = deck.id === mode;
      if (!section && deck.id !== mode) continue;
      if (!section) {
        if (!level.plan) Object.assign(level,planLayer(overlay,deck,shapes));
        for (const [i,{face,border}] of level.faces.entries()) {
          const state = states.get(face.name);
          const hex = state?.health < 1 ? breach : state?.sealed ? shut : cool[i];
          face.material.color.setHex(hex);
          border.material.color.setHex(state?.sealed ? shut : hex);
        }
        continue;
      }
      for (const {outline,start,end,height=deck.height-slab} of rows) {
        const [a,b] = spanAt(outline,x);
        if (!(b > a)) continue;
        let closed = false, damaged = false;
        for (let i=start; i<end; i++) {
          const s = states.get(deck.id+'-'+(i+1));
          closed ||= s?.sealed;
          damaged ||= s?.health < 1;
        }
        stripe(band,a,b,deck.z+height/2,height,damaged ? breach : closed ? shut : color);
        if (closed || zoneEnd(deck)) stripe(rim,a,b,deck.z-slab/2,closed ? .5 : slab,closed ? shut : color);
      }
    }
    for (const {door,sill,deck,left,right} of shutters) {
      door.visible = sill.visible = (section || deck.id === mode) &&
        !!(states.get(left)?.sealed || states.get(right)?.sealed);
    }
    for (const mesh of [band,rim]) if (mesh.count) {
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
    }
  }
  return {show};
}

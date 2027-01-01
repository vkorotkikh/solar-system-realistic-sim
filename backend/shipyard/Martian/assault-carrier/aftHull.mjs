import { ExtrudeGeometry, Mesh, Path, PlaneGeometry, Shape, ShapeGeometry, Vector2 } from 'three';
import { block, material } from '../battlecruiser-precursor/forms.mjs';
import { carrierDecks, flankLifts, isAftDeck } from './deckTour.mjs';
import layout from './layout.json' with { type: 'json' };

const { armX, armY, spanX, spanY, roof, wall } = layout.aftRoom;
const sides = [-1, 1], slab = .24;
const levels = carrierDecks.filter(isAftDeck);
const bottom = levels.at(-1).z;
const engineering = carrierDecks.find(deck => deck.id === 'D20').z;
const vents = [
  { axis:4.6, level:3.04, riser:4.6, branch:85.25, finish:'edge' },
  { axis:2.8, level:.5, riser:6.2, branch:84.24, finish:'slate' },
];

// Inner faces, counterclockwise. Walk uses the same corners for the lining
// and the collision boundary around the four tank recesses.
export const aftRoom = [
  [-armX,-spanY], [armX,-spanY], [armX,-armY], [spanX,-armY],
  [spanX,armY], [armX,armY], [armX,spanY], [-armX,spanY],
  [-armX,armY], [-spanX,armY], [-spanX,-armY], [-armX,-armY],
].map(([x,y]) => new Vector2(x,y));

function bulkheads(g) {
  const base = bottom-slab, mid = (base+roof)/2, height = roof-base;
  for (const sign of sides) {
    block(g,'plate',0,sign*(spanY+wall/2),mid,2*(armX+wall),wall,height);
    for (const hand of sides) {
      block(g,'plate',sign*(armX+wall/2),hand*(armY+spanY)/2,mid,wall,spanY-armY,height);
      block(g,'plate',sign*((armX+spanX)/2+wall),hand*(armY+wall/2),mid,spanX-armX,wall,height);
    }
  }
  // Leave the full door width between the returns. Each landing supplies
  // its own header up to the next sill, including the one at the roof.
  for (const {side,width} of flankLifts) {
    const x = side*(spanX+wall/2), half = width/2;
    for (const hand of sides) {
      block(g,'plate',x,hand*(armY+half)/2,mid,wall,armY-half,height);
    }
    block(g,'steel',x,0,bottom-slab/2,wall,width,slab);
    block(g,'steel',x,0,engineering-slab/2,wall,width,slab);
  }
}

function centralShaft(g) {
  const mid = (bottom+engineering)/2, run = engineering-bottom;
  const gap = engineering-slab-roof;
  for (const side of sides) {
    // Meet the existing guide rails at D20. The sealed sleeve crosses the
    // machinery well without extending the pressure room above its roof.
    block(g,'slate',side*1.835,0,mid,.23,3.8,run);
    for (const hand of sides) block(g,'edge',side*1.65,hand*1.45,mid,.14,.22,run);
    block(g,'plate',side*2.08,0,roof+gap/2,.16,4,gap);
    block(g,'plate',0,side*2.08,roof+gap/2,4.32,.16,gap);
  }
  block(g,'slate',0,0,bottom-slab/2,4,4,slab);
}

// Step the supply duct down to the lower dorsal wall. Turn the return
// underneath it, leaving a clear slot for the D23 electrical feed.
export function aftAir(g) {
  const front = spanY+wall, y = front+.39;
  for (const side of sides) {
    for (const {axis,level,riser,branch,finish} of vents) {
      const x = side*axis, oldX = side*riser;
      const start = bottom+level-.32, end = branch-.39;
      const back = 15.55 + (axis === riser ? .39 : -.39);
      block(g,finish,x,y,(start+end)/2,.8,.78,end-start);
      block(g,finish,x,(front+back)/2,branch,.8,back-front,.78);
      if (axis !== riser) block(g,finish,(x+oldX)/2,15.55,branch,Math.abs(x-oldX)+.8,.78,.78);
      block(g,finish,oldX,15.55,(branch+.39+engineering)/2,.8,.78,engineering-branch-.39);
      for (const {z} of levels) block(g,'steel',x,y+.03,z+level,.9,.84,.52);
    }
  }
}

const blade = new PlaneGeometry(.86,.045);
function grille(g,x,z) {
  block(g,'slate',x,spanY+wall/2-.01,z,.94,wall+.02,.46);
  block(g,'black',x,spanY-.03,z,.9,.06,.42);
  for (let row=-2; row<=2; row++) {
    const slat = new Mesh(blade,material('edge'));
    slat.position.set(x,spanY-.075,z+row*.076);
    slat.rotation.x = Math.PI/4;
    slat.userData.walkSurface = true;
    g.add(slat);
  }
}

// The painted lines turn around the central shaft and stop at each sill.
function aftLanes() {
  const x = spanX-.42, y = spanY-.36, turn = armX-.4;
  const stripe = [
    [x,1.48],[turn,1.48],[turn,4.48],[turn-.32,4.8],[1.48,4.8],[1.48,y],
    [1.57,y],[1.57,4.89],[turn-.28,4.89],[turn+.09,4.52],[turn+.09,1.57],[x,1.57],
  ];
  const shapes = [];
  for (const s of sides) for (const f of sides) {
    shapes.push(new Shape(stripe.map(([u,v]) => new Vector2(s*u,f*v))));
  }
  return new ShapeGeometry(shapes);
}

export function aftHull(g, {liftLanding, flankLanding}) {
  bulkheads(g);
  centralShaft(g);
  const floor = new Shape(aftRoom);
  floor.holes.push(new Path([[-2,-2],[-2,2],[2,2],[2,-2]].map(([x,y]) => new Vector2(x,y))));
  const plate = new ExtrudeGeometry(floor, {depth:slab, bevelEnabled:false});
  const lanes = aftLanes();
  for (const z of [roof, ...levels.map(level => level.z)]) {
    const deck = new Mesh(plate, material('steel'));
    deck.position.z = z-slab;
    g.add(deck);
  }
  for (const {z,height} of levels) {
    const paint = new Mesh(lanes,material('oxide'));
    paint.position.z = z+.009;
    paint.userData.walkSurface = true;
    g.add(paint);
    for (const lift of flankLifts) flankLanding(g,lift,z,height);
    for (const side of sides) {
      liftLanding(g,side,z,height-slab);
      block(g,'black',0,side*1.9,z+height-slab/2,3.96,.09,slab);
      for (const {axis,level} of vents) grille(g,side*axis,z+level);
    }
  }
}

import { DoubleSide, ExtrudeGeometry, Group, Mesh, Path, PlaneGeometry, RingGeometry, Shape, Vector2, Vector3 } from 'three';
import { block, drum, loft, material } from '../battlecruiser-precursor/forms.mjs';
import { marines, quarters } from './habitation.mjs';
import { training } from './training.mjs';
import { boardingTrainer } from './trainerModel.mjs';
import { commons } from './commons.mjs';
import { launchPlant } from './launchPlant.mjs';
import { nacelleTanks } from './nacelleTanks.mjs';
import { transferPlant } from './transferPlant.mjs';
import { sidePlant } from './sidePlant.mjs';
import { sideLifts } from './sideLifts.mjs';
import { forwardStores } from './forwardStores.mjs';
import { dorsalPlant } from './dorsalPlant.mjs';
import { marinePrep } from './marinePrep.mjs';
import { operations, flightControl } from './operations.mjs';
import { infirmary } from './medical.mjs';
import { trainerAccess } from './trainerAccess.mjs';
import { coolingPlant } from './coolingPlant.mjs';
import { airDistribution, freshwaterFeed } from './airDistribution.mjs';
import { freshwater } from './freshwater.mjs';
import { lifeSupport } from './lifeSupport.mjs';
import { localSupport } from './localSupport.mjs';
import { support } from './support.mjs';
import { engineering, engineeringFloor } from './engineering.mjs';
import { engineeringPlant } from './engineeringPlant.mjs';
import { angle, flankPoint, podSlot, podT } from './section.mjs';
import { hullScale } from './scale.mjs';
import { carrierDecks, flankLifts } from './deckTour.mjs';
import layout from './layout.json' with { type: 'json' };

const sides = [-1, 1];
const deckZ = station => station * hullScale - layout.deckOffsetM;
const cap = 172;
// The forward Chariot and its neighboring pod share the taller CIC deck.
const boardingDeck = z => carrierDecks.find(deck => deck.z <= z);
function lockHeight(z) {
  const deck = boardingDeck(z);
  return deck.z + deck.height / 2;
}

// Inner faces in deck coordinates, shared with the cabin lining. Leave a
// service gap between the bevels and the outer armor at both shoulders.
const halfWidth = 19.68, halfHeight = 14.57, topWidth = 16.2, wall = .32;
const knuckle = halfHeight - (halfWidth - topWidth) / Math.tan(angle);
export const pressureRoom = [
  [-halfWidth, -halfHeight], [halfWidth, -halfHeight],
  [halfWidth, knuckle], [topWidth, halfHeight],
  [-topWidth, halfHeight], [-halfWidth, knuckle],
].map(([x, y]) => new Vector2(x, y));

function ring(group, finish, x, y, z, inner, outer) {
  const mesh = new Mesh(new RingGeometry(inner, outer, 32), material(finish));
  mesh.position.set(x, y, z);
  group.add(mesh);
}

// A cut exposes both faces of a floor or pressure shell. Keep the cabin
// finishes separate so the exterior stays single-sided and weathered.
function compartment(ship, name, build, fittings = false) {
  const group = new Group();
  group.name = name;
  group.userData.interior = true;
  group.userData.fittings = fittings;
  build(group);
  const finishes = new Map();
  group.traverse(part => {
    if (!part.isMesh) return;
    const source = part.material;
    if (!finishes.has(source)) {
      const paint = source.clone();
      paint.name = 'Interior · ' + source.name;
      paint.side = DoubleSide;
      finishes.set(source, paint);
    }
    part.material = finishes.get(source);
  });
  ship.add(group);
}

// Shipyard stations follow the exterior drawing. Deck furniture, hatches
// and crew clearances stay in metres relative to the pressure vessel.
function hullSection(build) {
  return group => {
    group.scale.setScalar(hullScale);
    group.position.z = -layout.deckOffsetM;
    build(group);
  };
}

function tankage(g) {
  const { tankAftM: aft, tankLengthM: length, tankRadiusM: radius, tankAxes } = layout;
  const mid = aft + length / 2;
  const liner = material('edge').clone();
  liner.name = 'CO₂ liner';
  liner.color.setHex(0x4f9cbd);
  for (const [x, y] of tankAxes) {
    drum(g, 'edge', x, y, mid, radius, length, 32).material = liner;
    // The transverse slice exposes the standpipe and annular baffles.
    drum(g, 'slate', x, y, mid, .8, length, 12);
    for (let i = 0; i <= 4; i++) {
      const z = aft + i * length / 4;
      drum(g, 'steel', x, y, z, radius + .13, .6, 32, radius + .13, true);
      if (i > 0 && i < 4) {
        ring(g, 'edge', x, y, z, radius * .7, radius);
        drum(g, 'steel', x, y, z, radius*.7, .37, 32, radius*.7, true);
      }
    }
    for (const sign of sides) {
      const line = x + Math.sign(x) * 7.35;
      drum(g, sign > 0 ? 'oxide' : 'edge', line, y + sign, mid, .65, length + 2, 10);
      for (const z of [aft, aft + length]) {
        block(g, 'steel', x, y + sign * 5.3, z, 12.1, 2.1, .58);
      }
    }
  }
  // Central power trunk and clamped ribs between the four pressure vessels.
  const end = aft + length, base = 53; // Fixed thrust frame behind the shortened tanks.
  drum(g, 'black', 0, 0, (base+end)/2, 5.1, end-base);
  drum(g, 'edge', 0, 0, (base+end)/2, 2.6, end-base);
  for (let i = 0; i < 7; i++) {
    const z = aft + (i + .5) * length / 7;
    drum(g, 'oxide', 0, 0, z, 5.48, 1.9);
    drum(g, 'hot', 0, 0, z, 5.5, .16);
    for (const side of sides) block(g, 'steel', side * 12, 0, z, 13, 1.4, 1.15);
  }
}

// Reduce the trunk to the diameter of the exposed head under D20. The
// fixed pump skids draw off-centre on the enlarged tank lids. Two short
// doglegs carry the discharge and relief lines out to the armored risers.
function machinery(g) {
  engineeringPlant(g);
  const tankTop = deckZ(layout.tankAftM + layout.tankLengthM);
  const taper = 84.24;
  drum(g, 'black', 0, 0, (tankTop+taper)/2, 5.1*hullScale, taper-tankTop, 32, 5.1);
  drum(g, 'black', 0, 0, (taper+85.75)/2, 5.1, 85.75-taper, 32);
  for (const [x, y] of layout.tankAxes) {
    const sx = Math.sign(x), sy = Math.sign(y);
    for (const [v, r] of [[y,.8], [sy*3.77,.453]]) {
      drum(g, 'steel', x, v, (tankTop+84)/2, r, 84-tankTop, 24);
    }
    for (const sign of sides) {
      const u = x + sx*7.35, v = y + sign;
      const start = new Vector3(u, v, 84.52);
      const end = new Vector3(u*hullScale, v*hullScale, 84.52);
      const run = end.clone().sub(start);
      const mid = start.clone().lerp(end,.5);
      const pipe = drum(g, sign*sy>0 ? 'edge' : 'oxide', mid.x, mid.y, mid.z, .37, run.length(), 12);
      pipe.quaternion.setFromUnitVectors(new Vector3(0,0,1), run.normalize());
      drum(g, 'steel', u, v, 84.66, .61, .68, 16);
      drum(g, 'plate', end.x, end.y, mid.z, .69, .91, 16);
    }
  }
}

// Keep the fusion fuel in independent insulated vessels in the unoccupied
// service spaces, outboard of the four CO₂ tanks and clear of their risers.
// Amber end bands distinguish these vessels in the transverse cutaway.
function reactorFuel(g) {
  const mid = 70; // Reactor bottles stay on their original mounts.
  for (const side of sides) for (const face of sides) {
    const x = side * 20, y = face * 3.6;
    drum(g, 'slate', x, y, mid, 1.78, 17, 24, 1.78, true);
    drum(g, 'oxide', x, y, mid, 1.45, 17, 24);
    for (const dz of [-8, -4, 0, 4, 8]) {
      ring(g, 'steel', x, y, mid + dz, 1.45, 1.8);
      drum(g, 'edge', x, y, mid + dz, 1.86, .25, 24, 1.86, true);
      block(g, 'plate', x, y / 4, mid + dz, .54, 1.84, .32);
    }
    for (const end of sides) {
      const z = mid + end * 8.5;
      drum(g, 'steel', x, y, z, 1.76, .28, 24);
      drum(g, 'hot', x, y, z + end * .2, 1.42, .14, 24, 1.42, true);
      drum(g, 'slate', x, y, z + end * .42, 1.24, .74, 24);
      drum(g, 'edge', x, y, z + end * .92, .6, .32, 12);
    }
    drum(g, 'oxide', x, y, mid - 12, .26, 5, 12);
  }
}

function framing(g) {
  // The pressure hull bears on saddles at the chines. Feed and return lines
  // run outside the quarters, clear of the radial pod transfer passages.
  for (const side of sides) {
    // The trainer spans hull stations 124.4–136.7. Shift only the
    // keel crossbeam at 130 to clear its roof and leave the chines intact.
    for (const [x, y, pitch] of [[21.75, 5, .75], [23, -10.55, 1], [19, -16.8, 1]]) {
      for (const i of sides) {
        drum(g, i < 0 ? 'oxide' : 'edge', (x + i * pitch) * side, y, 129, .73, 86, 12);
      }
    }
    const root = (halfWidth+wall)/hullScale;
    const keel = (halfHeight+wall)/hullScale;
    for (const z of [86, 94, 106, 118, 130, 142, 150, 152, 166, 171]) {
      for (const [y, end] of [[3.55,24],[-9.05,26.2]]) {
        block(g, 'plate', side * (root+end)/2, y, z, end-root, .97, .88);
        block(g, 'edge', side * (root+.36), y, z, .72, 2.22, 1.19);
      }
      block(g, 'slate', side * 12.45, -(keel+18.99)/2, z === 130 ? 138 : z, 15.6, 18.99-keel, .88);
      block(g, 'edge', side * 21.73, -14.77, z, 5.72, .83, .88, side * 1.01);
      block(g, 'steel', side * 21.45, 7.2, z, 3.9, .73, .88, -side * (Math.PI / 2 - angle));
    }
  }
}

// Paint, luminaires and the blades of a grille need just one face. The
// linework sits above the 4 mm walking surface without forming a curb.
const sheet = new PlaneGeometry();
function face(g, finish, x, y, z, width, height, pitch = 0) {
  const panel = new Mesh(sheet, material(finish));
  panel.position.set(x, y, z);
  panel.scale.set(width, height, 1);
  panel.rotation.x = pitch;
  panel.userData.walkSurface = true;
  g.add(panel);
  return panel;
}

// A shallow pressing with clipped corners and a drawn bevel. The large
// rear face sits inside the door gasket, clear of the moving car.
function pressing(g, finish, x, y, z, width, height, depth, cut, angle = 0) {
  const plate = loft(g, finish, [
    [0, 0, 0, width/2, height/2, cut],
    [Math.abs(depth), 0, 0, width/2-.025, height/2-.025, cut],
  ]);
  plate.position.set(x, y, z);
  plate.rotation.set(-Math.sign(depth)*Math.PI/2,0,angle,'ZYX');
  plate.userData.walkSurface = true; // Within the closed shaft or hatch.
}

function liftLanding(g, side, z, height) {
  // The doors meet the walk-mode shaft closure at |y| = 1.925 m. Keep
  // every jamb inside the same 4 m opening, even by the infirmary.
  const y = d => side*d, pitch = -side*Math.PI/2;
  block(g,'black',0,y(1.9),z+height/2,3.96,.09,height);
  block(g,'slate',0,y(1.958),z+(2.56+height)/2,3.9,.056,height-2.56);
  face(g,'lamp',0,y(1.988),z+2.632,2.49,.049,pitch);
  face(g,'steel',0,y(1.989),z+3.27,3.85,.12,pitch);
  for (const hand of sides) {
    const x = hand*.648;
    pressing(g,'steel',x,y(1.94),z+1.286,1.269,2.49,side*.028,.153);
    face(g,'oxide',x,y(1.97),z+1.081,1.212,.095,pitch);
    face(g,'slate',x,y(1.97),z+.292,1.147,.22,pitch);
    block(g,'steel',hand*1.652,y(1.94),z+1.273,.61,.107,2.546);
    face(g,'edge',hand*1.385,y(1.995),z+1.3,.045,2.37,pitch);
    face(g,'black',hand*1.63,y(1.996),z+1.329,.208,.525,pitch);
    face(g, hand === side ? 'lamp' : 'oxide',hand*1.63,y(1.998),z+1.455,.125,.041,pitch);
    face(g,'edge',hand*1.63,y(1.998),z+1.241,.117,.104,pitch);
  }
  // Recess the side service covers between the guides. A pair of high
  // visibility catches marks the removable panel from either passage.
  pressing(g,'steel',side*1.94,0,z+1.47,3.38,2.49,side*.035,.247,-Math.PI/2);
  const trim = (finish,dy,h,w,length) => {
    const strip = face(g,finish,side*1.979,dy,z+h,w,length);
    strip.rotation.set(pitch,0,-Math.PI/2,'ZYX');
  };
  for (let i = 0; i < 3; i++) trim('black',0,2.17+i*.097,2.17,.053);
  trim('slate',0,.52,2.35,.11);
  for (const dy of [-1.35,1.35]) {
    trim('black',dy,1.47,.155,.56);
    block(g,'oxide',side*1.984,dy,z+1.47,.029,.051,.375);
  }
  // Tall pressure decks have an extra run of insulated service covers.
  if (height > 4) for (const x of [-1.24,0,1.24]) {
    pressing(g,'slate',x,y(1.98),z+(height+3.46)/2,1.19,height-3.63,side*.019,.17);
  }
}

// Angle the cable cover into the ceiling instead of ending the pressure
// wall at a hard right angle. Leave room above the Chariot hatch lights.
function cornice(g, z, transfer) {
  for (const [i,a] of pressureRoom.entries()) {
    const b = pressureRoom[(i+1) % pressureRoom.length];
    const along = b.clone().sub(a).normalize();
    const center = a.clone().lerp(b,.5).addScaledVector(new Vector2(-along.y,along.x),.138);
    const split = i === 0 && transfer;
    const span = a.distanceTo(b);
    const width = split ? span/2-1.76 : span;
    for (const x of split ? [-1,1] : [0]) {
      const c = center.clone().addScaledVector(along,x*(span-width)/2);
      const cover = block(g,'slate',c.x,c.y,z-.138,width,.308,.082);
      cover.rotation.set(Math.PI/4,0,along.angle(),'ZYX');
    }
  }
}

// A closed pair of pressure doors at each stop. The portal interrupts
// the shell, with a full-depth sill and reveal back to the guide rails.
function flankLanding(g, {side,width}, z, pitch) {
  const x = inset => side*(halfWidth-inset);
  const half = width/2, head = 2.55;
  const stripe = side < 0 ? 'ion' : 'oxide';
  block(g,'plate',x(-wall/2),0,z+(pitch+head)/2,wall,width,pitch-head);
  block(g,'steel',x(-wall/2),0,z+.002,wall,width,.004);
  block(g,'black',x(.018),0,z+head/2,.045,width,head);
  const trim = (paint,offset,y,h,w,d) => {
    const panel = face(g,paint,x(offset),y,z+h,w,d);
    panel.rotation.set(side*Math.PI/2,0,-Math.PI/2,'ZYX');
  };
  for (const hand of sides) {
    const y = hand*half/2, post = hand*(half+.132);
    pressing(g,'steel',x(.04),y,z+1.298,half-.013,2.48,-side*.046,.097,-Math.PI/2);
    trim('slate',.088,y,1.69,half-.174,1.27);
    trim('black',.09,y,1.695,half-.236,1.18);
    trim('steel',.092,y,1.695,half-.249,1.167);
    trim(stripe,.09,y,.94,half-.089,.077);
    trim('slate',.09,y,.3,half-.133,.242);
    block(g,'slate',x(.065),post,z+1.27,.13,.264,2.54);
    trim('edge',.132,hand*(half+.039),1.27,.046,2.38);
    trim('black',.133,post,1.32,.14,.5);
    trim(stripe,.134,post,1.44,.101,.053);
    trim('edge',.134,post,1.24,.086,.099);
    if (side > 0) {
      for (let row=0;row<3;row++) trim('edge',.094,y,1.48+.2*row,.84,.032);
    }
  }
  block(g,'slate',x(.068),0,z+2.739,.136,width+.528,.402);
  block(g,'black',x(.142),0,z+2.745,.013,2,.27);
  trim('lamp',.137,0,2.575,width-.08,.028);
  face(g,stripe,x(.266),0,z+.016,.073,width);
}

function pressureHull(g) {
  const start = 86, end = cap;
  const mid = (start + end) / 2;
  const liftFloor = boardingDeck(deckZ(layout.dropshipStations[1])).z;
  for (const [i, a] of pressureRoom.entries()) {
    const b = pressureRoom[(i + 1) % pressureRoom.length];
    if (a.x === b.x) {
      const {width} = flankLifts.find(lift => lift.side === Math.sign(a.x));
      for (const edge of [a,b]) {
        const stop = Math.sign(edge.y)*width/2;
        block(g,'plate',a.x+Math.sign(a.x)*wall/2,(edge.y+stop)/2,mid,
          wall,Math.abs(edge.y-stop),end-start);
      }
      continue;
    }
    const along = b.clone().sub(a).normalize();
    const center = a.clone().lerp(b, .5).addScaledVector(new Vector2(along.y, -along.x), wall / 2);
    block(g, 'plate', center.x, center.y, mid, a.distanceTo(b) + wall, wall, end - start, along.angle());
  }
  sideLifts(g);
  for (const side of sides) {
    // Paired vertical guides and one car berthed on the middle boarding deck.
    block(g, 'slate', side * 1.835, 0, mid, .23, 3.8, end - start);
    for (const face of sides) {
      block(g, 'edge', side * 1.65, face * 1.45, mid, .14, .22, end - start);
    }
    block(g, 'oxide', side * 1.36, 0, liftFloor+1.6, .28, 3, 3.2);
  }
  for (const z of [liftFloor+.1, liftFloor+3.1]) block(g, 'oxide', 0, 0, z, 3, 3.1, .2);

  // The lift passes through a 4 × 4 m opening. Each station denotes the
  // walking surface, with the structure below it toward the engines.
  const floor = new Shape(pressureRoom);
  floor.holes.push(new Path([[-2,-2], [-2,2], [2,2], [2,-2]].map(([x,y]) => new Vector2(x,y))));
  const engineFloor = engineeringFloor(pressureRoom);
  engineFloor.holes.push(...floor.holes);
  const slab = outline => new ExtrudeGeometry(outline, { depth: .24, bevelEnabled: false });
  const standardSlab = slab(floor);
  const decks = [...carrierDecks.map(deck => deck.z).reverse(), end];
  const transfers = layout.dropshipStations.map(s => boardingDeck(deckZ(s)).z);
  for (const [i,z] of decks.entries()) {
    const deck = new Mesh(z === start ? slab(engineFloor) : standardSlab, material('steel'));
    deck.position.z = z - .24;
    g.add(deck);
    if (z === end) continue;
    const height = decks[i+1]-z-.24;
    for (const lift of flankLifts) flankLanding(g,lift,z,height+.24);
    cornice(g,z+height,transfers.includes(z));
    for (const side of sides) {
      for (const axis of [4.6, 6.2]) {
        const x = side * axis, level = z + (axis === 4.6 ? 3.11 : .55);
        block(g, 'slate', x, 14.91, level, 1.19, .86, .57);
        block(g, 'black', x, 14.46, level, 1.12, .08, .48);
        for (let row = -2; row <= 2; row++) face(g,'edge',x,14.405,level+row*.088,1.06,.043,Math.PI/4);
      }
      liftLanding(g,side,z,height);
      // The engineering catwalk and enclosed D09 passages have their own markings.
      if (z === start || z === layout.bridgeDeck) continue;
      for (const direction of sides) {
        const limit = 14.56;
        face(g, 'oxide', side * 1.45, direction * (2 + limit) / 2, z + .009, .098, limit - 2);
        face(g, 'edge', side * 10.85, direction * 1.6, z + .009, 17.66, .086);
      }
    }
  }
  block(g, 'slate', 0, 0, end - .12, 4, 4, .24);
  block(g, 'slate', 0, 0, start - .12, 4, 4, .24);
  for (const station of layout.dropshipStations) transferLanding(g, station);
}

// Supply and return ducts run against the pressure vessel behind the
// grilles, connected at D08. No air system passes through the crown.
function airRisers(g) {
  airDistribution(g);
  const length = cap - carrierDecks.at(-1).z;
  for (const side of sides) for (const [x, finish] of [[4.6, 'edge'], [6.2, 'slate']]) {
    block(g, finish, side*x, 15.55, cap-length/2, 1.24, 1.18, length);
    block(g, 'steel', side*x, 15.55, layout.lifeSupportDeck+2.39, 1.36, 1.32, 1.32);
  }
}

// The seal follows the berth. The passenger end lands at the centre
// of the adjacent deck, so a hatch can never straddle a floor slab.
function passage(g, axis, start, end, offset, z) {
  const entry = lockHeight(z);
  const run = Math.abs(end-start), sign = Math.sign(end-start);
  const along = (finish, t, r, length) => {
    const u = start + t*(end-start);
    const tube = drum(g, finish, axis==='x' ? u : offset, axis==='x' ? offset : u,
      entry+t*(z-entry), r, length, 16, r, true);
    if (axis==='x') tube.rotation.y = sign*Math.PI/2;
    else tube.rotation.x = -sign*Math.PI/2;
    return tube;
  };
  const sleeve = along('steel',.5,1.58,run);
  const p = sleeve.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const shift = sign*p.getZ(i)*(z-entry)/run;
    if (axis==='x') p.setX(i,p.getX(i)-shift);
    else p.setY(i,p.getY(i)-shift);
  }
  sleeve.geometry.computeVertexNormals();
  for (const t of [.05, .33, .67, .95]) along(t<.1 || t>.9 ? 'oxide' : 'edge',t,1.7,.27);
}

// All sills meet the base of the pressure sleeve. The taller command deck
// needs a ship's ladder. D13 and D17 take three broad 14 cm rises.
const forwardBerth = layout.dropshipStations.at(-1);
function transferLanding(g, station) {
  const z = deckZ(station), floor = boardingDeck(z).z;
  const center = lockHeight(z), sill = center - 1.58;
  const ladder = station === forwardBerth;
  const rises = ladder ? 7 : 3, pitch = ladder ? .18 : .34, width = ladder ? 1.24 : 2.52;
  const edge = -12.58, run = rises*pitch, rise = sill - floor;
  // Sealed leaves and a raised transom over the transfer passage.
  block(g,'black',0,-14.45,center,3.45,.22,3.38);
  block(g,'steel',0,-14.28,center+1.16,3.18,.16,.51);
  block(g,'lamp',0,-14.19,center+1.46,2.42,.07,.07);
  block(g,'slate',0,-13.56,sill-.105,3.56,1.96,.15);
  for (let i=0;i<23;i++) block(g,'steel',0,edge-.05-.08*i,sill-.015,3.45,.056,.03);
  block(g,'edge',0,-14.07,sill+.012,2.58,.14,.024);
  block(g,'oxide',0,edge-.05,sill+.005,width-.1,.04,.01);
  for (const sign of sides) {
    block(g,'slate',sign*.64,-14.307,center-.33,1.244,.16,2.46);
    pressing(g,'steel',sign*.64,-14.235,center-.33,1.178,2.36,.055,.146);
    // Recessed inspection slit and the toe plate for the powered leaves.
    pressing(g,'black',sign*.64,-14.184,center+.319,.764,.352,.022,.082);
    block(g,'slate',sign*.64,-14.16,center+.319,.602,.022,.197);
    block(g,'edge',sign*.64,-14.159,sill+.237,.865,.045,.122);
    block(g,'oxide',sign*.64,-14.171,center-.07,1.1,.022,.13);
    for (const h of [-.66,-.3]) block(g,'black',sign*.2,-14.16,center+h,.105,.064,.082);
    block(g,'edge',sign*.2,-14.12,center-.48,.047,.095,.41);
    block(g,'steel',sign*1.44,-14.24,center-.33,.28,.27,2.48);
    for (let i=0;i<4;i++) block(g,'oxide',sign*1.44,-14.08,sill+.29+i*.62,.21,.07,.21);
    // A transverse pair of overhead grips supports a free-fall transfer.
    for (const x of [.495,1.175]) {
      drum(g,'steel',sign*x,-13.975,center+1.393,.036,.46,8).rotation.x = Math.PI/2;
    }
    drum(g,'oxide',sign*.835,-13.75,center+1.393,.032,.71,8).rotation.y = Math.PI/2;
    // Supporting stanchions, side returns and handrails flanking the steps.
    for (const y of [-14.1,edge-.1]) {
      block(g,'steel',sign*1.68,y,(floor+sill)/2,.14,.14,rise);
      block(g,'edge',sign*1.68,y,floor+.08,.26,.26,.16);
      drum(g,'edge',sign*1.68,y,sill+.51,.035,1.08,10);
    }
    const x = sign*width/2, y = edge+run/2, mid = (floor+sill)/2;
    for (const h of [.5,1.04]) {
      block(g,'edge',sign*1.68,-13.39,sill+h,.055,1.54,.055);
      block(g,'edge',(sign*1.68+x)/2,edge-.06,sill+h,1.68-width/2+.01,.055,.055);
    }
    const length = Math.hypot(run,rise), rake = Math.atan2(run,rise);
    drum(g,'steel',x,y,mid,.072,length-.1,12).rotation.x = rake;
    drum(g,'edge',x,y,mid+1.04,.037,length,12).rotation.x = rake;
    drum(g,'edge',x,edge,sill+.52,.037,1.04,12);
    drum(g,'edge',x,edge+run,floor+.52,.037,1.04,12);
    block(g,'steel',x,edge+run,floor+.045,.16,.19,.09);
  }
  for (let i=1;i<rises;i++) {
    const y = edge + pitch*(rises-i), top = floor + rise*i/rises;
    block(g,'steel',0,y-pitch/2,top-.029,width,pitch+.03,.058);
    block(g,'oxide',0,y-.01,top+.005,width-.1,.04,.01);
  }
}

function locks(g) {
  for (const station of layout.dropshipStations) {
    const z = deckZ(station), outer = -20*hullScale;
    passage(g,'y',-halfHeight-wall,outer+1,0,z);
    drum(g,'slate',0,outer+.32,z,1.9*hullScale,1.68,24,1.58,true).rotation.x = -Math.PI/2;
  }
  // Each pod barrel sits normal to the sloped armor. A reducer leads to
  // a narrower transverse sleeve between the outer rails and the bulkhead.
  for (const side of sides) {
    const [x, y] = flankPoint(side, podT, -podSlot.depth);
    const along = d => [(x-side*d*Math.cos(angle))*hullScale, (y-d*Math.sin(angle))*hullScale];
    for (const station of layout.podStations) {
      const z = deckZ(station);
      const barrel = (finish, d, r, length, front, open) => {
        const tube = drum(g, finish, ...along(d), z, r*hullScale, length*hullScale, 20, front*hullScale, open);
        tube.rotation.set(0, side*Math.PI/2, side*angle, 'ZYX');
      };
      barrel('slate',1.6,3.05,3.2,3.05,false);
      barrel('steel',4.6,1.44,2.8,3.05,true);
      for (const d of [.41,1.7,3.01]) barrel(d===1.7 ? 'oxide' : 'edge',d,3.24,.31,3.24,true);
      const [u, v] = along(6);
      drum(g,'plate',u,v,z,2.02,3.5,12);
      passage(g,'x',side*(halfWidth+wall),u,v,z);
    }
  }
}

export function addInterior(ship) {
  compartment(ship, 'CO₂ tanks and power trunk', hullSection(tankage));
  compartment(ship, 'Engineering machinery well', machinery);
  compartment(ship, 'Deuterium · reactor fuel', hullSection(reactorFuel));
  compartment(ship, 'Ventilation risers', airRisers);
  compartment(ship, 'Freshwater reserves', g => {
    freshwater(g);
    freshwaterFeed(g);
  });
  compartment(ship, 'Dorsal truss and cable covers', hullSection(dorsalPlant));
  compartment(ship, 'Hull framing and service lines', hullSection(framing));
  compartment(ship, 'Forward launch tubes and magazines', hullSection(launchPlant));
  compartment(ship, 'Nacelle CO₂ buffers', hullSection(nacelleTanks));
  compartment(ship, 'Forward replenishment', hullSection(forwardStores));
  compartment(ship, 'Chariot ready rooms', transferPlant);
  compartment(ship, 'Flank service galleries', sidePlant);
  compartment(ship, 'Trainer access lock', trainerAccess);
  compartment(ship, 'Secondary cooling', coolingPlant);
  compartment(ship, 'Mosquito boarding trainer', boardingTrainer);
  compartment(ship, 'Pressure decks and lift', pressureHull);
  compartment(ship, 'Boarding locks', locks);
  compartment(ship, 'Marine quarters and Force Recon', g => {
    marines(g);
    localSupport(g,layout.troopDecks);
  }, true);
  compartment(ship, 'Crew quarters · twin and triple cabins', g => {
    quarters(g);
    localSupport(g,[...layout.crewDecks,...layout.watchDecks]);
  }, true);
  compartment(ship, 'Training and briefing', training, true);
  compartment(ship, 'Recreation and mess', g => {
    commons(g);
    localSupport(g,[layout.messDeck]);
  }, true);
  compartment(ship, 'Medical, services and engineering', g => {
    infirmary(g);
    localSupport(g,[layout.infirmaryDeck]);
    lifeSupport(g);
    support(g);
    engineering(g);
  }, true);
  compartment(ship, 'Command capsule and avionics', operations, true);
  compartment(ship, 'Flight control', flightControl, true);
  compartment(ship, 'Marine prep and boarding', marinePrep, true);
}

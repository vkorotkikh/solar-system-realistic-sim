import { ExtrudeGeometry, Group, Mesh, Path, Shape } from 'three';
import { block, drum, material } from '../battlecruiser-precursor/forms.mjs';
import { bevelAngle, bevelCentre, foreJet } from './jetLayout.mjs';
import layout from './layout.json' with { type:'json' };
import { hullScale } from './scale.mjs';
import { marineHall, marineHallDecks } from './marineHallLayout.mjs';
import { addBow } from './bow.mjs';
import { addShoulders } from './shoulders.mjs';
import { addSpine, hoistPlate } from './spine.mjs';
import { shell, stencil, strip } from './panels.mjs';
import { angle, chine, flankPoint, keel, podSlot, rake, shoulder } from './section.mjs';

const sides = [-1, 1];
const thickness = .9;
const lowerLength = Math.hypot(chine.x - keel.x, chine.y - keel.y);
const upperLength = Math.hypot(chine.x - shoulder.x, shoulder.y - chine.y);

// Run a single straight chine from the thrust frame to the bow. The two
// sloping faces meet there without a vertical belt between them.
function armor(hull) {
  const end = [[-17,-17],[17,-17],[25,-4],[14,14],[-14,14],[-25,-4]].map(p => [...p,51]);
  const ring = [
    [-keel.x,keel.y],[keel.x,keel.y],[chine.x,chine.y],
    [shoulder.x,shoulder.y],[-shoulder.x,shoulder.y],[-chine.x,chine.y],
  ];
  // The main tanks sit over the drive frame. Finish the taper at their
  // aft support ring and carry the full section to the first armor seam.
  const tankRing = ring.map(p => [...p,layout.tankAftM]);
  const aft = ring.map(p => [...p,59]);
  const forward = ring.map(([x,y]) => [x,y,rake(y)]);
  shell(hull, [end,tankRing,aft], ['slate','plate','plate','steel','plate','plate'], thickness);
  // Close the two trapezoids of the aft bulkhead around the coupling struts.
  strip(hull,'black',end[0],end[5],end[2],end[1],[0,0,-thickness]);
  strip(hull,'black',end[5],end[4],end[3],end[2],[0,0,-thickness]);
  shell(hull, [aft,forward], [null,'plate',null,null,null,'plate'], thickness);
  hoistPlate(hull, 'steel', [aft[3],aft[4],forward[4],forward[3]], thickness);

  // Each full-width staging apron continues outside the keel. Cut around
  // its floor, walls and roof so no skin crosses the boarding lanes.
  const belly = new Shape();
  belly.moveTo(-keel.x,59).lineTo(keel.x,59).lineTo(keel.x,rake(keel.y))
    .lineTo(-keel.x,rake(keel.y)).closePath();
  const half = (marineHall.apronHalf + marineHall.wall) / hullScale;
  for (const deck of marineHallDecks) {
    const floor = deck + layout.deckOffsetM;
    const low = (floor - marineHall.slab) / hullScale;
    const high = (floor + marineHall.apronTop) / hullScale;
    const opening = new Path();
    opening.moveTo(-half, low).lineTo(-half, high).lineTo(half, high).lineTo(half, low).closePath();
    belly.holes.push(opening);
  }
  const plate = new Mesh(new ExtrudeGeometry(belly,{depth:thickness,bevelEnabled:false}),material('slate'));
  plate.rotation.x = Math.PI/2;
  plate.position.y = keel.y + thickness;
  hull.add(plate);

  // Leave an actual opening for each recessed pod bank. The floor and
  // returns belong to the bank, so there is no skin across a hatch.
  const { t0,t1,z0,z1 } = podSlot;
  for (const side of sides) {
    const normal = [side*Math.cos(angle)*thickness,Math.sin(angle)*thickness,0];
    function panel(low,high,start,finish) {
      const a = flankPoint(side, side > 0 ? low : high);
      const b = flankPoint(side, side > 0 ? high : low);
      strip(hull,'plate',[...a,start],[...b,start],
        [...b,finish ?? rake(b[1])],[...a,finish ?? rake(a[1])],normal);
    }
    panel(0,upperLength,59,z0);
    panel(0,t0,z0,z1);
    panel(t1,upperLength,z0,z1);
    panel(0,upperLength,z1);
  }
}

function flanks(hull, side) {
  // The lower trunks lie against the armor all the way from the shoulder
  // to the forward jet bank. Local +Y on both faces points up the slope.
  const bevel = new Group();
  bevel.position.set(side*bevelCentre[0],bevelCentre[1],0);
  bevel.rotation.z = side*bevelAngle;
  hull.add(bevel);
  block(bevel,'black',.06*side,0,123,.28,6.4,103);
  block(bevel,'slate',.22*side,0,123,.3,5.7,102);
  block(bevel,'oxide',.4*side,-2.3,123,.18,.73,101);
  block(bevel,'edge',.42*side,-1.7,123,.13,.18,101);
  stencil(bevel,'SCIROCCO',2.36,side*.385,.42,107,side);
  for (const z of [91.25, 122, 129.5, 137, 144.5, 152, 159.5]) {
    block(bevel,'steel',side*.48,.52,z,.44,2.8,5.2);
    block(bevel,'black',side*.72,.52,z,.1,1.8,4.8);
    for (let i=-3; i<=3; i++) block(bevel,'plate',side*.82,.52,z+i*.61,.2,1.68,.29);
  }

  const upper = new Group();
  upper.position.set(...flankPoint(side,0),0);
  upper.rotation.z = side*angle;
  hull.add(upper);
  // Four service hatches and their guide rails, above the pod aperture.
  block(upper,'slate',side*.04,15.7,125,.26,8.4,76);
  for (const z of [92.5,103,113.5,124]) {
    block(upper,'black',.2*side,15.7,z,.23,6.6,7.7);
    block(upper,'steel',.32*side,15.7,z,.2,5.8,7.1);
    block(upper,'plate',.44*side,15.7,z,.12,5.2,6.5);
    for (const s of sides) {
      block(upper,'edge',.53*side,15.7+s*1.95,z,.1,.42,4.5);
      block(upper,'hot',.53*side,15.7,z+s*2,.08,.26,.76);
    }
  }
  for (const z of [139,148,157]) {
    block(upper,'plate',side*.2,15.7,z,.24,6.8,8.7);
    block(upper,'slate',side*.35,15.7,z,.18,3.5,6.8);
  }
  for (const z of [91,99,105,119,129,137,147,155,166]) {
    block(upper,'slate',.1*side,21.3,z,.32,2,5);
    block(upper,'black',.28*side,21.3,z,.15,1.26,4.6);
    block(upper,'lamp',.37*side,21.3,z,.1,.36,2);
  }
  for (const z of [85.3,86.95,173,174.65]) {
    block(upper,'oxide',.06*side,upperLength/2,z,.21,upperLength,1.55);
    block(bevel,'oxide',.06*side,0,z,.21,lowerLength,1.55);
  }
  // Forward reaction jets pair with the outlets at station 16 on the four drives.
  for (const [bank,t] of [[bevel,0],[upper,foreJet.upperT]]) {
    block(bank,'black',side*.53,t,foreJet.stations[1],1.16,4.4,5.6);
    for (const z of foreJet.stations) {
      drum(bank,'edge',side*1.08,t,z,.68,.53,12).rotation.y = Math.PI/2;
      drum(bank,'black',side*(foreJet.lip-.1),t,z,foreJet.radius,.2,12).rotation.y = Math.PI/2;
    }
  }
}

export function addHull(ship) {
  const hull = new Group();
  hull.name = 'Armored troop hull';
  ship.add(hull);
  armor(hull);
  for (const side of sides) {
    flanks(hull,side);
    addShoulders(hull,side);
    block(hull,'oxide',side*18.9,-20.06,117.75,1.36,.24,117.5);
    block(hull,'edge',side*17.8,-20.06,117.75,.34,.27,117.5);
    for (const z of [63,82,94,106,118,130,142,154,171]) {
      block(hull,'black',side*14,-20.05,z,4.3,.21,3.7);
      block(hull,'steel',side*14,-20.24,z,3.8,.31,3.3);
      block(hull,'lamp',side*14,-20.46,z,2.1,.14,.46);
    }
  }
  addSpine(ship);
  addBow(ship);
}

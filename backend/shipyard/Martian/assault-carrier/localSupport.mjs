import { CylinderGeometry, Mesh, PlaneGeometry, RingGeometry, SphereGeometry } from 'three';
import { block } from '../battlecruiser-precursor/forms.mjs';
import { localLevels, potable } from './airDistribution.mjs';
import { supportPaint } from './lifeSupport.mjs';
import layout from './layout.json' with { type: 'json' };

// Share profiles between the port and starboard service bays. Their axes
// start on +Z, with the narrow end of each shoulder toward the valve.
const profile = (n, top = 1) => new CylinderGeometry(top,1,1,n).rotateX(Math.PI/2);
const pipe = profile(8), bottle = profile(12), shoulder = profile(12,.43), fan = profile(24);
const guard = new RingGeometry(.89,1,24), cowl = new CylinderGeometry(1,1,1,24,1,true).rotateX(Math.PI/2);
const elbow = new SphereGeometry(1,8,4);
const pleats = new PlaneGeometry(.53,.25,18,1);
const vertices = pleats.attributes.position;
for (let i=0; i<vertices.count; i++) vertices.setZ(i, (i%19)%2 ? .028 : 0);
const filter = pleats.toNonIndexed();
filter.computeVertexNormals();

// Fit the same service face beside bunks and beds. The shallow cabinets
// leave the ends of the mess tables and the Marine cross passage open.
function serviceBay(g, floor, side, shallow) {
  const front = shallow ? 1.674 : 1.816, back = shallow ? 2.095 : 2.865;
  const depth = back-front, mid = (front+back)/2;
  const tanks = shallow ? 1.866 : 2.209;
  const plenum = shallow ? 1.988 : 2.61;
  function box(finish,x,y,h,d,w,t) {
    const piece = block(g,'steel',side*x,y,floor+h,d,w,t);
    piece.material = supportPaint(finish);
    return piece;
  }
  function round(finish,x,y,h,r,length,axis='z',shape=pipe) {
    const part = new Mesh(shape,supportPaint(finish));
    part.position.set(side*x,y,floor+h);
    part.scale.set(r,r,length);
    if (axis === 'x') part.rotation.y = -side*Math.PI/2;
    if (axis === 'y') part.rotation.x = Math.PI/2;
    g.add(part);
    return part;
  }

  // Rigid frame with open top, separate filter catches and a light
  // beneath each header. The black backers carry the Walk placards.
  box('black',mid,11.95,.087,depth,3.96,.174);
  box('slate',back-.033,11.95,1.53,.066,3.96,2.79);
  for (const y of [10.035,11.95,13.865]) {
    box('steel',mid,y,1.525,depth-.044,.109,2.84);
    box('edge',front+.041,y,1.556,.056,.063,2.78);
    for (const h of [.37,2.43]) box('oxide',front+.037,y,h,.074,.109,.133);
  }
  for (const [y,code] of [[10.99,'water'],[12.9,'air']]) {
    box(code,front+.116,y,2.745,.179,1.91,.378);
    box('black',front+.019,y,2.745,.038,1.7,.294);
    box('lamp',front+.124,y,2.546,.069,1.37,.032);
    box('plate',front+.054,y,.175,.095,1.907,.196);
    box(code,front+.006,y,.192,.02,1.77,.053);
  }
  // The isolation panel faces the cross aisle, visible on approach.
  if (!shallow) {
    box('plate',mid,9.982,1.603,.782,.028,1.487);
    box('slate',mid,9.964,1.603,.71,.01,1.356);
    box('black',mid,9.958,1.817,.584,.006,.362);
    for (const [i,code] of ['air','water'].entries()) {
      box(code,mid+.026,9.953,1.887-i*.14,.375,.005,.072);
      box('ion',mid-.23,9.953,1.887-i*.14,.047,.005,.057);
    }
    box('black',mid,9.958,1.309,.338,.006,.255);
    box('oxide',mid,9.953,1.309,.223,.006,.083);
  }

  // One potable buffer and two independently valved oxygen bottles.
  // Deep cabinets have larger bottles and saddles behind the clamps.
  const waterY = 10.389;
  for (const y of [waterY,10.991,11.593]) {
    const water = y === waterY, code = water ? 'water' : 'air';
    const r = shallow ? .134 : water ? .247 : .221;
    round('steel',tanks,y,.259,r+.012,.17,'z',bottle);
    round('ceramic',tanks,y,1.158,r,1.64,'z',bottle);
    round(code,tanks,y,1.553,r+.004,.376,'z',bottle);
    round('edge',tanks,y,2.062,r,.17,'z',shoulder);
    round('slate',tanks,y,2.18,r*.42,.076);
    round(code,tanks,y,2.308,water ? potable.radius : .043,.206);
    for (const z of [.581,1.869]) {
      round('steel',tanks,y,z,r+.016,.086,'z',bottle);
      box('steel',(tanks+back-.03)/2,y,z,back-tanks-.03,.124,.103);
      box('edge',tanks-r-.018,y,z,.038,.107,.084);
    }
    // Local regulator and shutoff lever below each line coupling.
    round('steel',tanks,y,2.282,.096,.103);
    round('edge',tanks-.081,y,2.282,.033,.113,'x');
    box('oxide',tanks-.141,y,2.282,.031,.19,.044);
  }
  round('edge',tanks,11.666,2.406,.052,1.45,'y');
  round('air',(tanks+plenum)/2,12.329,2.406,.061,plenum-tanks,'x');
  // A retaining rail carries the two independent line gauges.
  const gauge = front+.038;
  box('steel',front+.077,10.985,1.119,.048,1.919,.114);
  for (const [y,angle] of [[10.991,-.44],[11.593,.825]]) {
    round('steel',(gauge+tanks)/2,y,1.12,.039,tanks-gauge,'x');
    round('black',gauge+.03,y,1.12,.137,.081,'x',bottle);
    round('ceramic',gauge-.014,y,1.12,.111,.018,'x',bottle);
    for (let i=-3; i<=3; i++) {
      const a = i*Math.PI/4;
      box(i===side*3?'oxide':'slate',gauge-.024,y+.09*Math.sin(a),1.12+.09*Math.cos(a),
        .005,.007,.024).rotation.x = -a;
    }
    box('oxide',gauge-.027,y-.026*side*Math.sin(angle),1.12+.026*Math.cos(angle),
      .013,.013,.105).rotation.x = side*angle;
    round('slate',gauge-.032,y,1.12,.021,.023,'x');
  }
  // Potable draw-off and a recessed cup rest on the inboard face.
  box('water',front+.083,waterY,1.123,.147,.278,.18);
  box('black',front+.009,waterY,1.123,.017,.224,.119);
  box('ion',front+.002,waterY,1.124,.011,.137,.022);
  round('edge',front+.042,waterY,1.018,.032,.115);
  box('steel',front+.111,waterY,.771,.218,.369,.052);
  box('black',front+.092,waterY,.801,.162,.318,.015);
  for (let i=-2; i<=2; i++) box('edge',front+.092,waterY+i*.056,.81,.145,.015,.007);

  // Return fan, low intake and a bank of four removable CO₂ cartridges.
  // The guard stands clear of the pitched vanes and axial bearing.
  const lip = front+.055, fanY = 12.553, fanZ = 1.625;
  box('slate',plenum,12.907,1.427,2*(back-plenum)-.057,1.827,2.572);
  box('air',(lip+plenum)/2,fanY,.661,plenum-lip,.91,.668);
  box('black',lip,fanY,.661,.035,.807,.513);
  for (let i=-2; i<=2; i++) box('plate',lip-.014,fanY,.66+i*.094,.054,.782,.037).rotation.y = side*.38;
  round('steel',(lip+plenum)/2,fanY,fanZ,.485,plenum-lip,'x',fan);
  round('edge',lip+.008,fanY,fanZ,.474,.039,'x',fan);
  round('black',lip-.011,fanY,fanZ,.429,.02,'x',fan);
  round('steel',lip-.034,fanY,fanZ,.455,.064,'x',cowl);
  round('edge',lip-.066,fanY,fanZ,.455,1,'x',guard);
  for (let i=0; i<9; i++) {
    const a = 2*Math.PI*i/9;
    const blade = box('plate',lip-.031,fanY+.26*Math.cos(a),fanZ+.26*Math.sin(a),.02,.315,.094);
    blade.rotation.x = a+.235;
  }
  for (let i=-3; i<=3; i++) {
    box('edge',lip-.058,fanY+i*.113,fanZ,.02,.018,2*Math.sqrt(.43**2-(i*.113)**2));
  }
  round('air',lip-.049,fanY,fanZ,.139,.051,'x',bottle);
  round('edge',lip-.077,fanY,fanZ,.077,.02,'x',bottle);
  for (let i=0; i<4; i++) {
    const h = .576+i*.423, y = 13.462;
    box('steel',(lip+plenum)/2,y,h,plenum-lip,.718,.403);
    box('black',lip,y,h,.056,.663,.334);
    const media = new Mesh(filter,supportPaint('ceramic'));
    media.position.set(side*(lip-.029),y,floor+h);
    media.rotation.set(Math.PI/2,0,-side*Math.PI/2,'ZYX');
    g.add(media);
    box('air',lip-.041,y+.265,h,.052,.111,.307);
    box('oxide',lip-.067,y+.265,h,.036,.044,.174);
  }
  box('air',(lip+plenum)/2,12.9,2.331,plenum-lip,1.762,.331);
  box('black',lip,12.9,2.331,.048,1.61,.233);
  for (let i=-1; i<=1; i++) box('edge',lip-.024,12.9,2.331+.075*i,.042,1.586,.028);

  // The cabins back onto a narrow service chase. Dogleg the two ducts
  // at different heights to meet the existing supply and return grilles.
  const chase = 14.319;
  for (const [x,z,paint] of [[4.6,3.11,'air'],[6.2,.55,'steel']]) {
    const length = x-plenum;
    box(paint,plenum,13.628,z,.184,1.553,.352);
    box(paint,(x+plenum)/2,chase,z,length,.168,.352);
    box('slate',x,14.36,z,1.114,.185,.47);
    for (const u of [plenum+.28,x-.726]) box('edge',u,chase,z,.074,.184,.381);
  }
  box('air',plenum,13.149,2.869,.214,.592,.627);
  box('plate',plenum,13.585,3.11,.208,.107,.383);

  // A separate blue feed climbs inboard of the clean-air elbow and
  // drops straight into the buffer neck. Only D08 pumps feed this main.
  const { x, height, radius } = potable;
  const feed = shallow ? 1.753 : tanks, crown = 3.388;
  round('water',x,(chase+14.56)/2,height,radius,14.56-chase,'y');
  round('water',(x+feed)/2,chase,height,radius,x-feed,'x');
  round('water',feed,chase,(height+crown)/2,radius,crown-height);
  round('water',feed,(chase+waterY)/2,crown,radius,chase-waterY,'y');
  for (const [u,y,z] of [[x,chase,height],[feed,chase,height],[feed,chase,crown],[tanks,waterY,crown]]) {
    round('water',u,y,z,radius,radius,'z',elbow);
  }
  if (shallow) round('water',(feed+tanks)/2,waterY,crown,radius,tanks-feed,'x');
  round('water',tanks,waterY,(2.4+crown)/2,radius,crown-2.4);
  for (const y of [waterY,11.95,13.865]) {
    round('steel',feed,y,crown,.102,.09,'y');
    box('edge',feed,y,3.57,.073,.078,.38);
  }
}

export function localSupport(g, levels = localLevels) {
  for (const floor of levels) {
    const shallow = layout.troopDecks.includes(floor) || floor === layout.messDeck;
    for (const side of [-1,1]) serviceBay(g,floor,side,shallow);
  }
}

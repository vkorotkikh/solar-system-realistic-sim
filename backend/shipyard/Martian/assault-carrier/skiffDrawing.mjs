// Browser side of skiffPlans.mjs. Draw the same meshes as the inspector,
// then overlay dimensions on the orthographic images in sheet coordinates.
import * as T from 'three';
import { batch } from '../battlecruiser-precursor/model.mjs';
import { flightCell, lander, landingRamp, marineCell, rampLatch, towerAngle } from './dropshipHull.mjs';
import { bakeLandingCrew } from './landingCrew.mjs';
import { setSkiffPDC } from './skiffPDC.mjs';
import { dropshipInterior } from './dropshipInterior.mjs';
import { missionBins } from './companionway.mjs';
import layout from './layout.json' with { type:'json' };

const renderer = new T.WebGLRenderer({ alpha:true, antialias:true });
const scene = new T.Scene();
const closed = lander(false), open = lander(true);
dropshipInterior(closed, false, true);
dropshipInterior(open, true, true);

// Read the instrument and door positions before batching erases part names.
// Coordinates are in metres from the stern. +Y is up and +Z faces the ramp.
const length = layout.dropshipLengthM, beam = layout.dropshipWidthM;
const point = (root, name) => root.getObjectByName(name).getWorldPosition(new T.Vector3());
const gun = point(open,'Forward PDC');
const aftSensor = point(closed,'Optical head');
const optics = point(open,'Optical head');
const lens = point(open,'Searchlight lens');
const hatch = point(open,'Roof access hatch');
const tubes = point(open,'Aft rocket tubes');
const remote = point(open,'Port remote gun');
const launcher = point(open,'40 mm remote grenade launcher');
// Isolate the real lower pressure hull before batching. Wing armor, jets
// and landing gear would otherwise obscure the step at the inner door.
const compartment = new T.Group();
compartment.add(open.getObjectByName('Chariot pressure hull').clone(),open.getObjectByName('Boarding ramp').clone());
dropshipInterior(compartment,true,true);
const clearHalf = Math.min(...compartment.getObjectsByProperty('name','Goliath clamp').map(rack => {
  const b = new T.Box3().setFromObject(rack,true);
  return Math.min(Math.abs(b.min.x),Math.abs(b.max.x));
}));
// The shields pivot on the diagonal chines under a transformed parent.
// Center the leaders on the plates themselves, away from their hinges.
closed.updateMatrixWorld(true);
const shield = side => new T.Box3().setFromObject(closed.getObjectByName(side+' forward shield'),true).getCenter(new T.Vector3());
const port = shield('Port'), starboard = shield('Starboard');
const lid = closed.getObjectByName('Starboard shutter');
const coverHeight = new T.Box3().setFromObject(lid, true).max.y;
const tower = new T.Box3().setFromObject(closed.getObjectByName('Raked tower face'), true);
const faceAt = height => tower.max.z - (height - tower.min.y) / Math.tan(towerAngle);
const rake = Math.round(T.MathUtils.radToDeg(towerAngle)) + '°';
const [aftDoor, rampDoor] = open.getObjectsByProperty('name','Pressure door').map(door => door.position.z);
const seat = open.getObjectByName('Marine seat 4').position;
const kit = open.getObjectByName('Underseat kit').localToWorld(new T.Vector3(0,0,-.31));
const bins = [-1,1].flatMap(missionBins);
const [portBin] = bins;
const clamp = open.getObjectByName('Goliath clamp').position;
const pilot = closed.getObjectByName('Flight station').position;
const seatOffset = Math.abs(pilot.x);
const headroom = new T.Box3().setFromObject(closed.getObjectByName('Flight deck roof'), true).min.y - pilot.y;
const metres = distance => distance.toFixed(2) + ' m';

for (const root of [closed, open, compartment]) {
  batch(root);
  root.traverse(part => {
    if (part.isMesh) part.material.side = T.DoubleSide;
  });
}
// The transverse cockpit measurement crosses the open aisle behind the pilots.
const cockpitZ = 6.05;
const aisle = new T.Raycaster(new T.Vector3(0,1.67,cockpitZ), new T.Vector3(1,0,0));
const wall = aisle.intersectObject(closed)[0].distance;

scene.add(new T.HemisphereLight(0xf4fbff, 0xc8d8eb, 2.62));
for (const [x,y,z,power,color] of [
  [-21,31,15,2.15,0xffefdf], [11,2,-9,1.3,0xc7dfff], [-3,-9,1,1.03,0xc4d4ef],
]) {
  const light = new T.DirectionalLight(color, power);
  light.position.set(x,y,z);
  scene.add(light);
}

const paper = document.createElement('canvas');
paper.width = 2400;
paper.height = 1700;
const ctx = paper.getContext('2d');
const white = '#f4f7f8', ink = '#112937', blue = '#116387', red = '#b44318', muted = '#506773';

function line(x, y, endX, endY, color = blue, weight = 2, dash = []) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = weight;
  ctx.setLineDash(dash);
  ctx.beginPath();
  ctx.moveTo(x,y);
  ctx.lineTo(endX,endY);
  ctx.stroke();
  ctx.restore();
}

function text(label, x, y, size = 30, color = ink, align = 'left', face = 'sans-serif', weight = 600) {
  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';
  ctx.textAlign = align;
  ctx.font = weight + ' ' + size + 'px ' + face;
  ctx.fillText(label,x,y);
}

function sheet(number, title, caption) {
  ctx.fillStyle = white;
  ctx.fillRect(0,0,paper.width,paper.height);
  for (let i=50; i<2360; i+=50) line(i,175,i,1570,i%250 ? '#e6edef' : '#dae5e8',1);
  for (let i=200; i<1580; i+=50) line(50,i,2350,i,i%250 ? '#e6edef' : '#dae5e8',1);
  text('SCIROCCO    /    CHARIOT     +     ' + number,68,50,27,red,'left','monospace',700);
  text(title,66,117,57);
  text('DESIGN REVIEW     /     2D',2325,64,28,muted,'right','monospace');
  text('REV G   /   ' + length + ' × ' + beam + ' m',2325,113,25,blue,'right','monospace');
  line(50,172,2350,172,ink,3);
  line(50,1570,2350,1570,ink,3);
  text(caption,70,1634,29,ink,'left','sans-serif',500);
  text('MCRN   /   32',2326,1634,28,red,'right','monospace',700);
}

// Scale is pixels per metre. A plan can put the ramp at either end of the sheet.
function render(x, y, width, height, scale, direction, target, { up, cut, model = closed } = {}) {
  const w = width / scale / 2, h = height / scale / 2;
  const camera = new T.OrthographicCamera(-w,w,h,-h,.01,140);
  camera.position.set(...target).addScaledVector(new T.Vector3(...direction),60);
  if (up) camera.up.set(...up);
  camera.lookAt(...target);
  scene.add(model);
  renderer.setSize(width,height);
  renderer.clippingPlanes = cut ? [new T.Plane().setComponents(...cut)] : [];
  renderer.render(scene,camera);
  scene.remove(model);
  // The cockpit deliberately crops into the craft. Whole-hull views must
  // include everything, even the diagonally opposed barrels and antenna.
  if (!cut) {
    const frame = new T.Box3().setFromObject(model,true).applyMatrix4(camera.matrixWorldInverse);
    if (frame.min.x < -w || frame.max.x > w || frame.min.y < -h || frame.max.y > h) {
      throw new Error('The orthographic frame clips the Chariot');
    }
  }
  if (!renderer.info.render.triangles || renderer.getContext().isContextLost()) {
    throw new Error('The skiff did not render');
  }
  ctx.drawImage(renderer.domElement,x-width/2,y-height/2);
}

function dimension(x, y, endX, endY, label) {
  const span = Math.hypot(endX-x,endY-y);
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(Math.atan2(endY-y,endX-x));
  line(0,0,span,0);
  for (const edge of [0,span]) {
    line(edge,-12,edge,12);
    const tail = edge === 0 ? 14 : span-14;
    line(tail,-6,edge,0,blue,3);
    line(tail,6,edge,0,blue,3);
  }
  ctx.font = 'bold 30px monospace';
  const width = ctx.measureText(label).width + 24;
  ctx.fillStyle = white;
  ctx.fillRect(span/2-width/2,-20,width,40);
  text(label,span/2,1,30,blue,'center','monospace',700);
  ctx.restore();
}

function leader(x, y, endX, endY, label, align = 'center') {
  line(x,y,endX,endY,red);
  ctx.fillStyle = red;
  ctx.beginPath();
  ctx.arc(x,y,6,0,2*Math.PI);
  ctx.fill();
  text(label,endX,endY+(endY > y ? 29 : -29),30,red,align);
}

function flightDeck() {
  sheet('01','Two pilots, one row',
    'The pilot stations are level and face the ramp. The aft landing stays open for the ladder and pressure hatch.');
  const x = 625, scale = 181;
  const spacing = metres(2*seatOffset);
  text('PLAN    /    FORWARD ↑',x,218,28,muted,'center','monospace');
  render(x,866,1000,1134,scale,[0,1,0],[0,1,(flightCell.aft+flightCell.forward)/2],
    {up:[0,0,1],cut:[0,-1,0,2.27]});
  dimension(x-wall*scale,262,x+wall*scale,262,metres(2*wall)+'  INSIDE');
  dimension(x-seatOffset*scale,1460,x+seatOffset*scale,1460,spacing+'  CENTRES');
  for (const sign of [-1,1]) {
    const center = x+sign*seatOffset*scale;
    line(center,944,center,1449,blue,2,[10,9]);
  }
  line(1190,216,1190,1526,'#c7d6dd');
  const front = 1785, zoom = 198;
  text('TRANSVERSE CUT    /    LOOKING FORWARD',1770,323,29,muted,'center','monospace');
  render(front,804,1026,669,zoom,[0,0,-1],[0,pilot.y+headroom/2,7.43],{cut:[0,0,1,-6.18]});
  dimension(1230,804+headroom*zoom/2,1230,804-headroom*zoom/2,metres(headroom));
  dimension(front-seatOffset*zoom,1228,front+seatOffset*zoom,1228,spacing);
  text('Both seats face forward',front,1360,30,ink,'center','sans-serif',500);
  text(metres(2*wall)+' between the inner wall panels',front,1410,29,blue,'center','sans-serif',500);
}

function sideView(y, midHeight, scale, width, height, deployed) {
  const x = z => paper.width/2 + (z-length/2)*scale;
  const note = (z,h,a,b,label) => leader(x(z),y+(midHeight-h)*scale,a,b,label);
  render(paper.width/2,y,width,height,scale,[-1,0,0],[0,midHeight,length/2],
    {model:deployed ? open : closed, cut:deployed ? [1,0,0,0] : null});
  return {x,note};
}

function section() {
  sheet('02','Longitudinal section',
    'The skiff boards through its forward airlock. The landing configuration shows the full-size PDC raised and the ramp lowered.');
  const {x,note} = sideView(864,1.52,82,2140,1160,true);
  dimension(x(0),239,x(length),239,metres(length)+'  HULL');
  note(pilot.z-.095,1.51,823,396,'Two pilots abreast');
  note(4.24,.19,359,525,'Pressure hatch');
  note(gun.z,gun.y,1180,396,'PDC deployed');
  note(faceAt(3.94),3.94,2113,514,rake+' tower face');
  note(3.91,-1.82,370,1448,'Ladder');
  note(seat.z,-1.95,938,1448,'Folding seats');
  note(clamp.z,-1.35,1263,1448,'Suit clamps');
  dimension(x(aftDoor),1452,x(rampDoor),1452,metres(rampDoor-aftDoor));
  text('Airlock',x((aftDoor+rampDoor)/2),1518,30,blue,'center');
  note(landingRamp.z+.65*landingRamp.run,landingRamp.y-.65*landingRamp.drop,2168,1448,metres(Math.hypot(landingRamp.run,landingRamp.drop))+' ramp');
}

function beamPlan() {
  sheet('03','Hull width and deck plan',
    'Plan and elevation share one scale. The split cover closes over the retracted PDC. The forward ramp faces the carrier.');
  const scale = Math.min(52, 856/beam), x = 654, y = 896;
  const halfBeam = beam*scale/2, halfLength = length*scale/2;
  render(x,y,1154,1192,scale,[0,1,0],[0,0,length/2],{up:[0,0,-1]});
  dimension(x-halfBeam,218,x+halfBeam,218,metres(beam)+'  BEAM');
  dimension(x-halfBeam-62,y+halfLength,x-halfBeam-62,y-halfLength,metres(length));
  text('STERN',x,277,27,blue,'center','monospace');
  text('FORWARD RAMP',x,1517,27,blue,'center','monospace');
  leader(x+.7*scale,y+(lid.position.z-length/2)*scale,1124,1090,'Split cover','left');
  const front = 1808;
  text('FORWARD ELEVATION',front,372,28,muted,'center','monospace');
  render(front,771,1130,602,scale,[0,0,1],[0,.8,length/2]);
  dimension(front-halfBeam,1118,front+halfBeam,1118,metres(beam));
  text(metres(2*wall)+' cockpit inside the '+beam+' m beam',front,1220,32,ink,'center','sans-serif',500);
  text('FORWARD RAMP   ·   MATES TO CARRIER',front,1320,27,red,'center','monospace');
}

function profile() {
  sheet('04','Side profile',
    'The roof PDC sits beneath a split armored cover for transit. The sensor housing rises at '+rake+' to the deck.');
  const {x,note} = sideView(865,.8,96,2212,1100,false);
  dimension(x(0),269,x(length),269,metres(length));
  note(aftSensor.z,aftSensor.y,656,389,'Aft optical array');
  note(lid.position.z,coverHeight,1210,389,'PDC stowed');
  note(faceAt(4.06),4.06,2026,405,rake+' tower face');
  note(.62,-.6,234,1406,'Stern');
  note(port.z,port.y,2140,1406,'Lift jet shield');
}

// Use light technical finishes and depth-tested crease lines for the four
// outside projections. Keep the inspection drawings in their original paint.
function draft(model) {
  const paint = { plate:0xa9b8c3, slate:0x929fad, steel:0x788a9a, black:0x384d5c, edge:0xc6d1d8 };
  const lines = new T.LineBasicMaterial({color:ink,transparent:true,opacity:.58});
  for (const mesh of model.children) {
    const tint = paint[mesh.material.name];
    if (tint) mesh.material = new T.MeshStandardMaterial({
      color:tint, roughness:.85, metalness:.06, side:T.DoubleSide,
      polygonOffset:true, polygonOffsetFactor:1, polygonOffsetUnits:1,
    });
    mesh.add(new T.LineSegments(new T.EdgesGeometry(mesh.geometry,32),lines));
  }
}

function turnaround() {
  sheet('05','External turnaround',
    'Hull length excludes the gun barrels. For atmospheric entry, the ramp closes and shields cover the lift jets.');
  // In the lower front elevation the roof mount remains up, while the
  // landing gear, engine covers and boarding ramp are in the flight position.
  const entry = lander(false);
  setSkiffPDC(entry,1);
  batch(entry);
  const landed = open.clone();
  draft(entry);
  draft(landed);
  const crew = bakeLandingCrew();
  landed.add(crew);

  // +Z faces left in both the profile and the plan. Project every callout
  // and extension line in those same axes so the stations stay registered.
  const scale = Math.min(39,680/beam);
  const bow = 536, side = 1688, first = 500, second = 1140, plan = 1195;
  const x = z => side + (length/2-z)*scale;
  const centre = [0,1.55,length/2];
  const y = (row,h) => row + (centre[1]-h)*scale;
  const half = beam*scale/2;
  for (const axis of [bow,x(0),x(length)]) line(axis,209,axis,1538,'#97b0be',1.6,[16,7,3,7]);
  line(1180,plan,2205,plan,'#97b0be',1.6,[16,7,3,7]);
  line(60,795,2340,795,'#c7d6dd');
  line(1058,208,1058,1536,'#c7d6dd');
  render(bow,first,940,584,scale,[0,0,1],centre,{model:landed});
  render(side,first,1050,584,scale,[1,0,0],centre,{model:landed});
  render(bow,second,940,584,scale,[0,0,1],centre,{model:entry});
  crew.visible = false;
  render(side,plan,1050,718,scale,[0,1,0],[0,0,length/2],{up:[-1,0,0],model:landed});
  text('LANDING',107,245,28,blue,'left','monospace');
  text('ENTRY',107,865,28,blue,'left','monospace');
  dimension(x(length),831,x(0),831,metres(length)+'  HULL');
  dimension(bow-half,1468,bow+half,1468,metres(beam)+'  BEAM');
  leader(bow+lens.x*scale,y(first,lens.y),840,314,'Searchlight');
  leader(x(gun.z),y(first,gun.y),1732,260,'Roof PDC');
  leader(x(remote.z+1.67),y(first,remote.y+1.5),1185,343,'Heavy gun');
  leader(x(optics.z),y(first,optics.y),2144,273,'Aft optics');
  leader(bow+starboard.x*scale,y(second,starboard.y),906,1393,'Jet cover');
  leader(x(launcher.z),plan+launcher.x*scale,1160,1420,'40 mm');
  text('launcher',1160,1483,30,red,'center');
  leader(x(hatch.z),plan+hatch.x*scale,2237,937,'Hatch');
  leader(x(tubes.z),plan+tubes.x*scale,2237,1096,'Rocket tubes');
}

function marinePlan() {
  sheet('06','Marine cabin and boarding ramp',
    'The cabin widens behind the inner pressure door. The ramp extension slides beneath the main leaf for docking.');
  const {halfWidth,floor} = marineCell;
  const {z:hinge,run,drop} = landingRamp;
  const cx = 1250, cy = 639, station = 13.5, scale = 101;
  const x = z => cx+(z-station)*scale;
  const y = u => cy-u*scale;
  const model = compartment.clone();
  draft(model);
  render(cx,cy,2070,700,scale,[0,1,0],[0,0,station],{up:[1,0,0],cut:[0,-1,0,-.69],model});
  dimension(144,y(-halfWidth),144,y(halfWidth),metres(halfWidth*2)+'  SHELL');
  dimension(x(10.9),y(-clearHalf),x(10.9),y(clearHalf),metres(clearHalf*2)+'  AISLE');
  dimension(x(aftDoor),256,x(rampDoor),256,metres(rampDoor-aftDoor)+'  LOCK');
  dimension(x(hinge),256,x(hinge+run),256,metres(run)+'  RUN');
  leader(x(3.94),cy,325,295,'Ladder');
  leader(x(portBin.z),y(portBin.x),265,972,bins.length+' mission bins');
  leader(x(seat.z),y(2.31),704,255,'Folding seats');
  leader(x(clamp.z),y(2.32),1154,255,'Suit clamps');
  line(62,1030,2338,1030,'#afc1ca');
  line(1158,1054,1158,1548,'#afc1ca');
  text('CABIN    /    LOOKING AFT',94,1086,27,muted,'left','monospace');
  render(599,1312,930,378,136,[0,0,1],[0,-1.28,4.5],{cut:[0,0,-1,5.72],model});
  leader(599+kit.x*136,1312+(-1.28-kit.y)*136,599,1507,'Underseat kits');
  text('RAMP    /    SIDE VIEW',1210,1086,27,muted,'left','monospace');
  const zoom = 134, hx = 1570, hy = 1173;
  const end = hx + run*zoom, foot = hy + drop*zoom;
  render(1770,1327,1080,415,zoom,[-1,0,0],[0,floor-(1327-hy)/zoom,hinge+(1770-hx)/zoom],
    {model,cut:[1,0,0,0]});
  line(hx,hy,end+65,hy,blue,2,[11,9]);
  line(hx-58,foot+17,end+67,foot+17,muted);
  const angle = Math.atan2(drop,run);
  dimension(hx+Math.sin(angle)*79,hy-Math.cos(angle)*79,end+Math.sin(angle)*79,foot-Math.cos(angle)*79,
    metres(Math.hypot(run,drop))+'  RAMP');
  dimension(end+98,foot,end+98,hy,metres(drop));
  // Measure the slope at the foot of the ramp against the skid plane.
  ctx.beginPath();
  ctx.arc(end,foot+17,210,Math.PI,Math.PI+angle);
  ctx.strokeStyle = blue;
  ctx.lineWidth = 2;
  ctx.stroke();
  text(T.MathUtils.radToDeg(angle).toFixed(1)+'°',end-236,foot-49,32,blue,'right','monospace');
}

// Project both passes through the same orthographic camera. Clip only the
// inboard pass so the outside armor and the full undercarriage stay visible.
function overlay() {
  sheet('07','Cabin and ramp overlay',
    'Door centers are 3.50 m apart. The ramp extension slides into the main leaf before it closes against the hull.');
  const scale = 86, origin = 180, datum = 976;
  const x = z => origin + z*scale, y = h => datum - h*scale;
  const { floor, roof, aft, forward } = marineCell;
  const { z:hinge, run, drop } = landingRamp;
  const tip = hinge+run;
  const pass = (model,cut) => render(x(length/2),y(1.62),2240,1292,scale,
    [-1,0,0],[0,1.62,length/2],{model,cut});
  const outside = open.clone();
  draft(outside);
  ctx.save();
  ctx.globalAlpha = .65;
  pass(outside);
  ctx.restore();

  const cabin = '#087f8c', lock = '#ac4c1f', ramp = '#bb5914';
  // The section shows the far bank. Fill in the flight deck and the
  // ladder well too, leaving the arc between the ramp and latch transparent.
  const windows = [
    [flightCell.aft,flightCell.forward,pilot.y,pilot.y+headroom],
    [3.6,aftDoor,floor,roof],
    [aftDoor,rampDoor,floor,roof],
    [rampDoor,hinge,floor,roof],
  ];
  ctx.save();
  ctx.beginPath();
  for (const [a,b,lo,hi] of windows) ctx.rect(x(a),y(hi),x(b)-x(a),y(lo)-y(hi));
  ctx.rect(x(3.6),y(pilot.y),x(flightCell.forward)-x(3.6),y(roof)-y(pilot.y));
  ctx.clip();
  ctx.globalAlpha = .91;
  const inside = compartment.clone();
  draft(inside);
  pass(inside,[1,0,0,0]);
  ctx.restore();

  for (const [i,[a,b,lo,hi]] of windows.entries()) {
    if (i===3) continue;
    ctx.strokeStyle = i===2 ? lock : cabin;
    ctx.lineWidth = 5;
    ctx.fillStyle = i===2 ? '#f280342b' : '#00c2ce22';
    ctx.fillRect(x(a),y(hi),x(b)-x(a),y(lo)-y(hi));
    ctx.strokeRect(x(a),y(hi),x(b)-x(a),y(lo)-y(hi));
  }
  const hingeX = x(hinge), hingeY = y(floor), toeX = x(tip), toeY = y(floor-drop);
  // Paint the deployed leaf over the near jet covers, including the portion
  // that the side view would normally hide behind the outer chines.
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(hingeX-5,hingeY-9);
  ctx.lineTo(toeX+17,toeY-5);
  ctx.lineTo(toeX+17,toeY+26);
  ctx.lineTo(hingeX-5,hingeY+24);
  ctx.clip();
  pass(inside,[1,0,0,0]);
  ctx.restore();
  line(hingeX,hingeY,toeX,toeY,ramp,7);
  line(hingeX,hingeY,x(rampLatch.z),y(rampLatch.y),ink,5,[13,9]);
  for (const [u,v] of [[hingeX,hingeY],[toeX,toeY]]) {
    ctx.fillStyle = ramp;
    ctx.beginPath();
    ctx.arc(u,v,10,0,2*Math.PI);
    ctx.fill();
  }
  dimension(x(0),240,x(length),240,metres(length)+'  HULL');
  text('STERN',x(0),295,25,muted,'left','monospace');
  text('BOW →',x(length),295,25,muted,'right','monospace');
  function tag(label,u,v,toX,toY,color) {
    line(u,v,toX,toY+20,color,3);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(u,v,6,0,2*Math.PI);
    ctx.fill();
    text(label,toX,toY,30,color,'center');
  }
  tag('Flight deck',x(pilot.z),y(1.61),534,340,cabin);
  tag('Marine cabin',x(10.7),y(-.03),936,340,cabin);
  tag('Stowed ramp',x(rampLatch.z),y(rampLatch.y),2142,590,ink);
  tag('Hinge',hingeX,hingeY,2170,1100,ramp);
  for (const z of [aft,forward,aftDoor,rampDoor]) {
    line(x(z),hingeY+8,x(z),1443,muted,1.8,[9,8]);
  }
  dimension(x(aft),1448,x(forward),1448,metres(forward-aft));
  dimension(x(aftDoor),1448,x(rampDoor),1448,metres(rampDoor-aftDoor));
  text('Wide cabin',x((aft+forward)/2),1510,31,cabin,'center');
  text('Airlock',x((aftDoor+rampDoor)/2),1510,31,lock,'center');
  text(metres(Math.hypot(run,drop))+' ramp',x(hinge+run/2),1510,31,ramp,'center');
  line(hingeX,hingeY+32,hingeX,1443,muted,1.8,[9,8]);
  line(toeX,toeY+12,toeX,1443,muted,1.8,[9,8]);
  dimension(hingeX,1448,toeX,1448,metres(run)+' RUN');
}

const drawings = { overlay, 'flight-deck':flightDeck, section, beam:beamPlan, profile, turnaround, 'marine-cabin':marinePlan };

export function draw(name) {
  drawings[name]();
  return paper;
}

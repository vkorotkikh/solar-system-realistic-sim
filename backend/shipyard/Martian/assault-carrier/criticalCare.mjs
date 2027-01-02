import { CatmullRomCurve3, CircleGeometry, Group, Mesh, PlaneGeometry, TubeGeometry, Vector3 } from 'three';
import { block, drum, loft, material } from '../battlecruiser-precursor/forms.mjs';
import { batch } from '../battlecruiser-precursor/model.mjs';
import layout from './layout.json' with { type: 'json' };

const plane = new PlaneGeometry(), cap = new CircleGeometry(.043,8);
const up = new Vector3(0,0,1);
const sides = [-1,1];

// The equipment faces local +Y, from the service wall toward the patient.
// Give the box a clipped outline and a shallow bevel at the instrument face.
function casework(g, paint, x, front, z, w, d, h, corner) {
  const bevel = corner*.36;
  const body = loft(g,'steel',[
    [-d,0,0,w/2,h/2,corner],
    [0,0,0,w/2-bevel,h/2-bevel,corner],
  ]);
  body.material = paint;
  body.rotation.x = -Math.PI/2;
  body.position.set(x,front,z);
}

// Flush markings, grille slots and lenses need just their outward face.
function face(g, paint, x, y, z, w, h) {
  const m = new Mesh(plane,material(paint));
  m.position.set(x,y,z);
  m.rotation.x = -Math.PI/2;
  m.scale.set(w,h,1);
  g.add(m);
}

function line(g, paint, radius, points, steps) {
  const path = new CatmullRomCurve3(points.map(p => new Vector3(...p)));
  g.add(new Mesh(new TubeGeometry(path,steps,radius,4),paint));
}

function monitor(g, trim, finish) {
  // The display is on a draw-out cradle above the service outlets. Walk
  // mounts the shared vitals graphic 2 mm ahead of the black glass.
  block(g,'steel',0,.293,1.79,.29,.094,.26);
  casework(g,finish('enamel'),0,.466,1.777,.731,.126,.493,.041);
  block(g,'black',0,.4735,1.79,.606,.015,.366);
  // Nurse call annunciator, visible above the monitor from the aisle.
  block(trim,'black',0,.293,2.14,.416,.094,.106);
  face(trim,'ion',.144,.341,2.14,.066,.021);
  face(trim,'ion',.144,.341,2.14,.021,.066);
  for (let i=0;i<3;i++) face(trim,i ? 'steel' : 'ion',.044-i*.093,.341,2.14,.081,.036);
  for (const s of sides) {
    block(trim,'steel',s*.325,.477,1.79,.018,.022,.321);
    face(trim,'edge',s*.325,.489,1.79,.008,.201);
    for (let i=0;i<4;i++) face(trim,'black',s*(.184+i*.023),.467,1.57,.012,.027);
  }
  for (let i=-2;i<=2;i++) {
    face(trim,i===2 ? 'oxide' : 'steel',i*.057,.467,1.57,.046,.025);
    face(trim,i===-2 ? 'ion' : 'edge',i*.057,.468,1.57,.021,.005);
  }
  // Colour-keyed medical gas and suction ports, capped when unoccupied.
  casework(g,finish('steel'),0,.34,1.357,.71,.094,.185,.025);
  for (const [i,paint] of ['sea','amber','enamel','sea'].entries()) {
    const x = (i-1.5)*.158;
    drum(trim,'edge',x,.36,1.357,.054,.04,8,.043,true).rotation.x = -Math.PI/2;
    const plug = new Mesh(cap,finish(paint));
    plug.position.set(x,.38,1.357);
    plug.rotation.x = -Math.PI/2;
    trim.add(plug);
    face(trim,'black',x,.381,1.357,.036,.012);
  }
}

function ventilator(g, trim, finish) {
  const x = .627;
  casework(g,finish('enamel'),x,.397,1.713,.434,.151,.526,.034);
  face(trim,'black',x,.398,1.868,.334,.109);
  for (let i=0;i<10;i++) {
    const u = x+.139-i*.031;
    face(trim,i<6 ? 'ion' : 'plate',u,.399,1.88,.022,.041);
    face(trim,i===8 ? 'hot' : 'edge',u,.399,1.84,.019,.006);
  }
  for (let i=0;i<5;i++) face(trim,'steel',x-.067,.398,1.655+.026*i,.188,.013);
  drum(trim,'black',x+.109,.411,1.706,.069,.028,8,.059).rotation.x = -Math.PI/2;
  drum(trim,'edge',x+.109,.44,1.706,.046,.03,8,.04).rotation.x = -Math.PI/2;
  face(trim,'black',x+.109,.456,1.726,.009,.026);

  // The two limbs of the breathing circuit meet at the parked Y-piece.
  // Keep the loop within the service panel, clear of the pillow and IVs.
  block(g,'steel',x,.325,1.279,.157,.158,.103);
  block(g,'edge',x,.424,1.279,.122,.04,.069);
  for (const s of sides) {
    const port = x+s*.102;
    drum(trim,'steel',port,.415,1.549,.051,.036,8,.04).rotation.x = -Math.PI/2;
    block(trim,'black',x+s*.039,.454,1.279,.041,.02,.046);
    line(trim,finish(s>0 ? 'sea' : 'edge'),.016,[
      [port,.433,1.549],[port,.469,1.521],[x+s*.149,.444,1.285],
      [x+s*.134,.404,1.112],[x+s*.061,.421,1.131],[x+s*.039,.451,1.262],
    ],10);
  }
}

function infusions(g, trim, finish) {
  const x = -.627;
  block(g,'steel',x,.307,2.212,.423,.122,.043);
  block(g,'steel',x,.2805,1.438,.347,.069,.39);
  for (const s of sides) {
    const u = x+s*.104;
    // Sealed bags hang from the retaining bar by their crimped ends.
    const bag = loft(g,'edge',[
      [1.886,u,.348,.035,.018,.009],[1.932,u,.348,.081,.045,.016],
      [2.14,u,.348,.081,.045,.016],[2.1905,u,.348,.044,.014,.007],
    ]);
    bag.material = finish('enamel');
    face(trim,s<0 ? 'steel' : 'oxide',u,.394,2.084,.119,.051);
    for (let i=0;i<4;i++) face(trim,'plate',u+.033,.394,1.962+i*.023,i%2 ? .029 : .047,.006);
    block(trim,'steel',u,.348,1.861,.039,.037,.05);
  }
  // Route the second line around the upper pump to the lower side inlet.
  line(trim,finish('edge'),.008,[
    [x+.104,.348,1.836],[x+.104,.348,1.788],[x+.14,.386,1.73],[x+.14,.391,1.628],
  ],4);
  line(trim,finish('edge'),.008,[
    [x-.104,.348,1.836],[x-.12,.348,1.775],[x-.222,.372,1.69],
    [x-.23,.372,1.485],[x-.231,.372,1.369],[x-.214,.372,1.334],
  ],8);
  block(trim,'steel',x-.212,.372,1.334,.026,.039,.039);
  // Stacked drivers with visible barrels, plunger stops and dose scales.
  for (const s of sides) {
    const z = 1.438+s*.104;
    casework(g,finish('enamel'),x,.427,z,.417,.112,.196,.021);
    face(trim,'black',x+.044,.428,z+.038,.242,.06);
    face(trim,'ion',x+.12,.429,z+.038,.059,.022);
    for (let j=0;j<5;j++) face(trim,'edge',x+j*.015-.052,.429,z+.038,.007,j%2 ? .014 : .032);
    block(trim,'oxide',x-.13,.44,z+.033,.072,.026,.068);
    drum(trim,'edge',x,.452,z-.042,.022,.267,8,.022,true).rotation.y = Math.PI/2;
    for (const t of sides) block(trim,'steel',x+t*.147,.452,z-.042,.032,.063,.056);
  }
}

export function criticalCare(g, stations, finish) {
  const rack = new Group(), trim = new Group();
  block(rack,'slate',0,.213,1.621,1.748,.066,1.282);
  monitor(rack,trim,finish);
  ventilator(rack,trim,finish);
  infusions(rack,trim,finish);
  // The wall and instrument cases protect the fine hardware. Batch this
  // first so the collision pass sees only the individual solid fittings.
  batch(trim);
  for (const part of trim.children) part.userData.walkSurface = true;
  rack.add(...trim.children);
  for (const {x,head,toward} of stations) {
    const origin = new Vector3(x,head,layout.infirmaryDeck);
    const yaw = toward>0 ? 0 : Math.PI;
    for (const part of rack.children) {
      const copy = part.clone();
      copy.position.applyAxisAngle(up,yaw).add(origin);
      copy.rotateOnWorldAxis(up,yaw);
      g.add(copy);
    }
  }
}

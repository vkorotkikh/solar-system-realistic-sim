import { Group, Mesh, MeshStandardMaterial, RingGeometry, Vector3 } from 'three';
import { block, drum, loft, material } from '../battlecruiser-precursor/forms.mjs';
import { seat } from './engineeringStations.mjs';
import { watchPlatform } from './watchFloor.mjs';

const sides = [-1, 1];
const up = new Vector3(0, 0, 1);
const glass = new MeshStandardMaterial({
  name:'Command glass', color:0x061822, roughness:.18, metalness:.27, emissive:0x092738,
});
const webbing = new MeshStandardMaterial({
  name:'Watch webbing', color:0x914438, roughness:.82,
});

// A seated operator faces local +Y. The two wing stations turn outboard
// against the capsule wall, leaving the middle free for the companionway.
export const capsuleSeats = [
  { x:-1.51, y:11.15, z:0, yaw:0, role:'ops' },
  { x: 1.51, y:11.15, z:0, yaw:0, role:'drive' },
  { x:-1.51, y:11.15, z:watchPlatform.height, yaw:0, role:'helm' },
  { x: 1.51, y:11.15, z:watchPlatform.height, yaw:0, role:'nav' },
  { x:-2.34, y:8.31, z:0, yaw: Math.PI/2, role:'bay' },
  { x: 2.34, y:8.31, z:0, yaw:-Math.PI/2, role:'systems' },
];
const main = { kind:'main', width:1.44, height:.48, y:1.1, z:1.49, tilt:1.32 };
const touch = { kind:'touch', width:.78, height:.26, y:.69, z:1.011, tilt:.27 };
const plot = { kind:'plot', role:'plot', width:2.18, height:.84, x:0, y:5.32, z:1.056, yaw:0, tilt:0 };

// The wing consoles stand 50 mm closer to their seats to clear the hatch jambs.
const reach = yaw => yaw === 0 ? 0 : -.05;

// All positions are relative to the floor of the capsule. A screen's plane
// turns about X toward the operator before the entire station turns about Z.
export const capsuleScreens = [
  ...[main,touch].flatMap(panel => capsuleSeats.map(({ x,y,z,yaw,role }) => {
    const distance = panel.y + reach(yaw);
    return {
      ...panel, role, yaw,
      x:x - Math.sin(yaw)*distance, y:y + Math.cos(yaw)*distance, z:z + panel.z,
    };
  })),
  plot,
];

function panel(g, { kind,y,z,tilt,width:w,height:h }) {
  // Offsets in the plane of the instrument. The glass stops 3 mm below
  // the live readout. Low-profile marks remain visible in the offline model.
  const strip = (finish,u,v,d,a,b,t) =>
    block(g,finish,u,y,z,a,b,t).rotateX(tilt).translateY(v).translateZ(d);
  // The plot is a thin sealed tablet. Only the operator terminals need
  // the deeper electronics enclosure below the display.
  const depth = kind === 'plot' ? .038 : .096;
  strip('steel',0,0,-.023-depth/2,w+.122,h+.104,depth);
  strip('black',0,0,-.026,w+.081,h+.073,.031);
  strip('black',0,0,-.012,w+.008,h+.008,.018).material = glass;
  for (const s of sides) {
    strip('edge',s*(w/2+.045),0,-.018,.009,h-.032,.018);
    strip('ion',s*w*.406,h*.382,-.002,w*.118,.009,.001);
  }
  if (kind === 'plot') {
    // Static chart for the shipyard model, just under the live flight map.
    for (const radius of [.113,.216,.338]) {
      const ring = new Mesh(new RingGeometry(radius-.005,radius,48),material('edge'));
      ring.position.set(0,y,z-.002);
      g.add(ring);
    }
    strip('oxide',0,0,-.002,.107,.107,.001);
    strip('ion',.231,.246,-.001,.05,.018,.001);
    for (const s of sides) {
      for (let i=0;i<6;i++) {
        const length = [.38,.19,.27,.35,.23,.29][i];
        strip(i===3?'oxide':'edge',s*(.98-length/2),.21-.095*i,-.002,length,.015,.001);
      }
    }
    return strip;
  }
  for (let i=0;i<5;i++) {
    const length = w*[.35,.26,.32,.21,.28][i];
    strip(i===2?'oxide':'edge',length/2-w*.456,h*(.22-.126*i),-.002,length,.01,.001);
    strip('plate',w*(.146+i*.065),-.32*h+length*.2,-.002,w*.043,length*.4,.001);
  }
  return strip;
}

export function watchCouch() {
  const g = new Group();
  // The same shock cradle and powered reels used on the engineering watch.
  seat(g);
  for (const part of g.children) {
    if (part.material.name === 'Gold webbing') part.material = webbing;
  }
  return g;
}

function terminal() {
  const g = new Group();
  // Electronics spine and twin canted cheek bays. Leave the pilot's feet
  // and the full travel of the shock rails clear underneath the tray.
  loft(g,'slate',[
    [.01,0,1.224,.836,.2,.071],[.087,0,1.224,.82,.2,.071],
    [1.09,0,1.234,.774,.185,.056],[1.17,0,1.204,.785,.181,.058],
    [1.774,0,1.321,.775,.1,.047],
  ]);
  for (const s of sides) {
    const x = s*.718;
    loft(g,'steel',[
      [.014,x,1.081,.128,.323,.062],[.128,x,1.081,.122,.323,.059],
      [.534,x,1.042,.109,.264,.046],[.848,x,.953,.15,.442,.058],
      [.986,x,1.001,.157,.38,.062],
    ]);
    block(g,'black',x,.774,.335,.149,.06,.28);
    for (let i=0;i<5;i++) block(g,'plate',x,.74,.259+i*.037,.123,.021,.014);
    block(g,'oxide',x,.601,.793,.18,.026,.071).rotation.x = .51;
    block(g,'black',x,.941,.907,.311,.794,.067).rotation.x = .19;
  }
  loft(g,'black',[
    [.782,0,.91,.789,.359,.058],[.879,0,.891,.873,.416,.067],
    [.922,0,.903,.875,.41,.076],[1.055,0,1.066,.848,.22,.062],
    [1.202,0,1.106,.846,.157,.057],
  ]);

  const face = panel(g,main);
  face('slate',0,.316,-.06,1.688,.075,.229);
  face('lamp',0,.277,.033,.638,.012,.019);
  face('black',0,-.337,-.07,1.578,.107,.12);
  for (const s of sides) {
    face('plate',s*.814,0,-.067,.058,.63,.158);
    face('oxide',s*.814,.219,.017,.032,.081,.013);
    face('edge',s*.814,-.052,.016,.018,.33,.011);
    face('black',s*.695,.312,.054,.127,.045,.024);
    face('hot',s*.695,.312,.069,.084,.013,.01);
    for (let i=0;i<6;i++) {
      face(i===5?'oxide':'plate',s*(.101+.115*i),-.337,-.002,.083,.053,.03);
      face(i===1?'ion':'edge',s*(.101+.115*i),-.33,.014,.055,.011,.005);
    }
  }

  // Secondary touch surface with physical selectors usable in gloves.
  const tray = panel(g,touch);
  for (const s of sides) {
    tray('steel',s*.626,0,-.068,.373,.386,.105);
    tray('black',s*.618,0,-.017,.321,.349,.023);
    tray('edge',s*.81,0,-.009,.024,.367,.069);
    for (let i=0;i<3;i++) {
      const u = s*(.509+.09*i);
      tray('slate',u,-.074,.002,.061,.145,.016);
      tray(i===2?'oxide':'edge',u,-.109+.034*i,.019,.065,.038,.023);
    }
    const dial = tray('slate',s*.57,.094,.002,.129,.129,.023);
    const knob = drum(g,'edge',0,0,0,.049,.038,16);
    knob.position.copy(dial.position);
    knob.rotateX(touch.tilt).translateZ(.03);
    tray('black',s*.57,.115,.053,.011,.041,.01);
    tray('hot',s*.706,.112,.01,.073,.021,.021);
  }
  return g;
}

function commandTable(g) {
  const { y } = plot;
  // The tablet floats over an open cradle. Each fork carries two small
  // vibration mounts directly under the rim, leaving the center clear.
  const face = panel(g,plot);
  loft(g,'black',[
    [.968,0,y,1.114,.428,.051],[.997,0,y,1.193,.494,.056],
    [1.041,0,y,1.193,.494,.056],
  ]);
  for (const s of sides) {
    const x = s*.852;
    loft(g,'steel',[
      [.034,x,y,.247,.355,.078],[.081,x,y,.217,.319,.075],
      [.112,x,y,.149,.197,.044],
    ]);
    block(g,'black',x,y,.155,.189,.316,.147);
    for (const t of sides) {
      loft(g,'plate',[
        [.16,x,y+t*.063,.081,.07,.023],
        [.597,s*.723,y+t*.112,.069,.062,.018],
        [.833,s*.957,y+t*.274,.068,.078,.02],
        [.888,s*.992,y+t*.293,.082,.092,.022],
      ]);
      drum(g,'black',s*.992,y+t*.293,.919,.078,.087,10);
      drum(g,'edge',s*.992,y+t*.293,.96,.048,.046,10);
      block(g,'oxide',s*.992,y+t*.377,.864,.113,.022,.03);
    }
    block(g,'slate',s*.723,y,.597,.147,.301,.087);
    block(g,'ion',s*.723,y,.601,.151,.154,.021);
    // Thumb controls live on the short ends. Rounded grab rails sit
    // outside the glass so an anchored hand cannot cover the map.
    face('slate',s*1.158,0,-.009,.102,.841,.05);
    face('oxide',s*1.158,.337,.02,.056,.087,.019);
    for (let i=0;i<4;i++) {
      face('edge',s*1.158,-.308+i*.087,.019,.038,.058,.016);
    }
    for (const t of sides) {
      const u = t*.762;
      for (const offset of [-.261,.261]) {
        block(g,'steel',u+offset,y+s*.518,.999,.069,.181,.091);
        block(g,'oxide',u+offset,y+s*.587,1.022,.046,.048,.05);
      }
      drum(g,'black',u,y+s*.59,1.011,.027,.523,10).rotation.y = Math.PI/2;
      drum(g,'edge',u,y+s*.59,1.011,.029,.361,10).rotation.y = Math.PI/2;
      block(g,'ion',u,y+s*.493,1.015,.318,.007,.009);
    }
  }
}

function place(g, assembly, { x,y,z,yaw }, offset) {
  const position = new Vector3(x,y,z);
  for (const part of assembly.children) {
    const copy = part.clone();
    copy.rotateOnWorldAxis(up,yaw);
    copy.position.y += offset;
    copy.position.applyAxisAngle(up,yaw).add(position);
    g.add(copy);
  }
}

export function capsuleConsoles(g) {
  const chair = watchCouch(), desk = terminal();
  for (const station of capsuleSeats) {
    place(g,chair,station,0);
    place(g,desk,station,reach(station.yaw));
  }
  commandTable(g);
}

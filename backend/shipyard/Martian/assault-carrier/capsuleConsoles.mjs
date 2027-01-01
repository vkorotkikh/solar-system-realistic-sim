import { Group, MeshStandardMaterial, Vector3 } from 'three';
import { block, drum, loft } from '../battlecruiser-precursor/forms.mjs';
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

function panel(g, { y,z,tilt,width:w,height:h }) {
  // Offsets in the plane of the instrument. The glass stops 3 mm below
  // the live readout. Low-profile marks remain visible in the offline model.
  const strip = (finish,u,v,d,a,b,t) =>
    block(g,finish,u,y,z,a,b,t).rotateX(tilt).translateY(v).translateZ(d);
  strip('steel',0,0,-.071,w+.122,h+.104,.096);
  strip('black',0,0,-.026,w+.081,h+.073,.031);
  strip('black',0,0,-.012,w+.008,h+.008,.018).material = glass;
  for (const s of sides) {
    strip('edge',s*(w/2+.045),0,-.018,.009,h-.032,.018);
    strip('ion',s*w*.406,h*.382,-.002,w*.118,.009,.001);
  }
  for (let i=0;i<5;i++) {
    const length = w*[.35,.26,.32,.21,.28][i];
    strip(i===2?'oxide':'edge',length/2-w*.456,h*(.22-.126*i),-.002,length,.01,.001);
    strip('plate',w*(.146+i*.065),-.32*h+length*.2,-.002,w*.043,length*.4,.001);
  }
  return strip;
}

function couch() {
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
  loft(g,'steel',[
    [.003,0,y,.49,.347,.096],[.064,0,y,.404,.291,.084],
    [.104,0,y,.302,.219,.052],[.76,0,y,.302,.219,.052],
    [.857,0,y,.57,.361,.073],
  ]);
  for (const s of sides) {
    block(g,'plate',0,y+s*.218,.41,.434,.025,.554);
    block(g,'black',0,y+s*.233,.642,.282,.018,.041);
    block(g,'ion',0,y+s*.245,.642,.153,.009,.01);
    block(g,'black',s*.307,y,.419,.043,.208,.615);
    block(g,'edge',s*.33,y,.419,.015,.036,.487);
    for (const side of sides) {
      block(g,'slate',s*.69,y+side*.206,.783,.669,.106,.087).rotation.y = -s*.21;
    }
  }
  // Raised black apron and segmented handholds around the recessed chart.
  loft(g,'black',[
    [.821,0,y,1.049,.391,.074],[.932,0,y,1.222,.522,.081],
    [.988,0,y,1.222,.522,.081],[1.032,0,y,1.179,.48,.046],
  ]);
  const face = panel(g,plot);
  for (const s of sides) {
    face('slate',s*1.166,0,-.008,.094,.841,.049);
    face('oxide',s*1.166,.337,.017,.044,.087,.012);
    for (let i=0;i<4;i++) {
      face('edge',s*1.166,-.302+i*.083,.019,.028,.048,.014);
    }
    for (const side of sides) {
      block(g,'plate',side*.787,y+s*.484,.988,.511,.071,.128);
      block(g,'edge',side*.787,y+s*.518,1.008,.357,.014,.027);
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
  const chair = couch(), desk = terminal();
  for (const station of capsuleSeats) {
    place(g,chair,station,0);
    place(g,desk,station,reach(station.yaw));
  }
  commandTable(g);
}

import { Group, Mesh, MeshStandardMaterial, RingGeometry, Vector3 } from 'three';
import { block, drum, loft, material } from '../battlecruiser-precursor/forms.mjs';
import { seat } from './engineeringStations.mjs';
import { watchPlatform } from './watchFloor.mjs';
import { controlPad, couchHardware, glass, selectorRail } from './consoleControls.mjs';

const sides = [-1, 1];
const up = new Vector3(0, 0, 1);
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

// Local u and v follow the panel, positive depth faces the operator.
function surface(g, { y,z,tilt }) {
  return (finish,u,v,d,w,h,t) =>
    block(g,finish,u,y,z,w,h,t).rotateX(tilt).translateY(v).translateZ(d);
}

function panel(g, screen) {
  const { kind,y,z,tilt,width:w,height:h } = screen;
  const face = surface(g,screen);
  // A chamfered outer casting, recessed shock seal and glass. Offline
  // graphics sit between the glass and the live image, under 3 mm away.
  const rim = kind === 'main' ? .039 : .022;
  loft(g,'steel',[
    [-.052,0,0,w/2+rim-.01,h/2+rim-.01,.018],
    [-.024,0,0,w/2+rim,h/2+rim,.016],
    [-.009,0,0,w/2+rim-.006,h/2+rim-.006,.012],
  ]).rotateX(tilt).position.set(0,y,z);
  face('black',0,0,-.009,w+.027,h+.027,.01);
  face('black',0,0,-.006,w+.006,h+.006,.006).material = glass;
  for (const s of sides) {
    face('slate',s*(w/2+.011),0,-.003,.011,h+.016,.009);
    face('slate',0,s*(h/2+.011),-.003,w+.012,.011,.009);
  }
  if (kind === 'plot') {
    for (const radius of [.113,.216,.338]) {
      const ring = new Mesh(new RingGeometry(radius-.002,radius,48),material('edge'));
      ring.position.set(0,y,z-.002);
      g.add(ring);
    }
    face('oxide',0,0,-.002,.032,.032,.001);
    face('ion',.231,.246,-.001,.024,.008,.001);
    for (const s of sides) {
      for (let i=0;i<6;i++) {
        const length = [.38,.19,.27,.35,.23,.29][i];
        face(i===3?'oxide':'edge',s*(.98-length/2),.21-.095*i,-.002,length,.007,.001);
      }
    }
  } else {
    for (let i=0;i<5;i++) {
      const length = w*[.35,.26,.32,.21,.28][i];
      face(i===2?'oxide':'edge',length/2-w*.456,h*(.22-.126*i),-.002,length,.006,.001);
      face('plate',w*(.146+i*.065),-.32*h+length*.2,-.002,w*.024,length*.4,.001);
    }
  }
  return face;
}

export function watchCouch(thumbKeys = true) {
  const g = new Group();
  // The same shock cradle and powered reels used on the engineering watch.
  seat(g,false);
  couchHardware(g);
  // A shallow thumb switch and two guarded trim keys sit beyond the
  // elbow cushion. The flight deck fits the stick and throttle here.
  if (thumbKeys) for (const s of sides) {
    const x = s*.448;
    block(g,'steel',x,.21,.941,.121,.144,.008);
    block(g,'black',x,.21,.947,.109,.133,.006);
    drum(g,'steel',x-s*.022,.233,.953,.021,.008,12);
    drum(g,'oxide',x-s*.022,.233,.96,.014,.009,12,.012);
    block(g,'cream',x-s*.022,.233,.965,.003,.015,.001,s*.53).userData.walkSurface = true;
    for (const t of sides) {
      block(g,'steel',x+s*.024+t*.019,.2,.954,.005,.086,.012).userData.walkSurface = true;
    }
    for (const v of [.181,.219]) {
      block(g,'plate',x+s*.024,v,.956,.027,.029,.012);
      block(g,'edge',x+s*.024,v,.962,.013,.003,.001);
    }
    block(g,'ion',x-s*.022,.177,.951,.014,.004,.002);
  }
  for (const part of g.children) {
    if (part.material.name === 'Gold webbing') part.material = webbing;
  }
  return g;
}

function monitor(g) {
  const face = panel(g,main);
  // A short glare lip shades the inset upper edge. The handholds attach
  // at the sides so a braced hand does not cover any of the live image.
  face('black',0,.274,.001,1.509,.016,.089);
  face('steel',0,.278,.041,1.491,.008,.014);
  for (const s of sides) {
    const x = s*.79;
    face('black',s*.66,.26,.002,.134,.014,.006);
    for (let i=0;i<3;i++) {
      face(i===1?'ion':'plate',s*(.617+.021*i),.26,.006,.012,.004,.003);
    }
    for (const sign of sides) {
      face('steel',s*.773,sign*.15,-.019,.096,.035,.042);
      face('slate',x,sign*.15,.012,.035,.033,.067);
      face('oxide',x,sign*.15,.047,.023,.009,.005);
      face('edge',s*.742,sign*.219,-.008,.006,.006,.004);
    }
    const grip = (finish,r,l) =>
      drum(g,finish,x,main.y,main.z,r,l,12)
        .rotateX(main.tilt).translateZ(.041).rotateX(-Math.PI/2);
    grip('edge',.014,.306);
    grip('black',.0175,.225);
    // A flared collar arrests a sliding glove before it hits the bracket.
    for (const end of sides) {
      grip('slate',.023,.013).translateZ(end*.112);
      grip('oxide',.021,.005).translateZ(end*.121);
      grip('steel',.0185,.003).translateZ(end*.098);
    }
  }
}

function terminal() {
  const g = new Group();
  // A cable spine between two tapered brackets supports both screens.
  // The structure stays aft of the heel cups and outside the knee space.
  loft(g,'slate',[
    [.015,0,1.216,.58,.14,.057],[.132,0,1.216,.524,.128,.048],
    [.89,0,1.194,.458,.13,.061],[1.155,0,1.202,.537,.144,.047],
    [1.695,0,1.272,.527,.078,.035],
  ]);
  // Recessed driver access below the tray, with two captive latches.
  // The front edge stays aft of the operator's footrests.
  block(g,'black',0,1.064,.674,.764,.065,.306);
  block(g,'steel',0,1.031,.674,.749,.014,.29);
  for (const s of sides) {
    block(g,'black',s*.327,1.022,.674,.052,.013,.118);
    block(g,'edge',s*.327,1.016,.674,.014,.012,.085);
    block(g,'oxide',s*.327,1.009,.693,.014,.003,.012);
    for (let i=0;i<7;i++) {
      block(g,'black',s*.143,1.022,.604+i*.023,.238,.008,.01);
    }
    const x = s*.66;
    loft(g,'steel',[
      [.022,x,1.079,.104,.252,.04],[.097,x,1.079,.095,.24,.034],
      [.612,x,1.039,.058,.119,.025],[.828,x,.933,.064,.248,.023],
      [.879,x,.886,.086,.279,.034],[1.062,x,1.081,.086,.165,.027],
      [1.235,x,1.157,.072,.083,.03],[1.342,x,1.188,.064,.082,.03],
    ]);
    block(g,'black',x,1.026,.038,.19,.512,.039);
    block(g,'slate',x,.861,.331,.061,.016,.381).rotation.x = -.154;
  }
  monitor(g);
  selectorRail(g,.938,1.141,.74);
  const face = panel(g,touch);
  // A single folded tray holds the display flush with the removable pads.
  loft(g,'slate',[
    [-.094,0,.023,.722,.157,.039],[-.057,0,0,.779,.175,.029],
    [-.022,0,0,.779,.175,.029],[-.016,0,0,.773,.169,.026],
  ]).rotateX(touch.tilt).position.set(0,touch.y,touch.z);
  face('steel',0,-.165,-.032,1.499,.024,.045);
  // Two removable palm rests follow the edge of the central touch glass.
  // Leave the locating stripe visible between them.
  face('oxide',0,-.165,-.008,.037,.016,.004);
  for (const s of sides) {
    const x = s*.582;
    loft(g,'black',[
      [-.022,s*.212,-.165,.173,.022,.009],
      [-.006,s*.212,-.165,.173,.022,.009],
      [.004,s*.212,-.165,.16,.016,.008],
    ]).rotateX(touch.tilt).position.set(0,touch.y,touch.z);
    controlPad(g,x,touch.y,touch.z,touch.tilt,s);
    face('edge',s*.756,0,-.012,.006,.269,.012);
    // Soft front rolls give each wrist a contact point below the keys.
    drum(g,'black',x,touch.y,touch.z,.02,.3,12)
      .rotateX(touch.tilt).translateY(-.166).translateZ(-.008).rotateY(Math.PI/2);
  }
  return g;
}

function commandTable(g) {
  const { y } = plot;
  // The tablet floats over an open cradle. Each fork carries two small
  // vibration mounts directly under the rim, leaving the center clear.
  const face = panel(g,plot);
  loft(g,'black',[
    [.968,0,y,1.114,.428,.051],[1.004,0,y,1.193,.478,.056],
    [1.036,0,y,1.193,.478,.056],[1.042,0,y,1.187,.472,.052],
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
    block(g,'ion',s*.723,y,.601,.151,.046,.006);
    // Thumb controls live on the short ends. Rounded grab rails sit
    // outside the glass so an anchored hand cannot cover the map.
    const edge = s*1.151;
    face('steel',edge,0,-.014,.082,.822,.021);
    face('slate',edge,0,-.004,.071,.809,.007);
    for (const t of sides) {
      const v = t*.245;
      face('black',edge,v,.001,.047,.221,.006);
      for (let i=-2;i<=2;i++) {
        const row = v+t*i*.039;
        face(i===2?'oxide':'plate',edge,row,.007,.031,.026,.009);
        face('edge',edge,row,.012,.013,.003,.0015);
      }
      face('ion',edge,t*.382,.001,.014,.004,.003);
      drum(g,'black',edge,y+t*.075,1.058,.023,.006,16);
      drum(g,'steel',edge,y+t*.075,1.066,.015,.013,16,.013);
      face('cream',edge,t*.081,.017,.002,.012,.001);
      const u = t*.762;
      for (const offset of [-.228,.228]) {
        block(g,'steel',u+offset,y+s*.52,1.009,.036,.143,.039);
        block(g,'slate',u+offset,y+s*.577,1.01,.042,.043,.047);
        block(g,'oxide',u+offset,y+s*.577,1.035,.016,.007,.004);
      }
      drum(g,'edge',u,y+s*.577,1.01,.014,.46,12).rotation.y = Math.PI/2;
      drum(g,'black',u,y+s*.577,1.01,.018,.326,12).rotation.y = Math.PI/2;
      block(g,'ion',u,y+s*.478,1.015,.067,.003,.005);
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

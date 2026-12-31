import { CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { block, drum, loft } from '../battlecruiser-precursor/forms.mjs';
import { flightCell } from './dropshipHull.mjs';
import { station, stencil } from './panels.mjs';

const sides = [-1,1];
const {halfWidth,aft,forward,floor} = flightCell;
// Local +Z on the side panels points into the cabin.
function lining(g,s) {
  const wall = station(g,'Flight deck liner',s*(halfWidth-.003),1.45,aft,-s*Math.PI/2);
  block(wall,'black',s*(forward-aft)/2,0,.0295,forward-aft,2.4,.065);
  for (let bay=0;bay<3;bay++) {
    const x = s*(.985+1.97*bay);
    const z = aft+s*x;
    loft(wall,'slate',[[.06,x,0,.968,1.176,.15],[.104,x,0,.937,1.126,.168]]);
    loft(wall,'plate',[[.104,x,.094,.749,.492,.073],[.139,x,.094,.711,.465,.095]]);
    loft(wall,'steel',[[.139,x,.094,.635,.383,.06],[.149,x,.094,.617,.364,.084]]);
    block(wall,'oxide',x,-.366,.146,1.23,.049,.016);
    for (const t of sides) {
      for (const y of [-.211,.393]) drum(wall,'black',x+t*.544,y,.151,.019,.009,6);
      block(wall,'black',x+t*.784,-.068,.125,.054,1.04,.061);
      block(wall,'edge',x+t*.784,-.068,.159,.025,.427,.024);
      for (const y of [-.287,.15]) block(wall,'plate',x+t*.784,y,.172,.069,.06,.095);
    }
    block(wall,'black',x,-.781,.112,1.436,.439,.04);
    for (let i=-2;i<=2;i++) block(wall,'steel',x,-.781+.073*i,.14,1.36,.048,.082).rotation.x = .48;
    block(wall,'plate',x+s*.938,-.224,.129,.108,1.905,.146);
    block(wall,'steel',x+s*.938,.846,.217,.134,.715,.12).rotation.x = .411;
    block(wall,'black',x,.822,.222,1.753,.55,.097).rotation.x = .411;
    block(wall,'lamp',x,.803,.276,1.483,.044,.034).rotation.x = .411;

    // Recess the light trays and clamps above the suited crew's 2.24 m
    // standing envelope, including the raised tread at the ladder landing.
    block(g,'slate',s*.876,2.634,z,1.614,.032,1.938);
    block(g,'steel',s*.891,2.594,z,.687,.048,1.697);
    block(g,'black',s*.891,2.555,z,.521,.03,1.304);
    block(g,'lamp',s*.891,2.534,z,.088,.012,1.179);
    for (const t of [-1,0,1]) block(g,'steel',s*.891,2.521,z+t*.587,.211,.014,.039);
    for (const x of [.288,1.546]) block(g,'plate',s*x,2.571,z,.162,.094,1.516);
    block(g,'steel',s*1.043,2.568,z-.897,1.932,.113,.13);
  }
  for (const [x,r,paint] of [[.105,.055,'black'],[1.835,.047,'oxide'],[1.943,.065,'steel']]) {
    drum(g,paint,s*x,2.58,(forward+aft)/2,r,forward-aft-.04,8,r,true);
  }
  const mark = station(wall,'Fleet stencil',s*.985,.084,.151);
  mark.rotation.y = Math.PI/2;
  mark.scale.set(.1,1,1);
  stencil(mark,'MCRN',.19,0,0,0,-1);

  const panel = station(g,'Aft access panel',s*1.117,1.451,aft);
  loft(panel,'slate',[[0,0,0,1.116,1.194,.096],[.081,0,0,1.072,1.158,.136]]);
  loft(panel,'steel',[[.08,0,0,.95,.943,.129],[.162,0,0,.897,.877,.162]]);
  block(panel,'oxide',0,-.366,.165,1.753,.049,.014);
  block(panel,'black',0,.543,.166,1.158,.289,.037);
  for (let i=-2;i<=2;i++) block(panel,'plate',0,.543+i*.054,.192,1.061,.034,.06).rotation.x = .462;
  for (const t of sides) {
    block(panel,'black',t*.712,-.021,.166,.096,.581,.028);
    block(panel,'edge',t*.712,-.021,.202,.04,.315,.063);
    block(panel,'lamp',t*.256,.939,.085,.401,.034,.039);
  }
}

function deck(g,s) {
  for (const x of [.43,1.63]) {
    block(g,'steel',s*x,.254,6.7,.074,.012,3.84);
    for (let n=0;n<8;n++) block(g,'black',s*x,.261,4.98+.48*n,.039,.007,.169);
  }
  for (let i=0;i<5;i++) {
    const z = 5.13+i*.797;
    block(g,'slate',s*.196,.254,z,.37,.008,.771);
    block(g,'steel',s*1.03,.255,z,1.104,.01,.762);
    block(g,'slate',s*1.03,.261,z,.946,.005,.676);
    for (let j=-2;j<=2;j++) {
      block(g,'black',s*.196,.259,z+j*.127,.268,.004,.045);
      block(g,'black',s*1.03,.264,z+j*.127,.648,.004,.054);
    }
    // A removable tread strip between the seat rail and the outboard sill.
    block(g,'slate',s*1.804,.254,z,.23,.008,.762);
    for (const t of sides) block(g,'black',s*1.804,.26,z+t*.279,.119,.004,.037);
    block(g,'oxide',s*(halfWidth-.403),.253,z,.038,.006,.68);
  }
}

// The pilot's service connections are exposed to the ladder approach.
function chair(g,s,seat) {
  drum(g,'black',0,.139,.18,.259,.263,12).rotation.x = Math.PI/2;
  block(g,'plate',0,.31,.16,.624,.109,.713);
  seat(g,false,true);
  const back = g.getObjectByName('Harness frame');
  loft(back,'steel',[[-.186,0,.609,.271,.516,.079],[-.128,0,.609,.314,.575,.103]]);
  loft(back,'slate',[[-.202,0,.597,.229,.407,.069],[-.185,0,.597,.252,.432,.067]]);
  loft(back,'black',[[-.209,0,.739,.172,.123,.039],[-.201,0,.739,.192,.143,.031]]);
  for (let i=-2;i<=2;i++) block(back,'steel',0,.739+i*.043,-.212,.264,.022,.031).rotation.x = -.48;
  // Padded head cradle and its quick-release cross pins.
  loft(back,'plate',[[-.171,0,1.126,.242,.117,.034],[-.077,0,1.126,.26,.141,.032]]);
  loft(back,'black',[[-.078,0,1.161,.225,.137,.049],[.112,0,1.162,.213,.126,.056]]);
  block(back,'black',0,1.119,-.183,.282,.164,.027);
  const tag = station(back,'Pilot identifier',0,1.119,-.199,Math.PI/2);
  tag.scale.x = .15;
  stencil(tag,s===1?'1':'2',.113,0,0,0,1);
  for (const t of sides) {
    block(back,'oxide',t*.169,1.119,-.183,.027,.164,.028);
    block(back,'plate',t*.259,.615,-.174,.052,.722,.065);
    for (const y of [.26,.95]) drum(back,'black',t*.259,y,-.218,.031,.026,8);
    block(back,'black',t*.08,.466,-.212,.105,.114,.021);
    drum(back,'edge',t*.08,.466,-.241,.045,.041,8);
    drum(back,'black',t*.08,.466,-.27,.029,.024,8);
    const hose = t===s?'oxide':'black';
    // Two reinforced hoses dogleg out of the connector boots.
    drum(back,hose,t*.083,.359,-.273,.019,.235,8).rotation.x = Math.PI/2;
    drum(back,hose,t*.144,.18,-.273,.019,.193,8).rotation.set(Math.PI/2,0,t*.787,'ZXY');
    block(back,'steel',t*.209,.116,-.206,.083,.074,.171);
    block(back,'steel',t*.083,.275,-.241,.061,.045,.104);
  }
}

function controls(g) {
  for (const t of sides) {
    const x = t*.428;
    // Armrest, throttle quadrant and guarded cut-off.
    loft(g,'slate',[[.017,x,.611,.073,.103,.032],[.422,x,.636,.097,.119,.037],[.72,x,.648,.078,.109,.032]]);
    block(g,'black',x,.751,.292,.138,.042,.314);
    block(g,'steel',x,.749,.592,.113,.046,.21);
    block(g,'black',x,.772,.592,.049,.016,.179);
    block(g,'edge',x,.815,.562,.031,.118,.033).rotation.x = -.211;
    drum(g,'black',x,.871,.548,.037,.128,10).rotation.y = Math.PI/2;
    drum(g,'oxide',x,.871,.548,.028,.133,8).rotation.y = Math.PI/2;

    // Recessed pedals with adjustable heel stops.
    block(g,'slate',x,.392,.996,.164,.773,.356);
    block(g,'black',x-t*.083,.418,.996,.023,.501,.168);
    for (const h of [.248,.492]) drum(g,'steel',x-t*.085,h,.992,.032,.035,8).rotation.y = Math.PI/2;
    block(g,'black',t*.161,.134,1.139,.082,.079,.366).rotation.x = .53;
    const pedal = station(g,'Rudder pedal',t*.161,.168,.932);
    pedal.rotation.x = .55;
    block(pedal,'steel',0,0,0,.179,.294,.046);
    for (let i=-2;i<=2;i++) block(pedal,'black',0,i*.046,-.027,.137,.024,.016);
    block(pedal,'edge',0,-.133,-.044,.179,.031,.068);
  }
  // Dual grips sit inside the elbow rests, with thumb hats facing aft.
  const yoke = station(g,'Flight yoke',0,.866,.541);
  drum(yoke,'steel',0,0,.121,.047,.27,10);
  drum(yoke,'black',0,0,.006,.077,.091,10);
  drum(yoke,'plate',0,0,-.044,.052,.018,8);
  for (const t of sides) {
    block(yoke,'steel',t*.109,-.022,0,.177,.048,.066,-t*.234);
    block(yoke,'black',t*.199,.042,0,.051,.184,.064,-t*.22);
    block(yoke,'slate',t*.213,.127,0,.071,.067,.084,-t*.21);
    drum(yoke,t>0?'oxide':'edge',t*.213,.127,-.047,.017,.014,8);
    for (let i=0;i<3;i++) block(yoke,'steel',t*(.19+i*.006),.006+i*.027,-.031,.042,.008,.009,-t*.22);
  }
}

// Each screen origin is the glass surface. Retain low-relief dials and
// scale marks on exported consoles when the browser atlas is unavailable.
const pilotX = 1.03, pilotZ = 7.375;
const displays = [
  {x:0,y:2.092,z:8.713,w:1.348,h:.641,tilt:0},
  {x:1.302,y:2.092,z:8.504,w:.894,h:.434,tilt:-.137},
  {x:pilotX,y:1.458,z:8.239,w:.814,h:.394,tilt:.267},
];

function face(panel,{w,h}) {
  block(panel,'black',0,0,.004,w+.039,h+.032,.008);
  for (const t of sides) {
    block(panel,'ion',t*w*.308,h*.379,-.0009,w*.296,.009,.0018);
    for (let i=0;i<4;i++) block(panel,i===1?'hot':'plate',t*w*.317,
      h*(.196-i*.139),-.0009,w*(.26-.04*i),.015,.0018);
  }
  drum(panel,'steel',0,0,-.001,h*.328,.002,16);
  drum(panel,'black',0,0,-.002,h*.294,.002,16);
  block(panel,'ion',0,0,-.003,h*.447,.009,.001,.216);
}

function referencePanel(g,s) {
  // A shared flush chart between two hooded repeaters. The rails stop
  // outside the aisle to leave a clear path up to the pressure wall.
  const chart = displays[0], upper = displays[1];
  if (s===1) {
    face(station(g,'Reference chart',0,chart.y,chart.z),chart);
    // Recessed avionics return grille under the chart sill.
    loft(g,'plate',[[8.57,0,.751,.418,.331,.069],[8.72,0,.751,.48,.387,.083]]);
    loft(g,'black',[[8.551,0,.755,.346,.247,.044],[8.571,0,.755,.357,.254,.047]]);
    for (let i=-3;i<=3;i++) block(g,'steel',0,.755+.06*i,8.539,.601,.035,.067).rotation.x = -.41;
    loft(g,'slate',[[8.627,0,1.499,.486,.174,.058],[8.72,0,1.499,.542,.201,.068]]);
    block(g,'black',0,1.498,8.607,.67,.173,.051);
    block(g,'edge',0,1.497,8.572,.559,.048,.037);
    block(g,'oxide',0,1.497,8.547,.206,.104,.032);
    block(g,'lamp',0,1.329,8.621,.478,.015,.036);
  }
  for (const y of [.535,.967,1.501]) drum(g,'edge',s*.384,y,y>1 ? 8.625 : 8.568,.015,.01,6);
  block(g,'steel',s*.742,1.994,8.638,.091,.989,.159);
  block(g,'oxide',s*.742,2.125,8.552,.038,.58,.019);
  for (const y of [1.739,2.455]) {
    drum(g,'edge',s*.742,y,8.549,.029,.026,6);
    block(g,'steel',s*.355,y,8.665,.71,.065,.105);
  }
  block(g,'black',s*1.283,1.834,8.687,1.304,1.484,.062);
  block(g,'steel',s*1.833,1.943,8.553,.115,1.19,.242);
  const repeater = station(g,'Flight repeater',s*upper.x,upper.y,upper.z);
  repeater.rotation.x = upper.tilt;
  loft(repeater,'plate',[[.003,0,0,.485,.262,.027],[.079,0,0,.522,.292,.049],[.161,0,0,.521,.293,.051]]);
  face(repeater,upper);
  block(repeater,'black',0,.27,-.018,.987,.037,.164);
  for (const t of sides) block(repeater,'steel',t*.474,.01,-.028,.027,.482,.119);
}

function consolePanel(g,s) {
  loft(g,'slate',[
    [.647,0,.804,.532,.063,.029],[.793,0,.837,.597,.119,.043],[1.254,0,.866,.622,.151,.054],
  ]);
  const deck = station(g,'Switch bank',0,.898,.718);
  deck.rotation.x = -.32;
  block(deck,'steel',0,0,0,1.077,.038,.169);
  for (const t of sides) {
    for (let i=0;i<4;i++) {
      const x = t*(.056+i*.108);
      block(deck,'black',x,.019,0,.09,.019,.128);
      block(deck,i===3?'oxide':'plate',x,.037,-.017,.066,.033,.071).rotation.x = -.196;
      block(deck,i===3?'hot':'ion',x,.031,.039,.039,.011,.012);
    }
    block(deck,'black',t*.467,.031,0,.069,.044,.142);
    for (const d of sides) block(deck,'edge',t*.467+d*.039,.049,0,.011,.047,.135);
    block(deck,'oxide',t*.467,.073,0,.082,.046,.072);
  }
  const main = displays[2];
  const panel = station(g,'Flight instruments',0,main.y-floor,main.z-pilotZ);
  panel.rotation.x = main.tilt;
  loft(panel,'steel',[[.006,0,0,.581,.249,.029],[.047,0,0,.612,.274,.056],[.272,0,0,.566,.25,.063]]);
  loft(panel,'slate',[[.005,0,0,.553,.227,.039],[.012,0,0,.574,.24,.042]]);
  face(panel,main);
  for (const t of sides) {
    block(panel,'black',t*.483,0,-.009,.102,.383,.012);
    for (let i=-1;i<=1;i++) {
      const x = t*.483,y = i*.124;
      drum(panel,'edge',x,y,-.017,.041,.014,12);
      drum(panel,'black',x,y,-.037,.034,.037,10);
      block(panel,'cream',x,y,-.057,.007,.049,.005,.408+i*.571*t);
    }
    for (let i=0;i<5;i++) block(panel,i===s+2?'hot':'edge',t*(.081+.065*i),-.228,-.009,.048,.019,.014);
    for (const y of [-.113,.113]) drum(panel,'edge',t*.565,y,.005,.011,.012,6);
  }
}

export function flightDeck(g,s,seat) {
  lining(g,s);
  deck(g,s);
  referencePanel(g,s);
  const cockpit = station(g,'Flight station',s*pilotX,floor,pilotZ);
  chair(cockpit,s,seat);
  controls(cockpit);
  consolePanel(cockpit,s);
}

// One texture and one draw for all five panes, installed after batching.
// The chart is a printed approach reference, independent of game state.
export function flightDisplays(cabin) {
  if (typeof document==='undefined') return;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const c = canvas.getContext('2d');
  if (!c) return;
  const panes = [];
  for (const [i,p] of displays.entries()) {
    for (const s of i ? sides : [0]) {
      const size = i ? 512 : 1024;
      const x = s<0 ? 512 : 0, y = i ? 512+(i-1)*256 : 0;
      c.save();
      c.translate(x,y);
      c.beginPath();
      c.rect(0,0,size,size/2);
      c.clip();
      panelGraphics(c,i,s);
      c.restore();
      const face = new PlaneGeometry(p.w,p.h).rotateY(Math.PI)
        .translate(0,0,-.005).rotateX(p.tilt).translate(s*p.x,p.y,p.z);
      const uv = face.attributes.uv;
      for (let j=0;j<uv.count;j++) {
        uv.setXY(j,(x+2+(size-4)*uv.getX(j))/1024,1-(y+2+(size/2-4)*(1-uv.getY(j)))/1024);
      }
      panes.push(face);
    }
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  const screens = new Mesh(mergeGeometries(panes),new MeshBasicMaterial({map,toneMapped:false}));
  screens.name = 'Flight displays';
  cabin.add(screens);
}

function panelGraphics(c,index,side) {
  const paper = '#d4f7ff', aqua = '#50d0e5', amber = '#ff9852', ink = '#27576c';
  const text = (x,y,s,color=aqua,size=16) => {
    c.fillStyle = color;
    c.font = 'bold '+size+'px monospace';
    c.fillText(s,x,y);
  };
  const bar = (x,y,w,h,color=ink) => {
    c.fillStyle = color;
    c.fillRect(x,y,w,h);
  };
  const ring = (x,y,w,h,color=ink,width=1,tilt=0) => {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    c.ellipse(x,y,w,h,tilt,0,Math.PI*2);
    c.stroke();
  };
  const w = index ? 512 : 1024;
  bar(0,0,w,w/2,'#071723');
  for (let i=0;i<w;i+=32) {
    bar(i,0,1,w/2,'#0d2c3b');
    bar(0,i,w,1,'#0d2c3b');
  }
  if (!index) {
    // Latitude and meridian graticule, orbital plane and entry corridor.
    const shade = c.createRadialGradient(518,263,110,518,263,220);
    shade.addColorStop(0,'#091c2f');
    shade.addColorStop(.8,'#1c556e');
    shade.addColorStop(.87,'#48b7df');
    shade.addColorStop(.885,'#224e68');
    shade.addColorStop(1,'#09172300');
    c.fillStyle = shade;
    c.fillRect(249,43,515,441);
    ring(518,263,206,206,ink,2);
    ring(518,263,192,192,paper,3);
    for (let i=1;i<6;i++) {
      const r = Math.sin(i*Math.PI/12)*192;
      ring(518,263,r,192,'#5198b8',1,-.29);
      for (const t of sides) {
        const h = Math.sqrt(192**2-r**2);
        ring(518+t*h*Math.sin(.29),263+t*h*Math.cos(.29),r,7,'#427d97',1,-.29);
      }
    }
    ring(518,263,389,83,aqua,2,-.31);
    ring(518,263,365,68,amber,4,-.31);
    ring(702,151,14,14,paper,3);
    bar(702,150,198,2,paper);
    text(758,131,'ENTRY',paper,18);
    bar(36,31,106,6,amber);
    text(33,80,'EARTH',paper,39);
    text(34,111,'SOL  /  III',aqua,22);
    text(34,142,'APPROACH',aqua,22);
    text(786,51,'MCRN  /  NAV',aqua,27);
    text(794,443,'REFERENCE',paper,23);
    text(794,469,'ORBITAL PLANE',amber,18);
    for (let i=0;i<24;i++) bar(34+9*i,438,4,i%4===0?26:13,i%4===0?paper:aqua);
    return;
  }

  const left = side>0;
  const title = index===1 ? (left?'DESCENT PROFILE':'THRUST ENVELOPE') : (left?'PITCH  /  ROLL':'YAW  /  TRIM');
  text(13,25,title,paper,19);
  text(422,24,left?'PILOT 1':'PILOT 2',amber,16);
  bar(12,35,485,2,aqua);
  for (let i=0;i<10;i++) {
    const y = 53+i*17;
    bar(17,y,27,6,i%3 ? ink : aqua);
    bar(53,y,i%2 ? 38 : 54,4,i%2 ? ink : paper);
    bar(421,y,62,6,ink);
    bar(421,y,12+(i*17+index*21)%51,6,i===2?amber:aqua);
  }
  if (index===1) {
    const sign = left ? 1 : -1;
    for (let j=0;j<12;j++) {
      c.beginPath();
      c.moveTo(121,136-sign*72+j*3);
      c.bezierCurveTo(252,136-sign*72+j*3,218,136+sign*39+j*3,396,136+sign*39+j*3);
      c.strokeStyle = j===6 ? amber : aqua;
      c.lineWidth = j===6 ? 4 : 1;
      c.stroke();
    }
    for (const x of [137,244,369]) bar(x,48,2,167,paper);
  } else {
    for (const r of [54,73,86]) ring(256,131,r,r,r===73?aqua:ink,2);
    for (let j=-3;j<=3;j++) bar(245,131+15*j,22,2,paper);
    bar(164,130,74,4,amber);
    bar(274,130,74,4,amber);
    ring(256,132,10,10,amber,3);
    for (let j=0;j<36;j++) {
      const a = j*Math.PI/18;
      bar(254+81*Math.sin(a),129+81*Math.cos(a),4,4,j%3===0?paper:aqua);
    }
  }
  for (const [i,label] of ['NAV','ATT','RCS','MAIN','TRIM','AUX'].entries()) {
    bar(13+i*82,221,74,26,i===index?'#986344':ink);
    text(30+i*82,239,label,paper);
  }
}

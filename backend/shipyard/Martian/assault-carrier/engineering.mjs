import { Path, Shape, Vector2 } from 'three';
import { block, drum, loft } from '../battlecruiser-precursor/forms.mjs';
import { engineeringStations } from './engineeringStations.mjs';

const sides = [-1, 1];
export const watchBoard = {x:0,y:13.86,z:88.19,width:11.1,height:2.44,yaw:0};
export const plot = { x:2.77, y:8.02, entry:4.31 };
// Cut the same six openings in the structural slab and the removable tread
// layer. The handrails below follow these edges, including the end returns.
const wells = sides.flatMap(s => [
  // The bridge between the inverter wells meets the control room on axis.
  [s * 3.95, -7.55, 5.5, 7.9],
  ...sides.map(f => [s * 12.925, f * 3.43, 8.45, 2.86]),
]);

export function engineeringFloor(outline) {
  const floor = new Shape(outline);
  for (const [x,y,w,h] of wells) {
    floor.holes.push(new Path([[-1,-1],[-1,1],[1,1],[1,-1]].map(
      ([i,j]) => new Vector2(x + i*w/2, y + j*h/2))));
  }
  return floor;
}

function walkways(g) {
  for (const [x,y,w,h] of wells) for (const s of sides) {
    // Kick plates, intermediate rails and a high-visibility top tube.
    block(g,'steel',x,y+s*h/2,86.08,w+.13,.13,.16);
    block(g,'steel',x+s*w/2,y,86.08,.13,h,.16);
    for (const [z,finish,r] of [[86.53,'edge',.022],[87.04,'oxide',.036]]) {
      drum(g,finish,x,y+s*h/2,z,r,w,10).rotation.y = Math.PI/2;
      drum(g,finish,x+s*w/2,y,z,r,h,10).rotation.x = Math.PI/2;
    }
    for (const vertical of [false,true]) {
      const count = Math.ceil((vertical ? h : w) / 1.72);
      for (let i=0; i<count; i++) {
        const u = x + s*w*(vertical ? .5 : .5-i/count);
        const v = y + s*h*(vertical ? i/count-.5 : .5);
        block(g,'slate',u,v,86.55,.09,.09,1.02);
        block(g,'edge',u,v,86.14,.13,.13,.22);
        block(g,'hot',u,v,86.95,.1,.1,.05);
        block(g,'steel',u,v,87.04,.103,.103,.095);
      }
    }
  }
  // The centre bridge and four cross passages are open at both ends.
  for (const s of sides) {
    block(g,'oxide',s*.94,-7.30,86.014,.07,14.1,.024);
    block(g,'oxide',s*7.78,1.08,86.014,.07,7.65,.024);
    // Low inset studs mark the route between the lifts. Break the lines
    // where pump crews turn onto a catwalk or cross to the watch room.
    for (const dir of sides) for (const x of [1.44,2.9,4.36,5.82,6.8,8.69,10.15,11.61,13.07,14.53,15.99,17.45,18.91]) {
      block(g,'steel',s*x,dir*1.23,86.009,.44,.094,.016);
      block(g,'lamp',s*x,dir*1.23,86.018,.29,.045,.004);
    }
    for (const f of sides) {
      const y = f*6.05;
      block(g,'slate',s*12.86,y,86.028,11.54,1.92,.051);
      for (const edge of sides) {
        block(g,'steel',s*12.86,y+edge*.81,86.063,11.54,.24,.035);
        block(g,'oxide',s*12.86,y+edge*.68,86.062,11.54,.042,.025);
        for (let i=0; i<13; i++)
          block(g,i%4 ? 'edge' : 'lamp',s*(7.6+i*.87),y+edge*.81,86.087,.28,.065,.012);
      }
      for (let i=0; i<80; i++) block(g,'steel',s*(7.2+i*.143),y,86.062,.069,1.24,.021);
    }
  }
}

// The etched mimic behind the live plant display shows the four main
// tanks, the two fusion rings and the four drive positions.
function plantDiagram(g) {
  const {y,z} = watchBoard;
  const trace = (finish,x,h,w,d) => block(g,finish,x,y+.011,z+h,w,.009,d);
  trace('oxide',0,.94,10.72,.05);
  for (const s of sides) {
    trace('steel',s*2.23,0,.034,1.63);
    trace('edge',s*3.41,-.915,3.83,.041);
    for (const f of sides) {
      const x = s*(3.97+f*.741);
      trace('plate',x,.131,1.08,1.056);
      trace('black',x,.131,.94,.91).position.y -= .002;
      for (let i=0;i<4;i++) {
        trace('ion',x,-.147+i*.186,.647,.049).position.y -= .004;
      }
      trace('ion',x,-.589,.045,.391);
      trace('ion',(x+s*1.67)/2,-.784,Math.abs(x)-1.66,.042);
    }
    trace('ion',s*1.67,-.39,.041,.8);
    trace('ion',s*1.417,0,.54,.041);
  }
  function node(x,h,r,color) {
    drum(g,color,x,y+.012,z+h,r,.008,24).rotation.x = Math.PI/2;
    drum(g,'black',x,y+.008,z+h,r*.77,.006,24).rotation.x = Math.PI/2;
  }
  for (const s of sides) {
    node(s*.962,0,.222,'ion');
    node(0,s*.721,.183,'ion');
    node(s*.397,0,.256,'hot');
    trace('edge',s*.697,0,.096,.042);
    trace('edge',s*.397,0,.042,.86);
    trace('edge',0,s*.424,.836,.042);
    trace('edge',0,s*.48,.042,.125);
  }
}

function controlRoom(g) {
  // One pressure compartment with sliding hatches to the crossing and both
  // dorsal cross passages. The side doors are parked inside their pockets.
  const wall = watchBoard.y;
  block(g,'slate',0,wall+.26,87.88,14.18,.28,3.76);
  block(g,'black',0,wall+.09,88.19,11.51,.14,2.69);
  plantDiagram(g);
  block(g,'plate',0,wall-.03,86.39,11.76,.34,.74);
  block(g,'black',0,wall-.22,86.42,11.38,.06,.39);
  for (let i=-3; i<=3; i++) {
    block(g,'steel',i*1.59,wall-.268,86.42,1.55,.045,.35);
    for (let j=0; j<4; j++) block(g,'black',i*1.59,wall-.298,86.33+.06*j,1.17,.026,.028);
    block(g,'ion',i*1.59+.69,wall-.31,86.5,.057,.027,.038);
  }
  block(g,'steel',0,wall-.06,89.55,11.66,.26,.16);
  block(g,'steel',0,wall-.1,86.86,11.62,.32,.14);
  for (const s of sides) {
    for (const [a,b] of [[2.25,5.15],[7,wall+.4]]) {
      block(g,'slate',s*6.94,(a+b)/2,87.88,.3,b-a,3.76);
      block(g,'oxide',s*6.78,(a+b)/2,88.64,.043,b-a,.32);
      block(g,'black',s*6.71,(a+b)/2,89.23,.22,b-a,.63);
      block(g,'hot',s*6.58,(a+b)/2,89.05,.055,b-a-.36,.042);
    }
    for (const y of [2.55,4.98,7.17,9.07,11.3,13.38]) {
      // Split at the spring line so a standing crew member can pass under the brace.
      const joint = [88.68,s*6.67,y,.18,.13,.043];
      loft(g,'steel',[[86,s*6.62,y,.23,.13,.043],[86.41,s*6.67,y,.18,.13,.043],joint]);
      loft(g,'steel',[joint,[89.65,s*6.17,y,.68,.13,.043]]);
      block(g,'oxide',s*6.463,y,88.62,.06,.27,.49);
      block(g,'lamp',s*6.43,y,88.51,.022,.14,.045);
    }
    block(g,'plate',s*6.94,6.075,89.14,.36,1.85,1.24);
    block(g,'black',s*6.94,6.075,88.83,.61,2.34,.53);
    block(g,'lamp',s*6.94,6.075,88.54,.16,1.65,.05);
    for (const y of [5.15,7]) {
      block(g,'black',s*6.94,y,87.32,.5,.145,2.63);
      block(g,'oxide',s*6.94,y,87.33,.55,.165,1.91);
      block(g,'ion',s*6.649,y,87.37,.036,.052,1.49);
    }
    block(g,'plate',s*4.05,2.38,87.88,5.5,.26,3.76);
    block(g,'steel',s*1.33,2.38,87.88,.21,.48,3.76);
    block(g,'oxide',s*1.33,2.635,87.23,.19,.045,2.46);
    block(g,'slate',s*1.915,2.53,87.85,.84,.15,3.62);
    for (const z of [86.46,88.72]) block(g,'edge',s*1.915,2.621,z,.76,.043,.061);
    // Reinforced jambs at the edges of the panoramic screen.
    block(g,'steel',s*5.89,wall-.1,87.88,.49,.53,3.76);
    block(g,'oxide',s*5.91,wall-.39,88.05,.3,.066,2.53);
    block(g,'hot',s*5.719,wall-.40,88.17,.036,.062,2.31);
    for (let j=0; j<6; j++) block(g,'slate',s*5.92,wall-.44,87.19+.35*j,.32,.04,.047);
    // The monitor's cooling duct returns to the outer bulkhead through
    // two braced elbows. Keep the lower lip above the display sightline.
    loft(g,'steel',[
      [88.67,s*6.44,12.36,.134,.21,.05],
      [89.27,s*5.95,12.36,.166,.21,.05],
      [89.71,s*5.95,12.36,.166,.21,.05],
    ]);
    block(g,'slate',s*6.46,12.36,88.58,.49,.52,.274);
    block(g,'oxide',s*6.46,12.36,88.696,.495,.531,.064);
    for (const y of [4.29,9.27]) {
      block(g,'black',s*3.32,y,89.61,.51,4.03,.24);
      block(g,'oxide',s*3.32,y,89.483,.42,3.83,.04);
      block(g,'lamp',s*3.32,y,89.451,.16,3.5,.026);
    }
    // A bridge between the lighting rails carries the screen wash lights.
    block(g,'slate',s*3.06,12.38,89.6,5.8,.54,.32);
    block(g,'black',s*3.06,12.38,89.44,5.39,.33,.06);
    block(g,'ion',s*3.06,12.38,89.398,4.98,.094,.036);
    for (let i=0;i<6;i++) {
      const x = s*(.64+i*.965);
      block(g,'steel',x,12.095,89.583,.914,.053,.259);
      for (const z of [89.531,89.633]) block(g,'black',x,12.064,z,.811,.023,.04);
    }
    // Aisle guides lead from the crossing to the plots and side hatches.
    block(g,'slate',s*1.05,6.94,86.019,.22,8.4,.03);
    block(g,'oxide',s*1.05,6.94,86.041,.082,8.4,.025);
    for (const y of [3.42,5.11,6.96,8.38,9.8,11]) block(g,'ion',s*1.05,y,86.062,.054,.28,.018);
    for (const y of [5.33,6.8]) block(g,'oxide',s*3.94,y,86.02,5.53,.071,.03);
  }
  block(g,'slate',0,2.38,89.13,2.6,.4,1.26);
  block(g,'lamp',0,2.48,88.47,2.26,.22,.044);
}

// Pump and breaker crews can check an instrument at the hatch without
// carrying it through the watch room. Keep the bench inside the reveal,
// leaving the route to the inverter bridge clear down the middle.
function serviceBench(g, side) {
  const x = side*3.75;
  const stripe = side < 0 ? 'ion' : 'oxide';
  const part = (finish,u,y,h,w,d,t) => block(g,finish,x+u,y,86+h,w,d,t);
  part('slate',0,2.17,1.27,2.64,.16,2.54);
  part('black',0,2.075,1.63,2.36,.05,1.11);
  loft(g,'steel',[
    [86.914,x,1.914,1.304,.304,.119],
    [86.972,x,1.914,1.34,.34,.14],
    [87.003,x,1.914,1.32,.32,.13],
  ]);
  part('black',0,1.87,1.006,2.25,.42,.012);
  part('plate',0,1.94,2.27,2.59,.51,.12);
  part('lamp',0,1.78,2.204,2.2,.082,.014);
  for (const hand of sides) {
    const u = hand*.82;
    // Captive trays, flush latches and the stops for a removable test set.
    part('steel',u,1.974,.502,.81,.48,.832);
    for (let i=0;i<3;i++) {
      const h=.251+i*.25;
      part('slate',u,1.712,h,.762,.05,.227);
      part('black',u,1.68,h+.032,.313,.024,.067);
      part('edge',u,1.661,h+.028,.245,.034,.026);
      part(stripe,u-.298,1.681,h+.032,.073,.016,.027);
    }
    part('edge',hand*1.24,1.947,1.036,.042,.36,.066);
    part('plate',hand*.71,2.018,1.62,.72,.086,.92);
    for (let j=0;j<4;j++) {
      const h=1.32+j*.202;
      part('black',hand*.71,1.968,h,.642,.032,.17);
      part(j===1 ? stripe : 'edge',hand*.91,1.948,h,.12,.014,.046);
      for (const offset of [-.079,.079]) {
        const at=x+hand*.61+offset;
        drum(g,'steel',at,1.937,86+h,.055,.052,12).rotation.x=Math.PI/2;
        drum(g,'black',at,1.909,86+h,.032,.009,12).rotation.x=Math.PI/2;
      }
    }
  }
  part('slate',0,2.008,1.61,.54,.125,.83);
  for (let row=0; row<7; row++) part('edge',0,1.932,1.361+.081*row,.417,.043,.032);
}

function projector(g,x) {
  const y = plot.y;
  for (const [finish,z,h,r,top] of [
    ['black',86.055,.11,.94,.91],['edge',86.15,.08,.86,.79],
    ['slate',86.34,.3,.68,.51],['oxide',86.51,.04,.52,.52],
    ['steel',86.61,.16,.53,.78],['black',86.734,.088,.85,.85],
    ['ion',86.795,.034,.815,.815],['slate',86.83,.036,.84,.82],
    ['edge',86.856,.016,.755,.755],['black',86.87,.012,.71,.71],
    ['ion',86.88,.008,.29,.29],['lamp',86.887,.006,.17,.17],
  ]) drum(g,finish,x,y,z,r,h,32,top);
  for (let j=0; j<16; j++) {
    const a = j*Math.PI/8, c = Math.cos(a), s = Math.sin(a);
    block(g,'plate',x+.84*c,y+.84*s,86.78,.11,.19,.12,a);
    block(g,j%4 ? 'steel' : 'ion',x+.51*c,y+.51*s,86.883,.27,.047,.012,a);
    if (!(j%2)) block(g,'hot',x+.844*c,y+.844*s,86.85,.035,.086,.016,a);
    if (j%2) {
      // Sloped, removable cooling cassettes follow the projector housing.
      const radial = (finish,r,z,w,d,h) => block(g,finish,x+r*c,y+r*s,z,w,d,h,a).rotateY(-.51);
      radial('steel',.602,86.336,.056,.34,.315);
      for (let i=-1;i<=1;i++) radial('black',.635-i*.037,86.353+i*.066,.024,.273,.032);
      drum(g,'slate',x+.859*c,y+.859*s,86.113,.038,.026,6);
    }
  }
}

export function engineering(g) {
  controlRoom(g);
  walkways(g);
  engineeringStations(g);
  for (const s of sides) {
    serviceBench(g,s);
    projector(g,s*plot.x);
  }
}

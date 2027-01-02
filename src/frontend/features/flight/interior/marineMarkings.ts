import { instrumentMounts } from './carrierInstruments';
import type { CarrierDeck } from './carrierDeck';
import { amber, bar, dark, dim, grid, ice, label, line, mint, red, ring, white, type Pen } from './glassPrimitives';
import layout from '../../../../../backend/shipyard/Martian/assault-carrier/layout.json' with { type: 'json' };

const sides = [-1,1], upright = Math.PI/2, back = Math.PI;
const strip = '#183749';
const number = (n:number) => String(n).padStart(2,'0');

// The displays carry equipment presets, checklists and reference traces.
// Keep the same lettering and calibrated scales as the CIC watch stations.
function header(p:Pen, title:string, ink=ice, size=20) {
  const {width:w,height:h} = p.canvas;
  bar(p,0,0,w,h,dark);
  bar(p,0,0,w,size*1.65,strip);
  bar(p,0,0,6,size*1.65,ink);
  label(p,title,15,size*1.18,size,ink,w-24);
}

function dial(p:Pen,x:number,y:number,r:number,ink:string) {
  p.save();
  p.translate(x,y);
  ring(p,r-8,grid);
  for (let i=0; i<48; i++) {
    bar(p,-1.5,r,3,i%4 ? 5 : 10,i%4 ? grid : ink);
    p.rotate(Math.PI/24);
  }
  p.restore();
}

// Schematic of the Mk II hardpoints. The amber links pick out the check
// to perform here, independent of whether a Marine has taken the suit.
function hardpoints(p:Pen,task:string,points:number[]) {
  const {width:w,height:h} = p.canvas;
  header(p,'GOLIATH  MK II');
  const x = w/2, y = (h+4)/2;
  silhouette(p,x,y,points);
  p.textAlign = 'center';
  label(p,task,x,h-11,21,amber,w-12);
}

function silhouette(p:Pen,x:number,y:number,points:number[]) {
  dial(p,x,y,65,ice);
  p.beginPath();
  p.roundRect(x-10,y-49,20,18,7);
  p.fillStyle = white;
  p.fill();
  bar(p,x-9,y-44,18,7,strip);
  bar(p,x-13,y-9,26,10,ice);
  bar(p,x-15,y+3,30,8,dim);
  for (const s of sides) {
    line(p,x+s*2,y-21,x+s*17,y-19,ice,15);
    line(p,x+s*23,y-23,x+s*29,y-7,dim,10);
    line(p,x+s*30,y-5,x+s*31,y+14,white,9);
    line(p,x+s*8,y+13,x+s*12,y+28,white,12);
    line(p,x+s*12,y+30,x+s*13,y+47,dim,10);
    for (const v of points) {
      const u = x+s*(v>0?13:23);
      line(p,u,y+v,x+s*57,y+v,amber);
      bar(p,u-5,y+v-5,10,10,amber);
    }
  }
}

function testTrace(p:Pen,seal:boolean,s:number) {
  const {width:w,height:h} = p.canvas;
  const ink = s<0 ? ice : mint;
  header(p,seal ? (s<0?'RETURN':'SUPPLY') : (s<0?'L  /  MAG BOOT':'R  /  MAG BOOT'),ink);
  label(p,seal?'SEAL HOLD':'PULL CYCLE',12,75,29,white,w-24);
  label(p,seal?'PRESSURE   kPa':'LOAD   /   N',12,103,18,dim,w-24);
  for (let i=0;i<=8;i++) {
    const x = 14+(w-28)*i/8;
    line(p,x,122,x,258,grid,1);
    line(p,14,122+i*17,w-14,122+i*17,grid,1);
  }
  const curve = seal ? [0,.12,.89,.93,.92,.91,.90,.89,.12,0] : [0,0,.18,.42,.65,.9,.9,.61,.33,0];
  p.beginPath();
  curve.forEach((value,i) => p.lineTo(14+(w-28)*i/9,253-126*value));
  p.strokeStyle = ink;
  p.lineWidth = 5;
  p.stroke();
  line(p,14,134,w-14,134,amber,2);
  label(p,'TIME   /   s',14,280,16,dim);
  label(p,'REFERENCE',14,h-10,20,amber);
}

function arrow(p:Pen,x:number,y:number,dir:number,r:number,ink:string) {
  line(p,x-dir*r,y,x+dir*r*.84,y,ink,r*.27);
  p.beginPath();
  p.moveTo(x+dir*r*.19,y-r*.75);
  p.lineTo(x+dir*r*.94,y);
  p.lineTo(x+dir*r*.19,y+r*.75);
  p.stroke();
}

function issue(p:Pen,s:number) {
  const first = s>0 ? 1 : 7;
  header(p,'D13  /  ISSUE '+(s>0?'A':'B'),amber,23);
  for (let i=0;i<6;i++) {
    const x = 13+i%3*94, y = 54+Math.floor(i/3)*63;
    bar(p,x,y,85,53,strip);
    bar(p,x,y,4,53,ice);
    label(p,number(first+i),x+21,y+40,36);
  }
  line(p,13,188,286,188);
  label(p,'CHARIOT 02',s>0?13:95,226,29,mint);
  arrow(p,s>0 ? 248 : 47,216,s,27,mint);
}

function tablet(p:Pen,brief:boolean) {
  header(p,brief?'MUSTER  /  MARINE HALLS':'GEAR CHECK  /  D13',brief?ice:amber,23);
  const rows = brief ? ['D17   CHARIOT 01','D13   CHARIOT 02','D09   CHARIOT 03']
    : ['HELMET    SEAL TEST','BOOTS     PULL TEST','SUIT      COUPLERS'];
  rows.forEach((row,i) => {
    const y = 86+i*61;
    bar(p,15,y-24,6,24,brief?ice:amber);
    label(p,row,36,y,28,white,334);
    line(p,15,y+17,369,y+17);
  });
}

function hall(p:Pen,side:number,deck:string,berth:number,docked:boolean) {
  const {width:w,height:h} = p.canvas;
  const x = side<0 ? w-64 : 64, u = side<0 ? 14 : 138;
  bar(p,0,0,w,h,dark);
  bar(p,x-61,3,122,h-6,ice);
  arrow(p,x,64,-side,43,dark);
  label(p,deck+'  LIFTS',u,55,46,white,277);
  label(p,'CHARIOT '+number(berth+1),u,87,23,dim);
  label(p,docked?'DOCKED':'GATE SEALED',u,117,26,docked?mint:red);
}

function training(run:Pen,press:Pen,clock:Pen) {
  header(run,'RUN  /  INTERVAL PRESET',ice);
  label(run,'0.0',14,106,74);
  label(run,'km/h',154,102,27,ice);
  for (let i=0;i<14;i++) {
    const h = [18,30,48,48,24,24][i%6];
    bar(run,238+11*i,103-h,8,h,h===48?amber:ice);
  }
  label(run,'CLIP HARNESS BEFORE START',14,134,19,dim);

  header(press,'FLYWHEEL  /  PROGRAM 01',amber);
  dial(press,100,136,76,amber);
  label(press,'08',65,145,56);
  label(press,'REPS',75,172,20,amber);
  for (const [i,name,target] of [[0,'SETS','03'],[1,'REST','60 s']] as const) {
    const y = 77+i*90;
    line(press,208,y-17,208,y+49,grid,4);
    label(press,name,226,y,22,dim);
    label(press,target,224,y+47,45,ice);
  }

  header(clock,'DRILL COURT  /  INTERVAL PRESET',amber);
  label(clock,'02:00',12,107,71);
  label(clock,'ROUND',242,67,24,amber);
  label(clock,'REST',242,104,24,dim);
  label(clock,'01 / 03',337,67,30,ice);
  label(clock,'00:30',337,104,30,white);
}

// The simulator pair shares a boarding scenario, with a boresight for
// the pilot and two rows of seats followed by clamps for the loadmaster.
function simulator(p:Pen,pilot:boolean) {
  const ink = pilot ? ice : amber;
  header(p,'SIM   /   CHARIOT   /   '+(pilot?'PILOT':'LOADMASTER'),ink,29);
  for (let i=0;i<10;i++) {
    line(p,26+39*i,78,26+39*i,331,grid,1);
    line(p,26,78+28*i,377,78+28*i,grid,1);
  }
  if (pilot) {
    dial(p,201,204,114,ice);
    for (const s of sides) {
      line(p,201+s*25,204,201+s*169,204,ice,4);
      line(p,201,204+s*26,201,204+s*128,ice,3);
      for (const v of [24,48,72]) line(p,170,204+s*v,232,204+s*v,dim);
    }
    p.save();
    p.translate(217,197);
    ring(p,14,amber,4);
    p.restore();
  } else {
    for (const s of sides) {
      const y = 204+s*55;
      for (let i=0;i<(layout.dropshipSeats+layout.dropshipClamps)/2;i++) {
        const x = 38+i*42;
        bar(p,x,y-25,34,50,i<layout.dropshipSeats/2?ice:amber);
        bar(p,x+4,y-18,26,36,strip);
        line(p,x+10,y-22,x+25,y+22,dim);
        line(p,x+25,y-22,x+10,y+22,dim);
      }
    }
    label(p,'CABIN     →     AIRLOCK',41,212,23);
  }
  const rows = pilot ? [['RANGE','120 m'],['CLOSING','2.0 m/s'],['ATTITUDE','HOLD']]
    : [['FOLDING SEATS',number(layout.dropshipSeats)],['SUIT CLAMPS',number(layout.dropshipClamps)],['FLIGHT CREW',number(layout.dropshipCrew)]];
  rows.forEach(([name,value],i) => {
    const y = 100+i*94;
    bar(p,405,y-18,5,67,ink);
    label(p,name,429,y,22,dim);
    label(p,value,429,y+47,43,white);
  });
  line(p,18,343,p.canvas.width-18,343);
  label(p,'D02   /   BOARDING DRILL',18,373,22,dim);
  label(p,'STANDBY',546,373,22,ink);
}

function prep(mount:ReturnType<typeof instrumentMounts>['mount'],z:number) {
  const racks = sides.flatMap(f => Array.from({length:6},(_,i) => ({
    x:5.55+i*1.77+f*.658, y:5.95+f*1.50, z:z+1.563, yaw:f>0 ? 0 : back,
  })));
  hardpoints(mount(racks,.225,.235,224),'RACK  /  CHECK',[-23,2,42]);
  const stations = sides.flatMap(s => [9.6,12.6].map(x => ({
    x:s*(x+1.029), y:-22.789, z:z+1.422, yaw:back,
  })));
  hardpoints(mount(stations,.26,.30,240),'ARM SERVICE',[-23,2]);
  const frames = sides.flatMap(s => [0,1].map(i => ({
    x:s*12.786,y:-3.34-1.8*i,z:z+3.401,yaw:-s*upright,
  })));
  const top = mount(frames,1.2,.395,192);
  header(top,'CONTACT PLAN  /  GOLIATH MK II',ice,25);
  silhouette(top,94,116,[-23,2,42]);
  for (const [i,name] of ['SHOULDER   /   SUSPENSION','WAIST      /   CAPTURE','HEEL       /   TRACK'].entries()) {
    const y = 82+42*i;
    bar(top,179,y-17,16,16,amber);
    label(top,name,214,y,22,white);
  }
  const controls = frames.map(({x,y,yaw}) => ({
    x:Math.sign(x)*12.725, y:y+Math.sign(x)*.749, z:z+1.566, yaw,
  }));
  const p = mount(controls,.19,.275,256);
  header(p,'COUPLERS',amber);
  for (const [i,name] of ['PRESSURE','POWER'].entries()) {
    const y = 74+i*86;
    label(p,name,12,y,24);
    for (let j=0;j<12;j++) bar(p,13+13*j,y+13,9,27,j<10?grid:amber);
  }
  label(p,'STANDBY',14,240,27,ice);
  for (const s of sides) {
    issue(mount([{x:s*5.54,y:-2.61,z:z+1.438,yaw:-s*upright}],.418,.34,244),s);
    testTrace(mount([{x:-10.7+s*.963,y:-2.368,z:z+1.699}],.478,.595,328),false,s);
    testTrace(mount([{x:10.7+s*1.208,y:-2.368,z:z+1.562}],.218,.416,320),true,s);
  }
}

export function marineMarkings(deck:CarrierDeck,berth:number,docked:boolean) {
  const {mount,screens,dispose} = instrumentMounts();
  const {id,z} = deck;
  if (berth>=0) for (const s of sides) {
    hall(mount([{x:s*4.12,y:-15.368,z:z+2.08}],.828,.245,128),s,id,berth,docked);
  }
  if (id==='D13') prep(mount,z);
  if (layout.troopDecks.includes(z)) {
    // All four banks still have pillow controls, including the reserves.
    // Sit just ahead of the low-detail lamps used in the cutaway.
    const clocks = [];
    for (const s of sides) for (const f of sides) for (let i=0;i<3;i++) {
      for (const t of sides) for (const h of [.46,1.74]) clocks.push({
        x:s*(4.445+4.66*i+t*1.165+.435), y:f*(13.19+.836), z:z+h+.61, yaw:f>0?0:back,
      });
    }
    const clock = mount(clocks,.43,.2,120);
    header(clock,'WAKE ALARM',amber,17);
    label(clock,'06:00',12,93,55);
    label(clock,'FAN',194,63,22,ice);
    for (let i=0;i<4;i++) bar(clock,194+13*i,74,10,18,i<2?ice:grid);

    // D13 retains one work area. The other three are the armor shop and
    // the two prep lanes. Each table has two opposing tablet clips.
    const rooms = id==='D13' ? [{s:-1,f:1}] : sides.flatMap(s => sides.map(f => ({s,f})));
    for (const t of sides) {
      const positions = rooms.flatMap(({s,f}) => [6.916,11.354].map(x => ({
        x:s*(x+t*.781), y:f*(5.97+t*.268), z:z+.903, yaw:f*t>0?back:0, tilt:0,
      })));
      tablet(mount(positions,.446,.279,240),t>0);
    }
  }
  if (id==='D10') {
    const machines = sides.flatMap(s => [6,10.5,15].map(x => s*x));
    training(
      mount(machines.map(x => ({x,y:-6.5307,z:z+1.7133,yaw:back,tilt:upright-.42})),.705,.25,144),
      mount(machines.map(x => ({x,y:-12.562,z:z+1.854,yaw:back})),.68,.405,240),
      mount(sides.map(s => ({x:s*10.4,y:13.751,z:z+2.683})),1.24,.322,128),
    );
  }
  if (id==='D02') for (const t of sides) {
    const trainers = sides.flatMap(s => [6.2,12.6].flatMap(x => [5.28,11.38].map(y => ({
      x:s*x+t*.99,y:y+.826,z:z+1.8173,tilt:upright-.23,
    }))));
    simulator(mount(trainers,1.608,.928,384),t<0);
  }
  return {screens,dispose};
}

import { Mesh, PlaneGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { icuStations, medicalFrames } from '../../../../../backend/shipyard/Martian/assault-carrier/medical.mjs';
import { medicalDoors } from '../../../../../backend/shipyard/Martian/assault-carrier/seals.mjs';
import type { CarrierDeck } from './carrierDeck';
import { display, instrumentMounts } from './carrierInstruments';
import { amber, bar, dark, grid, ice, label, line, mint, type Pen } from './glassPrimitives';

const sides = [-1,1];
const number = (n:number) => String(n).padStart(2,'0');

// The door, footboard and bedside display refer to the same physical bed.
// Number outwards from the centre aisle on each side, including isolation.
export const icuBeds = sides.flatMap(s => icuStations.filter(b => b.x*s>0).map((bed,i) => ({
  ...bed, id:(s>0?'A':'B')+number(i+1), yaw:bed.toward>0 ? Math.PI : 0,
})));
const aidBeds = Array.from({length:6},(_,i) => ({x:-14.76+i*2.04,id:'C'+number(i+1)}));
const recoveryBeds = [-7,-9.1,-11.2].flatMap((y,i) => sides.map((s,j) => ({
  s, y, id:'R'+number(2*i+j+1), yaw:-s*Math.PI/2,
})));

// Empty beds show the monitor's test pattern. Four simulated heartbeats
// and pulse waves correspond to one breath on the same time axis.
function monitor(p:Pen,area:string) {
  const w = p.canvas.width;
  bar(p,0,0,w,240,dark);
  bar(p,0,0,w,34,'#19374a');
  label(p,area,12,25,22,ice);
  label(p,'TEST SIGNAL',w-155,25,21,amber);
  const right = w-96;
  for (let i=0;i<=16;i++) line(p,12+(right-12)*i/16,42,12+(right-12)*i/16,232,grid,1);
  p.lineJoin = 'round';
  for (const [i,[name,value,color]] of [
    ['ECG II','72',mint],['SpO₂ %','98',ice],['RESP','18',amber],
  ].entries()) {
    const top = 42+65*i;
    for (let j=0;j<4;j++) line(p,12,top+j*15,right,top+j*15,grid,1);
    label(p,name,right+12,top+13,17,color);
    label(p,value,right+12,top+56,45,color);
    p.save();
    p.translate(12,top+40);
    p.scale((right-12)/288,1);
    p.beginPath();
    p.moveTo(0,0);
    if (i===2) {
      p.bezierCurveTo(80,0,47,-34,119,-34);
      p.bezierCurveTo(190,-34,150,0,288,0);
    } else for (let x=0;x<288;x+=72) {
      if (i===0) {
        p.lineTo(x+7,0);
        p.quadraticCurveTo(x+12,-10,x+17,0);
        p.lineTo(x+22,0);
        p.lineTo(x+25,6);
        p.lineTo(x+29,-34);
        p.lineTo(x+33,11);
        p.lineTo(x+37,0);
        p.bezierCurveTo(x+47,0,x+49,-20,x+58,-4);
        p.lineTo(x+64,0);
      } else {
        p.bezierCurveTo(x+9,0,x+5,-34,x+19,-34);
        p.quadraticCurveTo(x+26,-34,x+33,-15);
        p.quadraticCurveTo(x+37,-22,x+43,-15);
        p.quadraticCurveTo(x+53,0,x+72,0);
      }
    }
    p.strokeStyle = color;
    p.lineWidth = 3;
    p.stroke();
    p.restore();
  }
}

type Plate = { x:number; y:number; z:number; yaw:number; w:number; h:number };

// Each set of fixed signs shares one texture and draw call.
function atlas<T extends Plate>(plates:T[],cols:number,width:number,height:number,paint:(p:Pen,plate:T)=>void) {
  const rows = Math.ceil(plates.length/cols);
  const {pen:p,material} = display(cols*width,rows*height);
  bar(p,0,0,p.canvas.width,p.canvas.height,dark);
  const faces = plates.map((plate,i) => {
    const col = i%cols, row = Math.floor(i/cols);
    p.save();
    p.translate(col*width,row*height);
    paint(p,plate);
    p.restore();
    const face = new PlaneGeometry(plate.w,plate.h);
    const uv = face.attributes.uv;
    for (let j=0;j<uv.count;j++) {
      uv.setXY(j,(col+uv.getX(j))/cols,1-(row+1-uv.getY(j))/rows);
    }
    return face.rotateX(Math.PI/2).rotateZ(plate.yaw).translate(plate.x,plate.y,plate.z);
  });
  return new Mesh(mergeGeometries(faces),material);
}

// The fixed shutter covers name the rooms. Each face of a transverse
// frame points to the next two doors in the direction of travel.
function infirmarySigns(z:number) {
  type Sign = Plate & { draw:(p:Pen)=>void };
  const signs:Sign[] = [];
  const title = (code:string,name:string,ink:string) => (p:Pen) => {
    bar(p,8,8,92,64,ink);
    p.textAlign = 'center';
    label(p,code,54,54,39,dark,82);
    p.textAlign = 'left';
    label(p,name,121,55,43,undefined,437);
  };
  const turns = (left:string,right:string,leftInk:string,rightInk:string) => (p:Pen) => {
    for (const s of sides) {
      const u = 288+s*270, ink = s<0 ? leftInk : rightInk;
      for (const v of [19,61]) line(p,u,40,u-s*21,v,ink,8);
      p.textAlign = s<0 ? 'left' : 'right';
      label(p,s<0 ? left : right,u-s*38,54,40,undefined,216);
    }
    bar(p,286,13,4,54,grid);
  };
  const rooms = medicalDoors.map(({x}) => {
    const inner = Math.abs(x)<medicalFrames[1];
    const bank = x>0 ? '01' : '02', waiting = (x>0 ? 'A' : 'B')+(inner ? '1' : '2');
    const dorsal = x===0 ? 'ICU' : 'WAITING';
    const ventral = x===0 ? 'TREATMENT' : inner ? 'TRIAGE' : 'PATHOLOGY';
    const panel = {x,z:z+2.55,w:1.5,h:.16};
    signs.push(
      {...panel,y:.981,yaw:0,draw:x===0 ? title('ICU','INTENSIVE CARE',ice) : title(waiting,dorsal,ice)},
      {...panel,y:-.981,yaw:Math.PI,draw:title(x===0 ? 'D07' : bank,ventral,mint)},
    );
    return {x,dorsal,ventral};
  });
  const towardPort = [...rooms].reverse();
  for (const s of sides) {
    // On leaving the ward or treatment rooms the lifts swap sides.
    signs.push({x:0,y:s*1.164,z:z+2.55,w:1.74,h:.16,yaw:s>0 ? Math.PI : 0,
      draw:s>0 ? turns('FREIGHT LIFT','PORT LIFT',amber,mint) : turns('PORT LIFT','FREIGHT LIFT',mint,amber)});
    for (const offset of medicalFrames) for (const face of sides) {
      const x = s*offset;
      const room = face<0 ? rooms.find(r=>r.x>x) : towardPort.find(r=>r.x<x);
      const draw = room
        ? face<0 ? turns(room.dorsal,room.ventral,ice,mint) : turns(room.ventral,room.dorsal,mint,ice)
        : s<0 ? title('↑','PORT LIFT',mint) : title('↑','FREIGHT LIFT',amber);
      signs.push({x:x+face*.103,y:0,z:z+2.87,w:1.67,h:.235,yaw:face*Math.PI/2,draw});
    }
  }
  return atlas(signs,3,576,80,(p,sign)=>sign.draw(p));
}

function footboards({id,z}:CarrierDeck) {
  const tags = id==='D19' ? aidBeds.map(({x,id}) => ({
    x, y:4.792, z:z+.798, yaw:0, id, w:.56, h:.12, area:'AID', ink:ice,
  })) : [
    ...icuBeds.map(({x,head,toward,yaw,id,isolated}) => ({
      x, y:head+toward*2.905, z:z+.84, yaw, id, w:.56, h:.12, area:isolated?'ISO':'ICU', ink:isolated?amber:mint,
    })),
    ...recoveryBeds.map(({s,y,yaw,id}) => ({
      x:-6.35+s*.682, y, z:z+.924, yaw, id, w:.368, h:.128, area:'REC', ink:ice,
    })),
  ];
  return atlas(tags,6,160,48,(p,{id,area,ink}) => {
    bar(p,5,5,61,38,ink);
    label(p,area,10,33,28,dark);
    label(p,id,78,36,37);
  });
}

export function medicalMarkings(deck:CarrierDeck) {
  const {mount,screens,dispose} = instrumentMounts();
  const {z} = deck;
  if (deck.id==='D19') {
    const aid = aidBeds.map(({x}) => ({x,y:7.194,z:z+1.762}));
    monitor(mount(aid,.728,.412,240),'AID STATION');
  } else {
    const icu = icuBeds.map(({x,head,toward,yaw}) => ({x,y:head+toward*.483,z:z+1.79,yaw}));
    const recovery = recoveryBeds.map(({s,y,yaw}) => ({x:-6.35+s*2.956,y,z:z+1.713,yaw}));
    monitor(mount(icu,.6,.36,240),'ICU');
    monitor(mount(recovery,.615,.346,240),'RECOVERY');
  }
  const signs = [footboards(deck)];
  if (deck.id==='D07') signs.push(infirmarySigns(z));
  screens.add(...signs);
  return {screens,dispose() {
    dispose();
    for (const sign of signs) {
      sign.geometry.dispose();
      sign.material.map!.dispose();
      sign.material.dispose();
    }
  }};
}

import { Mesh, PlaneGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { icuStations } from '../../../../../backend/shipyard/Martian/assault-carrier/medical.mjs';
import type { CarrierDeck } from './carrierDeck';
import { display, instrumentMounts } from './carrierInstruments';
import { amber, bar, dark, grid, ice, label, line, mint, type Pen } from './glassPrimitives';

const sides = [-1,1];
const number = (n:number) => String(n).padStart(2,'0');

// The door, footboard and bedside display refer to the same physical bed.
// Number outwards from the lift on each side, including the isolation bays.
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

// One atlas and draw call for all individual bed IDs on the active deck.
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
  const cols = 6, rows = Math.ceil(tags.length/cols);
  const {pen:p,material} = display(cols*160,rows*48);
  bar(p,0,0,p.canvas.width,p.canvas.height,dark);
  const faces = tags.map(({x,y,z,yaw,id,w,h,area,ink},i) => {
    const col = i%cols, row = Math.floor(i/cols);
    const u = col*160, v = row*48;
    bar(p,u+5,v+5,61,38,ink);
    label(p,area,u+10,v+33,28,dark);
    label(p,id,u+78,v+36,37);
    const face = new PlaneGeometry(w,h);
    const uv = face.attributes.uv;
    for (let j=0;j<uv.count;j++) {
      uv.setXY(j,(col+uv.getX(j))/cols,1-(row+1-uv.getY(j))/rows);
    }
    return face.rotateX(Math.PI/2).rotateZ(yaw).translate(x,y,z);
  });
  return new Mesh(mergeGeometries(faces),material);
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
  const ids = footboards(deck);
  screens.add(ids);
  return {screens,dispose() {
    dispose();
    ids.geometry.dispose();
    ids.material.map!.dispose();
    ids.material.dispose();
  }};
}

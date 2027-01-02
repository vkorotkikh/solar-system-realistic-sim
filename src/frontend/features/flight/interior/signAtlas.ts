import { Mesh, PlaneGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { display, instrumentMounts } from './carrierInstruments';
import { amber, bar, dark, grid, label, line, mint, type Pen } from './glassPrimitives';

type Plate = { x:number; y:number; z:number; yaw:number; w:number; h:number };

// Each set of fixed signs shares one texture and draw call.
export function atlas<T extends Plate>(plates:T[],cols:number,width:number,height:number,paint:(p:Pen,plate:T)=>void) {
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

// Room headers and directional arrows use the same 576 × 80 tile.
export type Sign = Plate & { draw:(p:Pen)=>void };

export function signAtlas(signs:Sign[]) {
  return atlas(signs,3,576,80,(p,sign)=>sign.draw(p));
}

export const title = (code:string,name:string,ink:string) => (p:Pen) => {
  bar(p,8,8,92,64,ink);
  p.textAlign = 'center';
  label(p,code,54,54,39,dark,82);
  p.textAlign = 'left';
  label(p,name,121,55,43,undefined,437);
};

export const turns = (left:string,right:string,leftInk:string,rightInk:string) => (p:Pen) => {
  for (const s of [-1,1]) {
    const u = 288+s*270, ink = s<0 ? leftInk : rightInk;
    for (const v of [19,61]) line(p,u,40,u-s*21,v,ink,8);
    p.textAlign = s<0 ? 'left' : 'right';
    label(p,s<0 ? left : right,u-s*38,54,40,undefined,216);
  }
  bar(p,286,13,4,54,grid);
};

// On leaving a room, the lifts swap sides at the crossing.
export function liftTurns(s:number) {
  return s>0 ? turns('FREIGHT LIFT','PORT LIFT',amber,mint) : turns('PORT LIFT','FREIGHT LIFT',mint,amber);
}

export function withSigns(signs:ReturnType<typeof atlas>[],{screens,dispose} = instrumentMounts()) {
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

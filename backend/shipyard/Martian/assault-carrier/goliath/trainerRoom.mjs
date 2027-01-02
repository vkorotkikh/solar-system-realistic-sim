// A cross section of a ship erected over the maintenance floor. The player
// only loads the occupied level, as in Ship. All three share the lift sill.
import * as T from 'three';
import { bay } from '../boardingBay.mjs';
import { bulkheads } from './bulkheads.mjs';
import { trainerStations } from './compartments.mjs';
import { plate } from './vessel.mjs';

const coats = [0,0xe99a45,0x58bfac,0x4c9cec];

function enclosure(plan) {
  const {minY,ceiling:h} = plan.bounds;
  const {front,halfWidth:w} = bay;
  const walls = [...plan.panels];
  function wall(x,y,hx,hy) {
    walls.push({kind:'wall',x,y,hx,hy,height:h});
  }
  wall(0,minY-.12,w,.12);
  if (!plan.gate) wall(0,front+.12,w,.12);
  for (const s of [-1,1]) {
    wall(s*(w+.12),(minY+front)/2,.12,(front-minY)/2);
    if (plan.gate) {
      const a = plan.gate.hx;
      wall(s*(a+w)/2,front+.12,(w-a)/2,.12);
    }
  }
  return walls;
}

function plating(root,plan,accent) {
  const {front,halfWidth:w,minY} = bay;
  const {ceiling} = plan.bounds;
  const tread = plate(plan.deck);
  if (tread) {
    tread.wrapS = tread.wrapT = T.RepeatWrapping;
    tread.repeat.set(10,25);
    tread.anisotropy = 4;
  }
  const tile = new T.PlaneGeometry(w*2,front-minY);
  const mid = (front+minY)/2;
  for (const top of [false,true]) {
    const material = new T.MeshStandardMaterial({
      color:top ? 0x7e8e9f : plan.deck===2 ? 0xc5d1d2 : 0x8596a2,
      map:tread,bumpMap:tread,bumpScale:.2,metalness:.28,roughness:.62,
    });
    const slab = new T.Mesh(tile,material);
    slab.position.set(0,mid,top ? ceiling : 0);
    if (top) slab.rotation.x = Math.PI;
    slab.receiveShadow = true;
    root.add(slab);
  }
  if (typeof document==='undefined') return;
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 2048;
  const c = canvas.getContext('2d');
  c.scale(canvas.width/(2*w),canvas.height/(front-minY));
  c.translate(w,front);
  c.scale(1,-1);
  for (const {x,y,hx,hy,kind} of plan.panels) {
    if (kind==='pod'||kind==='gate') continue;
    for (let i=1;i<10;i++) {
      const d = i*.038;
      c.fillStyle = 'rgba(0,9,17,'+(.14/i)+')';
      c.fillRect(x-hx-d,y-hy-d,2*(hx+d),2*(hy+d));
    }
  }
  const paint = '#'+accent.toString(16);
  c.fillStyle = paint;
  for (const side of [-1,1]) {
    c.fillRect(side*4.76-.035,minY,.07,front-minY);
    for (let k=0;k<40;k++) c.fillRect(side*4.66-.048,minY+.62*k,.096,.037);
  }
  for (const y of plan.gate ? [front,-13.4] : [-13.4]) {
    c.save();
    c.translate(0,y-.22);
    c.fillStyle='#19222c';
    c.fillRect(-1.6,0,3.2,.2);
    c.transform(1,0,.55,1,0,0);
    c.fillStyle='#eca03d';
    for (let i=0;i<13;i++) c.fillRect(-1.6+i*.245,0,.13,.2);
    c.restore();
  }
  c.fillStyle='#d5e5e5';
  c.textAlign='center';
  c.font='bold .46px monospace';
  c.fillText('LIFT   /   0'+plan.deck,0,-12.59);
  const ink = new T.CanvasTexture(canvas);
  ink.colorSpace=T.SRGBColorSpace;
  ink.anisotropy=4;
  const marks = new T.Mesh(tile,new T.MeshStandardMaterial({
    map:ink,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,
  }));
  marks.position.set(0,mid,.002);
  root.add(marks);
}

export function trainerRoom(root,plan) {
  const accent = coats[plan.deck];
  bulkheads(root,{...plan,panels:enclosure(plan)});
  trainerStations(root,plan);
  plating(root,plan,accent);
  // Chamfered ceiling shoulders, transverse braces and caged light rails.
  const frame = [], lit = [], fixtures = [];
  const {front,halfWidth:w,minY} = bay;
  const depth = front-minY, middle = (front+minY)/2;
  const dark = 0x18232c, steel = 0x697b88;
  for (const s of [-1,1]) {
    frame.push([dark,s*(w-.24),middle,3.37,.86,depth,.14,s*Math.PI/4],
      [steel,s*(w-.53),middle,3.52,.18,depth,.19],
      [accent,s*(w-.62),middle,3.48,.034,depth,.06],
      [dark,s*1.57,middle,3.58,.58,depth,.14]);
    for (let i=0;i<10;i++) {
      const y = minY+(i+.5)*depth/10, x = s*1.57;
      frame.push([steel,x,y,3.5,.42,1.88,.12],[dark,x,y,3.426,.34,1.77,.04]);
      lit.push([plan.deck===2 ? 0xc4fff0 : 0xd3efff,x,y,3.398,.23,1.61,.032]);
      for (const t of [-1,1]) frame.push([steel,x,y+t*.7,3.369,.32,.026,.044]);
      fixtures.push([x,y]);
      if (s>0) frame.push([dark,0,y+1.17,3.55,9.3,.12,.17]);
    }
  }
  function batch(parts,material) {
    const mesh = new T.InstancedMesh(new T.BoxGeometry(),material,parts.length);
    const model = new T.Object3D();
    parts.forEach(([color,x,y,z,width,length,height,angle=0],i)=>{
      model.position.set(x,y,z);
      model.rotation.y=angle;
      model.scale.set(width,length,height);
      model.updateMatrix();
      mesh.setMatrixAt(i,model.matrix);
      mesh.setColorAt(i,new T.Color(color));
    });
    root.add(mesh);
  }
  batch(frame,new T.MeshStandardMaterial({metalness:.4,roughness:.5}));
  batch(lit,new T.MeshBasicMaterial({toneMapped:false}));
  return fixtures;
}

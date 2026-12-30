// Paint in millimetres from the centreline and the front edge of the deck.
// The airlock tread laps over the first 20 mm. Positive canvas Y is aft.
import * as T from 'three';
import { grain } from './vessel.mjs';

const width=5000, depth=5680, front=8320;
const sides=[-1,1];

function fastener(c,x,y) {
  for (const [r,dy,color] of [[23,2,'#87959b'],[22,0,'#161f26'],[15,0,'#74828a'],[9,-1,'#19252b']]) {
    c.fillStyle=color;
    c.beginPath();
    c.arc(x,y+dy,r,0,Math.PI*2);
    c.fill();
  }
  c.fillStyle='#434f56';
  c.fillRect(x-6,y-3,12,5);
}

function plate(c,x,y,paint) {
  c.save();
  c.translate(x,y);
  // A slotted anti-slip insert sits between the two inspection strips.
  for (const [inset,color] of [[0,'#0e1419'],[7,'#92a0a3'],[12,paint],[75,'#2c343c'],[81,'#505c62']]) {
    const w=526-inset, h=591-inset;
    c.fillStyle=color;
    c.beginPath();
    c.moveTo(-w+63,-h);
    for (let i=0;i<2;i++) {
      c.lineTo(w-63,-h);
      c.lineTo(w,-h+63);
      c.lineTo(w,h-63);
      c.lineTo(w-63,h);
      c.rotate(Math.PI);
    }
    c.fill();
  }
  for (const s of sides) {
    for (const v of [-486,0,486]) fastener(c,s*482,v);
    for (let i=-9;i<=9;i++) {
      const y=i*50, x=s*211;
      // Split the rungs at the drainage channel under the arrow.
      for (const [offset,color] of [[4,'#879196'],[0,'#222e35']]) {
        c.fillStyle=color;
        c.beginPath();
        c.roundRect(x-184,y-10+offset,368,19,9);
        c.fill();
      }
    }
  }
  c.restore();
}

function markings(c) {
  c.fillStyle='#eda04d';
  c.strokeStyle='#e8e3d2de';
  c.lineWidth=44;
  c.fillRect(-1155,525,2310,41);
  for (const s of sides) {
    c.fillRect(1120*s,525,35*s,4490);
    for (let i=0;i<4;i++) {
      const y=820+1200*i;
      for (let j=-2;j<=2;j++) c.fillRect(s*1090,y+42*j,s*30,15);
      for (const v of [y+38,y+164]) {
        c.beginPath();
        c.moveTo(s*568-207,v);
        c.lineTo(s*568,v-112);
        c.lineTo(s*568+207,v);
        c.stroke();
      }
    }
  }
  c.fillStyle='#1a232a';
  c.fillRect(-548,591,1096,159);
  c.textAlign='center';
  c.fillStyle='#ffbb6d';
  c.font='900 116px sans-serif';
  c.fillText('STAND  CLEAR',0,712,1014);
  for (const y of [34,5075]) {
    c.fillStyle='#141c23';
    c.fillRect(-1640,y,3280,156);
    c.fillStyle='#e9a04e';
    for (let i=-7;i<7;i++) {
      const x=228*i;
      c.beginPath();
      c.moveTo(x,y+12);
      c.lineTo(x+101,y+12);
      c.lineTo(x+222,y+144);
      c.lineTo(x+121,y+144);
      c.fill();
    }
  }
}

function wear(c) {
  let seed=721;
  const random=()=> (seed=seed*16807%2147483647)/2147483647;
  // Heel scuffs wear across the lane paint and the edges of the tread.
  for (let i=0;i<88;i++) {
    const x=random()*2010-1005, y=random()*depth, r=60+random()*180;
    const angle=random()*Math.PI*2;
    for (let j=0;j<5;j++) {
      c.lineWidth=2+random()*7;
      c.strokeStyle=j%2 ? '#0613162e' : '#bcc3c429';
      c.beginPath();
      c.arc(x,y,r+random()*18,angle,angle+.35+random());
      c.stroke();
    }
  }
  for (let i=0;i<7000;i++) {
    c.fillStyle=i%3 ? '#0b18237a' : '#dbe0dc5c';
    c.fillRect(random()*2440-1220,random()*depth,3+random()**5*21,2+random()*5);
  }
  grain(c,.12,'source-over');
}

function shade(c) {
  // Contact at the feet of the seat frames. A line of low lamps grazes
  // the deck immediately in front of each boot rail.
  for (const s of sides) {
    const falloff=c.createLinearGradient(620*s,0,2030*s,0);
    falloff.addColorStop(0,'#06142400');
    falloff.addColorStop(.4,'#07152455');
    falloff.addColorStop(1,'#040d16dd');
    c.fillStyle=falloff;
    c.fillRect(620*s,0,1880*s,depth);
    for (let i=0;i<4;i++) {
      for (const [x,w,h,color] of [[1450,515,735,'#030b12ef'],[1164,151,406,'#8dd7ff60']]) {
        c.save();
        c.translate(x*s,820+i*1200);
        c.scale(w,h);
        const shadow=c.createRadialGradient(0,0,0,0,0,1);
        shadow.addColorStop(0,color);
        shadow.addColorStop(1,'transparent');
        c.fillStyle=shadow;
        c.fillRect(-1,-1,2,2);
        c.restore();
      }
    }
  }
}

function deckMaps() {
  if (typeof document==='undefined') return {};
  const canvas=document.createElement('canvas');
  canvas.width=1600;
  canvas.height=1818;
  const c=canvas.getContext('2d');
  if (!c) return {};
  c.scale(canvas.width/width,canvas.height/depth);
  c.translate(width/2,0);
  c.fillStyle='#242f38';
  c.fillRect(-width/2,0,width,depth);
  for (const s of sides) {
    for (let i=0;i<4;i++) plate(c,s*568,820+1200*i,i%2 ? '#606b70' : '#56646c');
    c.fillStyle='#818d92';
    c.fillRect(33*s,220,6*s,4800);
    c.fillStyle='#0c151a';
    for (let i=0;i<40;i++) c.fillRect(4*s,244+i*120,22*s,66);
  }
  // Only the unpainted casting contributes relief. Keep soft shadows,
  // stencils and the low lamp spill out of the height field.
  const relief=document.createElement('canvas');
  relief.width=800;
  relief.height=909;
  relief.getContext('2d').drawImage(canvas,0,0,relief.width,relief.height);
  const bumpMap=new T.CanvasTexture(relief);
  markings(c);
  wear(c);
  shade(c);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=8;
  return {map,bumpMap};
}

export function podDeck(group) {
  const {map=null,bumpMap=null}=deckMaps();
  const floor=new T.Mesh(new T.PlaneGeometry(width/1000,depth/1000),new T.MeshStandardMaterial({
    map,bumpMap,bumpScale:.016,roughness:.58,metalness:.28,color:map ? 0xffffff : 0x495861,
  }));
  floor.receiveShadow=true;
  floor.name='Boarding deck';
  floor.position.set(0,(front+depth/2)/1000,.004);
  floor.rotation.z=Math.PI;
  group.add(floor);
}

// Inner pressure liner. A 1.20 m bay sits over each opposed pair of seats.
// Keep every fitting in the 2.38 m aisle above the 2.76 m boost limit.
import * as T from 'three';

const black=0x111820, iron=0x34414b, frame=0x536471, edge=0x85929b;
const steel=0xb4c0c5, oxide=0xb55025, ice=0xd4faff;
const half=Math.PI/2, pitch=.39;
const sides=[-1,1];

// Pressed covers above the feed lines. Bake the edge occlusion, stamped
// recesses, quarter-turn fasteners and maintenance stencil into one tile.
function cover(texture,chips) {
  const map=texture(384,640,c=>{
    function inset(x,y,w,h,bevel,fill,edge) {
      c.beginPath();
      c.moveTo(x+bevel,y);
      c.lineTo(x+w-bevel,y);
      c.lineTo(x+w,y+bevel);
      c.lineTo(x+w,y+h-bevel);
      c.lineTo(x+w-bevel,y+h);
      c.lineTo(x+bevel,y+h);
      c.lineTo(x,y+h-bevel);
      c.lineTo(x,y+bevel);
      c.closePath();
      c.fillStyle=fill;
      c.fill();
      c.lineWidth=2;
      c.strokeStyle=edge;
      c.stroke();
    }
    c.fillStyle='#1c2630';
    c.fillRect(0,0,384,640);
    const coating=c.createLinearGradient(0,0,384,0);
    for (const [u,color] of [[0,'#39464d'],[.14,'#849094'],[.8,'#717e86'],[1,'#38424b']]) {
      coating.addColorStop(u,color);
    }
    inset(5,5,374,630,22,coating,'#b0b7b6');
    inset(41,74,302,486,52,'#39434c','#a3aeb0');
    inset(46,79,292,475,49,coating,'#4c565d');
    for (const x of [107,192,277]) {
      const fluting=c.createLinearGradient(x-23,0,x+23,0);
      fluting.addColorStop(0,'#263038');
      fluting.addColorStop(.33,'#525e65');
      fluting.addColorStop(.84,'#616d77');
      fluting.addColorStop(1,'#aeb8bc');
      inset(x-19,149,38,257,14,fluting,'#6c767d');
    }
    for (const x of [32,352]) for (const y of [33,320,607]) {
      for (const [r,color] of [[13,'#abb3b4'],[12,'#171f26'],[8,'#879095']]) {
        c.beginPath();
        c.arc(x,y,r,0,Math.PI*2);
        c.fillStyle=color;
        c.fill();
      }
      c.fillStyle='#23333d';
      c.fillRect(x-5,y-1,10,3);
    }
    inset(95,448,194,56,5,'#24303a','#85919b');
    c.fillStyle='#e9a262';
    c.fillRect(98,451,32,50);
    c.fillStyle='#f0e8d8';
    c.font='bold 19px monospace';
    c.fillText('PWR BUS',143,474);
    c.font='bold 12px monospace';
    c.fillText('ISOLATE TO OPEN',143,492);
    chips(c,2100);
  });
  return new T.MeshStandardMaterial({
    map,bumpMap:map,bumpScale:.086,roughness:.6,metalness:.35,color:map ? 0xffffff : frame,
  });
}

function stationStrip(group,s,{texture,chips,placard,text}) {
  const stencil=texture(2048,96,ctx=>{
    for (let i=0;i<4;i++) {
      const x=256+i*512, n=s>0 ? 4-i : i+1;
      ctx.fillStyle='#212e36';
      ctx.fillRect(x-201,3,402,90);
      ctx.fillStyle='#a94720';
      ctx.fillRect(x-130,4,205,88);
      text(ctx,(s>0 ? 'P / 0' : 'S / 0')+n,x-28,68,60,177,'#efe4d0');
      text(ctx,'JUMP',x+123,43,21,64,'#bac7ca');
      text(ctx,'SEAT',x+123,68,21,64,'#bac7ca');
      for (let k=0;k<14;k++) {
        ctx.fillStyle=k%4 ? '#bac0bf' : '#79868a';
        ctx.fillRect(x-180+k*3,25,k%3 ? 1 : 2,46);
      }
    }
    chips(ctx,2300);
  });
  const strip=placard(group,stencil,s*1.963,10.94,2.503,4.8,.21);
  strip.material.alphaTest=.5;
  strip.rotation.set(Math.PI-.9,0,-s*half,'ZXY');
}

// Canted lamps illuminate the riders' shoulders. The longitudinal guards
// and two crossbars sit in front of the diffuser, level with the rib caps.
function lamp({boxes,lamps,halos},s,y) {
  const a=s*pitch, x=s*1.6, z=2.635;
  boxes.push([edge,x,y,z+.063,.293,1.015,.079,0,a],
    [black,x,y,z+.037,.255,.952,.07,0,a]);
  for (const t of sides) {
    boxes.push([frame,x+s*t*.116,y,z-t*.116*Math.tan(pitch),.032,.971,.044,0,a],
      [steel,x,y+t*.428,z+.001,.215,.054,.03,0,a],
      [iron,x,y+t*.246,z-.012,.26,.017,.022,0,a]);
  }
  lamps.push([ice,x,y,z,.158,.8,.012,0,a]);
  halos.push([0x667780,x,y,z-.035,.59,1.24,1,0,Math.PI+a]);
}

// Carry the rails on the ring frames, just outboard of the boot rails.
// A standing Mk II can wrap a gauntlet over the tube without leaning.
function handrail({boxes,pads,pipes},s) {
  const x=s*1.26, z=2.44, orange=0xff8629;
  pipes.push([orange,x,10.94,z,.023,4.748,.023]);
  for (let i=0;i<=4;i++) {
    const rib=8.54+1.2*i;
    // Tuck the end fittings back from the hatch. Tie each saddle into
    // the canted lower flange through a pinned, webbed drop bracket.
    const end=i===0 ? 1 : i===4 ? -1 : 0;
    const y=rib+end*.065;
    pads.push([iron,s*1.331,rib+end*.03,2.709,.198,.176,.067,0,s*pitch],
      [frame,x,y,z+.05,.084,.09,.093]);
    boxes.push([edge,s*1.298,y,2.586,.061,.068,.247,0,s*.29],
      [iron,s*1.268,y,2.596,.013,.042,.136,0,s*.29]);
    pipes.push([iron,x,y,z,.046,.1,.046],
      [steel,s*1.218,y,z+.067,.017,.014,.017,0,0,half]);
    for (const t of sides) {
      pipes.push([steel,x,y+t*.045,z,.047,.012,.047]);
    }
    if (end) pipes.push([black,x,y-end*.054,z,.033,.013,.033]);
    if (i===4) break;

    // Two ribbed sleeves on 480 mm centres per seat. Pale bands mark
    // the edges of the grip even under the red boarding lights.
    for (const hand of sides) {
      const grip=rib+.6+hand*.24;
      pipes.push([black,x,grip,z,.027,.248,.027]);
      for (let j=-3;j<=3;j++) pipes.push([iron,x,grip+j*.029,z,.03,.018,.03]);
      for (const t of sides) {
        pipes.push([edge,x,grip+t*.121,z,.031,.016,.031],
          [0xffebba,x,grip+t*.153,z,.024,.029,.024]);
      }
    }
  }
}

function overhead({boxes,pipes,lamps,halos}) {
  for (let i=0;i<=4;i++) {
    const y=8.54+i*1.2;
    boxes.push([iron,0,y,2.864,2.536,.123,.175],
      [edge,0,y,2.774,2.482,.091,.026]);
  }
  // The centre spine carries an extract grille in each bay, except over
  // the point source where the grille gives way to a warm work lamp.
  for (let i=0;i<4;i++) {
    const y=9.14+i*1.2;
    boxes.push([iron,0,y,2.89,.63,1.075,.125],
      [black,0,y,2.827,.498,.96,.029]);
    if (i===1) {
      boxes.push([edge,0,10.45,2.82,.467,.596,.062],
        [black,0,10.45,2.797,.422,.55,.026]);
      for (const s of sides) boxes.push([iron,0,10.45+s*.144,2.776,.43,.012,.022]);
      lamps.push([0xffddbf,0,10.45,2.787,.38,.52,.014]);
      halos.push([0x67503d,0,10.45,2.762,.96,1.18,1,0,Math.PI]);
    }
    for (let j=-5;j<=5;j++) {
      if (i!==1 || j<-2) boxes.push([frame,0,y+j*.079,2.808,.483,.042,.029,.38]);
    }
  }
  for (const s of sides) {
    boxes.push([iron,s*.35,10.98,2.85,.064,5.52,.171],
      [edge,s*.35,10.98,2.772,.029,5.52,.016],
      [black,s*1.096,10.98,2.872,.216,5.52,.114]);
    for (const t of sides) {
      pipes.push([t>0 ? oxide : edge,s*(1.09+t*.043),10.98,2.812,.035,5.51,.035]);
    }
  }
}

export function cabinLiner(kit,paint) {
  const {group,boxes,batch}=kit;
  const covers=[];
  // Back every joint. The inboard shell drops toward the heads of the
  // seats, with a steeper return under the individual station numbers.
  boxes.push([black,0,10.98,3.022,4.998,5.81,.15],
    [iron,0,13.595,2.848,2.64,.411,.139]);
  overhead(kit);
  for (const s of sides) {
    const slope=s*pitch;
    boxes.push([black,s*1.857,11.035,2.723,1.534,5.699,.114,0,slope],
      [iron,s*2.295,11.035,2.424,.48,5.658,.1],
      [black,s*2.464,11.036,.372,.087,5.621,.742],
      [frame,s*2.32,11.034,.18,.476,5.629,.098,0,-s*Math.PI/4]);
    stationStrip(group,s,paint);
    handrail(kit,s);
    for (let i=0;i<=4;i++) {
      const y=8.54+i*1.2;
      // Ring frames, their join plates, and the continuous lower flange.
      boxes.push([frame,s*1.661,y,2.651,1.036,.124,.142,0,slope],
        [edge,s*1.637,y,2.594,1.009,.089,.027,0,slope],
        [iron,s*2.18,y,2.404,.439,.1,.114],
        [black,s*2.374,y,1.291,.228,.102,2.213],
        [frame,s*2.278,y,1.29,.113,.082,2.199],
        [steel,s*2.219,y,1.305,.018,.033,2.049]);
      for (const h of [.445,1.299,2.169]) {
        boxes.push([iron,s*2.213,y,h,.049,.093,.138],
          [edge,s*2.184,y,h,.016,.042,.042,Math.PI/4]);
      }
      if (i===4) break;
      const mid=y+.6;
      covers.push([0xffffff,s*.683,mid,2.908,.58,1.05,.092]);
      boxes.push([frame,s*1.588,mid,2.756,.832,1.043,.074,0,slope],
        [black,s*2.022,mid,2.563,.293,1.042,.133,0,s*.9],
        [edge,s*1.995,mid,2.531,.251,.985,.063,0,s*.9]);
      lamp(kit,s,mid);
    }
  }
  batch(covers,new T.BoxGeometry(),cover(paint.texture,paint.chips)).name='Pod service covers';
}

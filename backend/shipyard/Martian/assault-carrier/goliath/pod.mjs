// Boarding collar and personnel lifts. All coordinates in metres, Z up.
// Keep each end of the deck in separate batches for frustum culling.
import * as T from 'three';
import { podMarines } from './podMarines.mjs';
import { jumpSeats } from './jumpSeats.mjs';
import { cabinLiner } from './cabinLiner.mjs';
import { podDeck } from './podDeck.mjs';
import { grain } from './vessel.mjs';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const black=0x171e23, rubber=0x292f32, frame=0x424e57, edge=0x74848d;
const steel=0xabb4b2, bone=0xd6d3bd, oxide=0xc35527, blue=0x305881;
const orange=0xff933b, ice=0xd4faff, cyan=0x69dbff, half=Math.PI/2;

export function podFittings(parent,name) {
  const group=new T.Group();
  group.name=name;
  parent.add(group);
  const boxes=[],pads=[],pipes=[],lamps=[],halos=[];
  const enamel=texture(256,256,ctx=>{
    const coat=ctx.createLinearGradient(0,0,256,128);
    coat.addColorStop(0,'#d3d8db');
    coat.addColorStop(.38,'#f8f8f8');
    coat.addColorStop(1,'#dee1e4');
    ctx.fillStyle=coat;
    ctx.fillRect(0,0,256,256);
    ctx.strokeStyle='#727980';
    ctx.lineWidth=6;
    ctx.strokeRect(0,0,256,256);
    ctx.strokeStyle='#fff';
    ctx.lineWidth=2;
    ctx.strokeRect(4,4,248,248);
    chips(ctx,900);
  });
  const surface=new T.MeshStandardMaterial({
    map:enamel,bumpMap:enamel,bumpScale:.19,roughness:.49,metalness:.31,
  });
  function batch(parts,geometry,mat=surface) {
    const mesh=new T.InstancedMesh(geometry,mat,parts.length);
    mesh.receiveShadow=!mat.isMeshBasicMaterial;
    const model=new T.Object3D();
    parts.forEach(([color,x,y,z,w,d,h,rx=0,ry=0,rz=0],i)=>{
      model.position.set(x,y,z);
      model.scale.set(w,d,h);
      model.rotation.set(rx,ry,rz);
      model.updateMatrix();
      mesh.setMatrixAt(i,model.matrix);
      mesh.setColorAt(i,new T.Color(color));
    });
    group.add(mesh);
    return mesh;
  }
  function finish() {
    batch(boxes,new T.BoxGeometry());
    batch(pads,new RoundedBoxGeometry(1,1,1,1,.1));
    batch(pipes,new T.CylinderGeometry(1,1,1,16));
    batch(lamps,new T.BoxGeometry(),new T.MeshBasicMaterial({toneMapped:false}));
    const glow=texture(96,96,ctx=>{
      const gradient=ctx.createRadialGradient(48,48,0,48,48,48);
      gradient.addColorStop(0,'#fffd');
      gradient.addColorStop(.45,'#fff4');
      gradient.addColorStop(1,'#fff0');
      ctx.fillStyle=gradient;
      ctx.fillRect(0,0,96,96);
    });
    if (glow) batch(halos,new T.PlaneGeometry(),new T.MeshBasicMaterial({
      map:glow,blending:T.AdditiveBlending,transparent:true,depthWrite:false,toneMapped:false,
    }));
  }
  return {group,boxes,pads,pipes,lamps,halos,batch,finish,paint:{texture,chips,placard,text}};
}

function texture(w,h,draw) {
  if (typeof document==='undefined') return null;
  const canvas=document.createElement('canvas');
  canvas.width=w;
  canvas.height=h;
  const ctx=canvas.getContext('2d');
  if (!ctx) return null;
  draw(ctx);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

function chips(ctx,count) {
  const {width,height}=ctx.canvas;
  let seed=711;
  const random=()=> (seed=seed*16807%2147483647)/2147483647;
  // Fine grit in the coating, a few exposed flakes and directional scratches.
  grain(ctx,.1,'source-over');
  ctx.lineWidth=1;
  for (let i=0;i<count;i++) {
    const x=random()*width, y=random()*height;
    ctx.fillStyle=i%3 ? '#15191f47' : '#d1c8b837';
    ctx.fillRect(x,y,.6+random()**4*3,.6+random());
    if (i%14) continue;
    ctx.strokeStyle=i%3 ? '#171e2531' : '#ede7d652';
    ctx.beginPath();
    ctx.moveTo(x,y);
    ctx.lineTo(x+random()**3*23,y+random()*10-5);
    ctx.stroke();
  }
}

function placard(group,map,x,y,z,w,h,back=false) {
  const mesh=new T.Mesh(new T.PlaneGeometry(w,h),
    new T.MeshBasicMaterial({map,toneMapped:false,color:map ? 0xffffff : black}));
  mesh.rotation.set(half,0,back ? 0 : Math.PI,'ZXY');
  mesh.position.set(x,y,z);
  group.add(mesh);
  return mesh;
}

function text(ctx,value,x,y,size,width,color='#e8f0ee') {
  ctx.fillStyle=color;
  ctx.textAlign='center';
  ctx.font='bold '+size+'px sans-serif';
  ctx.fillText(value,x,y,width);
}

function arrows(ctx,x,y,r,color) {
  ctx.strokeStyle=color;
  ctx.lineWidth=r*.29;
  ctx.beginPath();
  for (const d of [0,.61]) {
    ctx.moveTo(x-r,y+r*d);
    ctx.lineTo(x,y+r*(d-.52));
    ctx.lineTo(x+r,y+r*d);
  }
  ctx.stroke();
}

// Tread panels with recessed fasteners, edge shading and worn paint.
// The lift circle corresponds to the 2.6m interaction radius.
function liftTread(group,arrival) {
  const w=6.4, d=6;
  const map=texture(1024,1024,ctx=>{
    let seed=137;
    const random=()=> (seed=seed*16807%2147483647)/2147483647;
    ctx.fillStyle='#161d22';
    ctx.fillRect(0,0,1024,1024);
    for (let i=0;i<1024;i+=256) for (let j=0;j<1024;j+=128) {
      ctx.fillStyle='#84909a';
      ctx.beginPath();
      ctx.roundRect(i+1,j+1,253,125,7);
      ctx.fill();
      ctx.fillStyle=random()>.5 ? '#48535b' : '#525c61';
      ctx.beginPath();
      ctx.roundRect(i+2,j+3,252,123,6);
      ctx.fill();
      for (const x of [13,243]) for (const z of [13,115]) {
        for (const [r,color] of [[6,'#9ba2a6'],[5,'#1d252f'],[3,'#626e79']]) {
          ctx.fillStyle=color;
          ctx.beginPath();
          ctx.arc(i+x,j+z,r,0,2*Math.PI);
          ctx.fill();
        }
        ctx.fillStyle='#111b24';
        ctx.fillRect(i+x-2,j+z-1,4,2);
      }
      for (const x of [22,135]) for (let k=0;k<11;k++) {
        ctx.fillStyle='#253039';
        ctx.fillRect(i+x,j+26+k*8,99,4);
        ctx.fillStyle='#818e97';
        ctx.fillRect(i+x,j+26+k*8,99,1.5);
      }
    }
    ctx.fillStyle='#191e24';
    ctx.fillRect(0,0,1024,50);
    ctx.fillRect(0,974,1024,50);
    ctx.fillStyle='#d98f40';
    for (const j of [6,978]) for (let i=-1;i<17;i++) {
      ctx.beginPath();
      ctx.moveTo(i*64,j);
      ctx.lineTo(i*64+28,j);
      ctx.lineTo(i*64+64,j+40);
      ctx.lineTo(i*64+36,j+40);
      ctx.fill();
    }
    for (const r of [2.43,2.57]) {
      ctx.strokeStyle=r===2.43 ? '#a5dceb' : '#e7ece0';
      ctx.lineWidth=r===2.43 ? 16 : 5;
      ctx.beginPath();
      ctx.ellipse(512,512,1024*r/w,1024*r/d,0,0,2*Math.PI);
      ctx.stroke();
    }
    text(ctx,arrival ? 'EXIT' : 'LIFT',512,558,151,490);
    for (const y of [300,714]) arrows(ctx,512,y,103,'#9edfea');
    const shade=ctx.createRadialGradient(512,512,120,512,512,600);
    shade.addColorStop(0,'#c5e2ff26');
    shade.addColorStop(.6,'#151c2611');
    shade.addColorStop(1,'#040c14b7');
    ctx.fillStyle=shade;
    ctx.fillRect(0,0,1024,1024);
    // The markings wear most where boots swivel while boarding.
    for (let i=0;i<130;i++) {
      const x=185+random()*650, y=random()*1024;
      const start=random()*Math.PI*2, r=25+random()*95;
      for (let j=0;j<6;j++) {
        ctx.lineWidth=1+random()*3;
        ctx.strokeStyle=j%3 ? '#12171d20' : '#9ea9ad2b';
        ctx.beginPath();
        ctx.arc(x,y,r+random()*11,start,start+.3+random());
        ctx.stroke();
      }
    }
    chips(ctx,10500);
  });
  const floor=new T.Mesh(new T.PlaneGeometry(w,d),new T.MeshStandardMaterial({
    map,bumpMap:map,bumpScale:.21,roughness:.55,metalness:.21,color:map ? 0xffffff : frame,
  }));
  floor.receiveShadow=true;
  floor.position.z=.004;
  floor.rotation.z=arrival ? 0 : Math.PI;
  group.add(floor);
}

function clampWarning() {
  return texture(384,640,ctx=>{
    const ink='#1e2324';
    ctx.fillStyle=ink;
    ctx.fillRect(0,0,384,640);
    ctx.fillStyle='#c8c3aa';
    ctx.fillRect(8,8,368,624);
    ctx.fillStyle='#9c3720';
    ctx.fillRect(16,16,352,108);
    text(ctx,'DANGER',192,95,74,309);
    // Pinch point between opposing clamp jaws.
    ctx.fillStyle='#e7a842';
    ctx.fillRect(16,132,352,333);
    ctx.fillStyle=ink;
    for (const s of [-1,1]) {
      ctx.fillRect(192+s*18,208,s*34,180);
      ctx.fillRect(192+s*52,208,s*34,34);
      ctx.fillRect(192+s*52,354,s*34,34);
      ctx.fillRect(192+s*113,284,s*42,28);
      ctx.beginPath();
      ctx.moveTo(192+s*66,298);
      ctx.lineTo(192+s*116,254);
      ctx.lineTo(192+s*116,342);
      ctx.fill();
    }
    text(ctx,'MOVING CLAMPS',192,524,38,332,ink);
    text(ctx,'KEEP CLEAR',192,599,57,332,ink);
    chips(ctx,2400);
  });
}

function collar({group,boxes,pads,lamps,pipes,halos,batch}) {
  const warning=clampWarning();
  // The leaves withdraw 95 mm before sliding behind the two clamp racks.
  const clamps=[],signal=[];
  for (const s of [-1,1]) {
    boxes.push([black,2.05*s,8.18,1.485,.9,.159,2.97],
      [frame,1.807*s,8.281,1.317,.36,.092,2.634],
      [steel,1.632*s,8.335,1.318,.052,.018,2.636],
      [black,1.698*s,8.337,1.31,.077,.03,2.62],
      [rubber,1.901*s,8.328,1.31,.211,.02,2.62],
      [frame,2.226*s,8.259,1.218,.407,.123,2.416]);
    for (let i=0;i<6;i++) {
      const z=.212+i*.428;
      // Guide sleeves stay put when the dogs compress the gasket. Leave
      // the painted cap and both bolt heads visible at full travel.
      pipes.push([black,1.88*s,8.335,z,.096,.041,.096],
        [steel,1.88*s,8.342,z,.072,.052,.072]);
      clamps.push([oxide,1.826*s,8.43,z,.351,.151,.158],
        [rubber,1.824*s,8.502,z,.273,.028,.103]);
      for (const dx of [-.089,.089]) {
        clamps.push([steel,(1.824+dx)*s,8.511,z,.043,.022,.043,0,half/2]);
      }
      if (i<5) {
        signal.push([0xffffff,1.699*s,8.355,z+.214,.032,.016,.233]);
        boxes.push([edge,1.901*s,8.344,z+.214,.141,.032,.176]);
        for (let j=-1;j<=1;j++) {
          boxes.push([black,1.901*s,8.361,z+.214+j*.044,.092,.018,.021,0,s*.27]);
        }
      }
    }
    pads.push([black,2.228*s,8.343,.758,.367,.069,1.153],
      [black,2.228*s,8.352,1.712,.428,.127,.719],
      [edge,2.228*s,8.415,1.712,.389,.035,.645]);
    for (let i=-7;i<=7;i++) boxes.push([edge,2.228*s,8.375,.758+.07*i,.295,.051,.027,.48]);
    placard(group,warning,s*2.228,8.436,1.712,.342,.57);
    boxes.push([black,2.228*s,8.35,2.151,.396,.099,.12]);
    lamps.push([ice,2.228*s,8.4,2.151,.298,.038,.055]);
    halos.push([0x5b7f93,2.228*s,8.43,2.151,.57,.47,1,-half]);
  }
  // Two independent batches let the contact sequence actuate all twelve
  // dogs and switch the lamps without mutating the cabin's other lights.
  batch(clamps,new RoundedBoxGeometry(1,1,1,1,.15)).name='Boarding clamps';
  batch(signal,new T.BoxGeometry(),new T.MeshStandardMaterial({
    color:0x5a6b74,emissive:0xff6208,emissiveIntensity:2,
  })).name='Collar signal';
}

// The carrier's pod bank (bay.mjs) has tapered octagonal barrels, dark
// gaskets, bright wear rings and a six-position berth indicator. The sealed
// transfer lock sits aft, opposite the forward airlock.
function transferLock({group,boxes,pads,pipes,lamps}) {
  const center=1.36;
  boxes.push([black,0,13.941,2.8,4.998,.118,5.6]);
  for (let i=0;i<8;i++) {
    const a=i*Math.PI/4, c=Math.cos(a), s=Math.sin(a);
    for (const [color,r,w,y] of [
      [frame,1.211,.166,13.815],[black,1.133,.075,13.783],[steel,1.081,.044,13.758],
    ]) {
      boxes.push([color,r*s,y,center+r*c,2*r*Math.tan(Math.PI/8)+.02,.09,w,0,a]);
    }
    for (const t of [-.32,.32]) {
      const x=1.211*s+t*c, z=center+1.211*c-t*s;
      pipes.push([black,x,13.77,z,.046,.028,.046],[steel,x,13.75,z,.027,.024,.027]);
    }
  }
  for (const s of [-1,1]) {
    boxes.push([frame,s*.54,13.853,center,1.058,.07,2.147],
      [rubber,s*.535,13.811,center,.912,.024,1.283],
      [edge,s*.535,13.799,center,.861,.024,1.215],
      [frame,s*.535,13.786,center,.815,.018,1.174],
      [bone,s*.534,13.777,center+.176,1.036,.017,.097],
      [black,s*.272,13.772,center-.191,.215,.04,.549],
      [rubber,s*1.945,13.84,center,.923,.112,2.195]);
    for (const t of [-1,1]) {
      // Clip the painted leaves visually under the diagonal ring.
      boxes.push([black,.941*s,13.803,center+.941*t,.722,.022,.365,0,s*t*Math.PI/4],
        [edge,s*.272,13.73,center-.191+t*.194,.096,.098,.063]);
    }
    for (const x of [.583,.776]) {
      boxes.push([rubber,s*x,13.774,center-.191,.127,.026,.537],
        [edge,s*x,13.76,center-.191,.033,.02,.431]);
    }
    pipes.push([steel,s*.272,13.703,center-.191,.034,.408,.034,half]);
    pads.push([oxide,s*1.334,13.753,center,.418,.113,.453]);
    pipes.push([rubber,s*1.334,13.692,center,.128,.039,.128],
      [edge,s*1.334,13.675,center,.071,.023,.071]);
    boxes.push([steel,s*1.334,13.663,center,.093,.006,.021,0,s*.72],
      [black,s*.525,13.805,.62,.975,.029,.164]);
    for (let i=0;i<7;i++) {
      boxes.push([i%2 ? edge : frame,s*(.146+i*.121),13.783,.62,.071,.021,.105,0,s*.51]);
    }
    // Feed and return lines span the space between the hatch and the aft seats.
    for (const z of [.406,2.31]) boxes.push([frame,s*1.708,13.78,z,.305,.206,.139]);
    for (const x of [1.642,1.774]) {
      pipes.push([x===1.642 ? oxide : steel,s*x,13.76,1.358,.048,1.969,.048,half]);
      for (const z of [.589,1.363,2.137]) {
        pipes.push([black,s*x,13.76,z,.061,.112,.061,half]);
      }
    }
    for (let i=0;i<9;i++) {
      boxes.push([edge,s*2.059,13.777,.524+i*.068,.323,.041,.028,.48]);
    }
    boxes.push([black,s*2.059,13.76,1.797,.248,.097,1.084]);
    for (const t of [-1,1]) lamps.push([ice,s*(2.059+t*.042),13.713,1.797,.048,.029,.947]);
  }
  boxes.push([rubber,0,13.728,2.572,.936,.087,.153]);
  for (let i=0;i<6;i++) {
    const mark=[i===0 ? orange : edge,(i-2.5)*.14,13.684,2.572,.099,.035,.072];
    (i===0 ? lamps : boxes).push(mark);
  }
  const stencil=texture(1024,128,ctx=>{
    for (const [x,label] of [[225,'MCRN'],[799,'SCIROCCO']]) {
      ctx.fillStyle='#222c34';
      ctx.fillRect(x-214,0,428,128);
      text(ctx,label,x,94,86,392,'#efe5ca');
    }
    chips(ctx,1100);
  });
  placard(group,stencil,0,13.769,1.771,1.629,.204,true).material.alphaTest=.5;
}

// The receiving bay can also be approached from behind. The outer skin is
// flush with the shipPlan panels. The inboard layer carries the equipment.
function barrel({boxes,pipes}) {
  boxes.push([rubber,0,10.7,5.508,4.96,6.46,.182],
    [black,0,7.065,5.17,5.8,.53,.86]);
  for (const s of [-1,1]) {
    boxes.push([black,s*2.641,10.4,2.8,.298,7.2,5.6],
      [black,s*2.056,7.039,2.37,.912,.278,4.74]);
    for (let i=0;i<4;i++) {
      const y=7.7+1.8*i;
      boxes.push([frame,s*2.831,y,2.8,.112,1.765,5.6],
        [edge,s*2.89,y,3.2,.019,1.763,.187]);
    }
    for (let i=0;i<6;i++) {
      const z=.405+i*.8;
      boxes.push([frame,s*2.253,6.852,z,1.269,.098,.768],
        [edge,s*1.677,6.81,z,.065,.019,.666]);
      pipes.push([steel,s*2.756,6.814,z,.045,.028,.045]);
    }
  }
}

function boardingPod(parent,trainer) {
  const kit=podFittings(parent,'Boarding pod');
  const {group}=kit;
  podDeck(group);
  // The fixed trainer has its own pressure casing and operable aft lock.
  if (!trainer) barrel(kit);
  cabinLiner(kit,kit.paint);
  if (!trainer) transferLock(kit);
  collar(kit);
  const occupied=jumpSeats(kit,texture);
  kit.finish();
  return podMarines(group,occupied,texture);
}

function liftDisplay(deck,arrival) {
  return texture(1024,384,ctx=>{
    ctx.fillStyle='#102331';
    ctx.fillRect(0,0,1024,384);
    ctx.fillStyle='#386181';
    ctx.fillRect(744,0,280,384);
    text(ctx,'DECK',884,82,53,208);
    text(ctx,'0'+deck,884,314,257,232);
    if (arrival) {
      text(ctx,'ARRIVAL',372,221,151,627);
    } else {
      arrows(ctx,132,161,70,'#85dbf9');
      text(ctx,'LIFT',471,236,219,449);
    }
    text(ctx,deck===2 ? 'HABITATION  &  MEDICAL' : 'COMBAT INFORMATION CENTER',
      372,334,49,657,'#88dfff');
  });
}

// Recessed access cover behind each lift louvre. Keep its captive screws,
// stamped stiffening ribs and gasket in the same texture as the paint.
function accessCover() {
  const map=texture(256,512,c=>{
    c.fillStyle='#2b3741';
    c.fillRect(0,0,256,512);
    const coat=c.createLinearGradient(0,0,240,430);
    coat.addColorStop(0,'#788a99');
    coat.addColorStop(.25,'#526370');
    coat.addColorStop(1,'#35414c');
    c.fillStyle=coat;
    c.fillRect(3,3,250,506);
    c.strokeStyle='#9ba8b3';
    c.lineWidth=2;
    c.strokeRect(5,5,246,502);
    for (const x of [17,239]) for (const y of [17,252,495]) {
      c.fillStyle='#0f1720';
      c.beginPath();
      c.arc(x,y,6,0,2*Math.PI);
      c.fill();
      c.fillStyle='#a1a6aa';
      c.fillRect(x-3,y-3,6,6);
      c.fillStyle='#293235';
      c.fillRect(x-2,y-1,4,2);
    }
    for (const x of [44,105,166]) {
      c.beginPath();
      c.roundRect(x,112,46,224,14);
      const rib=c.createLinearGradient(x,0,x+46,0);
      rib.addColorStop(0,'#080f1c61');
      rib.addColorStop(.4,'#1b283030');
      rib.addColorStop(1,'#bdc4c437');
      c.fillStyle=rib;
      c.fill();
      c.lineWidth=4;
      c.strokeStyle='#263543';
      c.stroke();
      c.lineWidth=1;
      c.strokeStyle='#b4c2ca';
      c.stroke();
    }
    c.fillStyle='#15202c';
    c.fillRect(26,400,204,66);
    c.fillStyle='#daa264';
    c.fillRect(31,381,54,13);
    text(c,'CAUTION',58,391,10,47,'#161c23');
    text(c,'KEEP VENT CLEAR',154,391,10,110,'#b8c2c5');
    chips(c,1100);
  });
  return new T.MeshStandardMaterial({
    map,bumpMap:map,bumpScale:.43,roughness:.58,metalness:.22,color:map ? 0xffffff : frame,
  });
}

// Local rear wall at -Y. Turn the entire car around on arrival, so the
// operator always faces the next compartment when control resumes.
function lift(parent,{x,y},deck,arrival,cover) {
  const kit=podFittings(parent,arrival ? 'Lift arrival' : 'Lift to deck '+deck);
  const {group,boxes,pads,pipes,lamps}=kit;
  group.position.set(x,y,0);
  if (arrival) group.rotation.z=Math.PI;
  const covers=[];
  const trim=arrival ? edge : blue;
  const light=arrival ? ice : cyan;
  liftTread(group,arrival);
  if (!arrival) {
    // This light stays at the edge of the usable area beneath the boots.
    const rim=new T.Mesh(new T.RingGeometry(2.51,2.55,96),
      new T.MeshBasicMaterial({color:cyan,toneMapped:false}));
    rim.position.z=.007;
    group.add(rim);
  }
  boxes.push([black,0,-2.948,2.792,6.396,.104,5.58],
    [black,0,0,5.35,6.395,5.996,.429],
    [frame,0,2.812,5.043,6.38,.374,.617],
    [black,0,-2.815,2.496,4.621,.123,1.937]);
  pads.push([trim,0,-2.75,2.496,4.483,.125,1.78]);
  placard(group,liftDisplay(deck,arrival),0,-2.682,2.496,4.31,1.616);
  lamps.push([ice,0,2.845,4.716,4.963,.178,.029]);
  pipes.push([steel,0,-2.69,1.102,.044,5.972,.044,0,0,half]);
  for (let i=-2;i<=2;i++) {
    pads.push([frame,i*1.093,-2.878,.824,1.057,.136,1.372],
      [frame,i*1.093,-2.878,4.199,1.057,.136,1.196]);
  }
  for (const s of [-1,1]) {
    boxes.push([trim,s*3.143,0,1.04,.107,5.985,.477],
      [frame,s*3.148,0,.278,.1,5.985,.443],
      [frame,s*3.128,0,4.626,.139,5.987,.656],
      [black,s*3.032,2.876,2.397,.285,.238,4.763],
      [trim,s*3.034,2.991,2.447,.26,.013,3.727],
      [edge,s*3.112,0,3.601,.091,5.977,.099],
      [black,s*2.58,-2.842,2.73,.398,.179,4.669]);
    pipes.push([steel,2.987*s,0,1.102,.044,5.372,.044]);
    lamps.push([light,s*2.873,2.876,2.632,.064,.173,4.147],
      [light,s*2.58,-2.748,2.731,.181,.082,4.431],
      [light,s*3.084,0,.425,.032,5.512,.058],
      [ice,s*1.63,0,5.12,.434,4.993,.034]);
    kit.halos.push([0x275276,s*2.58,-2.666,2.731,1.46,5.4,1,-half],
      [0x285070,s*2.873,2.993,2.632,1.044,4.985,1,-half]);
    for (let i=-2;i<=2;i++) {
      const t=i*1.093;
      covers.push([0xffffff,s*3.043,t,2.407,.06,1.013,2.061]);
      boxes.push([rubber,s*3.123,t,2.406,.146,1.074,2.127],
        [trim,s*3,t,3.162,.03,1.047,.117],
        [rubber,s*3.021,t,1.103,.166,.092,.145]);
      for (let k=0;k<4;k++) boxes.push([black,s*3.003,t,1.608+k*.065,.039,.735,.037]);
    }
    for (const dx of [.481,1.461,2.447]) {
      boxes.push([rubber,s*dx,-2.775,1.103,.102,.229,.143]);
    }
  }
  kit.batch(covers,new T.BoxGeometry().rotateX(half),cover);
  kit.finish();
}

export function pod(parent,plan) {
  if (plan.kind!=='ship') return;
  const cover=(!plan.gate || plan.exit) && accessCover();
  let passengers;
  if (plan.gate) passengers=boardingPod(parent,plan.trainer);
  else lift(parent,plan.spawn,plan.deck,true,cover);
  if (plan.exit) lift(parent,plan.exit,plan.deck+1,false,cover);
  return passengers;
}

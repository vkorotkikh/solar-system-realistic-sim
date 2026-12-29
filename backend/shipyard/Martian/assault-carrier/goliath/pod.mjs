// Boarding collar and personnel lifts. All coordinates in metres, Z up.
// Keep each end of the deck in separate batches for frustum culling.
import * as T from 'three';
import { grain } from './vessel.mjs';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const black=0x171e23, rubber=0x292f32, frame=0x424e57, edge=0x74848d;
const steel=0xabb4b2, bone=0xd6d3bd, oxide=0xc35527, blue=0x305881;
const orange=0xff933b, ice=0xd4faff, cyan=0x69dbff, half=Math.PI/2;

function fittings(parent,name) {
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
  return {group,boxes,pads,pipes,lamps,halos,batch,finish};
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
function tread(group,y,boarding,arrival=false) {
  const w=boarding ? 5 : 6.4, d=boarding ? 6.8 : 6;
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
    if (boarding) {
      for (const x of [201,815]) ctx.fillRect(x,50,8,924);
      // Two files queue behind a yellow hold line.
      ctx.fillRect(209,193,606,9);
      for (const x of [356,668]) {
        for (const y of [119,374,633,886]) arrows(ctx,x,y,55,'#d9d6bb');
      }
      text(ctx,'STAND CLEAR',512,237,33,310,'#ffb355');
    } else {
      for (const r of [2.43,2.57]) {
        ctx.strokeStyle=r===2.43 ? '#a5dceb' : '#e7ece0';
        ctx.lineWidth=r===2.43 ? 16 : 5;
        ctx.beginPath();
        ctx.ellipse(512,512,1024*r/w,1024*r/d,0,0,2*Math.PI);
        ctx.stroke();
      }
      text(ctx,arrival ? 'EXIT' : 'LIFT',512,558,151,490);
      for (const y of [300,714]) arrows(ctx,512,y,103,'#9edfea');
    }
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
  floor.position.set(0,y,.004);
  floor.rotation.z=arrival ? 0 : Math.PI;
  group.add(floor);
}

function pressureGauge() {
  return texture(384,640,ctx=>{
    ctx.fillStyle='#101b22';
    ctx.fillRect(0,0,384,640);
    text(ctx,'DIFFERENTIAL',192,65,39,330);
    text(ctx,'kPa',192,321,34,90,'#97a4ac');
    text(ctx,'0.4',192,276,68,165,'#b6fded');
    for (let i=0;i<=48;i++) {
      ctx.save();
      ctx.translate(192,258);
      ctx.rotate((i-24)*Math.PI/32);
      ctx.fillStyle=i>36 ? '#f87931' : i<12 ? '#61727c' : '#8ee6ea';
      ctx.fillRect(-3,-152,6,i%4===0 ? 33 : 16);
      ctx.restore();
    }
    for (const [i,label] of ['OXYGEN','RESERVE','HYDRAULIC'].entries()) {
      const y=438+i*72;
      text(ctx,label,110,y,26,182,'#c3cec9');
      for (let j=0;j<9;j++) {
        ctx.fillStyle=j<[7,8,5][i] ? '#f8aa52' : '#3e4a52';
        ctx.fillRect(216+j*16,y-25,11,29);
      }
    }
  });
}

function collar({group,boxes,pads,lamps,pipes,halos,batch}) {
  const gauge=pressureGauge();
  // The actuated pressure doors sit just behind these guides. The hull
  // and the doors have separate animations in hullBlast.mjs.
  const clamps=[],signal=[];
  for (const s of [-1,1]) {
    boxes.push([black,2.05*s,7.27,2.6,.9,.14,5.2],
      [frame,1.807*s,7.35,2.43,.36,.16,4.8],
      [steel,1.632*s,7.437,2.43,.052,.018,4.8],
      [black,1.698*s,7.44,2.43,.081,.03,4.8],
      [rubber,1.901*s,7.431,2.43,.211,.02,4.8],
      [frame,2.226*s,7.336,2.49,.407,.12,4.84]);
    for (let i=0;i<6;i++) {
      const z=.27+i*.815;
      // Guide sleeves stay put when the dogs compress the gasket. Leave
      // the painted cap and both bolt heads visible at full travel.
      pipes.push([black,1.88*s,7.434,z,.121,.041,.121],
        [steel,1.88*s,7.456,z,.096,.052,.096]);
      clamps.push([oxide,1.826*s,7.543,z,.366,.153,.208],
        [rubber,1.824*s,7.626,z,.28,.03,.125]);
      for (const dx of [-.089,.089]) {
        clamps.push([steel,(1.824+dx)*s,7.645,z,.058,.022,.058,0,half/2]);
      }
      if (i<5) {
        signal.push([0xffffff,1.699*s,7.458,z+.408,.039,.016,.479]);
        boxes.push([edge,1.901*s,7.46,z+.408,.141,.032,.343]);
        for (let j=-2;j<=2;j++) {
          boxes.push([black,1.901*s,7.481,z+.408+j*.057,.105,.021,.031,0,s*.27]);
        }
      }
    }
    for (const z of [.87,3.25]) {
      pads.push([black,2.228*s,7.412,z,.367,.06,.89]);
      for (let i=-5;i<=5;i++) boxes.push([edge,2.228*s,7.445,z+.071*i,.295,.051,.027,.48]);
    }
    pads.push([black,2.228*s,7.422,2,.432,.127,.827],
      [edge,2.228*s,7.484,2,.39,.035,.72]);
    placard(group,gauge,s*2.228,7.504,2,.342,.57);
    lamps.push([ice,2.228*s,7.45,2.571,.305,.038,.091]);
    halos.push([0x5b7f93,2.228*s,7.483,2.571,.91,.68,1,-half]);
  }
  // Two independent batches let the contact sequence actuate all twelve
  // dogs and switch the lamps without mutating the cabin's other lights.
  batch(clamps,new RoundedBoxGeometry(1,1,1,1,.15)).name='Boarding clamps';
  batch(signal,new T.BoxGeometry(),new T.MeshStandardMaterial({
    color:0x5a6b74,emissive:0xff6208,emissiveIntensity:2,
  })).name='Collar signal';
  boxes.push([black,0,7.33,5.14,4.99,.26,.8],
    [frame,0,7.48,5.14,4.33,.1,.68]);
  lamps.push([ice,0,7.54,4.846,3.28,.036,.05]);
  const tag=texture(1024,128,ctx=>{
    ctx.fillStyle='#1e2529';
    ctx.fillRect(0,0,1024,128);
    text(ctx,'MOSQUITO    /    01',512,100,95,900,'#ffc075');
  });
  placard(group,tag,0,7.535,5.17,3.2,.4);
}

const retainerHeights=[1.05,1.44,2.24,2.725];
const bottleStations=[8.04,8.44,8.84];

// Shoulder and heel radii give the pressure bottles a rolled silhouette.
// Reproject the label by height so it stays legible across the taper.
function bottles({batch,pipes,boxes}) {
  const points=[[0,-.965],[.117,-.965],[.15,-.938],[.158,-.88],
    [.158,.836],[.151,.878],[.117,.919],[.063,.951],[.063,.965]];
  const tank=new T.LatheGeometry(points.map(p=>new T.Vector2(...p)),24);
  const {uv,position}=tank.attributes;
  for (let i=0;i<uv.count;i++) uv.setY(i,.5+position.getY(i)/1.93);
  const map=texture(384,768,ctx=>{
    ctx.fillStyle='#f5f5ef';
    ctx.fillRect(0,0,384,768);
    ctx.fillStyle='#16202b';
    for (const y of [91,99,262,291,462,469,678]) ctx.fillRect(0,y,384,4);
    for (const y of [204,494]) ctx.fillRect(0,y,384,26);
    ctx.translate(192,384);
    ctx.scale(.84,.84);
    ctx.translate(-192,-384);
    text(ctx,'AIR',192,344,45,90,'#151b22');
    ctx.fillRect(140,356,104,34);
    text(ctx,'RESERVE',192,380,20,92);
    text(ctx,'300 BAR',192,414,21,90,'#151b22');
    for (let i=0;i<24;i++) ctx.fillRect(143+i*4,420,(i*7)%3+1,18);
    ctx.resetTransform();
    // The four retainers rub through paint at their edges. Project
    // the wear by the same height used for the bottle UVs.
    for (const z of retainerHeights) {
      const y=768*(.5-(z-1.882)/1.93);
      const contact=ctx.createLinearGradient(0,y-35,0,y+35);
      contact.addColorStop(0,'#0c151a00');
      contact.addColorStop(.2,'#0c151a62');
      contact.addColorStop(.5,'#0c151ad1');
      contact.addColorStop(.8,'#0c151a62');
      contact.addColorStop(1,'#0c151a00');
      ctx.fillStyle=contact;
      ctx.fillRect(0,y-35,384,70);
      ctx.fillStyle='#858986';
      for (const d of [-22,22]) ctx.fillRect(0,y+d,384,2);
    }
    chips(ctx,3800);
  });
  const parts=[],hoses=[];
  for (const s of [-1,1]) {
    // Individual regulators feed a common header above the rack.
    pipes.push([frame,s*2.31,8.44,3.34,.065,1.143,.065]);
    for (const y of bottleStations) {
      const x=s*2.335;
      parts.push([y<8.2 ? oxide : bone,x,y,1.882,1,1,1,half,s*(half*.5+.6*(y-8.44))]);
      boxes.push([rubber,s*2.378,y,3.344,.227,.161,.194]);
      pipes.push([black,x,y,2.87,.097,.074,.097,half],
        [steel,x,y,2.992,.052,.175,.052,half],
        [oxide,x,y,3.079,.086,.032,.086,half],
        [edge,s*2.276,y,2.976,.042,.098,.042,0,0,half],
        [steel,s*2.246,y,3.34,.045,.09,.045,0,0,half]);
      hoses.push([black,x,y,2.976,1,1,1,0,0,s<0 ? Math.PI : 0]);
      for (const z of retainerHeights) {
        pipes.push([z>2.3 ? steel : rubber,x,y,z,.164,.096,.164,half]);
      }
    }
  }
  const elbow=new T.CatmullRomCurve3([
    new T.Vector3(-.09,0,0),new T.Vector3(-.152,0,.023),
    new T.Vector3(-.162,0,.192),new T.Vector3(-.157,0,.337),new T.Vector3(-.097,0,.364),
  ]);
  batch(hoses,new T.TubeGeometry(elbow,16,.022,8));
  batch(parts,tank,new T.MeshStandardMaterial({
    map,bumpMap:map,bumpScale:.14,roughness:.38,metalness:.29,
  }));
}

// The carrier's pod bank (bay.mjs) has tapered octagonal barrels, dark
// gaskets, bright wear rings and a six-position berth indicator. The sealed
// transfer lock sits aft, opposite the open boarding collar.
function transferLock({group,boxes,pads,pipes,lamps}) {
  const center=2.15;
  boxes.push([black,0,13.941,2.8,4.998,.118,5.6]);
  for (let i=0;i<8;i++) {
    const a=i*Math.PI/4, c=Math.cos(a), s=Math.sin(a);
    for (const [color,r,w,y] of [
      [frame,1.608,.19,13.815],[black,1.515,.092,13.783],[steel,1.441,.062,13.758],
    ]) {
      boxes.push([color,r*s,y,center+r*c,2*r*Math.tan(Math.PI/8)+.02,.09,w,0,a]);
    }
    for (const t of [-.39,.39]) {
      const x=1.59*s+t*c, z=center+1.59*c-t*s;
      pipes.push([black,x,13.77,z,.054,.028,.054],[steel,x,13.75,z,.031,.024,.031]);
    }
  }
  for (const s of [-1,1]) {
    boxes.push([frame,s*.715,13.853,center,1.392,.07,2.82],
      [bone,s*.713,13.81,center+.188,1.387,.024,.16],
      [black,s*.272,13.797,center-.458,.235,.058,.715],
      [rubber,s*2.053,13.84,center,.596,.112,2.933]);
    for (const t of [-1,1]) {
      // Clip the painted leaves visually under the diagonal ring.
      boxes.push([black,1.38*s,13.788,center+1.38*t,1.175,.026,.64,0,s*t*Math.PI/4],
        [edge,s*.272,13.752,center-.458+t*.209,.106,.116,.075]);
    }
    pipes.push([steel,s*.272,13.695,center-.458,.036,.455,.036,half]);
    pads.push([oxide,s*1.626,13.724,center,.435,.097,.532]);
    pipes.push([rubber,s*1.626,13.682,center,.143,.045,.143],
      [edge,s*1.626,13.665,center,.077,.024,.077]);
    for (let i=0;i<9;i++) {
      boxes.push([edge,s*2.05,13.777,1.078+i*.068,.375,.041,.028,.48]);
    }
    lamps.push([ice,s*2.053,13.774,2.758,.041,.038,1.37]);
  }
  boxes.push([rubber,0,13.788,3.709,1.186,.104,.181]);
  for (let i=0;i<6;i++) {
    const mark=[i===0 ? orange : edge,(i-2.5)*.18,13.726,3.709,.124,.037,.093];
    (i===0 ? lamps : boxes).push(mark);
  }
  const stencil=texture(1024,128,ctx=>{
    ctx.fillStyle='#222c34';
    ctx.fillRect(0,0,1024,128);
    text(ctx,'MCRN   /   SCIROCCO',512,95,84,930,'#efe5ca');
    chips(ctx,1100);
  });
  placard(group,stencil,0,13.774,4.039,2.28,.285,true);
}

// The receiving bay can also be approached from behind. The outer skin is
// flush with the shipPlan panels. The inboard layer carries the equipment.
function barrel({boxes,pipes,lamps}) {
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
    // Keep the angled cove, light covers and hoops above the 4.65 m
    // boost ceiling throughout the suit's travel, even at the wall.
    const slope=s*Math.PI/6;
    const cove=(x,drop)=>6.06-x*Math.tan(Math.PI/6)-drop;
    boxes.push([rubber,s*1.77,10.65,cove(1.77,0),1.75,6.49,.111,0,slope],
      [frame,s*2.322,10.65,.181,.476,6.49,.098,0,-s*Math.PI/4],
      [edge,s*2.16,10.65,.036,.062,6.49,.061]);
    for (const y of [8.37,9.515,10.66,11.805,12.95]) {
      boxes.push([frame,s*1.744,y,cove(1.744,.075),1.647,1.1,.081,0,slope],
        [black,s*1.68,y,cove(1.68,.137),.405,.956,.068,0,slope],
        [edge,s*1.152,y,cove(1.152,.131),.139,1.056,.084,0,slope]);
      lamps.push([ice,s*1.65,y,cove(1.65,.187),.205,.814,.031,0,slope]);
    }
    for (const y of [7.77,8.94,10.085,11.23,12.375,13.52]) {
      boxes.push([edge,s*1.71,y,cove(1.71,.083),1.745,.093,.173,0,slope],
        [oxide,s*1.681,y,cove(1.681,.133),1.262,.101,.124,0,slope]);
    }
  }
  for (const y of [8.48,10.57,12.66]) {
    boxes.push([frame,0,y,5.365,2.261,2.024,.122],
      [black,0,y,5.288,1.257,1.94,.083]);
    for (let i=-7;i<=7;i++) {
      boxes.push([edge,0,y+.119*i,5.234,1.046,.039,.066]);
    }
  }
}

function stationStrip(group,s) {
  const stencil=texture(1024,64,ctx=>{
    ctx.fillStyle='#17222a';
    ctx.fillRect(0,0,1024,64);
    for (let i=0;i<4;i++) {
      const x=128+i*256;
      ctx.fillStyle='#9f421f';
      ctx.fillRect(x-85,3,170,58);
      const n=s>0 ? 4-i : i+1;
      text(ctx,(s>0 ? 'P  /  0' : 'S  /  0')+n,x,48,44,140,'#ede4d3');
    }
    chips(ctx,520);
  });
  const strip=placard(group,stencil,s*2.426,11.47,3.17,4.44,.25);
  strip.rotation.z=-s*half;
}

function boardingPod(parent) {
  const kit=fittings(parent,'Boarding pod');
  const {group,boxes,pads,lamps,pipes}=kit;
  const seats=[];
  tread(group,10.6,true);
  barrel(kit);
  transferLock(kit);
  collar(kit);
  bottles(kit);
  // Forward breathing mix racks. Recess the tanks into the wall lining
  // far enough to leave the operator's camera clear along each bulkhead.
  for (const s of [-1,1]) {
    boxes.push([black,s*2.468,10.74,.47,.064,6.45,.9],
      [frame,s*2.437,10.74,.377,.045,6.45,.655],
      [black,s*2.44,8.412,1.92,.114,1.8,2.74],
      [frame,s*2.439,10.74,3.78,.12,6.45,.6],
      [rubber,s*2.373,10.74,3.59,.05,6.45,.19]);
    for (const z of [1.44,2.24]) {
      boxes.push([edge,s*2.173,8.495,z,.043,1.158,.064]);
      for (const y of [7.91,9.078]) {
        boxes.push([rubber,s*2.312,y,z,.368,.074,.118]);
        pipes.push([steel,s*2.312,y,z,.037,.088,.037]);
      }
    }
    for (let i=0;i<3;i++) {
      pipes.push([i===1 ? oxide : black,s*(2.282+i*.085),10.69,4.16,.039,6.48,.039]);
    }
    for (const y of [7.834,9.25,10.36,11.47,12.58,13.63]) {
      boxes.push([edge,s*2.34,y,3.848,.187,.068,.864],
        [frame,s*2.369,y,2.134,.152,.096,2.812],
        [steel,s*2.294,y,2.134,.034,.077,2.644]);
    }
    // Folded jump seats, split cushions and cinched lap belts.
    boxes.push([black,s*2.455,11.47,3.17,.054,4.44,.286]);
    stationStrip(group,s);
    for (const y of [9.805,10.915,12.025,13.107]) {
      pads.push([black,s*2.437,y,1.665,.124,.949,1.956]);
      seats.push([rubber,s*2.352,y,2.693,.145,.555,.39],
        [frame,s*2.331,y,1.764,.163,.758,1.368],
        [rubber,s*2.273,y,1.056,.172,.799,.618]);
      boxes.push([black,s*2.178,y,1.144,.023,.879,.095],
        [steel,s*2.16,y,1.144,.029,.21,.148],
        [oxide,s*2.148,y,1.144,.014,.128,.081]);
      for (const t of [-1,1]) {
        seats.push([rubber,s*2.322,y+t*.356,1.981,.19,.166,.962]);
        boxes.push([black,s*2.212,y+t*.193,1.929,.042,.106,1.135,-t*.151],
          [edge,s*2.178,y+t*.21,2.071,.033,.155,.12,-t*.151],
          [rubber,s*2.159,y+t*.21,2.071,.018,.104,.079,-t*.151],
          [steel,s*2.147,y+t*.21,2.071,.008,.116,.014,-t*.151],
          [oxide,s*2.187,y+t*.256,2.34,.014,.108,.039,-t*.151]);
      }
      lamps.push([ice,s*2.334,y,3.59,.04,.976,.046],
        [orange,s*2.398,y,.242,.031,.585,.04]);
    }
  }
  const fabric=texture(256,256,c=>{
    c.fillStyle='#cccfd1';
    c.fillRect(0,0,256,256);
    for (let i=0;i<256;i+=3) {
      c.fillStyle='#555f6955';
      c.fillRect(i,0,1,256);
      c.fillStyle='#ffffff52';
      c.fillRect(0,i,256,1);
    }
    c.strokeStyle='#656e73';
    c.lineWidth=5;
    c.strokeRect(18,18,220,220);
    c.strokeStyle='#f9f8f2';
    c.lineWidth=1.5;
    c.setLineDash([5,3]);
    c.strokeRect(18,18,220,220);
  });
  kit.batch(seats,new RoundedBoxGeometry(1,1,1,1,.1),new T.MeshStandardMaterial({
    map:fabric,bumpMap:fabric,bumpScale:.27,roughness:.89,
  }));
  kit.finish();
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
  const kit=fittings(parent,arrival ? 'Lift arrival' : 'Lift to deck '+deck);
  const {group,boxes,pads,pipes,lamps}=kit;
  group.position.set(x,y,0);
  if (arrival) group.rotation.z=Math.PI;
  const covers=[];
  const trim=arrival ? edge : blue;
  const light=arrival ? ice : cyan;
  tread(group,0,false,arrival);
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
  const cover=accessCover();
  if (plan.gate) boardingPod(parent);
  else lift(parent,plan.spawn,plan.deck,true,cover);
  if (plan.exit) lift(parent,plan.exit,plan.deck+1,false,cover);
}

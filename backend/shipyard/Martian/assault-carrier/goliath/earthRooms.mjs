// UNN Directorate, street level. The plan owns every obstacle. Cladding,
// wayfinding and the table displays stay on their host surfaces.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const ink = 0x19212b, frame = 0x37424b, edge = 0x88939a, cobalt = 0x23558d;
const ivory = 0xddd8ca, brass = 0xc89759, ice = 0xe1f4ff, warm = 0xffe9bd;
const sides = [-1,1];

function paint(w,h,draw) {
  if (typeof document==='undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d'));
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function pool(ctx,x,y,rx,ry,color) {
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(rx,ry);
  const glow = ctx.createRadialGradient(0,0,0,0,0,1);
  glow.addColorStop(0,color);
  glow.addColorStop(1,'transparent');
  ctx.fillStyle = glow;
  ctx.fillRect(-1,-1,2,2);
  ctx.restore();
}

// A single sheet of stone, carpet and inlaid brass. Bake contact shadows
// against the actual desks and room dividers at 40 texels per metre.
function paving(ctx,panels) {
  let seed = 379;
  const random = () => (seed=seed*16807%2147483647)/2147483647;
  ctx.scale(40,-40);
  ctx.translate(20,0);
  function rect(color,x,y,w,d) {
    ctx.fillStyle = color;
    ctx.fillRect(x,y,w,d);
  }
  rect('#474947',-20,-48,40,48);
  for (let x=-20;x<20;x++) for (let y=-48;y<0;y++) {
    const carpet = y< -34 || (y< -16 && Math.abs(x+.5)>9);
    const tile = carpet ? ['#485560','#4f5a63','#4a5762'] :
      y< -16 ? ['#8c9597','#939a9b','#8f989b'] : ['#b1ada4','#bab6ad','#b6b3ab'];
    rect(tile[Math.floor(random()*3)],x+.009,y+.009,.982,.982);
    rect('#f9ffff22',x+.009,y+.009,.982,.016);
  }
  for (const s of sides) {
    // Bordered paths split at security and lead through the two portals.
    rect('#384c5b',s*8,-16,s*2.5,16);
    rect('#ccaa73',s*8,-16,s*.055,16);
    rect('#ccaa73',s*10.5,-16,-s*.055,16);
    rect('#384c5b',s*8,-4,-s*3,1);
    rect('#425764',s*8.4,-34,s*.6,18);
    rect('#cda560',s*8.4,-34,s*.05,18);
    for (const x of [6.7,7.1,7.5]) {
      ctx.strokeStyle = '#e0daca';
      ctx.lineWidth = .075;
      ctx.beginPath();
      ctx.moveTo(s*x,-3.8);
      ctx.lineTo(s*(x+.23),-3.5);
      ctx.lineTo(s*x,-3.2);
      ctx.stroke();
    }
  }
  rect('#303941',-2.4,-2.4,4.8,2.4);
  for (let j=0;j<30;j++) rect('#4e585c',-2.35,-2.35+.078*j,4.7,.035);
  for (const r of [4.96,5.1]) {
    ctx.strokeStyle = '#b99c6a';
    ctx.lineWidth = .048;
    ctx.beginPath();
    ctx.arc(0,-41,r,0,2*Math.PI);
    ctx.stroke();
  }
  for (let i=0;i<24000;i++) {
    rect(random()<.5 ? '#ffffff13' : '#1a202712',
      random()*40-20,-random()*48,.012+random()*.028,.025+random()**5*.22);
  }
  for (let x=-18;x<20;x+=4) for (let y=-2;y> -48;y-=4) {
    pool(ctx,x,y,2.3,3.8,y> -16 ? '#fff5cf3c' : '#cfecff30');
  }
  pool(ctx,0,-47,7,4,'#68caff63');
  for (const {x,y,hx,hy,kind} of panels) {
    if (y>0 || kind==='gate') continue;
    for (let i=1;i<=16;i++) {
      const r = .006*i+.002*i*i;
      ctx.fillStyle = '#10161c13';
      ctx.beginPath();
      ctx.roundRect(x-hx-r,y-hy-r,2*(hx+r),2*(hy+r),r);
      ctx.fill();
    }
  }
  for (let i=0;i<16;i++) {
    ctx.lineWidth = .03+i*i*.006;
    ctx.strokeStyle = '#10161c0b';
    ctx.strokeRect(-20,-48,40,49);
  }
}

function instances(parent,name,parts,material) {
  const mesh = new T.InstancedMesh(new T.BoxGeometry(),material,parts.length);
  mesh.name = name;
  mesh.receiveShadow = !material.isMeshBasicMaterial;
  const matrix = new T.Matrix4(), size = new T.Vector3(), color = new T.Color();
  parts.forEach(([tint,x,y,z,w,d,h,angle=0],i)=>{
    mesh.setMatrixAt(i,matrix.makeRotationZ(angle).scale(size.set(w,d,h)).setPosition(x,y,z));
    mesh.setColorAt(i,color.set(tint));
  });
  parent.add(mesh);
}

function canopy(parent,body,lamps) {
  // Interrupted strips between acoustic rafts. The whole grid floats
  // above the wall signs and is open over the central command table.
  body.push([ink,0,-24.13,5.65,40,47.74,.1]);
  const halos = [];
  for (let y=-2;y> -48;y-=4) for (let x=-18;x<20;x+=4) {
    const lobby = y> -16, command = y< -34;
    const finish = lobby ? 0xdad6c9 : command ? 0x434e5d : 0x9ea5aa;
    const center = Math.abs(x)<4 && y< -36 && y> -45;
    if (center) continue;
    for (const s of sides) {
      body.push([finish,x+s*1.07,y,5.48,1.79,3.94,.19]);
      if (lobby && Math.abs(x)<4) {
        for (let i=0;i<7;i++) body.push([brass,x+s*(.32+i*.25),y,5.34,.066,3.9,.11]);
      }
    }
    body.push([frame,x,y,5.44,.31,3.91,.17]);
    lamps.push([lobby ? warm : ice,x,y,5.346,.165,3.61,.027]);
    halos.push(new T.PlaneGeometry(2.7,4).rotateX(Math.PI).translate(x,y,5.25));
    if (!lobby && (x+y)%8===0) {
      body.push([frame,x+1,y,5.37,.66,.64,.04]);
      for (let i=0;i<7;i++) body.push([edge,x+1,y+.08*(i-3),5.34,.6,.03,.04]);
    }
  }
  for (const s of sides) {
    body.push([frame,3.25*s,-40,5.29,.32,6.8,.32],[frame,0,-40+3.25*s,5.29,6.18,.32,.32]);
    for (const t of sides) body.push([edge,3.25*s,-40+3.25*t,5.525,.045,.045,.15]);
    lamps.push([ice,3.25*s,-40,5.1,.15,6.65,.06],[ice,0,-40+3.25*s,5.1,6.35,.15,.06]);
  }
  const glow = paint(128,128,ctx=>{
    pool(ctx,64,64,64,64,'#9cdcff4a');
    pool(ctx,64,64,18,64,'#dbf5ff6b');
  });
  if (glow) {
    const spill = new T.Mesh(mergeGeometries(halos),new T.MeshBasicMaterial({
      map:glow,transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false,
    }));
    spill.name = 'Directorate • diffusers';
    parent.add(spill);
  }
}

function perimeter(body,lamps) {
  // Clerestory glass is frosted within the security perimeter. Lower
  // the blinds in command, and use dark acoustic panels at its back.
  for (const s of sides) {
    body.push([ink,s*20.24,-24.13,2.8,.16,47.74,5.6]);
    for (let y=-2;y> -48;y-=4) {
      const command = y< -34;
      body.push([command ? frame : ivory,s*20.02,y,1.5,.04,3.95,2.62],
        [frame,s*20.04,y,.15,.086,3.98,.3],
        [cobalt,s*20.026,y,2.5,.06,3.96,.34],
        [edge,s*20.04,y,2.86,.12,3.96,.11],
        [frame,s*20.06,y,5.18,.095,3.96,.66],
        [frame,s*20.05,y-1.97,2.78,.128,.086,5.56]);
      lamps.push([command ? 0x476c86 : 0xbad0d7,s*20.09,y,3.88,.03,3.9,1.91]);
      for (let j=0;j<10;j++) {
        body.push([edge,s*20.03,y,3.03+j*.19,.1,3.85,command ? .15 : .048]);
      }
      for (const d of [-1.94,0,1.94]) {
        body.push([frame,s*20.01,y+d,3.89,.14,.07,2.02]);
      }
      if (y> -16) for (let j=0;j<6;j++) {
        body.push([brass,s*20.023,y-1.65+.13*j,1.31,.055,.054,2]);
      }
    }
  }
  body.push([ink,0,-48.14,2.8,40.5,.16,5.6]);
  for (let x=-19;x<20;x+=2) {
    body.push([frame,x,-48.02,2.78,1.965,.04,5.12],
      [ink,x,-48.03,.71,1.93,.066,.95]);
    if (Math.abs(x)>6) {
      for (let i=0;i<8;i++) body.push([ink,x-.87+.245*i,-47.97,3.2,.098,.06,3.96]);
      lamps.push([ice,x,-47.932,4.85,1.7,.016,.065]);
    }
  }
}

function insignia(ctx) {
  const field = ctx.createLinearGradient(0,0,0,320);
  field.addColorStop(0,'#355e82');
  field.addColorStop(1,'#102d50');
  ctx.fillStyle = field;
  ctx.fillRect(0,0,1024,320);
  ctx.fillStyle = ctx.strokeStyle = '#efede2';
  ctx.lineWidth = 5;
  for (const [w,h] of [[101,101],[54,101],[101,45]]) {
    ctx.beginPath();
    ctx.ellipse(193,160,w,h,0,0,2*Math.PI);
    ctx.stroke();
  }
  ctx.fillRect(92,158,202,4);
  ctx.strokeStyle = '#e2c491';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.ellipse(193,160,159,42,-.55,.12,3.3);
  ctx.stroke();
  ctx.fillRect(365,52,3,216);
  ctx.textAlign = 'center';
  ctx.font = 'bold 180px sans-serif';
  ctx.fillText('U N N',676,189,519);
  ctx.font = 'bold 46px sans-serif';
  ctx.fillText('D I R E C T O R A T E',677,258,519);
}

// Stylised orbital traffic board. The operations table and wall show
// the same plot, with individual track readouts on the dispatch desks.
function traffic(ctx) {
  ctx.fillStyle = '#091c2a';
  ctx.fillRect(0,0,1280,448);
  ctx.fillStyle = '#123448';
  for (let x=8;x<1280;x+=32) ctx.fillRect(x,0,1,448);
  for (let y=0;y<448;y+=32) ctx.fillRect(0,y,1280,1);
  pool(ctx,626,225,430,236,'#19648a94');
  for (let i=0;i<6;i++) {
    ctx.strokeStyle = i===2 ? '#e1a664' : '#62b2c7';
    ctx.lineWidth = i===2 ? 3 : 1.4;
    ctx.beginPath();
    ctx.ellipse(630,227,314-i*19,75+i*12,-.42+.17*i,0,2*Math.PI);
    ctx.stroke();
  }
  const globe = ctx.createLinearGradient(551,146,690,320);
  globe.addColorStop(0,'#88e8ef');
  globe.addColorStop(.24,'#387a9c');
  globe.addColorStop(1,'#091827');
  for (let i=1;i<=5;i++) {
    ctx.beginPath();
    ctx.ellipse(630,227,88/i,88,.28,0,2*Math.PI);
    if (i===1) {
      ctx.fillStyle = globe;
      ctx.fill();
    }
    ctx.stroke();
  }
  for (const [x,y,id] of [[405,143,'17'],[841,97,'08'],[829,334,'42'],[333,297,'36']]) {
    ctx.fillStyle = '#ffc276';
    ctx.fillRect(x-5,y-5,10,10);
    ctx.font = '16px monospace';
    ctx.fillText('TRK '+id,x+14,y-7);
  }
  ctx.font = 'bold 22px monospace';
  ctx.fillStyle = '#d1fbff';
  ctx.fillText('UNN   /   ORBITAL CONTROL',32,43);
  ctx.fillText('TRAFFIC  04',1034,43);
  ctx.strokeStyle = '#5693a2';
  ctx.strokeRect(16,16,1248,416);
  for (const x of [32,1034]) for (let i=0;i<7;i++) {
    const y = 96+48*i;
    ctx.font = '16px monospace';
    ctx.fillStyle = '#98dce8';
    ctx.fillText((x<100 ? 'SECTOR   ' : 'RELAY    ')+(11+i),x,y);
    ctx.fillStyle = '#22465b';
    ctx.fillRect(x,y+7,204,6);
    ctx.fillStyle = i===3 ? '#e2a55f' : '#42aaba';
    ctx.fillRect(x,y+7,48+(i*67+x)%148,6);
  }
}

function marker(ctx,id,title) {
  ctx.fillStyle = '#15364f';
  ctx.fillRect(0,0,640,130);
  ctx.fillStyle = '#e0b26e';
  ctx.fillRect(0,0,121,130);
  ctx.fillStyle = '#15364f';
  ctx.textAlign = 'center';
  ctx.font = 'bold 78px sans-serif';
  ctx.fillText(id,61,93,98);
  ctx.fillStyle = '#f1efe6';
  ctx.font = 'bold 62px sans-serif';
  ctx.fillText(title,380,88,465);
  ctx.strokeStyle = '#b3bec1';
  ctx.lineWidth = 4;
  ctx.strokeRect(2,2,636,126);
}

function dispatch(ctx) {
  ctx.fillStyle = '#102238';
  ctx.fillRect(0,0,960,336);
  ctx.font = 'bold 20px monospace';
  ctx.fillStyle = '#abdde8';
  ctx.fillText('DISPATCH   /   SURFACE CONTROL',30,40);
  ctx.fillStyle = '#f0ad66';
  ctx.fillText('LOCKDOWN',828,40);
  for (let row=0;row<8;row++) {
    const y = 72+row*33;
    ctx.fillStyle = '#13364b';
    ctx.fillRect(26,y-16,905,27);
    ctx.fillStyle = row===2 ? '#f0ad66' : '#abdde8';
    ctx.font = '17px monospace';
    ctx.fillText('PATROL '+(12+row),38,y+4);
    ctx.fillText(row===2 ? 'NO SIGNAL' : 'ON STATION',180,y+4);
    ctx.fillText('DISTRICT   0'+(row+1),350,y+4);
    for (let i=0;i<60;i++) {
      const half = row===2 ? 1 : 2+(row*13+i*17+i*i)%9;
      ctx.fillRect(512+i*6,y-half,3,half*2);
    }
    ctx.fillText(row===2 ? '--' : (90+row)+'%',885,y+4);
  }
}

// Flush touch keys keep the desks within the ballistic surface.
function keyboard(ctx) {
  ctx.fillStyle = '#111923';
  ctx.fillRect(0,0,512,160);
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'center';
  const rows = ['1234567890-+', 'QWERTYUIOP[]', 'ASDFGHJKL;:/', 'ZXCVBNM,.<>#'];
  rows.forEach((keys,row)=>{
    [...keys].forEach((key,col)=>{
      const x = col*42+6, y = 4+row*39;
      ctx.fillStyle = col===11 && row===2 ? '#bd8f4c' : '#4d5965';
      ctx.fillRect(x,y,38,35);
      ctx.fillStyle = '#cbdbe1';
      ctx.fillText(key,x+19,y+25);
    });
  });
}

function furnishings(parent,panels,body,lamps) {
  const signs = new Map();
  function sign(key,x,y,z,w,h,rotation=0,flat=false) {
    // PlaneGeometry faces +Z. Rotate to +Y with the right edge towards
    // -X as seen from the plaza. Positive rotation then points to -X.
    if (typeof document==='undefined') return;
    if (!signs.has(key)) signs.set(key,[]);
    const plate = new T.PlaneGeometry(w,h);
    if (!flat) plate.rotateX(Math.PI/2).rotateZ(Math.PI);
    signs.get(key).push(plate.rotateZ(rotation).translate(x,y,z));
  }

  // Oak fins, bronze reveal and backlit insignia across the lobby wall.
  body.push([ink,0,-15.319,2.75,14.92,.002,5.17],
    [brass,0,-15.318,3.05,9.1,.002,2.93],
    [frame,0,-15.316,.122,14.93,.006,.244]);
  for (const s of sides) {
    for (let i=0;i<18;i++) {
      const wood = [0xa67047,0xb28154,0x916142][i%3];
      body.push([wood,s*(4.68+i*.151),-15.295,2.74,.093,.05,5.12]);
    }
    lamps.push([warm,s*4.55,-15.3,2.74,.032,.04,5.11]);
    body.push([frame,s*11.42,-15.315,2.7,.6,.008,5.39]);
    lamps.push([warm,s*11.23,-15.302,2.7,.044,.021,5.1]);
    sign(s>0 ? 'A/DISPATCH' : 'B/DISPATCH',s*14.57,-15.316,3.1,5.3,1.08);
    sign('01/LOBBY',s*14.57,-15.684,3.1,5.3,1.08,Math.PI);
    sign(s>0 ? '02/COMMAND' : '!/RESTRICTED',s*5.83,-34.316,3.04,5.4,1.1);
    sign('01/DISPATCH',s*5.83,-34.684,3.04,5.4,1.1,Math.PI);
    sign('00/PLAZA',s*5.45,-.264,3.17,4.65,.95,Math.PI);
    sign('roster',s*8.934,-25.25,2.5,5.8,2.03,-s*Math.PI/2);
  }
  lamps.push([warm,0,-15.268,5.18,14.65,.1,.053]);
  sign('seal',0,-15.316,3.05,9,2.82);
  sign('01/SECURITY',0,-8.276,.71,3.86,.78);
  sign('roster',1.25,-22.066,2.87,6.88,2.41);
  sign('plot',0,-47.996,2.87,10.92,3.82);
  for (const s of sides) {
    body.push([edge,s*5.49,-47.97,2.87,.05,.06,3.91]);
    lamps.push([ice,s*5.6,-47.969,2.87,.028,.062,3.91]);
    body.push([ink,0,-47.966,2.87+s*1.96,11.23,.06,.097]);
  }

  for (const {x,y,hx,hy,height:z,kind} of panels) {
    if (kind!=='console' || y>0) continue;
    if (hy>1) {
      body.push([ink,x,y,z+.001,6.52,2.49,.002]);
      sign('plot',x,y,z+.004,6.32,2.28,Math.PI,true);
      continue;
    }
    for (const s of sides) {
      const seat = x+s*hx*.52;
      body.push([frame,seat,y+.12,z+.001,1.34,.54,.002]);
      sign('keyboard',seat,y-.33,z+.004,.73,.24,0,true);
      sign(s>0 ? 'roster' : 'plot',seat,y+.12,z+.004,1.22,.44,0,true);
      lamps.push([ice,seat+.58,y-.13,z+.003,.066,.018,.002]);
    }
    // Credentials, folders and loose paper left between the two terminals.
    const offset = .28*Math.sin(x+y), angle = .32*Math.cos(x-y);
    body.push([cobalt,x+offset,y,z+.017,.36,.29,.034,angle],
      [ivory,x+offset+.018,y+.02,z+.038,.298,.21,.009,angle+.15],
      [brass,x+offset+.063,y-.01,z+.046,.13,.023,.01,angle+.25]);
  }

  // Share a single draw call for every copy of a particular display.
  for (const [key,plates] of signs) {
    let map;
    if (key==='seal') map = paint(1024,320,insignia);
    else if (key==='plot') map = paint(1280,448,traffic);
    else if (key==='roster') map = paint(960,336,dispatch);
    else if (key==='keyboard') map = paint(512,160,keyboard);
    else map = paint(640,130,ctx=>marker(ctx,...key.split('/')));
    const panel = new T.Mesh(mergeGeometries(plates),new T.MeshBasicMaterial({
      map,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    }));
    panel.name = 'Directorate • '+key;
    parent.add(panel);
  }
}

export function earthRooms(parent,plan) {
  const body = [], lamps = [];
  const map = paint(1600,1920,ctx=>paving(ctx,plan.panels));
  const floor = new T.Mesh(new T.PlaneGeometry(40,48),new T.MeshPhongMaterial({
    map,color:map ? 0xffffff : edge,specular:0x333943,shininess:26,
  }));
  floor.name = 'Directorate • stone and carpet';
  floor.position.y = -24;
  floor.receiveShadow = true;
  parent.add(floor);
  canopy(parent,body,lamps);
  perimeter(body,lamps);
  furnishings(parent,plan.panels,body,lamps);
  instances(parent,'Directorate • architecture',body,
    new T.MeshPhongMaterial({shininess:24,emissive:0x111318}));
  instances(parent,'Directorate • fixtures',lamps,
    new T.MeshBasicMaterial({toneMapped:false}));
}

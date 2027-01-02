// MCRN live-fire compartment. Metres, Z up. The high side of X is on
// the shooter's left. All lane paint is flush with the mag-boot deck.
import * as T from 'three';
import { houseDeck, observation } from './houseShell.mjs';
import { buildPanels } from './panels.mjs';

function paint(width,height,draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'));
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = 4;
  return map;
}

function pool(ctx,x,y,w,h,color) {
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(w,h);
  const glow = ctx.createRadialGradient(0,0,0,0,0,1);
  glow.addColorStop(0,color);
  glow.addColorStop(1,'transparent');
  ctx.fillStyle = glow;
  ctx.fillRect(-1,-1,2,2);
  ctx.restore();
}

// Recessed tracks, safety lines and a light pool per 4 by 5 metre bay.
// Keep the marks on the same surface as the lighting and boot shadows.
function deck(ctx) {
  ctx.fillStyle = '#181b1e';
  ctx.fillRect(0,0,512,640);
  for (let x=32;x<480;x+=224) for (let y=0;y<640;y+=160) {
    ctx.fillStyle = '#43484e';
    ctx.strokeStyle = '#616773';
    ctx.beginPath();
    ctx.roundRect(x+1,y+1,222,158,7);
    ctx.fill();
    ctx.stroke();
    for (const a of [10,214]) for (const b of [10,150]) {
      ctx.fillStyle = '#1a1e23';
      ctx.fillRect(x+a-2,y+b-2,4,4);
    }
  }
  ctx.fillStyle = '#8c9aa3';
  for (const x of [16,492]) ctx.fillRect(x,0,4,640);
  for (let y=0;y<640;y+=10) {
    ctx.fillStyle = '#30363d';
    ctx.fillRect(0,y,12,5);
    ctx.fillRect(500,y,12,5);
  }
  ctx.fillStyle = '#d56b34';
  for (const x of [36,470]) ctx.fillRect(x,8,6,624);
  ctx.fillStyle = '#b8bdbf';
  for (const x of [48,459]) for (let y=20;y<110;y+=16) ctx.fillRect(x,y,5,8);
  pool(ctx,256,320,240,450,'#aecced34');

  // Broken scuffs in the direction of travel, fixed between visits.
  let seed = 31;
  const random = () => (seed=seed*16807%2147483647)/2147483647;
  for (let i=0;i<11000;i++) {
    ctx.fillStyle = random()<.5 ? '#ffffff0a' : '#0001';
    ctx.fillRect(random()*512,random()*640,random()*2,1+random()**5*30);
  }
}

function wall(ctx,house) {
  ctx.fillStyle = '#1d2126';
  ctx.fillRect(0,0,512,1024);
  for (let i=0;i<4;i++) {
    const x = 5+126*i;
    ctx.fillStyle = '#48515c';
    ctx.fillRect(x,196,122,732);
    ctx.fillStyle = '#292f36';
    ctx.fillRect(x+5,360,112,380);
    ctx.fillStyle = '#424b54';
    ctx.fillRect(x+8,363,106,374);
    ctx.fillStyle = '#161b20';
    for (let j=0;j<9;j++) ctx.fillRect(x+20,800+j*8,82,5);
    for (const y of [376,706]) {
      ctx.fillRect(x+16,y,5,16);
      ctx.fillRect(x+101,y,5,16);
    }
  }
  ctx.fillStyle = '#9b432d';
  ctx.fillRect(0,258,512,78);
  ctx.fillStyle = '#efe6d9';
  ctx.fillRect(0,341,512,5);
  for (const x of [80,102,124,146]) {
    ctx.beginPath();
    ctx.moveTo(x,311);
    ctx.lineTo(x+21,284);
    ctx.lineTo(x+33,284);
    ctx.lineTo(x+12,311);
    ctx.fill();
  }
  ctx.textAlign = 'right';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText(house ? 'CQB   /   SIM' : 'LIVE FIRE',430,305);
  for (let x=73;x<512;x+=126) {
    ctx.fillStyle = '#111417';
    for (const y of [428,612]) ctx.fillRect(x-34,y,68,12);
    ctx.fillStyle = '#909ca5';
    for (const y of [428,612]) ctx.fillRect(x-34,y+12,68,2);
  }
  // A wall scale for boosted drills. Register the orange 5 m stripe and
  // half-metre ticks to the same deck datum as the visor altimeter.
  ctx.fillStyle = '#222a32';
  ctx.fillRect(230,370,52,568);
  ctx.font = 'bold 21px monospace';
  for (let half=2;half<=13;half++) {
    const y = Math.round(1024*(1-half/21));
    ctx.fillStyle = half===10 ? '#ff9b56' : '#a2b4c0';
    ctx.fillRect(233,y-1,half%2 ? 8 : 17,3);
    if (half%2===0) ctx.fillText(half/2+'m',278,y+7);
  }
  pool(ctx,256,252,265,390,'#c5e2ff98');
  pool(ctx,256,941,220,145,'#ea76317a');
  for (const x of [0,512]) pool(ctx,x,512,130,900,'#030910dc');
}

// One instance buffer each for the structure, lamps and their diffuse halos.
function instances(hall,geometry,material,parts) {
  const mesh = new T.InstancedMesh(geometry,material,parts.length);
  const model = new T.Object3D();
  parts.forEach(([color,x,y,z,w,d,h,tilt=0,roll=0],i)=>{
    model.position.set(x,y,z);
    model.scale.set(w,d,h);
    model.rotation.set(tilt,roll,0);
    model.updateMatrix();
    mesh.setMatrixAt(i,model.matrix);
    mesh.setColorAt(i,new T.Color(color));
  });
  hall.add(mesh);
}

function structure(hall,house) {
  const steel = [], lamps = [], halos = [];
  const frame = 0x393f46, shadow = 0x171b22, edge = 0x747e89, red = 0xa44c33;
  const ice = 0xd8f2ff, amber = 0xff8e44;
  const half = Math.PI/2;
  steel.push([shadow,0,-13,10.6,24,50,.2]);
  for (let y=-35.5;y<12;y+=5) {
    // Alternating recessed ceiling rafts, rails and braced wall frames.
    steel.push([frame,0,y+2.3,10.26,24,.38,.44], [edge,0,y+2.3,10.03,22.6,.48,.06]);
    for (const x of [-8,-4,0,4,8]) {
      steel.push([frame,x,y,10.42,3.87,4.44,.15]);
      for (const s of [-1,1]) {
        steel.push([shadow,x+s*.24,y,10.26,.32,4.19,.17]);
        lamps.push([ice,x+s*.24,y,10.16,.16,3.45,.04]);
      }
      halos.push([0x5786a5,x,y,10.11,2.3,5,1,Math.PI]);
    }
    for (const s of [-1,1]) {
      const x = s*11.62;
      steel.push([frame,x,y+2.26,4.3,.74,.52,8.6],
        [shadow,s*11.22,y+2.26,4,.09,.36,7.5],
        [edge,s*11.16,y+2.26,4,.07,.16,7.48],
        [red,s*11.09,y+2.26,2.24,.11,.27,1.6],
        [frame,s*11.52,y+2.26,9.18,.47,.62,2.32,0,-s*.22],
        [edge,s*11.3,y+2.26,9.13,.09,.67,2.32,0,-s*.22],
        [shadow,s*11.68,y,9.2,.23,4.55,2.52,0,-s*.22],
        [frame,x,y,7.89,.76,4.6,.33],
        [frame,x,y,.3,.76,4.6,.6],
        [shadow,s*11.45,y,.69,.21,4.5,.18]);
      lamps.push([ice,s*11.22,y,7.84,.09,3.45,.16],
        [amber,s*11.32,y,.69,.07,2.54,.075],
        [amber,s*11.02,y+2.26,3.36,.06,.1,.34]);
      halos.push([0x53849e,s*11.15,y,7.84,1.9,5,1,0,-s*half],
        [0xb75426,s*11.22,y,.69,1.4,4.5,1,0,-s*half]);
    }
  }

  steel.push([shadow,0,-38.1,5.25,24,.2,10.5], [frame,0,12.1,5.25,24,.2,10.5]);
  if (house) {
    observation(steel,lamps,halos);
  } else {
    // Angled catch louvers behind the five target runs.
    for (const x of [-8,-4,0,4,8]) {
      steel.push([frame,x,-37.85,7.94,3.8,.3,2.8]);
      for (let i=0;i<17;i++) steel.push([i%2 ? frame : shadow,x,-37.83,.18+i*.38,3.76,.18,.44,.49]);
      lamps.push([ice,x,-37.63,9.11,2.24,.1,.07]);
      halos.push([0x7097af,x,-37.54,9.11,3.6,1.2,1,-half]);
    }
    for (let x=-10;x<=10;x+=4) {
      steel.push([frame,x,-37.75,5,.24,.51,10], [red,x,-37.47,4,.16,.08,7.8]);
      lamps.push([amber,x,-37.4,2,.06,.08,1.26]);
    }
  }

  // Crew entry bulkhead behind the firing position.
  for (let x=-10;x<=10;x+=4) {
    const h = Math.abs(x)===2 ? 5.5 : 10;
    steel.push([shadow,x,11.9,h/2,.32,.2,h], [edge,x,11.76,h/2,.24,.12,h]);
    lamps.push([ice,x,11.67,3.5,.08,.1,2.3]);
    halos.push([0x5b849b,x,11.61,3.5,1.2,3.5,1,half]);
  }
  steel.push([shadow,0,11.84,2.25,3.56,.31,4.5]);
  for (const s of [-1,1]) {
    steel.push([edge,s*.77,11.64,2.08,1.5,.24,4.16],
      [frame,s*.77,11.52,2.1,1.35,.05,3.78],
      [red,s*.77,11.48,2.6,1.5,.08,.33],
      [shadow,s*.73,11.43,3.25,.75,.1,.62],
      [frame,s*.77,11.41,.39,1.41,.15,.55],
      [edge,s*.17,11.4,1.65,.12,.09,.49]);
    lamps.push([amber,s*.73,11.36,3.43,.62,.06,.03]);
  }
  lamps.push([amber,0,11.58,4.32,2.13,.11,.1], [ice,0,11.73,9.4,6,.1,.1]);
  halos.push([0xb7723c,0,11.5,4.32,3,1,1,half], [0x668896,0,11.65,9.4,9,2,1,half]);
  instances(hall,new T.BoxGeometry(),new T.MeshPhongMaterial({shininess:20,emissive:0x141820}),steel);
  instances(hall,new T.BoxGeometry(),new T.MeshBasicMaterial({toneMapped:false}),lamps);
  const glow = paint(128,128,ctx=>pool(ctx,64,64,64,64,'white'));
  instances(hall,new T.PlaneGeometry(),new T.MeshBasicMaterial({
    transparent:true,map:glow,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,
  }),halos);
}

function surfaces(hall,house) {
  const floor = house ? paint(1152,2400,ctx=>houseDeck(ctx,pool)) : paint(512,640,deck);
  if (!house) {
    floor.repeat.set(6,10);
    floor.offset.x = .5;
  }
  // Shade the junctions with the bulkheads and tint the steel under
  // the amber kick lights, without adding twenty local lights.
  const plates = new T.PlaneGeometry(24,50,48,20);
  const {position} = plates.attributes;
  const tint = [];
  for (let i=0;i<position.count;i++) {
    const x = Math.abs(position.getX(i)), y = Math.abs(position.getY(i));
    const ao = Math.min(1,(12-x)*.55,(25-y)*.4);
    const spill = Math.max(0,(x-9)/2)*Math.sin(Math.PI*y/5)**2;
    tint.push(ao+1.5*spill,ao+.23*spill,ao);
  }
  plates.setAttribute('color',new T.Float32BufferAttribute(tint,3));
  const ground = new T.Mesh(plates,new T.MeshPhongMaterial({
    map:floor,vertexColors:true,specularMap:floor,specular:0x464b52,shininess:13,
  }));
  ground.position.y = -13;
  ground.receiveShadow = true;
  hall.add(ground);

  // The aft pressure door sits below an illuminated company marking.
  const aft = paint(1280,560,ctx=>{
    ctx.fillStyle = '#12181d';
    ctx.fillRect(0,0,1280,560);
    for (let x=0;x<1280;x+=80) for (let y=0;y<560;y+=140) {
      ctx.fillStyle = '#3b444c';
      ctx.fillRect(x+1,y+1,78,138);
      ctx.fillStyle = '#252d37';
      ctx.fillRect(x+6,y+5,68,2);
      ctx.fillRect(x+6,y+133,68,2);
    }
    ctx.fillStyle = '#9b432d';
    ctx.fillRect(0,206,1280,57);
    ctx.fillStyle = '#dfd9cc';
    ctx.fillRect(0,268,1280,4);
    ctx.textAlign = 'center';
    ctx.font = '900 120px sans-serif';
    ctx.fillText('M C R N',640,176);
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(house ? 'CQB   /   TRAINING HOUSE' : 'TRAINING RANGE',640,245);
    for (const x of [107,320,533,747,960,1173]) pool(ctx,x,373,85,175,'#a3def668');
    pool(ctx,640,308,170,94,'#ffab6b8f');
    pool(ctx,640,61,420,170,'#b2dcf67b');
  });
  const stern = new T.Mesh(new T.PlaneGeometry(24,10.5),new T.MeshBasicMaterial({map:aft}));
  stern.rotation.x = Math.PI/2;
  stern.position.set(0,11.99,5.25);
  hall.add(stern);

  const cladding = paint(512,1024,ctx=>wall(ctx,house));
  cladding.repeat.x = 10;
  const panels = new T.MeshBasicMaterial({map:cladding});
  const side = new T.PlaneGeometry(50,10.5);
  for (const s of [-1,1]) {
    const mesh = new T.Mesh(side,panels);
    mesh.position.set(s*12,-13,5.25);
    mesh.rotation.set(Math.PI/2,0,-s*Math.PI/2,'ZXY');
    hall.add(mesh);
  }

  if (house) return;

  // Use the same stencils overhead and underfoot. Polygon offset keeps
  // distant numbers legible at grazing angles without lifting the deck.
  const stencil = paint(1920,192,ctx=>{
    ctx.fillStyle = '#cf6932';
    ctx.fillRect(0,2,1920,5);
    ctx.textAlign = 'center';
    for (let lane=0;lane<5;lane++) {
      const x = lane*384+192;
      ctx.fillStyle = '#dee1dc';
      ctx.font = '900 150px sans-serif';
      ctx.fillText('0'+(lane+1),x,157);
      ctx.fillStyle = '#e77937';
      for (const s of [-1,1]) ctx.fillRect(x+s*142-15,85,30,9);
    }
  });
  const markings = new T.MeshPhongMaterial({
    map:stencil,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,
  });
  const sign = new T.PlaneGeometry(20,2);
  const numbers = new T.Mesh(sign,markings);
  numbers.position.set(0,-37.66,7.84);
  numbers.rotation.set(Math.PI/2,0,Math.PI,'ZXY');
  const start = new T.Mesh(sign,markings);
  start.position.y = -1.42;
  start.rotation.z = Math.PI;
  start.receiveShadow = true;
  hall.add(numbers,start);
  const caution = paint(256,64,ctx=>{
    ctx.fillStyle = '#171c21';
    ctx.fillRect(0,0,256,64);
    ctx.fillStyle = '#e17c3b';
    for (let x=-128;x<256;x+=128) {
      ctx.beginPath();
      ctx.moveTo(x,0);
      ctx.lineTo(x+64,0);
      ctx.lineTo(x+128,64);
      ctx.lineTo(x+64,64);
      ctx.fill();
    }
  });
  caution.repeat.x = 18;
  const boundary = new T.Mesh(new T.PlaneGeometry(20,.28),new T.MeshPhongMaterial({
    map:caution,polygonOffset:true,polygonOffsetFactor:-1,
  }));
  boundary.position.y = -3;
  boundary.receiveShadow = true;
  hall.add(boundary);
}

// A small linear panorama catches long ceiling strips in the curved
// visor and armour. Azimuth runs around Y in Three's equirectangular map.
function reflection() {
  const cells = new Uint16Array(256*128*4);
  for (let y=0;y<128;y++) for (let x=0;x<256;x++) {
    const i = (x+256*y)*4;
    const az = Math.abs(x-192);
    const strip = Math.abs(y-64)<38 && (az<4 || Math.abs(az-24)<3);
    const side = Math.abs(y-64)<45 && (x<5 || Math.abs(x-128)<5);
    const level = strip ? 6 : side ? 1.9 : x>128 ? .28 : .05;
    cells[i] = T.DataUtils.toHalfFloat(level*(side ? 1.6 : .89));
    cells[i+1] = T.DataUtils.toHalfFloat(level);
    cells[i+2] = T.DataUtils.toHalfFloat(level*(side ? .64 : 1.15));
    cells[i+3] = T.DataUtils.toHalfFloat(1);
  }
  const map = new T.DataTexture(cells,256,128,T.RGBAFormat,T.HalfFloatType);
  map.mapping = T.EquirectangularReflectionMapping;
  map.needsUpdate = true;
  return map;
}

export function buildHall(scene,house=false) {
  const hall = new T.Group();
  hall.name = house ? 'MCRN • Training house' : 'MCRN • Live fire';
  surfaces(hall,house);
  structure(hall,house);
  if (house) buildPanels(hall);
  const fill = new T.HemisphereLight(0xdceaff,0x82655b,house ? 1.35 : 1.1);
  fill.position.set(0,0,1);
  const rim = new T.DirectionalLight(0x8ec8ff,house ? 1.7 : 2.2);
  rim.position.set(-5,-8,3);
  const key = new T.DirectionalLight(0xffefdb,house ? 3 : 2.3);
  key.position.set(10,-4,23);
  key.target.position.set(0,house ? -13 : -11,0);
  key.castShadow = true;
  key.shadow.mapSize.set(1536,1536);
  // Keep the back of the maze in the shadow frustum as well as the entry.
  const depth = house ? 28 : 24;
  Object.assign(key.shadow.camera,{left:-16,right:16,bottom:-depth,top:depth,near:1,far:52});
  key.shadow.camera.up.set(0,1,0);
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.normalBias = .009;
  key.shadow.bias = -.00015;
  key.shadow.radius = 2;
  hall.add(key,key.target,fill,rim);
  const {fog,environment} = scene;
  const reflections = environment ?? reflection();
  scene.environment = reflections;
  const haze = new T.FogExp2(0x455669,.016);
  scene.fog = haze;
  scene.add(hall);

  return () => {
    hall.removeFromParent();
    const resources = new Set([key.shadow]);
    hall.traverse(mesh=>{
      if (!mesh.isMesh) return;
      resources.add(mesh.geometry);
      for (const material of [mesh.material].flat()) {
        resources.add(material);
        for (const value of Object.values(material)) if (value?.isTexture) resources.add(value);
      }
      if (mesh.isInstancedMesh) resources.add(mesh);
    });
    if (!environment) resources.add(reflections);
    for (const resource of resources) resource.dispose();
    if (scene.fog===haze) scene.fog = fog;
    if (scene.environment===reflections) scene.environment = environment;
  };
}

// +Y faces the operator. Each mirrored leaf is built from the seam outwards.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const rubber = 0x11171d, iron = 0x303940, steel = 0x64717a, edge = 0xa7b2b4;
const ivory = 0xd6d7c9, cobalt = 0x2c6093, copper = 0xc66131, amber = 0xf9ad43;

function randomStream() {
  let seed = 4567;
  return () => (seed=seed*16807%2147483647)/2147483647;
}

// Paint chips and brushed streaks. Keep the hardware usable without a DOM.
function paint(draw) {
  if (typeof document==='undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  draw(ctx);
  ctx.globalCompositeOperation = 'source-atop';
  const random = randomStream();
  for (let i=0;i<7000;i++) {
    ctx.fillStyle = random()<.5 ? '#12131530' : '#ffffff28';
    ctx.fillRect(random()*512,random()*256,1+random()**10*22,random()**3+1);
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = 4;
  return map;
}

function stencil(leaf,side,ship) {
  const map = paint(ctx=>{
    ctx.fillStyle = ship ? '#13202e' : '#f3f3de';
    ctx.font = 'bold 133px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(ship ? (side>0 ? 'STAND' : 'CLEAR') : (side>0 ? 'ENTRY' : '01'),256,169,456);
    ctx.fillRect(30,191,452,13);
  });
  if (!map) return;
  const w = ship ? .64 : 1.25;
  const label = new T.Mesh(new T.PlaneGeometry(w,w/2).rotateX(Math.PI/2).rotateZ(Math.PI),
    new T.MeshStandardMaterial({map,alphaTest:.23}));
  label.scale.x = side;
  label.position.set(ship ? .4 : 1.07,ship ? .113 : .193,ship ? 3.13 : 2.68);
  label.receiveShadow = true;
  leaf.add(label);
}

// Batch screw heads, plating, clamps and gaskets into one mesh per sliding part.
function hardware(finish,signal) {
  const plates = [], lamps = [];
  function part(color,geometry,x,y,z) {
    geometry.translate(x,y,z);
    if (color===null) return lamps.push(geometry);
    const tint = new T.Color(color);
    const {position,uv} = geometry.attributes;
    const colors = new T.BufferAttribute(new Float32Array(position.count*3),3);
    for (let i=0;i<position.count;i++) {
      colors.setXYZ(i,tint.r,tint.g,tint.b);
      uv.setXY(i,position.getX(i)/1.56,position.getZ(i)/.78);
    }
    geometry.setAttribute('color',colors);
    plates.push(geometry.index ? geometry.toNonIndexed() : geometry);
  }
  function bar(color,x,y,z,w,d,h,roll=0) {
    part(color,new T.BoxGeometry(w,d,h).rotateY(roll),x,y,z);
  }
  function plate(color,x,front,z,w,h,cut=.06) {
    const a = w/2, b = h/2;
    const points = [[-a,-b+cut],[-a+cut,-b],[a-cut,-b],[a,-b+cut],
      [a,b-cut],[a-cut,b],[-a+cut,b],[-a,b-cut]];
    const shape = new T.Shape(points.map(([u,v])=>new T.Vector2(u,v)));
    const geom = new T.ExtrudeGeometry(shape,{depth:.042,bevelSegments:1,bevelSize:.007,bevelThickness:.007});
    part(color,geom.rotateX(Math.PI/2),x,front-.007,z);
  }
  function bolt(x,y,z,r=.021) {
    part(rubber,new T.CylinderGeometry(r,r,.008,12),x,y+.002,z);
    part(edge,new T.CylinderGeometry(r*.68,r*.68,.014,6),x,y+.006,z);
  }
  function finishLeaf() {
    const leaf = new T.Group();
    const body = new T.Mesh(mergeGeometries(plates),finish);
    body.name = 'Gate plating';
    body.castShadow = body.receiveShadow = true;
    leaf.add(body);
    if (lamps.length) leaf.add(new T.Mesh(mergeGeometries(lamps),signal));
    return leaf;
  }
  return {bar,plate,bolt,part,finishLeaf};
}

function securityDoor({hx,hy,height},kit) {
  const {bar,bolt,plate} = kit;
  bar(rubber,hx/2,-.048,height/2,hx+.001,2*(hy-.055),height);
  bar(iron,hx/2,.142,height/2,hx-.045,.04,height-.08);
  for (const [z,h,color] of [[.8,1.23,steel],[2.64,1.16,cobalt],[4.41,height-3.34,steel]]) {
    plate(color,1.07,.19,z,hx-.35,h,.105);
    for (const x of [.34,1.8]) for (const sign of [-1,1]) bolt(x,.19,z+sign*(h/2-.1));
  }
  // Recessed armored viewport and overhanging rain lip.
  plate(steel,1.07,.19,1.74,1.75,.51);
  bar(rubber,1.07,.202,1.75,1.42,.039,.282);
  bar(0x233649,1.07,.224,1.75,1.31,.011,.192);
  bar(0x7498a7,1.07,.232,1.814,1.31,.009,.018);
  bar(edge,1.07,.218,1.894,1.46,.067,.026);
  for (let i=0;i<6;i++) bar(iron,.72+i*.14,.198,.54,.078,.017,.245,-.51);
  bar(amber,1.07,.194,1.26,1.75,.012,.074);
  bar(ivory,1.07,.194,3.055,1.75,.012,.03);
  // Paired lock readers with a steady amber outline at eye level.
  bar(steel,.085,.168,height/2,.095,.055,height-.09);
  plate(rubber,.18,.239,1.76,.3,.93,.042);
  for (const z of [1.45,1.52,1.59,1.66,1.73]) bar(edge,.18,.242,z,.11,.012,.017);
  bar(null,.18,.244,1.98,.061,.013,.26);
  for (const z of [.55,3.07,4.69]) bar(null,.087,.198,z,.025,.01,.42);
  return kit.finishLeaf();
}

function pressurePlug({hx,height},outer,kit) {
  const {bar,plate,bolt,part} = kit;
  const w = hx/2, x = outer ? w*1.5 : w/2;
  // Behind the first pair, the two wings run in a second shallower track.
  // Each wing and its adjoining half-plug fit inside a 90 cm jamb.
  const y = outer ? -.08 : .11;
  bar(rubber,x,y-.07,height/2,w,.07,height);
  // Continuous backing closes the sightline behind the staggered tracks.
  if (!outer) bar(rubber,x,-.15,height/2,w+.001,.066,height);
  bar(iron,x,y-.05,height/2,w-.02,.04,height-.05);
  for (const [z,h] of [[.53,.88],[1.94,1.82],[3.44,1.06],[4.81,1.55]]) {
    plate(outer ? steel : ivory,x,y,z,w-.075,h);
    for (const i of [-1,1]) for (const j of [-1,1]) bolt(x+i*.29,y,z+j*(h/2-.077),.017);
  }
  if (outer) {
    for (const z of [.5,1.45,2.43,3.4,4.5]) {
      plate(iron,x,y+.04,z,.43,.33,.05);
      bar(copper,x,y+.053,z,.29,.033,.135);
      for (const i of [-1,1]) bolt(x+i*.109,y+.07,z);
    }
    for (let z=.26;z<height-.16;z+=.18) bar(amber,1.497,y+.009,z,.103,.014,.064,-.5);
  } else {
    bar(copper,.4,.117,.79,.735,.019,.13);
    bar(steel,.051,.113,1.93,.058,.04,3.71);
    for (const z of [.62,3.48]) {
      plate(iron,.4,.149,z,.39,.24,.023);
      for (let i=0;i<3;i++) bar(edge,.4,.152,z-.052+i*.052,.31,.017,.013);
    }
    // Split pressure ring. Its gasket and dog clamps separate at the seam.
    const z = 1.94;
    for (const [color,r,t,y] of [[iron,.612,.083,.108],[copper,.55,.045,.143],[edge,.487,.013,.137]]) {
      const arc = new T.TorusGeometry(r,t,8,36,Math.PI-.04);
      part(color,arc.rotateZ(-Math.PI/2+.02).rotateX(Math.PI/2),0,y,z);
    }
    part(iron,new T.CylinderGeometry(.53,.53,.032,36,1,false,0,Math.PI),0,.113,z);
    bar(rubber,.016,.137,z,.032,.034,1.12);
    for (const a of [-1.12,-.55,0,.55,1.12]) {
      const x = .61*Math.cos(a), h = z-.61*Math.sin(a);
      bar(iron,x,.147,h,.224,.067,.133,a);
      bolt(x,.18,h,.035);
    }
    for (const offset of [.128,.27]) for (const sign of [-1,1]) {
      bar(null,offset,.142,z+sign*.085,.056,.023,.245,-sign*.72);
    }
    for (const h of [1.15,2.73]) bar(null,.153,.122,h,.18,.018,.032);
  }
  return kit.finishLeaf();
}

// A turbulent density mask for the escaping gas and a soft core for the flash.
function plume(glow) {
  const size = 96, random = randomStream(), data = new Uint8Array(4*size*size);
  for (let y=0;y<size;y++) for (let x=0;x<size;x++) {
    const u = 2*x/size-1, v = 2*y/size-1, r = u*u+v*v;
    const eddy = Math.sin(7*u+2*Math.sin(8*v))*Math.cos(10*v-Math.sin(14*u));
    const density = glow ? Math.exp(-7*r) : Math.max(0,1-r)**2*(.7+eddy*.22+random()*.08);
    const i = 4*(y*size+x);
    data[i] = data[i+1] = data[i+2] = 255;
    data[i+3] = 255*density;
  }
  const map = new T.DataTexture(data,size,size);
  map.magFilter = map.minFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

function discharge(parent,{hy},ship) {
  const flash = new T.Sprite(new T.SpriteMaterial({
    map:plume(true),color:0xffbf65,blending:T.AdditiveBlending,depthWrite:false,
  }));
  flash.position.set(0,hy+.1,1.94);
  parent.add(flash);
  const random = randomStream(), vapor = plume(false);
  const smoke = Array.from({length:10},(_,i)=>{
    const cloud = new T.Sprite(new T.SpriteMaterial({
      map:vapor,color:i%3 ? 0x9ca7af : 0x494743,depthWrite:false,
    }));
    parent.add(cloud);
    return {cloud,spin:random()*4,vx:(i%2 ? 1 : -1)*(.53+random()),
      z:.48+2.46*random(),vy:random()-.28};
  });

  const sparks = new T.InstancedMesh(new T.PlaneGeometry(),
    new T.MeshBasicMaterial({transparent:true,blending:T.AdditiveBlending,
      depthWrite:false,side:T.DoubleSide,toneMapped:false}),ship ? 112 : 72);
  sparks.frustumCulled = false;
  const spray = Array.from({length:sparks.count},(_,i)=>{
    sparks.setColorAt(i,new T.Color(i%3 ? 0xff9638 : 0xffe6a3));
    return {vx:(random()-.5)*16,vy:random()*2,vz:(random()-.5)*8,
      z:.85+(i%3)*1.07,life:.18+random()*.54};
  });
  parent.add(sparks);
  const streak = new T.Object3D();
  function update(t) {
    flash.visible = t<.18;
    flash.material.opacity = 1.5*Math.max(0,1-t/.18);
    flash.scale.setScalar(4.8+8*t);
    sparks.visible = t<.72;
    if (sparks.visible) {
      const gravity = ship ? 3.73 : 9.81;
      const distance = (1-Math.exp(-1.8*t))/1.8;
      spray.forEach(({vx,vy,vz,z,life},i)=>{
        const height = z+vz*distance-gravity*t*t/2;
        const fade = height>0 ? Math.max(0,1-t/life) : 0;
        streak.position.set(vx*distance,hy+.02+vy*distance,height);
        streak.rotation.set(Math.PI/2,0,Math.atan2(vz-gravity*t,vx));
        streak.scale.set(fade*(.046+.032*Math.hypot(vx,vz)),.015*fade,1);
        streak.updateMatrix();
        sparks.setMatrixAt(i,streak.matrix);
      });
      sparks.instanceMatrix.needsUpdate = true;
    }
    for (const {cloud,z,vx,vy,spin} of smoke) {
      cloud.position.set(vx*t,hy+.05+vy*t,z+.47*t);
      cloud.scale.setScalar(.6+2.3*t);
      cloud.material.rotation = spin+(spin-2)*t;
      cloud.material.opacity = .57*(1-t/1.4)**2;
    }
  }
  return update;
}

export function breach(parent,plan) {
  const gate = plan.gate;
  if (!gate) return {update(){}};
  const ship = plan.kind==='ship';
  const finish = new T.MeshStandardMaterial({vertexColors:true,metalness:.32,roughness:.48,
    map:paint(ctx=>{ctx.fillStyle='#fdfdfd';ctx.fillRect(0,0,512,256);})});
  const signal = new T.MeshBasicMaterial({color:0xffae42,toneMapped:false});
  const halo = new T.MeshBasicMaterial({map:plume(true),transparent:true,depthWrite:false,
    color:0xff922d,blending:T.AdditiveBlending,toneMapped:false});
  const frame = new T.Group(), fx = new T.Group();
  frame.name = ship ? 'Pressure plug' : 'Security gate';
  frame.position.set(gate.x,gate.y,0);
  fx.name = 'Breach discharge';
  frame.add(fx);
  parent.add(frame);

  const leaves = [];
  for (const outer of ship ? [false,true] : [false]) {
    const kit = hardware(finish,signal);
    const model = ship ? pressurePlug(gate,outer,kit) : securityDoor(gate,kit);
    if (!outer) {
      const spill = new T.Mesh(new T.PlaneGeometry(ship ? 1.15 : .65,1.2).rotateX(-Math.PI/2),halo);
      spill.position.set(.18,gate.hy-.003,ship ? 1.94 : 1.98);
      model.add(spill);
    }
    for (const side of [-1,1]) {
      const leaf = model.clone();
      leaf.scale.x = side;
      if (!outer) stencil(leaf,side,ship);
      frame.add(leaf);
      leaves.push({leaf,travel:side*gate.hx*(outer ? .5 : 1)});
    }
  }

  const dischargeAt = discharge(fx,gate,ship);
  const start = ship ? .02 : .04, stop = ship ? .32 : .42;
  let age = gate.open ? 1.4 : 0, clock = 0;
  function update(dt) {
    const step = Number.isFinite(dt) && dt>0 ? dt : 0;
    clock = (clock+step)%2;
    const active = gate.open || gate.opening;
    age = active ? Math.min(1.4,age+step) : 0;
    const offset = T.MathUtils.smoothstep(age,start,stop);
    for (const {leaf,travel} of leaves) {
      leaf.position.x = travel*offset;
      leaf.visible = age<stop;
    }
    signal.color.setHex(active ? 0xeaffff : 0xffac32);
    const pulse = .9+.35*Math.sin(Math.PI*clock);
    signal.color.multiplyScalar(pulse);
    halo.opacity = active ? 0 : pulse*.28;
    fx.visible = !!active && age<1.4;
    if (fx.visible) dischargeAt(age);
    return gate.opening && age>=stop;
  }
  update(0);
  return {update};
}

// The collar stays in the pod's reference frame. The last metre of approach
// brings the ship plating against its seals, then the clamps take up slack.
import * as T from 'three';

import { pressureDoor } from './pressureDoor.mjs';
import { breachDamage } from './breachDamage.mjs';

const contact = .82, firing = 2.30, unseal = 3.06, clear = 4.05, settled = firing+4.8;
const {smoothstep} = T.MathUtils;

function receivingHull({height},kit,paint) {
  const {bar,plate,bolt} = kit;
  const dark = 0x151a23, steel = 0x566776, blue = 0x365577;
  bar(dark,0,-.13,height/2,8,.14,height);
  // Continuous armor courses with staggered joints. There is no hatch here.
  for (let i=0;i<4;i++) {
    const z = .62+1.26*i, joint = i%2 ? -1.19 : .83;
    for (const x of [joint-2.5,joint+2.5]) {
      plate(i===1 ? blue : steel,x,-.017,z,4.98,1.23,.041);
      for (const sign of [-1,1]) for (const dx of [-2.39,2.39]) bolt(x+dx,-.016,z+sign*.51);
    }
    bar(0x839399,0,-.013,z-.589,6,.012,.009);
  }
  for (const z of [1.36,2.41]) bar(0xb8c1c3,0,-.012,z,6,.012,.025);
  for (let i=0;i<9;i++) {
    const x = .14*i-.82;
    bar(dark,x,-.01,.64,.081,.025,.32,-.41);
    bar(0x9da7ab,x+.038,.001,.64,.009,.012,.32,-.41);
  }
  const hull = kit.finishLeaf();
  const map = paint(ctx=>{
    ctx.fillStyle = '#e4e6dc';
    ctx.textAlign = 'center';
    ctx.font = '900 172px sans-serif';
    ctx.fillText('UNN',256,167,466);
    ctx.font = 'bold 32px monospace';
    ctx.fillText('FREIGHT   /   012',256,218,445);
  });
  if (map) {
    const decal = new T.Mesh(new T.PlaneGeometry(1.08,.54).rotateX(Math.PI/2).rotateZ(Math.PI),
      new T.MeshStandardMaterial({map,alphaTest:.25}));
    decal.position.set(-.81,-.013,2.06);
    hull.add(decal);
  }
  return hull;
}

// Flexible folds fill the last gap to the hull and compress on contact.
function sill({hx,hy}) {
  // Extend behind the jambs to seal oblique sightlines during approach.
  const folds = new T.PlaneGeometry(4*hx,1,1,16).translate(0,-.5,.011);
  const points = folds.attributes.position;
  for (let i=2;i<points.count;i+=4) {
    points.setZ(i,.039);
    points.setZ(i+1,.039);
  }
  folds.computeVertexNormals();
  const seal = new T.Mesh(folds,new T.MeshStandardMaterial({
    color:0x192025,roughness:.69,flatShading:true,side:T.DoubleSide,
  }));
  seal.position.y = hy;
  return seal;
}

// A continuous folded lip. The outer flange is scorched, a thin fracture
// surface glows and cools, and the curled inner skin points into the ship.
function tornHull({hx,hy},random) {
  const group = new T.Group();
  group.name = 'Torn hull';
  const jacket = [], cut = [];
  const lintel = 3.36;
  function quad(out,a,b,c,d) {
    out.push(...a,...b,...c,...c,...d,...a);
  }
  function edge(x,z,nx,nz) {
    const corner = smoothstep(Math.abs(x),hx-.63,hx)*smoothstep(z,lintel-.75,lintel);
    const bite = .035+.14*random()**2+.19*corner;
    const point = (offset,depth)=>[x+nx*offset,depth,z+nz*offset];
    return [
      point(-.07,hy+.022),
      point(bite,hy+.015+.058*random()),
      point(bite+.003+random()**2*.031,hy-.018-random()*.044),
      point(bite*.58,-hy-.07*random()),
      point(bite+.045*random(),-hy-.055-random()**3*.32),
      point(-.08,-hy-.022),
    ];
  }
  function section(a,b) {
    const hot = random()>.17;
    for (let i=0;i<5;i++) quad(i===1 && hot ? cut : jacket,a[i],b[i],b[i+1],a[i+1]);
  }
  let last;
  function run(x,z,nx,nz,count,length) {
    for (let i=0;i<=count;i++) {
      const jitter = i===0 || i===count ? 0 : (random()-.5)*.78;
      const d = length*(i+jitter)/count;
      const next = edge(x+nz*d,z-nx*d,nx,nz);
      if (last) section(last,next);
      last = next;
    }
  }
  run(hx,0,-1,0,48,lintel);
  run(hx,lintel,0,-1,32,2*hx);
  run(-hx,lintel,1,0,48,lintel);
  const steel = new T.MeshStandardMaterial({
    color:0x343137,metalness:.54,roughness:.72,side:T.DoubleSide,
  });
  const hot = new T.MeshStandardMaterial({
    color:0x9b8f83,emissive:0xff3509,metalness:.36,roughness:.56,side:T.DoubleSide,
  });
  for (const [vertices,material] of [[jacket,steel],[cut,hot]]) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geometry.computeVertexNormals();
    group.add(new T.Mesh(geometry,material));
  }
  return {group,hot};
}

// Perimeter indicators light from the sill toward the crown in pairs.
function fuse({hx,hy}) {
  const lights = new T.InstancedMesh(new T.BoxGeometry(),
    new T.MeshBasicMaterial({color:0xffb149,toneMapped:false}),44);
  const piece = new T.Object3D();
  let index = 0;
  for (let i=0;i<22;i++) for (const side of [-1,1]) {
    const top = i>=15;
    piece.position.set(side*(hx-.073-(top ? (i-15)*.217 : 0)),hy+.01,top ? 3.26 : .14+.215*i);
    piece.scale.set(top ? .18 : .026,.027,top ? .026 : .18);
    piece.updateMatrix();
    lights.setMatrixAt(index++,piece.matrix);
  }
  lights.computeBoundingSphere();
  return lights;
}

function spall(fx,{hx},random) {
  const chips = new T.InstancedMesh(new T.IcosahedronGeometry(1),
    new T.MeshStandardMaterial({metalness:.3,roughness:.46}),44);
  chips.frustumCulled = false;
  fx.add(chips);
  const shard = new T.Object3D();
  const spray = Array.from({length:chips.count},(_,i)=>{
    chips.setColorAt(i,new T.Color(i%3 ? 0x425363 : 0xacb3b9));
    return {x:(2*random()-1)*hx,z:.21+3.05*random(),vx:random()*7-3.5,
      vy:-2-random()*6,vz:random()*4-2,r:.046+random()**2*.24,spin:random()*23-11};
  });
  return (t,reduced)=>{
    // Drag bounds travel within the empty apron. Use ship gravity (0.38 g).
    const distance = (1-Math.exp(-2.5*t))/2.5;
    const fade = 1-smoothstep(t,.36,.83);
    chips.visible = !reduced && fade>0;
    if (!chips.visible) return;
    spray.forEach(({x,z,vx,vy,vz,r,spin},i)=>{
      const h = Math.max(0,z+vz*distance-1.863*t*t);
      const size = Math.min(fade*r,h);
      shard.position.set(x+vx*distance,vy*distance,h);
      shard.rotation.set(spin*t,spin*(1-2*t),vx*t);
      shard.scale.set(size,size*.18,size*.69);
      shard.updateMatrix();
      chips.setMatrixAt(i,shard.matrix);
    });
    chips.instanceMatrix.needsUpdate = true;
  };
}

export function hullBlast(parent,gate,{frame,fx,dischargeAt,kit,hardware,vapor,paint,random}) {
  const hull = receivingHull(gate,kit,paint), seal = sill(gate);
  const rim = tornHull(gate,random);
  const line = fuse(gate), eject = spall(fx,gate,random);
  frame.add(hull,seal,rim.group,line);
  const doors = pressureDoor(frame,gate,hardware,paint);
  const damage = breachDamage(frame,gate,random,vapor);
  const clamps = parent.getObjectByName('Boarding clamps');
  const rest = clamps?.position.y;
  const signal = parent.getObjectByName('Collar signal')?.material;
  let age = gate.open ? settled : 0;
  const hatch = {update,boarding:{}};
  function update(dt,reduced=false) {
    const step = Number.isFinite(dt) && dt>0 ? dt : 0;
    const previous = age;
    if (!gate.opening && !gate.open) age = 0;
    else if (gate.open && age<clear) age = settled;
    else age = Math.min(settled,age+step);

    const arrival = age-contact, blast = age-firing;
    const travel = smoothstep(age,unseal+.10,clear);
    Object.assign(hatch.boarding,{arrival,blast,clear:age-clear,travel});
    gate.ruptured = blast>=0;
    hatch.unseal = !!gate.opening && previous<unseal && age>=unseal;
    hatch.contact = !!gate.opening && previous<contact && arrival>=0;
    hatch.bang = !!gate.opening && previous<firing && blast>=0;
    hatch.phase = !gate.opening || age>=clear ? '' : arrival<0 ? 'Approaching hull'
      : arrival<.42 ? 'Collar locked' : blast<0 ? 'Arming charges'
      : blast<.34 ? 'Hull breach' : age<unseal ? 'Seal check' : 'Opening inner doors';
    hatch.flash = reduced || blast<0 ? 0 : (1-smoothstep(blast,0,.32))**2;
    hatch.shake = reduced || arrival<0 ? 0 : arrival<.4 ? .012*Math.cos(arrival*58)*(1-arrival/.4)**3
      : blast>=0 && blast<.55 ? .023*Math.cos(blast*68)*(1-blast/.55)**3 : 0;

    hull.visible = seal.visible = blast<0;
    hull.position.y = gate.opening ? Math.min(0,arrival)*1.82 : 0;
    seal.scale.y = gate.hy-hull.position.y+.06;
    if (clamps) clamps.position.y = rest-.12*smoothstep(arrival,0,.2);
    if (signal) {
      signal.emissive.setHex(age>=clear ? 0x25deb8 : blast>=0 ? 0xffefca : 0xff6208);
      signal.emissiveIntensity = 1.5+1.5*hatch.flash;
    }
    line.count = 2*Math.floor(22*smoothstep(age,1.02,1.73));
    line.visible = line.count>0 && blast<0;
    rim.group.visible = blast>=0;
    rim.hot.emissiveIntensity = reduced ? 0 : 3*(1-smoothstep(blast,0,1.4))**3;
    doors(hatch.boarding,hatch.flash);
    damage(blast,reduced);
    fx.visible = blast>=0 && blast<1.4;
    if (fx.visible) {
      dischargeAt(blast,reduced);
      eject(blast,reduced);
    }
    return !!gate.opening && age>=clear;
  }
  update(0);
  return hatch;
}

import { BufferAttribute, Color, DynamicDrawUsage, Group, InstancedMesh, MathUtils, Matrix4, Object3D } from 'three';
import { batch } from '../../battlecruiser-precursor/model.mjs';
import { deploymentAt } from './deployment.mjs';
import { releaseBelts } from './releaseBelts.mjs';
import { surface } from './helmetTools.mjs';
import { addPatina } from './patina.mjs';
import { createGoliath } from './rig.mjs';

const {smoothstep} = MathUtils;

// The reserves wear the Mosquito's unit number over the personal engraving.
// Follow the rolled brow in millimetres and reuse the helmet paint batches.
function unitPlate(helmet) {
  const strip = (finish,x0,x1,y0,y1,depth) => {
    const n = Math.ceil((x1-x0)/6);
    surface(helmet,1,finish,[y0,y1].map(v=>Array.from({length:n+1},(_,i)=>{
      const x = x0+(x1-x0)*i/n, z = v-.0012*x*x;
      return [x,-208+.5*z+.0025*x*x+.009*v*v-depth,241+z];
    })));
  };
  strip('shadow',-38,38,-10,10,4.3);
  for (const side of [-1,1]) {
    strip('oxide',side*29-6,side*29+6,-6,6,4.7);
    strip('steel',-11,-1,side*5-1,side*5+1,4.7);
  }
  for (const x of [-10,-2,8]) strip('steel',x-1,x+1,-6,6,4.7);
  strip('steel',4,7,4,6,4.7);
}

// Only the helmet moves. Sample the seated body from across the aisle,
// including the crouched and boosted sightlines, once when loading D1.
// Keep thin seam details even where a triangle falls between depth samples.
function visibleShell(parts) {
  const count = parts.reduce((sum,p)=>sum+p.geometry.attributes.position.count,0);
  const screen = new Float32Array(3*count), keep = new Uint8Array(count/3);
  const size = 384, depth = new Float32Array(size*size), faces = new Int32Array(size*size);
  for (const [yaw,pitch] of [
    [-1.35,.14],[-1.1,.48],[-.68,.88],[-.6,.01],[0,-.31],[0,.28],[0,1.23],
    [.6,.01],[.68,.88],[1.1,.48],[1.35,.14],
  ]) {
    const c=Math.cos(yaw), s=Math.sin(yaw), a=Math.cos(pitch), b=Math.sin(pitch);
    let offset=0;
    for (const {geometry} of parts) {
      const p = geometry.attributes.position.array;
      for (let j=0;j<p.length;j+=3) {
        const x=p[j], y=p[j+1]+.22, z=p[j+2]-.93, d=x*s-y*c;
        screen[offset++] = size/2+160*(x*c+y*s);
        screen[offset++] = size/2+160*(z*a-d*b);
        screen[offset++] = d*a+z*b;
      }
    }
    depth.fill(-Infinity);
    faces.fill(-1);
    for (let i=0;i<screen.length;i+=9) {
      const x=screen[i], y=screen[i+1], z=screen[i+2];
      const u=screen[i+3]-x, v=screen[i+4]-y, w=screen[i+5]-z;
      const p=screen[i+6]-x, q=screen[i+7]-y, r=screen[i+8]-z;
      const area=u*q-p*v;
      if (area<=0) continue;
      const x0=Math.ceil(x+Math.min(0,u,p)), x1=x+Math.max(0,u,p);
      const y0=Math.ceil(y+Math.min(0,v,q)), y1=y+Math.max(0,v,q);
      for (let row=y0;row<=y1;row++) {
        let l=(x0-x)*q-(row-y)*p, m=(row-y)*u-(x0-x)*v;
        for (let col=x0;col<=x1;col++,l+=q,m-=v) {
          if (l<0 || m<0 || l+m>area) continue;
          const pixel=col+row*size, h=z+(l*w+m*r)/area;
          if (h>depth[pixel]) {
            depth[pixel]=h;
            faces[pixel]=i/9;
          }
        }
      }
    }
    for (let i=0;i<faces.length;i++) if (faces[i]>=0) keep[faces[i]]=1;
    for (let i=0;i<screen.length;i+=9) {
      if (keep[i/9]) continue;
      const x=screen[i], y=screen[i+1];
      if ((screen[i+3]-x)*(screen[i+7]-y)<=(screen[i+6]-x)*(screen[i+4]-y)) continue;
      for (let k=i;k<i+9;k+=3) {
        const pixel = Math.round(screen[k])+size*Math.round(screen[k+1]);
        if (depth[pixel]<=screen[k+2]+.002) {
          keep[i/9]=1;
          break;
        }
      }
    }
  }
  return keep;
}

// The rig's batches are triangle lists. Weld retained corners in place,
// respecting hard normals and the wear and face colours at the seams.
function indexShell(geometry,keep,offset) {
  const {position,normal,color} = geometry.attributes;
  const p=position.array, n=normal.array, c=color?.array;
  const slots = new Int32Array(2**Math.ceil(Math.log2(position.count+1))).fill(-1);
  const mask=slots.length-1, indices=[];
  let count=0;
  for (let i=0;i<p.length;i+=9) {
    if (keep && !keep[offset+i/9]) continue;
    for (let j=i;j<i+9;j+=3) {
      let h=(Math.imul(p[j]*1e5,73856093)^Math.imul(p[j+1]*1e5,19349663)^Math.imul(p[j+2]*1e5,83492791))&mask;
      while (slots[h]>=0) {
        const k=3*slots[h];
        if (p[j]===p[k] && p[j+1]===p[k+1] && p[j+2]===p[k+2] &&
            n[j]===n[k] && n[j+1]===n[k+1] && n[j+2]===n[k+2] &&
            (!c || c[j]===c[k] && c[j+1]===c[k+1] && c[j+2]===c[k+2])) break;
        h=(h+1)&mask;
      }
      if (slots[h]<0) {
        p.copyWithin(3*count,j,j+3);
        n.copyWithin(3*count,j,j+3);
        c?.copyWithin(3*count,j,j+3);
        slots[h]=count++;
      }
      indices.push(slots[h]);
    }
  }
  for (const [key,attr] of Object.entries(geometry.attributes)) {
    geometry.setAttribute(key,new BufferAttribute(attr.array.slice(0,3*count),3));
  }
  geometry.setIndex(indices);
  return count;
}

// Fold a single field suit into the seat. Preserve the Mk II joint lengths
// and the neck pivot before baking the two independently moving assemblies.
function seatedSuit() {
  const {root,dispose} = createGoliath();
  const chest = root.getObjectByName('Torso'), helmet = root.getObjectByName('Helmet');
  chest.position.z = .86;
  chest.rotation.x = .04;
  for (const side of [-1,1]) {
    const joint = name=>root.getObjectByName((side<0 ? 'Right ' : 'Left ')+name);
    const thigh = joint('hip'), shin = joint('knee'), boot = joint('ankle');
    thigh.position.z = chest.position.z;
    thigh.rotation.set(-1.4803,0,.134*side,'ZXY');
    shin.rotation.x = 1.2633;
    // Cancel the two bends, then toe out on the 130 mm foot rail.
    boot.quaternion.multiplyQuaternions(thigh.quaternion,shin.quaternion).invert();
    boot.rotateZ(.08*side);

    // Leave the right elbow farther back so the cannon rides outside the
    // knee. Roll both palms down, with the knuckles over the thigh plates.
    joint('shoulder').rotation.set(side<0 ? -.07 : -.16,-.032*side,0);
    joint('elbow').rotation.set(side<0 ? -.858 : -.73,.18*side,side<0 ? .735 : -.88);
    joint('wrist').rotation.set(.08,.06*side,-.15*side);
  }

  unitPlate(helmet);
  // Leave the jets off, freeze the gloves at rest and let the magazines
  // share the same finishes as the rest of the suit.
  const finishes = new Map();
  for (const piece of root.getObjectsByProperty('isMesh',true)) {
    if (!piece.visible) {
      piece.removeFromParent();
      continue;
    }
    piece.geometry.morphAttributes = {};
    const {name,color} = piece.material;
    const key = name+color.getHex();
    if (!finishes.has(key)) finishes.set(key,piece.material.clone());
    piece.material = finishes.get(key);
    if (name==='Goliath light') piece.material.emissiveIntensity = 2.5;
  }
  helmet.updateWorldMatrix(true,false);
  const neck = helmet.matrixWorld.clone();
  helmet.removeFromParent();
  batch(helmet);
  batch(root);
  dispose();
  return {root,helmet,neck};
}

export function podMarines(parent,stations,texture=()=>null) {
  // The two active suits already belong to the fireteam while seated.
  // Only the remaining four passengers need the static shell batches.
  const moving = [], parked = [];
  for (const seat of stations) {
    const launch = deploymentAt(seat.s,seat.y);
    if (launch) moving.push(launch);
    else parked.push(seat);
  }
  const retract = releaseBelts(parent,texture,moving);
  if (!parked.length) return (boarding,reduced,time=0)=>retract(time);
  const {root,helmet,neck} = seatedSuit();
  const group = new Group();
  group.name = 'Goliath Mk II reserves';
  parent.add(group);

  const riders = parked.map(({s,y},i)=>{
    const seat = new Matrix4().makeRotationZ(-s*Math.PI/2).setPosition(2.035*s,y,0);
    const phase = 2.4*i + .7*s;
    const tint = new Color(1+.11*Math.sin(phase),1,1+.14*Math.cos(phase));
    const complexion = new Color(1.25,1.18,1.14).lerp(new Color(.52,.39,.34),.5+.48*Math.cos(phase));
    return {s,seat,tint,complexion,phase,neck:seat.clone().multiply(neck)};
  });
  const keep = visibleShell(root.children);
  let face=0;
  function instance({geometry,material,name},moving) {
    const plate = material.name==='Goliath plate' || material.name==='Goliath shadow';
    if (plate) material.vertexColors = addPatina(geometry,material.name);
    const faces = geometry.attributes.position.count/3;
    const vertices = indexShell(geometry,moving ? null : keep,face);
    face+=faces;
    if (!vertices) return;
    const mesh = new InstancedMesh(geometry,material,riders.length);
    mesh.name = name;
    mesh.receiveShadow = true;
    if (moving) mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    riders.forEach(({seat,tint,complexion},i)=>{
      if (!moving) mesh.setMatrixAt(i,seat);
      if (plate) mesh.setColorAt(i,tint);
      if (material.name==='Goliath wearer') mesh.setColorAt(i,complexion);
    });
    group.add(mesh);
    return mesh;
  }
  for (const piece of root.children) instance(piece,false);
  const heads = helmet.children.map(piece=>instance(piece,true));
  const pose = new Object3D(), matrix = new Matrix4();

  // Contact throws the helmet towards the collar. Tuck the chin before
  // ignition, rock back on the pressure wave, then watch the hatch part.
  function update({arrival=-1,blast=-3,travel=0}={},reduced=false,time=0) {
    retract(time);
    const impact = smoothstep(arrival,0,.1)-smoothstep(arrival,.1,.48);
    const recoil = smoothstep(blast,0,.08)-smoothstep(blast,.08,.36);
    riders.forEach(({s,phase,neck},i)=>{
      const t = reduced ? 0 : time;
      const beat = phase+t*(.82+.19*Math.sin(phase));
      const glance = smoothstep(Math.cos(beat),-.4,.64);
      const nod = smoothstep(Math.sin(beat+.84),.81,1);
      const warning = blast+.125*Math.sin(phase);
      const brace = smoothstep(warning,-.69,-.08)-smoothstep(warning,.16,.81);
      const look = .08+.23*glance+.19*travel+.055*Math.sin(phase);
      const yaw = s*(look*(1-.6*brace)+(reduced ? 0 : .104*impact-.09*recoil));
      const pitch = -.043+.037*nod+.128*brace+(reduced ? 0 : .042*impact-.109*recoil);
      // Keep the chin above the collar even on a full sideways glance.
      pose.rotation.set(Math.min(pitch,.16-.22*Math.abs(yaw)),0,yaw,'ZXY');
      pose.updateMatrix();
      matrix.multiplyMatrices(neck,pose.matrix);
      for (const head of heads) head.setMatrixAt(i,matrix);
    });
    for (const head of heads) head.instanceMatrix.needsUpdate = true;
  }
  update();
  return update;
}

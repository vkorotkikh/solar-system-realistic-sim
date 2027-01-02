// Lasting damage on the ship side of the Mosquito. Motion is clocked from
// the rupture so a slow frame, a reset or a late visit gives the same wreckage.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const {smoothstep} = T.MathUtils;

// Blast staining darkens the plate underneath without adding another light.
function scorch(random) {
  const size = 128, pixels = new Uint8Array(size*size*4);
  for (let i=0;i<size*size;i++) {
    const x = 2*(i%size)/size-1, y = 2*Math.floor(i/size)/size-1;
    const a = Math.atan2(y,x), r = Math.hypot(x,y);
    const length = .7+.12*Math.sin(9*a)+.074*Math.sin(37*a)+.13*Math.cos(68*a);
    const soot = Math.min(1,Math.max(0,1-r/length)*1.6);
    pixels[4*i+3] = 235*soot*(.8+.2*random());
  }
  const map = new T.DataTexture(pixels,size,size);
  map.magFilter = map.minFilter = T.LinearFilter;
  map.needsUpdate = true;
  const smear = new T.Mesh(new T.PlaneGeometry(6.15,5.7),new T.MeshBasicMaterial({
    color:0x150e0e,transparent:true,map,depthWrite:false,
  }));
  smear.position.set(0,-.15,.044);
  return smear;
}

function shreds(hx,random) {
  // Bent tails of the liner, alternating exposed alloy and charred backing.
  const corners = [], colors = [];
  const color = new T.Color();
  for (const s of [-1,1]) for (let i=0;i<15;i++) {
    const h = .05+.208*i, w = .11+.1*random(), length = .12+.47*random();
    const x = s*(hx-.06);
    const bend = random()*.28-.14;
    const a = [x,-.19,h], b = [x,-.19,h+w];
    const c = [x+s*.14,-.34,h+bend], d = [x+s*.14,-.34,h+bend+w];
    const tip = [x+s*(.17+length*.72),-.34-length,h+bend+.12*random()];
    corners.push(...a,...b,...c,...c,...b,...d,...c,...d,...tip);
    color.setHex([0x55616b,0x211e20,0x3c3335,0x12161b][i%4]);
    for (let j=0;j<9;j++) colors.push(color.r,color.g,color.b);
  }
  const shape = new T.BufferGeometry();
  shape.setAttribute('position',new T.Float32BufferAttribute(corners,3));
  shape.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  shape.computeVertexNormals();
  return new T.Mesh(shape,new T.MeshStandardMaterial({
    vertexColors:true,side:T.DoubleSide,roughness:.7,metalness:.4,
  }));
}

function harness() {
  const anchor = new T.Group();
  anchor.name = 'Sheared conduits';
  anchor.position.set(1.73,-.56,3.40);
  const pieces = [];
  for (const [i,length] of [.68,.88,.47,1.3].entries()) {
    const start = new T.Vector3(i*.054,0,0);
    const tip = new T.Vector3(.15-i*.094,-.17-i*.036,-length);
    const arc = new T.CatmullRomCurve3([start,new T.Vector3(.10-i*.02,-.15,-length*.4),
      new T.Vector3(.09-i*.092,-.16,-length*.82),tip]);
    pieces.push(new T.TubeGeometry(arc,12,.012+(i%2)*.011,7,false));
  }
  anchor.add(new T.Mesh(mergeGeometries(pieces),
    new T.MeshStandardMaterial({color:0x19191a,roughness:.73})));
  return anchor;
}

function fragments(random) {
  // These pieces travel out of the opening. Each falls in local ship gravity,
  // bounces once, then comes to rest. They remain below boot height.
  const count = 54, field = new T.InstancedMesh(new T.IcosahedronGeometry(1,0),
    new T.MeshStandardMaterial({roughness:.61,metalness:.32}),count);
  field.name = 'Shed hull plating';
  field.frustumCulled = false;
  const bits = Array.from({length:count},(_,i)=>{
    const s = i%2 ? 1 : -1, z = .06+random()*3.12, vz = random()*.86-.58;
    const g = .38*9.80665, impact = (vz+Math.sqrt(vz*vz+2*g*z))/g;
    const rebound = (g*impact-vz)*.21;
    const radius = .034+.19*random()**2;
    field.setColorAt(i,new T.Color([0x3b3c40,0x1a222c,0x7b8182,0x393431,0x995a38][i%5]));
    return {s,z,vz,g,impact,rebound,radius,x:s*(.32+random()),
      dx:s*random()*1.23,dy:.46+random()*2.66,spin:random()*11-5.5};
  });
  const chip = new T.Object3D();
  let still = false;
  function update(t) {
    if (t>=2.3 && still) return;
    still = t>=2.3;
    bits.forEach(({s,z,vz,g,impact,rebound,radius,x,dx,dy,spin},i)=>{
      const bounce = Math.max(0,t-impact);
      const h = t<impact ? z+vz*t-.5*g*t*t : Math.max(0,bounce*(rebound-.5*g*bounce));
      const roll = smoothstep(h,0,radius);
      const f = 1-Math.exp(-2.9*Math.min(impact,t)-1.2*bounce);
      chip.position.set(x+dx*f,-.28-dy*f,.025+radius*.12+h);
      chip.rotation.set(t*spin*roll,s*.8*roll,spin*f);
      chip.scale.set(radius,radius*.62,radius*.12);
      chip.updateMatrix();
      field.setMatrixAt(i,chip.matrix);
    });
    field.instanceMatrix.needsUpdate = true;
  }
  return {field,update};
}

export function breachDamage(frame,{hx},random,vapor) {
  const root = new T.Group();
  root.name = 'Breach damage';
  const wires = harness(), shards = fragments(random);
  root.add(shreds(hx,random),scorch(random),wires,shards.field);
  const mist = [-1,1,-1,1].map((s,i)=>{
    const sprite = new T.Sprite(new T.SpriteMaterial({
      map:vapor,color:i<2 ? 0xabc4ce : 0x686563,depthWrite:false,
    }));
    root.add(sprite);
    return {s,sprite};
  });
  frame.add(root);
  return (t,reduced)=>{
    root.visible = t>=0;
    if (!root.visible) return;
    shards.update(reduced ? 3 : t);
    const kick = reduced || t>4 ? 0 : Math.sin(5.3*t)*Math.exp(-1.42*t);
    wires.rotation.x = -.96*kick;
    wires.rotation.y = .32*kick;
    mist.forEach(({s,sprite},i)=>{
      sprite.visible = !reduced && t<4.8;
      if (!sprite.visible) return;
      // Residual vapor vents from the ripped edge into the passage.
      const age = t*(i<2 ? 1 : .75);
      sprite.position.set(s*(1.26-.42*Math.sin(age)), -.56-age*(.72+.26*i),
        (i<2 ? 2.78 : .32)+.19*age);
      sprite.scale.setScalar(.6+2.7*age);
      sprite.material.opacity = .54*(1-smoothstep(t,.7,4.8));
      sprite.material.rotation = s*(i+.27*age);
    });
  };
}

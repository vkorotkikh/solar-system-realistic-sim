// Metres, +Z up. Keep the authored joints and the baked rack in the same
// coordinate system, and the materials safe to build in the offline GLB job.
import {
  BoxGeometry, BufferGeometry, CylinderGeometry, Float32BufferAttribute,
  Mesh, MeshStandardMaterial, SphereGeometry, Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const palette = {
  // sRGB base, roughness, metalness, optional indicator emission.
  // The service racks have no reflection map. Keep enough diffuse
  // response in the coated metal to read the plates under cabin lights.
  plate: [0x414244, .38, .55],
  edge: [0x636465, .34, .64],
  shadow: [0x28282a, .415, .49],
  rubber: [0x111215, .72, .04],
  weave: [0x222428, .81, .09],
  steel: [0xa5a7a8, .285, .77],
  copper: [0x814432, .395, .65],
  oxide: [0x792821, .445, .34],
  orange: [0xac4928, .46, .38],
  visor: [0x302f30, .115, .10],
  gold: [0xab7740, .32, .7],
  light: [0xb8c5c8, .3, .24, 0x758b91],
  red: [0xa72f23, .32, .22, 0x9c2013],
};
const finishes = new Map();
export function material(finish) {
  if (finish?.isMaterial) return finish;
  if (!finishes.has(finish)) {
    const [color, roughness, metalness, emissive = 0] = palette[finish];
    finishes.set(finish, new MeshStandardMaterial({
      name:'Goliath ' + finish, color, roughness, metalness, emissive,
    }));
  }
  return finishes.get(finish);
}

function make(g, finish, geometry, x=0, y=0, z=0) {
  const mesh = new Mesh(geometry, material(finish));
  mesh.position.set(x,y,z);
  g.add(mesh);
  return mesh;
}

export function box(g, finish, x,y,z, w,d,h, bevel=0) {
  const geometry = bevel > 0
    ? new RoundedBoxGeometry(w,d,h,1,bevel) : new BoxGeometry(w,d,h);
  return make(g, finish, geometry, x,y,z);
}

export function ball(g, finish, x,y,z, rx,ry,rz, segments=16) {
  return make(g, finish,
    new SphereGeometry(1,segments,Math.max(4,Math.ceil(segments/2))).scale(rx,ry,rz), x,y,z);
}

const up = new Vector3(0,1,0);
export function rod(g, finish, a, b, radius, segments=12) {
  const delta = new Vector3().fromArray(b).sub(new Vector3().fromArray(a));
  const mid = new Vector3().fromArray(a).addScaledVector(delta,.5);
  const mesh = make(g, finish, new CylinderGeometry(radius,radius,delta.length(),segments),
    mid.x,mid.y,mid.z);
  mesh.quaternion.setFromUnitVectors(up,delta.normalize());
  return mesh;
}

// Layered armor plates follow a varying superellipse along the limb. Separate
// cap vertices retain the hard lip without breaking normals on the curved wall.
export function loft(g, finish, rings, segments=28) {
  const coords = [], indices = [];
  for (const [z,rx,ry,cx=0,cy=0,exponent=.8] of rings) {
    const curve = v => Math.sign(v) * Math.abs(v) ** exponent;
    for (let i=0; i<segments; i++) {
      const angle = i * (2*Math.PI/segments);
      coords.push(cx+rx*curve(Math.cos(angle)),cy+ry*curve(Math.sin(angle)),z);
    }
  }
  const top = (rings.length-1)*segments;
  for (let i=0; i<top; i++) {
    const j = (i+1)%segments ? i+1 : i+1-segments;
    indices.push(i,j,j+segments, i,j+segments,i+segments);
  }
  for (const start of [0,top]) {
    const cap = coords.length/3;
    coords.push(...coords.slice(start*3,(start+segments)*3));
    for (let i=1; i<segments-1; i++) {
      if (start) indices.push(cap,cap+i,cap+i+1);
      else indices.push(cap,cap+i+1,cap+i);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position',new Float32BufferAttribute(coords,3));
  geometry.computeVertexNormals();
  // GLB batching expects untextured primitives to have compatible attributes.
  return make(g,finish,geometry);
}

// The field kit shares the suit's scratch, normal and roughness maps. Bake
// the rifle's paint and wear into its private batches before finishArmor
// unwraps them, so the visor, cradle and moving slide need no extra passes.
import { BufferAttribute, Color, Vector3 } from 'three';
import { addPatina } from './patina.mjs';

// sRGB, roughness, metalness, then the span and normal strength used by
// finishArmor. The broad scores on the comb and sight must survive the
// glancing angle from the helmet. Keep the elastomer fine and matte.
const finishes = {
  'Goliath plate':  [0x40464c,.46,.36,[.48,1.48]],
  'Goliath edge':   [0x656765,.34,.68,[.32,1.28]],
  'Goliath shadow': [0x24272b,.54,.21,[.39,1.15]],
  'Goliath rubber': [0x131417,.79,.02,[.14,.52]],
  'Goliath orange': [0xad3023,.47,.19,[.35,1.57]],
  'Goliath steel':  [0xa7a49e,.43,.53,[.38,1.47]],
};

// The steel batch also carries the powder coat and printed proofs.
// Vertex tints modulate the material in linear colour space.
function tint(hex,finish='Goliath steel') {
  const base = new Color(finishes[finish][0]), ink = new Color(hex);
  return ink.setRGB(ink.r/base.r,ink.g/base.g,ink.b/base.b);
}

const ivory = tint(0xd7d6cb), comb = tint(0x737e85);
const inset = tint(0x526575,'Goliath edge'), hood = tint(0xc74b21,'Goliath orange');
const black = tint(0x27272a), chalk = tint(0xc3c8c6), coral = tint(0xd45b48);

function weather({material,geometry}) {
  const [base,roughness,metalness,coating] = finishes[material.name];
  material.color.setHex(base);
  material.roughness = roughness;
  material.metalness = metalness;
  material.userData.armorFinish = coating;
  if (material.name==='Goliath rubber') return;
  material.vertexColors = true;
  addPatina(geometry,material.name);
  const {position,normal,color} = geometry.attributes;
  const paint = new Color();
  for (let i=0;i<position.count;i++) {
    const x = Math.abs(position.getX(i))*1000, y = position.getY(i)*1000, z = position.getZ(i)*1000;
    paint.fromBufferAttribute(color,i);
    // Dust settles on the lower returns, while the cheeks and the hood
    // wear through at their chamfers. Keep the small bright screws bare.
    const slope = Math.abs(normal.getX(i));
    const bevel = 4*slope*(1-slope);
    const fleck = .5+.5*Math.sin(.49*y+.37*z+.26*x);
    if (material.name==='Goliath steel') {
      if (y>-24 && z>88 && z<164) paint.multiply(comb);
      if ((z<82 && y>68 && x<34.5) || (y<-250 && z<104)) paint.multiply(ivory);
      paint.multiplyScalar(1-bevel*(.17+.36*fleck));
    }
    if (material.name==='Goliath edge' && y>-4 && y<111 && z>112 && z<144) paint.multiply(inset);
    if (material.name==='Goliath orange') {
      if (z>174) paint.multiply(hood);
      const rub = bevel*fleck*fleck;
      paint.r *= 1-.57*rub;
      paint.g += 2.8*rub;
      paint.b += 5.4*rub;
    }
    if (y<-425) {
      // Blue oxide towards the collar, carbon staining at the muzzle.
      const soot = Math.max(0,(-y-454)/24);
      paint.r *= .78-.37*soot;
      paint.g *= .91-.5*soot;
      paint.b *= 1.12-.66*soot;
    }
    paint.multiplyScalar(.94+.06*normal.getZ(i)+.07*fleck);
    paint.toArray(color.array,3*i);
  }
}

// A few flakes have come away on the exposed edges of the paint. Drop
// shared diagonals so a scratch never follows the panel triangulation.
function chips({geometry,material},vertex) {
  const {position,normal} = geometry.attributes;
  const edges = new Map();
  const sight = material.name==='Goliath orange';
  for (let i=0;i<position.count;i+=3) {
    const n = new Vector3().fromBufferAttribute(normal,i);
    // Rack contact wears the outer cheeks and the flat sight brow.
    // Keep the curved comb and hidden faces of inserts free of seams.
    const cheek = Math.abs(n.x)>.999 && n.x*position.getX(i)>.031;
    const brow = sight && n.z>.999 && position.getZ(i)>.249;
    if (!cheek && !brow) continue;
    const points = [0,1,2].map(j => new Vector3().fromBufferAttribute(position,i+j));
    for (let j=0;j<3;j++) {
      const a = points[j], b = points[(j+1)%3];
      if (a.distanceToSquared(b)<.008**2) continue;
      const key = [a.toArray(),b.toArray()].sort().join();
      if (!edges.delete(key)) edges.set(key,{a,b,n});
    }
  }

  const exposed = sight ? tint(0x686664) : tint(0x55565b);
  let seed = 734;
  const random = () => (seed=seed*16807%2147483647)/2147483647;
  for (const {a,b,n} of edges.values()) {
    const along = b.clone().sub(a), span = along.length()*1000;
    along.normalize();
    const across = new Vector3().crossVectors(n,along);
    const point = (u,v) => a.clone().addScaledVector(along,u/1000)
      .addScaledVector(across,v/1000).addScaledVector(n,.00008);
    for (let u=3+random()*24;u<span-8;u+=15+random()*34) {
      const run = 1.5+6*random(), depth = .3+1.5*random();
      const first = point(u,.05), last = point(u+run,.06);
      const apex = point(u+run*(.18+.33*random()),depth);
      const nick = point(u+run*.69,.37*depth);
      const tail = point(u+run*.87,(.38+.64*random())*depth);
      for (const p of [first,last,nick,nick,last,tail,first,nick,apex]) vertex(p,n,exposed);
    }
  }
}

// Squared stencil paths, viewed from outside each cheek.
const glyphs = {
  0:'05 45 40 00 05', 2:'05 45 43 02 00 40', 3:'05 45 40 00,13 43',
  4:'05 02 42,45 40', 5:'45 05 03 43 40 00', 6:'45 05 00 40 43 03',
  M:'00 05 22 45 40', C:'45 05 00 40', H:'05 00,03 43,45 40',
  R:'00 05 45 43 03,23 40', N:'00 05 40 45', '-':'13 33',
};

function markings(vertex) {
  // A fraction of a millimetre of relief keeps the ink above the metal.
  // CCW winding on the local drawing also works on the opposite cheek.
  function print(x,y,z,ink,top=false) {
    const side = Math.sign(x), normal = top ? new Vector3(0,0,1) : new Vector3(side,0,0);
    const point = (u,v) => (top ? new Vector3(x-v,y+u,z+.14)
      : new Vector3(x+side*.14,y+side*u,z+v)).multiplyScalar(.001);
    function polygon(...path) {
      const points = path.map(([u,v]) => point(u,v));
      for (let i=2;i<points.length;i++) {
        for (const p of [points[0],points[i-1],points[i]]) vertex(p,normal,ink);
      }
    }
    function stroke(a,b,c,d,width) {
      const k = width/(2*Math.hypot(c-a,d-b)), u = (c-a)*k, v = (d-b)*k;
      polygon([a-u+v,b-v-u],[c+u+v,d+v-u],[c+u-v,d+v+u],[a-u-v,b-v+u]);
    }
    function text(word,h) {
      const scale = h/5;
      for (let i=0;i<word.length;i++) {
        const u = (i-(word.length-1)/2)*6-2;
        for (const path of glyphs[word[i]].split(',')) {
          let previous;
          for (const [a,b] of path.split(' ')) {
            const p = [(u+Number(a))*scale,(Number(b)-2.5)*scale];
            if (previous) stroke(...previous,...p,scale*.87);
            previous = p;
          }
        }
      }
    }
    return {polygon,stroke,text};
  }

  // Follow the comb lengthwise so the unit stamp reads from the visor.
  print(2,55,158.55,chalk,true).text('MCRN',5.6);
  const band = print(-4,55,158.55,coral,true);
  band.stroke(-12,0,6,0,1.8);
  for (const u of [9,12]) band.stroke(u,-.2,u+.8,.2,1.7);

  for (const s of [-1,1]) {
    const hood = print(35.1*s,-207,222,black);
    hood.text('H6',7);
    for (const v of [-7,7]) hood.stroke(-10,v,10,v,1.25);

    const plate = print(35*s,-391,110,chalk);
    plate.text('H6-2',5);
    for (const z of [-6,6]) plate.stroke(-11,z,11,z,.75);
    plate.polygon([-18,-1],[-14,-5],[-14,5]);

    const guard = print(32.5*s,-344,88,black);
    for (let i=-1;i<=1;i++) {
      const at = 7*i;
      for (const d of [-1,1]) guard.stroke(at,0,at+s*3,d*4.7,2.9);
    }
    print(32.5*s,-319,90,black).text('50',5);
    print(32.5*s,-289,90,black).text('MMC',5);

    // High-voltage warning over the fore-end. Clip the three corners.
    print(30.5*s,-319,113,coral).polygon([-10,-7],[-9,-8],[9,-8],[10,-7],[1,9],[-1,9]);
    const flash = print(30.7*s,-319,113,black);
    flash.polygon([-2,-1],[-.4,-.5],[.5,5],[-1.5,5]);
    flash.polygon([-2,-1],[2,.3],[2,1.6],[-1.3,.7]);
    flash.polygon([-.4,-5.5],[2,.5],[.1,1]);
    // The selector has one detent mark and a short bank of three.
    const index = print(31*s,-72,86,black);
    index.stroke(14*s,-3,16*s,-1,1.2);
    for (const u of [14,17,20]) index.stroke(u*s,5,(u+1.4)*s,7,1.2);
  }

  // Leave the reverse face free for the sling. The unit stencil and
  // split hexagonal proof fit between the four captive fasteners.
  print(35.2,105,64,black).text('34',7);
  print(35.2,142,64,black).text('MCRN',4.3);
  const proof = print(35.2,121,64,black);
  for (const d of [-1,1]) {
    proof.stroke(d,4,4*d,2,1.6);
    proof.stroke(d,-4,4*d,-2,1.6);
    proof.stroke(2*d,0,4*d,0,1.6);
  }
}

export function finishRifle(g,slide) {
  for (const group of [g,slide]) for (const mesh of group.children) {
    if (Object.hasOwn(finishes,mesh.material.name)) weather(mesh);
  }
  const steel = g.children.find(part => part.material.name==='Goliath steel');
  const extra = {position:[],normal:[],color:[]};
  function vertex(position,normal,color) {
    position.toArray(extra.position,extra.position.length);
    normal.toArray(extra.normal,extra.normal.length);
    color.toArray(extra.color,extra.color.length);
  }
  markings(vertex);
  chips(steel,vertex);
  chips(g.children.find(part => part.material.name==='Goliath orange'),vertex);
  for (const [name,tail] of Object.entries(extra)) {
    const source = steel.geometry.attributes[name].array;
    const data = new Float32Array(source.length+tail.length);
    data.set(source);
    data.set(tail,source.length);
    steel.geometry.setAttribute(name,new BufferAttribute(data,3));
  }
}

import { BufferAttribute } from 'three';

// The rig's batches are triangle lists. Weld retained corners in place,
// respecting hard normals and the wear and face colours at the seams.
export function indexShell(geometry,keep,offset=0) {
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

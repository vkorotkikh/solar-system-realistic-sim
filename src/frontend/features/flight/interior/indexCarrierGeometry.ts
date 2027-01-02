import { BufferAttribute, type BufferGeometry, type Group, Mesh, StaticDrawUsage, type TypedArray } from 'three';

// Only static triangle lists made by the shipyard batcher. Leave bespoke
// attributes, moving vertices and small details in their original buffers.
function eligible(g: BufferGeometry) {
  const { position, normal, uv } = g.attributes;
  if (g.index || !position || position.count < 256 || position.itemSize !== 3 ||
      normal?.itemSize !== 3 || (uv && uv.itemSize !== 2) || Object.keys(g.morphAttributes).length) return false;
  const attributes = Object.values(g.attributes);
  return attributes.length === (uv ? 3 : 2) && attributes.every(a =>
    a instanceof BufferAttribute && a.usage === StaticDrawUsage &&
    a.array instanceof Float32Array && a.count === position.count);
}

function bits(array: TypedArray) {
  return new Uint32Array(array.buffer,array.byteOffset,array.length);
}

// Project the finishes first. Two corners can share a vertex only when
// their position, normal and projected UV match bit for bit. The index
// retains triangle order for stack picking and the overhead cut.
export function indexCarrierGeometry(root: Group) {
  const batches = new Set<BufferGeometry>();
  let largest = 0;
  root.traverse(part => {
    if (!(part instanceof Mesh) || !eligible(part.geometry)) return;
    batches.add(part.geometry);
    largest = Math.max(largest,part.geometry.attributes.position.count);
  });

  if (!largest) return;
  // Reuse the hash table and source offsets across all the deck batches.
  const capacity = (count: number) => 2**Math.ceil(Math.log2(count*1.5));
  const slots = new Uint32Array(capacity(largest));
  const source = new Uint32Array(largest);
  const order = new Uint32Array(largest);
  for (const geometry of batches) {
    const {position,normal,uv} = geometry.attributes;
    const p = bits(position.array), n = bits(normal.array), u = uv && bits(uv.array);
    const count = position.count, mask = capacity(count)-1;
    slots.fill(0,0,mask+1);
    let used = 0;
    for (let i=0; i<count; i++) {
      const t = 3*i;
      const point = Math.imul(p[t],73856093) ^ Math.imul(p[t+1],19349663) ^ Math.imul(p[t+2],83492791);
      const hash = point ^ n[t] ^ (n[t+1]>>>7) ^ (n[t+2]>>>13) ^ (u ? u[2*i] ^ (u[2*i+1]>>>3) : 0);
      let h = (hash ^ (hash>>>16)) & mask;
      // Each occupied slot stores one plus the output vertex number.
      while (slots[h]) {
        const j = source[slots[h]-1], s = 3*j;
        if (p[t]===p[s] && p[t+1]===p[s+1] && p[t+2]===p[s+2] &&
            n[t]===n[s] && n[t+1]===n[s+1] && n[t+2]===n[s+2] &&
            (!u || (u[2*i]===u[2*j] && u[2*i+1]===u[2*j+1]))) break;
        h = (h+1) & mask;
      }
      if (!slots[h]) {
        source[used] = i;
        slots[h] = ++used;
      }
      order[i] = slots[h]-1;
    }

    // WebGL reserves 0xffff for primitive restart.
    const Index = used <= 65535 ? Uint16Array : Uint32Array;
    if ((count-used)*(uv ? 32 : 24) <= count*Index.BYTES_PER_ELEMENT) continue;
    for (const [name,{array,itemSize}] of Object.entries(geometry.attributes)) {
      const compact = new Float32Array(used*itemSize);
      for (let i=0; i<used; i++) {
        const v = source[i]*itemSize, w = i*itemSize;
        compact[w] = array[v];
        compact[w+1] = array[v+1];
        if (itemSize===3) compact[w+2] = array[v+2];
      }
      geometry.setAttribute(name,new BufferAttribute(compact,itemSize));
    }
    geometry.setIndex(new BufferAttribute(new Index(order.subarray(0,count)),1));
  }
}

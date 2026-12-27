import * as T from 'three';

// Use the same frame as the builder. Aft units have already turned a
// quarter turn about Y before being placed around the hull.
export function headFrame(spec, aft = false) {
  const pose = new T.Matrix4().makeRotationY(T.MathUtils.degToRad(spec.elevationDeg));
  pose.setPosition(spec.pivotM, 0, 0);
  return aft ? pose.premultiply(new T.Matrix4().makeRotationY(Math.PI/2)) : pose;
}

// One 256 px atlas for every mount. Each tile has a four-pixel gutter.
// The unused corner of the vent tile stays white for unpainted faces.
const half = 128, pad = 4;
export function pdcAtlas(spec) {
  const size = 2*half, colour = new Uint8Array(size*size*4);
  const plate = 0x414753, dark = 0x171b23, edge = 0x757f8a, oxide = 0xb84d2e;
  function grille(v, count) {
    const t = v*count % 1;
    return t < .17 ? edge : t < .54 ? plate : dark;
  }
  function pixel(tile, u, v) {
    const a = Math.abs(u-.5), b = Math.abs(v-.5);
    if (tile === 0) { // pod ends
      const inset = Math.min((.5-a)*spec.podWidthM, (.5-b)*spec.podHeightM);
      return inset < .014 ? plate : inset < .03 ? oxide : grille(v,17);
    }
    if (tile === 3) { // rear fan
      const r = Math.hypot(a,b);
      if (r > .51) return 0xffffff;
      if (r < .1 || r > .45) return dark;
      if (r < .14 || r > .41) return edge;
      return Math.cos(24*Math.atan2(b,a)) > .56 ? plate : 0x090b10;
    }
    // The straps wrap over the top and bottom, clear of the two side vents.
    const z = a*spec.podLengthM, strap = Math.abs(z-.217);
    if (strap < .018) return oxide;
    if (Math.abs(strap-.052) < .017) return edge;
    if (tile === 1 && b < .42) {
      if (z > .3 && z < .62) return grille(v,14);
      if (z < .14) return Math.abs(z % .051 - .025) < .012 ? dark : edge;
    }
    return plate;
  }
  for (let y=0; y<size; y++) for (let x=0; x<size; x++) {
    const u = (x%half-pad+.5)/(half-2*pad), v = (y%half-pad+.5)/(half-2*pad);
    const c = pixel((x>=half ? 1 : 0)+(y>=half ? 2 : 0),u,v);
    colour.set([c>>16,c>>8,c,255],4*(y*size+x));
  }
  return {colour,size};
}

export function pdcTexture(spec) {
  const {colour,size} = pdcAtlas(spec);
  const map = new T.DataTexture(colour,size,size);
  map.colorSpace = T.SRGBColorSpace;
  map.generateMipmaps = true;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.needsUpdate = true;
  return map;
}

export function finishMount(geo, spec, aft) {
  // Classify complete faces in the head frame. The offset pods and the
  // sight also project past the receiver, outside the barrel cluster.
  const local = headFrame(spec, aft).invert();
  const pos = geo.attributes.position;
  const tri = [new T.Vector3(),new T.Vector3(),new T.Vector3()];
  const axis = new T.Vector3(0,0,1), tint = new T.Color();
  const colors = new Float32Array(pos.count * 3);
  const uv = new T.BufferAttribute(new Float32Array(pos.count * 2).fill(.99),2);
  const tex = (tile,t) => (tile*half + pad + (half-2*pad)*(.5+t))/(2*half);
  const eps = .001;
  for (let i=0; i<pos.count; i+=3) {
    tri.forEach((p,j)=>p.fromBufferAttribute(pos,i+j).applyMatrix4(local));
    let color = 0x414753;
    const first = tri[0];
    if (tri.every(p=>Math.abs(Math.abs(p.z)-spec.podLengthM/2)<eps)) {
      const sign = Math.sign(first.y);
      for (const p of tri) {
        p.x -= spec.podRiseM;
        p.y -= sign*spec.podOffsetM;
        p.applyAxisAngle(axis, sign*T.MathUtils.degToRad(spec.podCantDeg));
      }
      const end = tri.every(p=>Math.abs(p.z-first.z)<eps);
      const outer = tri.every(p=>Math.abs(p.y-sign*spec.podWidthM/2)<eps);
      const top = tri.every(p=>Math.abs(p.x-first.x)<eps);
      tri.forEach((p,j)=>{
        const u = end ? p.y/spec.podWidthM : p.z/spec.podLengthM;
        const v = top ? p.y/spec.podWidthM : p.x/spec.podHeightM;
        uv.setXY(i+j,tex(outer ? 1 : 0,u),tex(end || outer ? 0 : 1,v));
      });
      color = 0xffffff;
    } else if (tri.every(p=>Math.abs(p.z-spec.ventZM)<eps)) {
      const d = 2*spec.ventRadiusM;
      tri.forEach((p,j)=>uv.setXY(i+j,tex(1,p.x/d),tex(1,p.y/d)));
      color = 0xffffff;
    } else if (tri.every(p=>p.z>=spec.faceM-eps && Math.hypot(p.x,p.y)<spec.collarRadiusM+eps)) {
      const step = 2*Math.PI/spec.barrels;
      const a = Math.round(Math.atan2(first.y, first.x)/step)*step;
      const x = spec.pitchRadiusM*Math.cos(a), y = spec.pitchRadiusM*Math.sin(a);
      const bore = tri.every(p=>Math.hypot(p.x-x,p.y-y)<spec.caliberMm/2000+eps);
      const collar = tri.every(p=>p.z>spec.muzzleM-.21 && p.z<spec.muzzleM-.07);
      color = bore ? 0x0b0c10 : collar ? 0x343a42 : 0xa5b3bd;
    } else if (tri.every(p=>p.z<=-spec.faceM+eps && Math.hypot(p.x,p.y)<spec.ventRadiusM+eps)) {
      color = 0x202631;
    }
    tint.set(color);
    for (let j=i; j<i+3; j++) tint.toArray(colors,j*3);
  }
  geo.setAttribute('color',new T.BufferAttribute(colors,3));
  geo.setAttribute('uv',uv);
}

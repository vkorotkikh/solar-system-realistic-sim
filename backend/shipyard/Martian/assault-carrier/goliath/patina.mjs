// The hero's private batches are triangle soup in rest metres. Bake the wear
// once so it follows the shell through every pose, including moving gear.
import { BufferAttribute } from 'three';

// dN / ds along a chord is positive around a rolled lip and negative in a
// groove. Soften the estimate on sub-millimetre slivers and collapsed caps.
function bend(p,n,i,j,k,lip) {
  const x = p[j]-p[i], y = p[j+1]-p[i+1], z = p[j+2]-p[i+2];
  const d2 = x*x+y*y+z*z;
  const turn = (x*(n[j]-n[i])+y*(n[j+1]-n[i+1])+z*(n[j+2]-n[i+2]))/(d2+.001**2);
  // The flat 1–3 mm returns on the extruded plates have hard normals.
  // Their narrow walls pick up scuffing too, or trap dust in dark seams.
  if (Math.abs(turn)<16 && d2>1e-10 && d2<.0035**2) {
    // Require a long strip, so fine tessellation alone doesn't wear a face.
    const u = p[k]-p[i]-.5*x, v = p[k+1]-p[i+1]-.5*y, w = p[k+2]-p[i+2]-.5*z;
    if (u*u+v*v+w*w>Math.max(.004**2,4*d2)) return lip*(1-d2/.0035**2);
  }
  return turn;
}

export function addPatina(geometry,name) {
  const {position,normal,color} = geometry.attributes;
  if (color || geometry.index || !position || !normal) return false;
  const {array:p,count} = position, n = normal.array;
  if (!count || count%3 || normal.count!==count || p.length!==3*count || n.length!==3*count) return false;
  const lip = name==='Goliath shadow' ? -72 : 132;
  const first = new Uint32Array(count), curve = new Float32Array(count);
  const corners = new Int32Array(2**Math.ceil(Math.log2(count+1))).fill(-1);
  const mask = corners.length-1;
  for (let i=0; i<count; i+=3) {
    // Measure across the narrow dimension of a bevel even on long triangles.
    const k = 3*i;
    let turn = bend(p,n,k,k+3,k+6,lip);
    const b = bend(p,n,k+3,k+6,k,lip), c = bend(p,n,k+6,k,k+3,lip);
    if (Math.abs(b)>Math.abs(turn)) turn = b;
    if (Math.abs(c)>Math.abs(turn)) turn = c;

    // Use the weakest incident bend at coincident corners. A vertex shared
    // with a flat face must stay neutral or a highlight floods the entire
    // panel. The small spatial hash stores one vertex per smoothing group.
    for (let j=i; j<i+3; j++) {
      const a = 3*j;
      const x = p[a], y = p[a+1], z = p[a+2];
      let h = (Math.imul(x*1e5,73856093)^Math.imul(y*1e5,19349663)^Math.imul(z*1e5,83492791)) & mask;
      while (corners[h]>=0) {
        const r = 3*corners[h];
        if (p[r]===x && p[r+1]===y && p[r+2]===z &&
            n[r]*n[a]+n[r+1]*n[a+1]+n[r+2]*n[a+2]>.985) break;
        h = (h+1)&mask;
      }
      if (corners[h]<0) {
        corners[h] = j;
        curve[j] = turn;
      }
      const id = corners[h];
      first[j] = id;
      if (Math.abs(turn)<Math.abs(curve[id])) curve[id] = turn;
    }
  }

  // Cool the exposed substrate on dark shells, take saturation out of red
  // coatings, and keep bare steel below the white point under bright cuts.
  const steel = name==='Goliath steel';
  const paint = name==='Goliath oxide' || name==='Goliath orange' || name==='Goliath copper';
  const rgb = new Float32Array(3*count);
  for (let i=0; i<count; i++) {
    const j = i*3;
    if (first[i]!==i) {
      const k = first[i]*3;
      rgb[j] = rgb[k];
      rgb[j+1] = rgb[k+1];
      rgb[j+2] = rgb[k+2];
      continue;
    }
    if (curve[i]>=-16 && curve[i]<=36) {
      rgb[j] = rgb[j+1] = rgb[j+2] = 1;
      continue;
    }
    // Two lengths of irregular contact, independent of the tiled UV chart.
    const x = p[j], y = p[j+1], z = p[j+2];
    const rub = .5+.26*Math.sin(43*x+25*y-57*z)+.24*Math.sin(271*x-109*y+171*z);
    const wear = Math.min(1,Math.max(0,(curve[i]-36)/150))*(.18+.82*rub*rub);
    const dirt = Math.min(1,Math.max(0,(-curve[i]-16)/95))*(1-.45*rub);
    rgb[j] = 1+(paint || steel ? .1 : .63)*wear-.26*dirt;
    rgb[j+1] = 1+(steel ? .1 : .69)*wear-.30*dirt;
    rgb[j+2] = 1+(steel ? .1 : .74)*wear-.34*dirt;
  }
  geometry.setAttribute('color',new BufferAttribute(rgb,3));
  return true;
}

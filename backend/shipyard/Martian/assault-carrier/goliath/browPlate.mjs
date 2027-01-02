import { BufferGeometry, Float32BufferAttribute, Mesh, ShapeUtils, Vector2, Vector3 } from 'three';
import { material } from './kit.mjs';
import { surface } from './helmetTools.mjs';

// Millimetres on the blank. Outer strokes run counterclockwise, counters
// clockwise, so the same cutter can follow both edges of each stroke.
const letters = [
  ['N', -30.65, [[0,0],[2.1,0],[2.1,6.6],[7.9,0],[10,0],[10,10],[7.9,10],[7.9,3.4],[2.1,10],[0,10]]],
  ['O', -19.25, [[5.5,0],[7.7,.3],[9.5,1.3],[10.6,2.9],[11,5],[10.6,7.1],
    [9.5,8.7],[7.7,9.7],[5.5,10],[3.3,9.7],[1.5,8.7],[.4,7.1],[0,5],[.4,2.9],[1.5,1.3],[3.3,.3]],
    [[5.5,1.9],[7.3,2.2],[8.5,3.3],[8.9,5],[8.5,6.7],[7.3,7.8],[5.5,8.1],
     [3.7,7.8],[2.5,6.7],[2.1,5],[2.5,3.3],[3.7,2.2]]],
  ['M', -6.85, [[0,0],[2,0],[2,6.6],[5.2,0],[6.8,0],[10,6.6],[10,0],[12,0],[12,10],
    [9.4,10],[6,3.1],[2.6,10],[0,10]]],
  ['A', 6.55, [[0,0],[2.3,0],[3.5,2.5],[8.5,2.5],[9.7,0],[12,0],[7,10],[5,10]],
    [[4.3,4.2],[7.7,4.2],[6,7.8]]],
  ['D', 19.95, [[0,0],[5,0],[7.4,.4],[9,1.3],[10.2,2.7],[10.6,3.8],[10.7,4.9],[10.6,6],
    [10.2,7.2],[9,8.7],[7.4,9.6],[5.2,10],[0,10]],
    [[2,1.9],[5,1.9],[6.9,2.2],[8.2,3.3],[8.6,5],[8.2,6.6],[7,7.7],[5.1,8.1],[2,8.1]]],
];

// The backpack stencil follows the same letters as the physical engraving.
export const callsign = letters.map(([letter]) => letter).join('');

// Match the sloping brow, with a slight arch and a crown on the steel.
function point({x:u,y:v},depth) {
  const x = u*(1.07-v/600), z = 2181+1.06*v-.0012*x*x+.4*(depth-3);
  return [x,-208+.5*(z-2181)+.0025*x*x+Math.min(1.4,.009*v*v)-depth,z];
}

const ring = (loop,depth) => [...loop,loop[0]].map(p => point(p,depth));

function rectangle(columns,h,subdivide) {
  const row = v => columns.map(u => new Vector2(u,v));
  const side = u => subdivide ? [-h/2,0,h/2].map(v => new Vector2(u,v)) : [];
  return [...row(-h),...side(columns.at(-1)),...row(h).reverse(),...side(columns[0]).reverse()];
}

function engrave(g,left,right,[,offset,outline,counter]) {
  // Cut each letter out of its own patch so no triangle spans the arch.
  // Shade along the tangents of the blank to hide the patch boundaries.
  function fill(finish,depth,outline,holes=[]) {
    const geometry = new BufferGeometry();
    const points = [...outline,...holes.flat()];
    const positions = [], normals = [];
    for (const p of points) {
      const [x,y,z] = point(p,depth);
      positions.push(.001*x,.001*y,.001*z);
      normals.push(...new Vector3(.005*x,-1,.5+.017*p.y).normalize().toArray());
    }
    geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
    geometry.setAttribute('normal',new Float32BufferAttribute(normals,3));
    geometry.setIndex(ShapeUtils.triangulateShape(outline,holes).flat());
    g.add(new Mesh(geometry,material(finish)));
  }

  function groove(loop) {
    const n = loop.length;
    const inset = loop.map((p,i) => {
      const tangent = loop[(i+1)%n].clone().sub(loop[(i+n-1)%n]);
      return p.clone().add(new Vector2(-tangent.y,tangent.x).setLength(.42));
    });
    surface(g,1,'steel',[ring(loop,3),ring(inset,2.1)],true);
    return inset;
  }
  const place = points => points.map(([x,y]) => new Vector2(offset+x,y-4));
  const edge = place(outline), holes = counter ? [place(counter).reverse()] : [];
  fill('steel',3,rectangle([left,right],12.5,true),[edge]);
  for (const island of holes) fill('steel',3,island);
  fill('rubber',2.1,groove(edge),holes.map(groove));
}

export function nameplate(g,hero) {
  const columns = hero ? [-38.5,-19.95,-7.55,5.85,19.25,38.5] : [-38.5,0,38.5];
  const border = (w,h,d) => ring(rectangle(columns.map(u => u*w/38.5),h,hero),d);
  const base = border(41,15,hero ? 2.9 : 4.3);
  const rim = border(38.5,12.5,4.8);
  surface(g,1,'shadow',[border(41,15,-5),base],true);
  if (!hero) {
    // The rack keeps a flush insert, seated at the height of the rim.
    surface(g,1,'copper',[base,rim],true);
    surface(g,1,'edge',[rim.slice(0,3),rim.slice(3,6).reverse()]);
    return;
  }
  surface(g,1,'oxide',[base,border(40.4,14.4,4.8),rim],true);
  surface(g,1,'shadow',[rim,border(38.5,12.5,3)],true);
  letters.forEach((letter,i) => engrave(g,columns[i],columns[i+1],letter));
}

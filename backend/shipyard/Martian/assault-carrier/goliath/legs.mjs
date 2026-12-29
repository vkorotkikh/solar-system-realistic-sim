import { BufferGeometry, Float32BufferAttribute, Mesh, Vector3 } from 'three';
import { loft, material, rod } from './kit.mjs';
import { greave } from './greave.mjs';
import { magBoot } from './boot.mjs';

// Cross sections of the outer surface in mm, from the kneecap up through
// the hip. Each row fixes height, medial and lateral X, forward and rear Y.
const sections = [
  [700,67,240,-128,67], [730,61,248,-130,73], [760,55,247,-134,78],
  [782,49,260,-145,84], [820,41,266,-156,94], [860,34,268,-164,98],
  [900,24,270,-179,103], [948,12,272,-189,105], [990,6,272,-194,109],
  [1040,9,272,-193,118], [1095,14,270,-181,122], [1140,19,263,-157,118],
  [1180,27,250,-131,106], [1220,43,231,-117,91],
];
const mix = (a,b,u) => a+(b-a)*u;

// Angle starts at the quadriceps and increases towards the outer thigh.
// A common surface keeps the two halves of the oblique seam in register.
function point(angle,z,depth) {
  const i = sections.findIndex(row => row[0] >= z);
  const a = sections[i-1], b = sections[i], t = (z-a[0])/(b[0]-a[0]);
  const l = mix(a[1],b[1],t), r = mix(a[2],b[2],t);
  const f = mix(a[3],b[3],t), h = mix(a[4],b[4],t);
  const theta = angle*Math.PI/180;
  const s = Math.sin(theta), c = Math.cos(theta);
  return new Vector3(
    (r+l)/2 + ((r-l)/2+depth)*s*(1+.08*c*c),
    (h+f)/2 - ((h-f)/2+depth)*c*(1+.06*s*s),
    z,
  );
}

function mesh(group,side,finish,points,indices) {
  const coords = [];
  for (const p of points) coords.push(side*p.x*.001, p.y*.001, p.z*.001);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(coords,3));
  geometry.setIndex(side > 0 ? indices : indices.reverse());
  geometry.computeVertexNormals();
  group.add(new Mesh(geometry,material(finish)));
}

// Curved shell patches have independent top and bottom cuts. Chamfer and
// return use their own vertices so the broad face stays smooth right up to
// the edge and the narrow steel lip can catch grazing highlights.
function shell(group,side,hero,finish,columns,rows,shape,thickness,bevel=1.7,
  {loop=false,backing=false,trim=finish}={}) {
  const face = [], back = [], triangles = [], rim = [];
  const w = columns.length - Number(loop), h = rows.length;
  for (let y=0; y<h; y++) {
    for (let x=0; x<w; x++) {
      const [angle,z,d] = shape(columns[x],rows[y]);
      face.push(point(angle,z,d));
      if (backing) back.push(point(angle,z,d-thickness));
      if (y && (x || loop)) {
        const b = y*w+x, a = x ? b-1 : b+w-1;
        triangles.push(a-w,b-w,b, a-w,b,a);
      }
    }
  }
  if (backing) mesh(group,side,'rubber',back,triangles.slice().reverse());
  mesh(group,side,finish,face,triangles);
  if (!thickness) return;
  for (let x=0; x<w; x++) rim.push(x);
  if (loop) {
    border(rim);
    border(rim.map(x => w*h-1-x));
  } else {
    for (let y=1; y<h; y++) rim.push((y+1)*w-1);
    for (let x=w-2; x>=0; x--) rim.push((h-1)*w+x);
    for (let y=h-2; y>0; y--) rim.push(y*w);
    border(rim);
  }

  function border(rim) {
    const outside = [], lip = [], inside = [], n = rim.length;
    for (let j=0; j<n; j++) {
      const i = rim[j], p = face[i];
      const [angle,z,d] = shape(columns[i%w],rows[Math.floor(i/w)]);
      outside.push(p);
      inside.push(point(angle,z,d-thickness));
      if (!hero) continue;
      const tangent = face[rim[(j+1)%n]].clone().sub(face[rim[(j+n-1)%n]]);
      const normal = p.clone().sub(inside[j]).normalize();
      const flare = tangent.cross(normal).setLength(bevel);
      lip.push(p.clone().add(flare).addScaledVector(normal,-bevel));
    }
    function strip(a,b,mat) {
      const ids = [];
      for (let i=0; i<n; i++) {
        const j = (i+1)%n;
        ids.push(i,i+n,j+n, i,j+n,j);
      }
      mesh(group,side,mat,a.concat(b),ids);
    }
    if (hero) strip(outside,lip,trim);
    strip(hero ? lip : outside,inside,'shadow');
  }
}

// Sample each interval separately to retain the corners of the cut line.
function stations(keys,hero) {
  const result = [];
  for (let i=1; i<keys.length; i++) {
    const a = keys[i-1], b = keys[i], count = Math.ceil((b[0]-a[0])/(hero ? 7 : 22));
    for (let j=0; j<count; j++) result.push(a.map((v,k) => mix(v,b[k],j/count)));
  }
  result.push(keys.at(-1));
  return result;
}

// The toothed mounting clips straddle the diagonal plate joint. Use the
// same angular surface as the plate to seat both rails and the crossbars.
function clips(panel) {
  for (const [center,z] of [[69,1010],[88,1001]]) {
    function seat(u,v,d) {
      return [center+u+.06*v,z+v-.48*u,d];
    }
    panel('rubber',[-5,-2,2,5],[-32,0,32],(u,v) => seat(u,v,2),6,1);
    for (const edge of [-4.2,4.2]) {
      panel('edge',[-.5,.5],[-31,0,31],(u,v) => seat(u+edge,v,5),4,.7);
    }
    for (let i=-3; i<=3; i++) {
      panel('edge',[-4.6,0,4.6],[-2.4,2.4],(u,v) => seat(u,9*i+v,7),5,.9);
      panel('shadow',[-2.3,0,2.3],[-.8,.8],(u,v) => seat(u,9*i+v,7.3),0);
    }
  }
}

function fittings(thigh,side,panel) {
  // Small flush socket screws follow the local pitch of the front plate.
  function socket(a,z,depth,r) {
    const anchor = point(a,z,depth);
    const axis = point(a+.5,z,depth).sub(point(a-.5,z,depth))
      .cross(point(a,z+1,depth).sub(point(a,z-1,depth))).normalize();
    const end = d => {
      const p = anchor.clone().addScaledVector(axis,d);
      return [side*p.x*.001,p.y*.001,p.z*.001];
    };
    rod(thigh,'rubber',end(-1.5),end(.9),r*.001,12);
    rod(thigh,'edge',end(.8),end(1.35),r*.00077,12);
    rod(thigh,'shadow',end(1.3),end(1.5),r*.00038,6);
  }
  const tab = [[4.7,1033,1046],[8,1024,1044],[13,1021,1041],[16,1024,1039]];
  panel('shadow',tab,[0,1],([a,lo,hi],v) => [a,mix(lo,hi,v),1.1],3,.65);
  panel('plate',tab,[0,1],([a,lo,hi],v) => [a,mix(lo+2,hi-2,v),2.2],2,.5);
  socket(9.5,1034,2.2,4.5);
  socket(5.4,889,0,3.6);
  socket(167,863,0,3.6);

  // Obround vent directly above the exposed knee flexor.
  const vent = [[81,2],[83,6],[88,6],[94,6],[99,6],[101,2]];
  panel('edge',vent,[-1,1],([a,h],v) => [a,752+v*h,-1.5],5,.8);
  panel('rubber',vent,[-1,1],([a,h],v) => [91+.92*(a-91),752+v*h*.72,-1],0);
  for (let i=-2; i<=2; i++) {
    panel('shadow',[-.5,.5],[-3,3],(u,v) => [91+i*3+u,752+v,-.4],1,.25);
  }
}

function upperLeg(thigh,side,hero) {
  const x = side*.156;
  // Round off the end of the liner so that the knee bellows can roll
  // across it without the fabric peeking through the folds in a crouch.
  loft(thigh,'weave',[
    [.673,.051,.059,x,-.028,1], [.696,.071,.074,x,-.029,1],
    [.726,.078,.082,x,-.03,1], [.77,.081,.091,x,-.028],
    [.886,.099,.112,side*.147,-.034], [.982,.112,.127,side*.139,-.03],
    [1.076,.116,.134,side*.132,-.009], [1.146,.099,.115,side*.128],
    [1.177,.071,.083,side*.124],
  ],hero ? 28 : 8);
  const panel = (...args) => shell(thigh,side,hero,...args);
  const keys = data => stations(data,hero);

  // The lower knee cuff overlaps the pressure liner. Its edge dips on
  // either side of the patella so that the shin can rotate underneath.
  const cuff = keys([
    [-15,734],[5,738],[40,730],[81,715],[113,719],[151,725],[180,721],
    [215,724],[260,718],[298,717],[327,729],[345,734],
  ]);
  panel('shadow',cuff,hero ? [0,.28,.62,1] : [0,.3,1],([a,z],v) => {
    const relief = Math.max(0,Math.sin(a*Math.PI/180));
    const recess = Math.min(1,4*v)*(hero ? 2 : 7)*relief;
    return [a,mix(z,804,v),-1-18*v-recess];
  },18,1.3,{loop:true,backing:hero});

  // Medial / hamstring plate. Its V-shaped front return continues under
  // the outer shield and the upper corner clears the groin when walking.
  const medial = [
    [129,741,1004],[157,760,996],[180,769,987],[211,764,978],
    [248,753,971],[272,755,967],[304,761,979],[329,765,1026],
    [355,767,1076],[377,760,1082],[399,742,1054],[429,734,1020],
    [455,735,1019],[489,741,1004],
  ];
  const rows = hero ? [0,.04,.14,.27,.42,.56,.67,.79,.9,1] : [0,.44,1];
  function underPlate(a,v) {
    const theta = a*Math.PI/180;
    return -1.4-3*v-(3+10*v)*Math.max(0,Math.sin(theta))-3*v*Math.max(0,Math.cos(theta));
  }
  panel('plate',keys(medial),rows,
    ([a,lo,hi],v) => [a,mix(lo,hi,v),underPlate(a,v)],16,1.7,{loop:true});

  // The diagonal meeting line is common to the hip cap and the pointed
  // outboard guard. Their forward edges step around a small locking tab.
  const wing = keys([
    [0,882,1058,1136],[8,867,1053,1155],[34,836,1038,1184],
    [62,802,1022,1213],[78,787,1011,1198],[94,781,1002,1178],
    [106,784,995,1159],[129,802,981,1127],[153,833,964,1086],
    [174,850,953,1032],
  ]);
  panel('plate',wing,hero ? [0,.08,.22,.39,.54,.68,.8,.87,.95,1] : [0,.42,.82,1],
    ([a,lo,seam],v) => {
      const tab = Math.min(1,Math.max(0,(v-.8)/.07));
      const front = Math.max(0,1-a/34);
      return [a+front*(4*tab+v-1),mix(lo,seam-3,v),0];
    },23,1.1,{trim:'copper'});
  panel('plate',wing,rows,([a,,seam,top],v) => [
    a+Math.max(0,1-a/34)*(1+3*v**5),mix(seam+3,top,v),-1.2+.9*Math.sin(v*Math.PI),
  ],20,1.7,{backing:true});
  if (!hero) return;

  // Narrow beveled retainer along the slanting front of the inner plate.
  panel('plate',keys(medial.slice(5,10)),[0,.5,1],([a,lo,hi],v) => {
    const z = hi-3-(1-v)*53;
    return [a,z,underPlate(a,(z-lo)/(hi-lo))+2.4];
  },5,1.1);
  clips(panel);
  fittings(thigh,side,panel);
}

export function leg(thigh,shin,boot,side,detail) {
  const hero = detail === 'hero';
  upperLeg(thigh,side,hero);
  greave(shin,side,hero);
  magBoot(boot,side,hero,shin);
}

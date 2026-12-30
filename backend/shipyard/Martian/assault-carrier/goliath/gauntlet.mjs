import { BufferGeometry, Float32BufferAttribute, Mesh } from 'three';
import { loft, material, rod } from './kit.mjs';

// Local design dimensions in mm. Each station gives Z, outboard distance,
// fore/aft offset, width and depth radii. The extensor ridge rolls forward
// into the narrower cuff. Zero degrees is the front, 90 the outside of the arm.
const forearm = [
  [1090,357,-158,45,61], [1135,355,-145,45,60], [1180,351,-133,45,59],
  [1230,344,-112,50,64], [1280,337, -84,58,68], [1350,330, -48,70,74],
  [1400,327, -28,74,79], [1445,323, -23,75,80], [1480,320, -21,77,80],
];

// Widen the armor 10% about each station center. The turned edges return
// to the original profile where they meet the liner and wrist cuff.
function surface(profile, exponent) {
  return (angle,z,h=0,scale=1.1) => {
    let i=1;
    while (i<profile.length-1 && z>profile[i][0]) i++;
    const a=profile[i-1], b=profile[i], t=(z-a[0])/(b[0]-a[0]);
    const at = j => a[j]+(b[j]-a[j])*t;
    const u=Math.sin(angle*Math.PI/180), v=-Math.cos(angle*Math.PI/180);
    const r=scale*(Math.abs(u)**exponent+Math.abs(v)**exponent)**(-1/exponent);
    return [at(1)+(at(3)*r+h)*u,at(2)+(at(4)*r+h)*v,z];
  };
}

// The right bracer wraps an additional swept, hollow fairing. Its aft edge
// continues above the elbow cutout. The heel wraps the rotary gun bearing.
const fairingProfile = [
  [1080,346,-26,43,36], [1170,342,  -9,60,69], [1260,335,27,63,89],
  [1350,337, 69,59,88], [1430,348,111,50,81],
];

export function gauntlet(g,s,hero) {
  const right = s < 0;
  // Let the housing recede behind the bearing on the playable suit.
  const fairing = surface(hero ? [
    [1121,348,-22,36,36], [1170,342,-9,50,52], ...fairingProfile.slice(2),
  ] : fairingProfile,2.85);
  const shell=surface(forearm.map(([z,x,...section]) => {
    const taper=right ? 0 : 6*Math.min(1,Math.max(0,(1260-z)/70));
    return [z,x-taper,...section];
  }),2.35);
  const cuff=s*(right ? .355 : .349);
  const world = ([x,y,z]) => [s*x*.001,y*.001,z*.001];

  // Shared sampling for the armor, turned edges and recessed hardware. The
  // opposite arm has reversed winding so both sides keep outward normals.
  function skin(finish, rows) {
    const xyz=[], indices=[], n=rows[0].length;
    for (const row of rows) {
      for (const p of row) xyz.push(...world(p));
    }
    for (let j=0;j<rows.length-1;j++) {
      for (let i=j*n;i<(j+1)*n-1;i++) {
        if (right) indices.push(i,i+n,i+1, i+1,i+n,i+n+1);
        else indices.push(i,i+1,i+n, i+1,i+n+1,i+n);
      }
    }
    const geometry=new BufferGeometry();
    geometry.setAttribute('position',new Float32BufferAttribute(xyz,3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    g.add(new Mesh(geometry,material(finish)));
  }

  // Trim a plate in angular coordinates. Vary the heights of the corners
  // independently to follow the long diagonal joins and the back of the hand.
  function plate(finish, map, spans, n, lip='shadow') {
    const shape=spans.map(([z,a,b,h=0,left=0,right=0,bow=0]) =>
      Array.from({length:n+1},(_,i) => {
        const t=i/n;
        return [a+(b-a)*t,z+left+(right-left)*t+4*bow*t*(1-t),h];
      }));
    const face = row => row.map(p => map(...p));
    skin(finish, shape.map(face));
    const perimeter = rows => [...rows[0],...rows.slice(1).map(r=>r[n]),
      ...rows.at(-1).slice(0,n).reverse(),...rows.slice(1,-1).reverse().map(r=>r[0]),rows[0][0]];
    const edge=perimeter(shape);
    if (!hero) {
      skin(lip,[edge.map(([a,z,h])=>map(a,z,h-11,1)),face(edge)]);
      return;
    }
    const bevel=perimeter(shape.map((row,j) => row.map(([a,z,h],i) =>
      [a+(i===0 ? -1.35 : i===n ? 1.35 : 0),z+(j===0 ? -1.35 : j===shape.length-1 ? 1.35 : 0),h])));
    const fold = (depth,scale) => bevel.map(([a,z,h])=>map(a,z,h-depth,scale));
    skin(lip,[fold(1.4),face(edge)]);
    skin('rubber',[fold(12,1),fold(1.4)]);
  }

  loft(g,'weave',[
    [1.126,.039,.048,cuff,-.145], [1.15,.040,.049,cuff,-.14],
    [1.22,.039,.054,s*.346,-.116], [1.28,.045,.058,s*.341,-.084],
    [1.36,.054,.063,s*.334,-.042], [1.407,.058,.067,s*.33,-.022],
    [1.454,.056,.065,s*.318,-.006],
  ],hero ? 24 : 8);

  // Turn a pliable seal back inside the elbow. It compresses beneath the
  // upper sleeve when the wrist swings forward.
  const seal = (z,drop,h) => Array.from({length:hero ? 31 : 11},(_,i) => {
    const a=360*i/(hero ? 30 : 10);
    return shell(a,z+(right ? 1.65 : 1.15)*drop*Math.cos((a-45)*Math.PI/180),h);
  });
  skin('rubber',[seal(1398,0,-9),seal(1428,16,-5),seal(1435,17,-9),seal(1431,16,-35)]);
  if (hero) {
    skin('shadow',[seal(1426,16,-6),seal(1429,16,-3),seal(1431,17,-6)]);
    loft(g,'rubber',[
      [1.123,.037,.046,cuff,-.146],[1.126,.041,.050,cuff,-.145],
      [1.139,.042,.051,cuff,-.143],[1.143,.039,.047,cuff,-.142],
    ],24);
    loft(g,'shadow',[
      [1.128,.041,.05,cuff,-.145],[1.129,.042,.051,cuff,-.145],
      [1.132,.042,.051,cuff,-.144],[1.133,.041,.05,cuff,-.144],
    ],24);
  }

  // The lip sweeps back over the thumb and little finger. Leave the wrist
  // crease free so the moving knuckle plates can tuck under the bracer.
  plate('shadow',shell,[
    [1157,-133, -4,-4,10,0], [1230,-135,1,-4], [1295,-138,-9,-4],
    [1334,-140,-36,-4], [1401,-138,-41,-4], [1438,-134,-37,-5,-26,0],
  ],hero ? 13 : 3);

  if (right) {
    plate('plate',shell,[
      [1142,-11,118,0,29,-9,-4], [1192,-14,118], [1250,-15,120],
      [1296,-20,120], [1334,-36,124], [1400,-41,132],
      [1450,-36,139,1,-8,-45,32], [1470,-28,130,0,-18,-48,39],
    ],hero ? 21 : 5,'copper');
    plate('shadow',shell,[
      [1142,26,113,3,12,-10,-5], [1169,14,115,4], [1184,9,115,4],
      [1210,14,116,4], [1255,13,116,4], [1283,24,113,3,0,20],
    ],hero ? 14 : 4,'edge');
  } else {
    plate('plate',shell,[
      [1144,25,151,0,10,3,-9], [1163,1,154], [1225,1,152],
      [1296,-9,149], [1312,-16,147], [1334,-36,143], [1400,-41,139],
      [1447,-36,135,1,-19,-35,24], [1462,-19,118,0,-14,-34,23],
    ],hero ? 23 : 6,'edge');
    plate('shadow',shell,[
      [1147,154,218,-3,0,6], [1227,154,221,-3], [1300,151,225,-3],
      [1340,145,225,-3], [1406,138,222,-3,-10,-19],
    ],hero ? 11 : 3);
  }

  // Flush octagonal coaming, inset side wall and dark well. Extra stations
  // carry the long slots around the changing curvature of the bracer.
  function recess(map,angle,z,w,l,depth,rim='edge',floor='rubber') {
    const loop = (d,h) => {
      const x=w/2-d, y=l/2-d, r=Math.min(x*.6,y*.32);
      return [[-x+r,-y],[x-r,-y],[x,-y+r],[x,-y*.5],[x,0],[x,y*.5],
        [x,y-r],[x-r,y],[-x+r,y],[-x,y-r],[-x,y*.5],[-x,0],[-x,-y*.5],[-x,-y+r],[-x+r,-y]]
        .map(([a,b])=>map(angle+a,z+b,depth+h));
    };
    skin('shadow',[loop(0,-2),loop(1,2.6)]);
    skin(rim,[loop(1,2.6),loop(2.3,2.9)]);
    skin('shadow',[loop(2.3,2.9),loop(3.4,.7)]);
    const p=loop(3.4,.7);
    skin(floor,[[p[0],p[1]],[p[13],p[2]],[p[12],p[3]],[p[11],p[4]],[p[10],p[5]],[p[9],p[6]],[p[8],p[7]]]);
  }

  function fastener(map,angle,z,h,r=3) {
    const at = d => world(map(angle,z,h+d));
    rod(g,'rubber',at(-1.6),at(1.15),r*.0013,12);
    rod(g,'edge',at(.7),at(1.45),r*.00094,12);
    rod(g,'rubber',at(1.3),at(1.6),r*.00048,6);
  }

  if (right) {
    // Open shoulders of the swept rear housing. The beveled walls turn
    // into the inset end caps instead of closing across the elbow brace.
    const n = hero ? 32 : 10;
    const loop = (z,slope,h) => Array.from({length:n+1},(_,i) =>
      fairing(360*i/n,z-slope*Math.cos(2*Math.PI*i/n),h));
    const start = hero ? 1122 : 1098;
    const top=loop(1383,44,0), base=loop(start,-10,0);
    const split=loop(1177,-4,1), heel=loop(1170,-4,3), gasket=loop(1175,-4,2.2);
    skin('plate',[base,loop(start+6,-10,2),heel]);
    skin(hero ? 'oxide' : 'copper',[heel,gasket]);
    skin('rubber',[gasket,loop(1176,-4,-2),split]);
    skin('plate',[split,loop(1260,0,0),loop(1378,44,1),top]);
    const upper=loop(1376,44,-6), lower=loop(start+7,-10,-5);
    skin('shadow',[top,loop(1383,44,-3),upper]);
    skin('shadow',[lower,loop(start,-10,-2),base]);
    for (const [row,rev] of [[upper,false],[lower,true]]) {
      const half=n/2;
      const cap=[row.slice(1,half),row.slice(half+1,n).reverse()];
      // Each end is bounded by curved chords, including the two tips.
      cap[0].unshift(row[0]);
      cap[1].push(row[half]);
      skin('rubber',rev ? cap.reverse() : cap);
    }
    // Turn the rear of the cuff into the fairing above the wrist hinge.
    // Follow both tapers so the joint stays sealed on the narrow glove end.
    function saddle(u,z,h,scale) {
      // Return only a shallow lip inside the panel at the glove.
      if (scale===1) h += 8;
      const a = shell(105,z,h-3), b = fairing(68,z,h);
      const t = u/100;
      return [a[0]+(b[0]-a[0])*t+23*t*(1-t),a[1]+(b[1]-a[1])*t,z];
    }
    plate('plate',saddle,[
      [1107,22,61,-2,15,-2], [1110,15,76,0,15,-1], [1118,4,96,1,11,-2],
      [1130,0,100,2], [1153,0,100,2], [1174,0,100,3], [1200,0,100,2],
      [1230,0,100,2], [1276,0,91,0], [1302,7,75,-2], [1348,34,54,-4],
    ],hero ? 10 : 3,'edge');

    // Box-section plunger and collar are visible above the raked cap.
    function plunger(finish,stations) {
      loft(g,finish,stations.map(([z,x,y,r,d]) => [z*.001,r*.001,d*.001,s*x*.001,y*.001,.48]),
        hero ? 20 : 8);
    }
    plunger('shadow',[[1353,350,70,29,24],[1379,352,84,29,24],[1416,356,102,27,22],[1421,356,104,24,19]]);
    if (hero) {
      plunger('edge',[[1409,355,99,27,22],[1412,355,100,29,24],[1416,356,102,29,24],[1418,356,103,26,21]]);
      plunger('rubber',[[1417,356,102,19,14],[1423,356,105,19,14]]);
      plunger('plate',[[1421,356,104,15,10],[1425,356,106,14,10]]);
      for (const x of [319,381]) {
        rod(g,'steel',world([x,78,1362]),world([x,97,1403]),.0045,10);
        rod(g,'shadow',world([x,93,1395]),world([x,98,1405]),.0065,10);
      }
      recess(saddle,50,1142,40,29,2.2,'shadow','plate');
      // Wrap the heat vents around the shoulder of the bearing.
      for (const a of [95,111,127,143,159]) {
        recess(fairing,a,1146,12,27,2,'edge');
      }
      // Twin inset strips on the turning face of the gun fairing.
      for (const a of [95,133]) {
        recess(fairing,a,1267,15,74,.7,'shadow');
        plate('light',fairing,[[1238,a-1,a+1,1.8],[1240,a-2,a+2,1.8],
          [1267,a-2,a+2,1.8],[1294,a-2,a+2,1.8],[1296,a-1,a+1,1.8]],3);
      }
      recess(fairing,169,1253,17,67,.8,'shadow');
      for (const a of [57,135]) fastener(fairing,a,1188,1,2.6);
      recess(shell,74,1357,15,31,0,'shadow');
      // Triangular socket at the tip of the wrist deflector.
      plate('rubber',shell,[[1250,33,41,5],[1270,22,52,5.5]],5,'plate');
      fastener(shell,37,1264,5.5,4);
      for (const a of [31,88]) fastener(shell,a,1164,4,2.5);
    }
  } else if (hero) {
    // Anti-slip cleats span the recessed attachment track on the rear.
    recess(shell,178,1263,30,156,-3,'shadow');
    for (let i=0;i<11;i++) {
      const z=1199+12.8*i;
      plate('plate',shell,[[z-4,168,188,0],[z-2,168,188,5],[z+2,168,188,5],[z+4,168,188,0]],4);
    }
    recess(shell,83,1386,15,100,0,'shadow','plate');
    for (const z of [1354,1385,1416]) fastener(shell,83,z,1,2.65);
    recess(shell,13,1242,19,57,0,'shadow','plate');
    fastener(shell,13,1257,1,2.5);
    recess(shell,79,1152,21,14,0,'shadow');
    fastener(shell,79,1152,1,2.5);
    // Two interlocking plates meet a small catch at the elbow-side seam.
    plate('plate',shell,[
      [1288,81,130,2,-6,12], [1298,74,142,2,-8,15], [1320,75,139,2,0,15],
      [1360,88,136,2], [1412,94,121,1,5,-10],
    ],9);
    fastener(shell,85,1298,2,2.7);
    fastener(shell,126,1319,2,2.7);
  }
}

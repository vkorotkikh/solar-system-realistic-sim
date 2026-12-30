import { BufferGeometry, CatmullRomCurve3, Float32BufferAttribute, Mesh, Vector3 } from 'three';
import { loft, material, rod } from './kit.mjs';
import { faceShield } from './visor.mjs';

// Shell sections and tooling dimensions are in millimetres. Mirror the tooling,
// including its winding, before the rig batches the helmet by finish.
function shell(g,s,finish,vertices,indices,faceted=false) {
  const positions = vertices.flatMap(([x,y,z]) => [s*x*.001,y*.001,z*.001]);
  if (s < 0) indices.reverse();
  const geometry = new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  geometry.setIndex(indices);
  const surfaceGeometry = faceted ? geometry.toNonIndexed() : geometry;
  surfaceGeometry.computeVertexNormals();
  g.add(new Mesh(surfaceGeometry,material(finish)));
}

function surface(g,s,finish,rows,faceted=false) {
  const indices = [], width = rows[0].length;
  for (let i=0; i<width*(rows.length-1); i++) {
    if ((i+1)%width) indices.push(i,i+1,i+1+width, i,i+1+width,i+width);
  }
  shell(g,s,finish,rows.flat(),indices,faceted);
}

function fair(rows, steps) {
  if (steps === 1) return rows;
  const columns = rows[0].map((_,i) => new CatmullRomCurve3(
    rows.map(row => new Vector3(...row[i])),
  ).getPoints(steps*(rows.length-1)));
  return columns[0].map((_,j) => columns.map(column => column[j].toArray()));
}

const transpose = rows => rows[0].map((_,i) => rows.map(row => row[i]));
const recess = ([x,y,z],d) => [x*(1-d),y-(y+44)*d,z-(z-2060)*d];

// Form each fairing as a doubly curved sheet. Return its border down into the
// pressure hull, leaving a chamfer and a narrow hard shadow under the lip.
function panel(g, s, hero, net, finish='plate', trim='shadow', steps=3) {
  const n = hero ? steps : 1;
  const rows = fair(transpose(fair(transpose(net),n)),n);
  surface(g,s,finish,rows);
  const rim = [
    ...rows[0], ...rows.slice(1).map(row => row.at(-1)),
    ...rows.at(-1).slice(0,-1).reverse(),
  ];
  // No return wall on the mandible centre line, where both halves meet.
  if (rim[0][0] !== 0) rim.push(...rows.slice(0,-1).reverse().map(row => row[0]));
  const inset = d => rim.map(p => recess(p,d));
  if (hero) surface(g,s,trim,[inset(.013),rim]);
  surface(g,s,'rubber',[inset(.26),hero ? inset(.013) : rim],true);
}

function dome(g,s,hero) {
  // The sweeping side pieces curl in towards the longitudinal strip. A
  // diagonal step at each front corner opens the sightline over the eyes.
  panel(g,s,hero,[
    [[41,-212,2130],[69,-190,2110],[96,-158,2110],[116,-113,2110],[124,-67,2111],
     [126,-33,2113],[119,5,2127],[104,43,2141],[77,76,2153],[42,90,2160]],
    [[42,-206,2149],[65,-186,2132],[90,-158,2134],[109,-112,2135],[116,-67,2136],
     [117,-32,2138],[112,4,2149],[99,41,2161],[73,72,2171],[42,83,2176]],
    [[42,-192,2169],[60,-177,2160],[79,-152,2166],[95,-110,2172],[102,-67,2175],
     [103,-32,2177],[97,3,2183],[84,37,2188],[63,60,2194],[42,70,2196]],
    [[42,-170,2190],[52,-159,2184],[61,-138,2194],[67,-106,2201],[70,-68,2206],
     [71,-32,2208],[68,3,2208],[61,28,2205],[52,39,2205],[42,44,2210]],
    [[41,-158,2197],[41,-141,2206],[41,-119,2212],[41,-94,2219],[41,-68,2222],
     [41,-40,2223],[41,-13,2222],[41,11,2219],[41,25,2216],[41,35,2213]],
  ],'plate','copper');
}

function crest(g,hero) {
  // y, z, half-width and the angle of the outward normal. Preserve a flat
  // landing on the back of the helmet for the circular disconnect.
  const spine = [
    [-218,2138,39,-1.36],[-213,2151,43,-1.19],[-195,2178,43,-.91],
    [-170,2204,41,-.61],[-131,2224,40,-.36],[-85,2236,40,-.17],
    [-47,2240,40,0],[-14,2239,40,.09],[13,2232,40,.31],[42,2218,40,.61],
    [75,2190,40,.99],[94,2156,41,1.27],[104,2124,42,1.51],
    [105,2086,42,1.57],[105,2044,42,1.57],[103,2037,38,1.69],
  ];
  const arc = hero ? new CatmullRomCurve3(spine.map(([y,z]) => new Vector3(0,y,z)))
    .getPoints((spine.length-1)*3) : null;
  // Keep the top of the arched rail exactly on the standing-height datum.
  const stations = arc ? arc.map(({y,z},i) => {
    const j = Math.min(Math.floor(i/3),spine.length-2), t = i/3-j;
    const blend = k => (1-t)*spine[j][k]+t*spine[j+1][k];
    return [y,Math.min(2240,z),blend(2),blend(3)];
  }) : spine;
  function strip(finish, profile) {
    surface(g,1,finish,stations.map(([y,z,w,a]) => profile.map(([t,d]) => [
      t*w, y-d*Math.sin(a), z-d*Math.cos(a),
    ])));
  }
  strip('shadow',[[-1.22,37],[-1.04,4],[-.9,3],[.9,3],[1.04,4],[1.22,37]]);
  strip('plate',hero
    ? [[-1,6],[-.97,4],[-.85,2],[-.5,.6],[0,0],[.5,.6],[.85,2],[.97,4],[1,6]]
    : [[-1,5],[0,0],[1,5]]);
  // Rolled front edge, with a short overhang sheltering the lens gasket.
  surface(g,1,'shadow',[
    [[-37,-180,2120],[-23,-188,2117],[0,-191,2120],[23,-188,2117],[37,-180,2120]],
    [[-41,-206,2128],[-31,-210,2128],[0,-211,2128],[31,-210,2128],[41,-206,2128]],
    [[-39,-214,2136],[-31,-217,2137],[0,-218,2138],[31,-217,2137],[39,-214,2136]],
  ]);
  if (hero) {
    for (const s of [-1,1]) {
      // Recessed release tabs and a pair of small countersunk screws.
      const release = fitting(g,s,[27,-168,2203],[.08,-.59,.81]);
      release.plate('shadow',[[-10,0],[-6,-5],[10,-5],[10,5],[-10,5]],1.3,5,1);
      release.plate('plate',[[-8,0],[-5,-3],[8,-3],[8,3],[-8,3]],2.1,1.3,.9);
      release.bolt(-4,0,2.5,2.4);
      const screw = fitting(g,s,[29,-214,2139],[.11,-.95,.31]);
      screw.bolt(0,0,1.8,3.4);
    }
    const lip = fitting(g,1,[0,-217,2139],[0,-.94,.34]);
    lip.plate('shadow',[[-17,-2.5],[17,-2.5],[12,2.5],[-12,2.5]],.8,4);
  }
}

function temple(g,s,hero) {
  // Bridge from the stepped lens seat to the rear of the skull. The
  // undercut on the lower edge makes room for the jaw and its filtered port.
  panel(g,s,hero,[
    [[76,-140,1998],[94,-124,1983],[112,-96,1968],[124,-67,1969],
     [129,-38,1980],[126,-5,1991],[114,28,1996],[87,68,2000],[44,95,2000],[0,101,1999]],
    [[90,-132,2056],[108,-116,2041],[122,-91,2023],[132,-62,2027],
     [135,-33,2031],[133,5,2034],[121,46,2040],[92,80,2040],[44,100,2037],[0,104,2036]],
    [[95,-128,2073],[110,-110,2063],[122,-87,2051],[130,-60,2056],
     [134,-29,2060],[131,10,2066],[119,48,2075],[88,82,2080],[42,97,2081],[0,99,2082]],
    [[97,-128,2108],[106,-111,2109],[113,-89,2110],[119,-60,2110],
     [122,-29,2115],[117,10,2126],[103,46,2137],[78,71,2147],[42,82,2157],[0,83,2160]],
    [[88,-117,2135],[99,-102,2135],[103,-83,2137],[109,-56,2137],
     [109,-27,2140],[101,9,2149],[89,42,2161],[71,60,2170],[41,70,2177],[0,70,2181]],
  ]);
}

function mandible(g,s,hero) {
  // Sealed chin, tucked under the lens. Carry the line of the lower gasket
  // into the rising jaw on each side and wrap it under the neck.
  panel(g,s,hero,[
    [[0,-116,1914],[18,-114,1914],[33,-109,1917],[51,-100,1924],
     [67,-88,1933],[76,-72,1943],[84,-49,1957],[89,-26,1967],[87,-2,1974]],
    [[0,-157,1900],[19,-155,1900],[37,-150,1901],[57,-135,1906],
     [77,-112,1919],[93,-88,1936],[103,-60,1950],[108,-32,1961],[103,0,1969]],
    [[0,-189,1898],[20,-186,1899],[40,-177,1905],[61,-157,1917],
     [81,-136,1931],[99,-113,1949],[112,-85,1961],[121,-53,1971],[118,-6,1986]],
    [[0,-198,1909],[21,-197,1912],[43,-190,1920],[65,-169,1936],
     [86,-147,1959],[103,-121,1975],[119,-92,1993],[129,-58,2003],[128,-8,2016]],
    [[0,-202,1916],[22,-202,1919],[45,-192,1929],[67,-171,1949],
     [87,-148,1977],[105,-124,1989],[120,-95,2003],[130,-63,2011],[129,-12,2026]],
    [[0,-188,1919],[20,-187,1931],[46,-171,1951],[60,-156,1972],
     [76,-141,2000],[94,-118,2010],[108,-90,2020],[118,-58,2027],[117,-10,2040]],
  ],'shadow','edge');
}

// Flush plates and fasteners share a tangent plane. Express each contour
// from the face of the fitting so it stays registered on a sloping shell.
function fitting(g,s,origin,direction) {
  const normal = new Vector3(...direction).normalize();
  const right = new Vector3(-normal.y,normal.x,0).normalize();
  const up = new Vector3().crossVectors(normal,right);
  const point = (u,v,d) => new Vector3(...origin).addScaledVector(right,u)
    .addScaledVector(up,v).addScaledVector(normal,d).toArray();
  function plate(finish,shape,d,depth,bevel=0) {
    const ring = (z,k) => [...shape,shape[0]].map(([u,v]) => point(k*u,k*v,z));
    const wall = ring(d-bevel,1);
    surface(g,s,finish,[ring(d-depth,1),wall],true);
    const top = bevel ? ring(d,1-bevel/35) : wall;
    if (bevel) surface(g,s,finish,[wall,top],true);
    // Convex outlines, wound counterclockwise when viewed from outside.
    const vertices = top.slice(0,-1);
    const indices = [];
    for (let i=2; i<vertices.length; i++) indices.push(0,i-1,i);
    shell(g,s,finish,vertices,indices);
  }
  function disc(finish,u,v,r,d,depth=2,count=16) {
    const center = h => {
      const [x,y,z] = point(u,v,h);
      return [s*x*.001,y*.001,z*.001];
    };
    rod(g,finish,center(d-depth),center(d),r*.001,count);
  }
  function bolt(u,v,d,r=4) {
    disc('rubber',u,v,r,d,7,12);
    disc('edge',u,v,r*.72,d+.55,1,12);
    disc('shadow',u,v,r*.35,d+.8,.5,6);
  }
  return {plate,disc,bolt};
}

function cheek(g,s,hero) {
  // Deep cheek plates rise from the chin to the temple on either side of
  // the glass. Their lower rear corners form the front walls of the vents.
  panel(g,s,hero,[
    [[81,-145,1988],[93,-137,1983],[109,-118,1973],[123,-99,1967],[130,-80,1969]],
    [[84,-144,2003],[98,-139,1997],[115,-121,1988],[130,-98,1985],[136,-75,1992]],
    [[91,-138,2034],[102,-135,2031],[116,-116,2024],[130,-90,2016],[137,-68,2013]],
    [[97,-136,2056],[107,-130,2051],[117,-112,2046],[126,-93,2035],[130,-76,2020]],
  ],'plate','shadow',2);
  const stud = fitting(g,s,[108,-128,1998],[.71,-.7,-.06]);
  stud.disc('shadow',0,0,11,4,9,hero ? 20 : 8);
  if (hero) {
    stud.disc('rubber',0,0,9,5,2,20);
    stud.bolt(0,0,6,7);
    stud.bolt(1,37,-1,5);
    stud.plate('shadow',[[-10,11],[9,11],[10,13],[-10,13]],1.8,5);
  }
  // Replaceable slotted cartridge with a canted leading edge.
  const filter = fitting(g,s,[132,-35,2002],[1,-.07,-.18]);
  filter.plate('shadow',[[-24,-25],[19,-15],[35,-6],[37,15],[29,26],[9,26],[-38,13]],4,17);
  if (!hero) return;
  filter.plate('rubber',[[-21,-21],[17,-12],[32,-4],[33,13],[27,22],[10,22],[-34,11]],5,3);
  for (let i=0; i<6; i++) {
    const x = i*8-17;
    filter.plate('shadow',[[x,-13+i*2],[x+3,-12+i*2],[x-5,12+i*1.3],[x-8,11+i*1.3]],6,2);
  }
  filter.plate('plate',[[-11,-18],[-6,-17],[-19,15],[-24,14]],7,3,1);

  // Cam rail under the brim and the two exposed pivots for its latch.
  const rail = fitting(g,s,[122,-74,2086],[.94,-.31,.25]);
  rail.plate('shadow',[[-36,-12],[-30,-17],[31,10],[34,16],[28,22],[-35,-4]],2,14,1);
  rail.plate('edge',[[-27,-12],[24,9],[25,13],[-28,-9]],3,2);
  rail.plate('rubber',[[-24,-10],[21,9],[21,11],[-24,-8]],3.6,1);
  rail.bolt(-29,-10,4,4.5);
  rail.bolt(27,14,4,4.5);
  rail.bolt(-30,5,1,4);

  const jaw = fitting(g,s,[75,-155.5,1942],[.78,-.62,-.1]);
  jaw.plate('shadow',[[-20,-12],[-14,-17],[24,8],[20,14]],2,11);
  jaw.plate('plate',[[-17,-12],[-14,-15],[21,8],[18,12]],3,2);
  jaw.plate('rubber',[[-13,-11],[-11,-12],[17,7],[16,9]],3.8,2);
  jaw.bolt(-24,-14,2,5);
  const gasket = fitting(g,s,[65,-162,1960],[.6,-.71,.38]);
  for (let i=0; i<3; i++) {
    const x = 5*i;
    gasket.plate('shadow',[[x-7,-5],[x-5,-5],[x-10,3],[x-12,3]],1,7);
  }
}

function receiver(g,s,hero) {
  // Low-profile comms housing nesting into the rear quarter of the shell.
  const {plate,disc,bolt} = fitting(g,s,[110,58,2041],[.837,.547,.05]);
  const housing = [[-41,-19],[-29,-35],[21,-35],[40,-20],[46,10],[23,36],
    [7,46],[-9,46],[-32,32],[-41,17]];
  plate('shadow',housing,5,29,hero ? 2 : 0);
  plate('plate',housing.map(([x,y]) => [.92*x,.91*y]),13,9,hero ? 3 : 0);
  if (!hero) return;
  plate('shadow',[[-30,-16],[-21,-23],[16,-23],[32,-10],[32,9],[10,30],
    [-4,30],[-28,13]],14,2,1);
  plate('rubber',[[-26,-15],[-18,-19],[12,-19],[27,-9],[27,9],[9,26],
    [-2,26],[-24,12]],14.7,1.5);
  disc('shadow',1,0,18,15,2,20);
  disc('plate',1,0,15,15.7,1,20);
  plate('edge',[[10,-25],[18,-25],[27,-17],[27,-12],[-6,22],[-14,22],[-22,14],[-22,9]],18,6,1.8);
  plate('plate',[[13,-23],[22,-15],[-10,19],[-18,11]],19,2,1);
  bolt(-11,12,20,5);
  bolt(15,-15,20,4);
  bolt(-28,-19,14,3);
  bolt(29,14,14,3);
  bolt(0,35,14,3);
}

function latch(g,hero) {
  const {plate,disc} = fitting(g,1,[0,108,2082],[0,1,0]);
  disc('shadow',0,0,27,4,8,hero ? 40 : 10);
  disc('plate',0,0,23,6,3,hero ? 40 : 10);
  if (hero) {
    disc('rubber',0,0,22,7,2,40);
    disc('edge',0,0,19,8,2,40);
    disc('plate',0,0,18,8.6,1,40);
    plate('shadow',[[-8,-3],[8,-3],[8,24],[5,33],[-5,33],[-8,24]],10,14,2);
    plate('edge',[[-4,2],[4,2],[4,26],[-4,26]],11,2,1);
    plate('copper',[[-3,18],[3,18],[3,22],[-3,22]],11.3,.8);
    plate('shadow',[[-39,39],[39,39],[39,41],[-39,41]],-2,6);
    for (const s of [-1,1]) {
      const port = fitting(g,s,[54,92,2116],[.26,.96,.13]);
      port.disc('shadow',0,0,13,3,13,24);
      port.disc('plate',0,0,10,4,2,24);
      port.bolt(0,0,5,6);
      const catchPlate = fitting(g,s,[33,105.5,2021],[.28,.95,-.12]);
      catchPlate.plate('rubber',[[-17,1],[13,-5],[16,-1],[-16,6]],1.4,7);
      catchPlate.plate('plate',[[-13,1],[12,-3],[13,-1],[-13,4]],2,3);
      catchPlate.bolt(-19,2,.7,3.5);
    }
  }
  // Heel of the latch spans the seam between the side plates.
  panel(g,1,hero,[
    [[70,78,2002],[36,98,1994],[0,104,1992],[-36,98,1994],[-70,78,2002]],
    [[74,85,2031],[41,105,2029],[0,110,2029],[-41,105,2029],[-74,85,2031]],
    [[68,85,2038],[39,104,2038],[0,108,2038],[-39,104,2038],[-68,85,2038]],
  ],'shadow');
}

function lining(g,hero) {
  const seal = [[1.86,.089,.092]];
  if (hero) {
    for (let i=0; i<8; i++) {
      const z = 1.88+i*.013;
      seal.push([z,.091,.091,0,-.011],[z+.003,.095,.095,0,-.011],[z+.011,.094,.094,0,-.011]);
    }
  }
  seal.push([2.01,.097,.096,0,-.011]);
  loft(g,'rubber',seal,hero ? 32 : 10);
  loft(g,'shadow',[
    [1.907,.044,.056,0,-.121,1],[1.927,.064,.087,0,-.085,1],
    [1.949,.082,.11,0,-.056,1],
    [1.975,.102,.115,0,-.038,1],[1.988,.11,.126,0,-.042,1],
    [1.997,.119,.132,0,-.039,1],
    [2.034,.123,.138,0,-.037,1],[2.102,.121,.137,0,-.038,1],
    [2.139,.108,.131,0,-.041,1],[2.174,.092,.112,0,-.044,1],
    [2.204,.061,.083,0,-.042,1],[2.223,.034,.045,0,-.044,1],
  ],hero ? 40 : 12);
}

export function helmet(g,detail) {
  const hero = detail === 'hero';
  lining(g,hero);
  faceShield(g,hero);
  crest(g,hero);
  latch(g,hero);
  for (const s of [-1,1]) {
    dome(g,s,hero);
    temple(g,s,hero);
    mandible(g,s,hero);
    cheek(g,s,hero);
    receiver(g,s,hero);
  }
}

import {
  BufferGeometry, CatmullRomCurve3, ExtrudeGeometry, Float32BufferAttribute,
  MathUtils, Mesh, Shape, TubeGeometry, Vector2, Vector3,
} from 'three';
import { loft, material, rod } from './kit.mjs';

const sides = [-1,1];
const mirror = row => [...row.slice(1).reverse().map(([x,y,z]) => [-x,y,z]), ...row];
const mm = point => point.map(v => .001*v);

// Each row traces the outside of a formed plate, from left to right and
// crown to hem in mm. The bevel follows the bent edge, even over the flanks.
function shell(g, finish, rows, thickness, bevel, reverse=false) {
  const width = rows[0].length, height = rows.length;
  const coordinates = [], normals = [], indices = [];
  const p = rows.flat().map(point => new Vector3(...point));
  const n = [], inset = [], back = [];
  const order = reverse ? -1 : 1;
  // Only the belt spans both sides of the body. Its walls turn inward radially.
  const wrap = p.some(v => v.y>0) && p.some(v => v.y<0);
  function vertex(point,normal) {
    coordinates.push(...point.toArray());
    normals.push(...normal.toArray());
    return coordinates.length/3-1;
  }
  function quad(a,b,c,d) {
    if (reverse) indices.push(a,c,b,a,d,c);
    else indices.push(a,b,c,a,c,d);
  }
  for (let i=0; i<p.length; i++) {
    const x = i%width, z = Math.floor(i/width);
    const left = x===0, right = x===width-1, top = z===0, bottom = z===height-1;
    const u = p[right?i:i+1].clone().sub(p[left?i:i-1]).normalize();
    const v = p[bottom?i:i+width].clone().sub(p[top?i:i-width]).normalize();
    n.push(new Vector3().crossVectors(v,u).normalize().multiplyScalar(order));
    const delta = u.multiplyScalar((left-right)*bevel).addScaledVector(v,(top-bottom)*bevel);
    inset.push(p[i].clone().add(delta));
    vertex(inset[i],n[i]);
    const inward = wrap ? new Vector3(-p[i].x,-p[i].y,0).normalize() :
      new Vector3(0,-Math.sign(p[i].y),0);
    back.push(p[i].clone().addScaledVector(inward,thickness));
    vertex(back[i],n[i].clone().negate());
    if (!right && !bottom) {
      const a = 2*i, b = a+2*width;
      quad(a,b,b+2,a+2);
      quad(a+1,a+3,b+3,b+1);
    }
  }
  const rim = [];
  for (let i=0; i<width; i++) rim.push(i);
  for (let i=1; i<height; i++) rim.push((i+1)*width-1);
  for (let i=p.length-2; i>=p.length-width; i--) rim.push(i);
  for (let i=height-2; i>0; i--) rim.push(i*width);
  for (let k=0; k<rim.length; k++) {
    const a = rim[k], b = rim[(k+1)%rim.length];
    const tangent = p[b].clone().sub(p[a]);
    const side = tangent.clone().cross(back[a].clone().sub(p[a]).add(back[b]).sub(p[b]))
      .normalize().multiplyScalar(order);
    const edge = i => {
      const lip = p[i].clone().addScaledVector(n[i],-bevel);
      const j = vertex(lip,side);
      vertex(back[i],side);
      if (bevel) {
        const chamfer = n[i].clone().add(side).normalize();
        vertex(inset[i],chamfer);
        vertex(lip,chamfer);
      }
      return j;
    };
    const i = edge(a), j = edge(b);
    quad(i,j,j+1,i+1);
    if (bevel) quad(i+2,j+2,j+3,i+3);
  }
  const geometry = new BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position',new Float32BufferAttribute(coordinates,3));
  geometry.setAttribute('normal',new Float32BufferAttribute(normals,3));
  geometry.scale(.001,.001,.001);
  g.add(new Mesh(geometry,material(finish)));
}

// Machined inserts sit on the front (-Y) or rear (+Y) of the carrier.
function insert(g, finish, y, thickness, outline, bevel=1) {
  const shape = new Shape(outline.map(([x,z]) => new Vector2(x,z)));
  const geo = new ExtrudeGeometry(shape,{
    depth:thickness-bevel*2, bevelEnabled:bevel>0,
    bevelSize:bevel, bevelThickness:bevel, bevelSegments:1,
  });
  const back = y>0;
  geo.rotateX(Math.PI/2);
  if (back) geo.rotateZ(Math.PI);
  geo.translate(0,y+(back?-1:1)*(thickness-bevel),0);
  geo.scale(.001,.001,.001);
  g.add(new Mesh(geo,material(finish)));
}

function abdomen(g, hero) {
  const upper = [
    [[0,-207,1499],[43,-202,1502],[64,-194,1509],[115,-160,1540],[141,-130,1523]],
    [[0,-206,1466],[38,-201,1466],[62,-191,1454],[109,-157,1492],[131,-136,1510]],
  ];
  const belly = [
    [[0,-213,1471],[40,-207,1471],[63,-198,1457],[106,-166,1490],[131,-141,1511]],
    [[0,-205,1433],[21,-203,1433],[51,-198,1420],[85,-180,1443],[108,-160,1459]],
    [[0,-196,1402],[37,-194,1402],[47,-192,1394],[67,-181,1385],[82,-170,1384]],
    [[0,-188,1354],[34,-185,1354],[49,-181,1349],[60,-174,1336],[70,-165,1334]],
    [[0,-182,1251],[33,-179,1251],[41,-176,1256],[51,-171,1270],[57,-165,1276]],
    [[0,-179,1215],[29,-177,1215],[39,-174,1216],[47,-170,1219],[51,-164,1222]],
  ];
  shell(g,'rubber',upper.map(mirror),55,hero?2:0);
  if (hero) {
    const lining = belly.map(row => mirror(row.map(([x,y,z]) => [x*1.075,y+8,z])));
    shell(g,'rubber',lining,47,4);
  }
  shell(g,'plate',belly.map(mirror),hero?14:51,hero?3:0);
  insert(g,'rubber',-207,17,[[-39,1405],[-21,1433],[21,1433],[39,1405],[33,1366],[-33,1366]],hero?1.6:0);
  if (!hero) return;
  // Faceted apron projecting below the shallow cooling scoop.
  shell(g,'plate',[
    [[0,-201,1363],[26,-199,1363],[39,-196,1364],[52,-186,1372]],
    [[0,-200,1357],[28,-198,1357],[39,-195,1358],[54,-185,1361]],
    [[0,-192,1261],[23,-190,1261],[36,-187,1261],[46,-179,1277]],
    [[0,-191,1250],[20,-189,1250],[35,-186,1251],[42,-180,1261]],
  ].map(mirror),12,1.6);
  // Overlapping swept lips leave a black throat between vanes.
  for (let i=0; i<4; i++) {
    const z = 1370+10*i, w = 30+i*1.3;
    shell(g,i===3?'plate':'edge',[
      [[0,-212,z+7],[w-3,-209,z+9],[w,-208,z+10]],
      [[0,-214,z+3],[w-3,-212,z+6],[w,-209,z+7]],
      [[0,-211,z],[w-3,-209,z+4],[w,-208,z+5]],
    ].map(mirror),6,.6);
  }
  insert(g,'shadow',-209,5,[[-29,1412],[-17,1429],[17,1429],[29,1412]],1);
  insert(g,'rubber',-184,11,[[-12,1218],[-10,1229],[10,1229],[12,1218]],.8);
  insert(g,'shadow',-185,5,[[-7,1220],[-7,1227],[7,1227],[7,1220]],.5);
  for (const s of sides) {
    // Return crease along the angled cheeks of the air scoop.
    shell(g,'shadow',[
      [[s*38,-199,1406],[s*53,-191,1396],[s*78,-174,1379]],
      [[s*38,-199,1403],[s*53,-191,1393],[s*78,-173,1376]],
    ],8,.6,s<0);
    shell(g,'copper',[
      [[s*37,-200,1408],[s*53,-192,1398],[s*70,-180,1385]],
      [[s*37,-200,1406],[s*53,-192,1396],[s*70,-180,1383]],
    ],5,.4,s<0);
    const clamp = [
      [[62,-198,1461],[94,-178,1486],[120,-155,1506]],
      [[64,-200,1456],[95,-180,1481],[121,-157,1501]],
    ];
    shell(g,'edge',clamp.map(row => row.map(([x,y,z]) => [s*x,y,z])),6,1,s<0);
    for (const [x,y,z] of [[73,-192,1468],[111,-163,1497]]) {
      rod(g,'rubber',mm([s*x,y+10,z]),mm([s*x,y-2,z]),.0038,8);
      rod(g,'edge',mm([s*x,y+2,z]),mm([s*x,y-3,z]),.0022,6);
    }
  }
}

function pelvis(g, hero) {
  const front = [
    [[0,-178,1209],[28,-175,1209],[49,-171,1208],[57,-163,1198]],
    [[0,-184,1191],[30,-181,1191],[54,-173,1186],[75,-158,1178]],
    [[0,-190,1168],[40,-185,1168],[72,-170,1155],[94,-146,1150]],
    [[0,-188,1129],[36,-184,1129],[64,-169,1119],[77,-150,1111]],
    [[0,-174,1065],[25,-171,1067],[45,-158,1069],[57,-142,1070]],
    [[0,-148,1028],[18,-146,1029],[31,-138,1033],[41,-126,1038]],
    [[0,-115,1005],[14,-114,1006],[20,-111,1008],[29,-104,1013]],
    [[0,-70,997],[12,-70,998],[17,-67,1000],[25,-63,1007]],
  ];
  const seat = [
    [[0,150,1255],[63,146,1255],[96,143,1256],[156,121,1257],[181,102,1258]],
    [[0,160,1210],[75,151,1209],[90,148,1210],[166,118,1212],[207,83,1210]],
    [[0,163,1204],[75,154,1203],[90,151,1204],[162,120,1207],[204,84,1205]],
    [[0,178,1140],[61,174,1135],[105,163,1125],[143,127,1137],[154,109,1149]],
    [[0,179,1094],[55,173,1090],[90,162,1079],[113,135,1079],[125,113,1091]],
    [[0,177,1088],[55,171,1084],[90,159,1073],[112,132,1073],[122,112,1085]],
    [[0,158,1044],[50,155,1044],[89,144,1045],[100,131,1045],[106,107,1053]],
  ];
  const compact = rows => rows.filter((row,i) => i%2===0 || i===rows.length-1);
  shell(g,'plate',(hero?front:compact(front)).map(mirror),50,hero?3:0);
  shell(g,'plate',(hero?seat:compact(seat)).map(mirror),29,hero?4:0,true);
  if (!hero) return;
  shell(g,'shadow',[
    [[0,-181,1208],[43,-176,1208],[56,-170,1200],[92,-153,1157]],
    [[0,-190,1192],[33,-187,1192],[40,-186,1188],[87,-165,1142]],
  ].map(mirror),8,1.4);
  shell(g,'plate',[
    [[0,-184,1206],[43,-179,1206],[53,-174,1201],[93,-156,1154]],
    [[0,-192,1195],[38,-188,1195],[44,-187,1191],[89,-166,1147]],
  ].map(mirror),6,1.5);
  for (const s of sides) {
    const seam = [
      [[179,107,1251],[191,99,1230],[201,92,1214]],
      [[170,115,1251],[181,109,1230],[194,98,1206]],
    ];
    shell(g,'shadow',seam.map(row => row.map(([x,y,z]) => [s*x,y,z])),6,1.2,s>0);
  }
}

const pivots = [1266,1325,1384];

// Tapered leaves are pinned between the floating spinal couplers and the
// belt. The slides nest under the next plate when the back straightens.
function spine(base, leaves, hero) {
  if (!hero) insert(base,'rubber',142,29,[[-17,1238],[-17,1456],[17,1456],[17,1238]],0);
  insert(base,'shadow',159,34,[[-29,1221],[-63,1254],[-19,1257],[19,1257],[63,1254],[29,1221]],hero?1.5:0);
  for (const [i,z] of pivots.entries()) {
    const g = leaves[i], y = [147,144,146][i];
    if (hero) {
      // Each cuff reaches underneath the next one even when the side
      // pins lift away from the lining at the outside of a bend.
      const folds = [[70,0],[58,0],[54,4],[50,0],[46,4],[42,0],[-14,0]];
      shell(g,'rubber',folds.map(([dz,r]) => mirror([
        [0,127+r,z+dz],[39,126+r,z+dz],[85,119+r,z+dz],[115,105+r,z+dz],
      ])),54,1,true);
      // The far socket travels inwards as well as up. Rake the rails
      // towards the lining so their tips stay inside the next socket.
      shell(g,'rubber',[
        [[-17,111,z+76],[17,111,z+76]],
        [[-17,140,z+48],[17,140,z+48]],
        [[-17,140,z-18],[17,140,z-18]],
      ],37,1,true);
      for (const s of sides) {
        rod(g,'steel',mm([s*9,141,z+50]),mm([s*9,114,z+77]),.004,8);
      }
    }
    insert(g,'plate',y+6,29,[
      [-14,z-4],[14,z-4],[16,z+31],[27,z+41],[22,z+53],[-22,z+53],[-27,z+41],[-16,z+31],
    ],hero?2:0);
    if (hero) {
      insert(g,'shadow',y+8,5,[[-10,z+7],[10,z+7],[10,z+32],[-10,z+32]],1);
      insert(g,'edge',y+9,4,[[-5,z+10],[5,z+10],[5,z+31],[-5,z+31]],.8);
      rod(g,'rubber',mm([-22,y-9,z]),mm([22,y-9,z]),.009,10);
    }
    for (const s of sides) {
      const leaf = [
        [[s*22,y-2,z+54],[s*40,149,z+48],[s*77,144,z+19],[s*103,138,z+11]],
        [[s*19,y-1,z+36],[s*37,147,z+21],[s*75,146,z-1],[s*97,138,z-6]],
      ];
      shell(g,'plate',leaf,15,hero?2:0,s>0);
      if (!hero) continue;
      shell(g,'edge',[
        [[s*29,y+2,z+46],[s*45,152,z+35],[s*83,148,z+10],[s*97,142,z+6]],
        [[s*27,y+2,z+40],[s*43,151,z+28],[s*81,148,z+5],[s*96,142,z+2]],
      ],8,.9,s>0);
      shell(g,'shadow',[
        [[s*18,y-8,z+17],[s*43,137,z+28],[s*97,131,z+56]],
        [[s*20,y-8,z+5],[s*46,136,z+16],[s*103,130,z+47]],
      ],12,1.8,s>0);
      rod(g,'shadow',mm([s*103,91,z+6]),mm([s*103,140,z+6]),.01,12);
      rod(g,'plate',mm([s*99,99,z+52]),mm([s*99,134,z+52]),.007,10);
      rod(g,'edge',mm([s*99,126,z+52]),mm([s*99,135,z+52]),.004,8);
      rod(g,'plate',mm([s*18,119,z+11]),mm([s*18,141,z+11]),.008,10);
      rod(g,'edge',mm([s*18,132,z+11]),mm([s*18,143,z+11]),.004,8);
      rod(g,'edge',mm([s*103,136,z+6]),mm([s*103,142,z+6]),.0065,10);
      rod(g,'rubber',mm([s*103,139,z+6]),mm([s*103,143,z+6]),.003,6);
      rod(g,'plate',mm([s*16,y-6,z+40]),mm([s*30,y-6,z+40]),.009,10);
      rod(g,'steel',mm([s*29,y-6,z+40]),mm([s*32,y-6,z+40]),.005,8);
    }
  }
  if (!hero) return;
  insert(base,'plate',161,29,[[-14,1226],[-29,1242],[-17,1269],[17,1269],[29,1242],[14,1226]],2);
  insert(base,'plate',162,5,[[-9,1232],[-18,1243],[-12,1259],[12,1259],[18,1243],[9,1232]],1);
  insert(base,'rubber',164,6,[[-8,1238],[-12,1246],[12,1246],[8,1238]],.8);
  for (const s of sides) {
    for (const x of [38,47]) {
      rod(base,'rubber',mm([s*x,154,1249]),mm([s*x,161,1249]),.0038,8);
      rod(base,'edge',mm([s*x,158,1249]),mm([s*x,162,1249]),.0022,6);
    }
  }
}

function belt(g, hero, s) {
  // The waist opens up between the high rear saddle and the front V.
  const band = [
    [[52,-174,1228],[97,-164,1285],[154,-134,1352],[189,-85,1399],[201,-47,1423],
      [202,9,1444],[191,65,1450],[167,99,1454],[134,126,1455],[88,138,1450]],
    [[65,-174,1204],[108,-163,1253],[164,-130,1316],[196,-88,1364],[208,-44,1389],
      [209,13,1408],[198,62,1412],[172,99,1414],[138,126,1414],[89,139,1412]],
    [[97,-153,1164],[132,-145,1204],[173,-119,1249],[198,-84,1284],[209,-46,1315],
      [210,15,1341],[198,64,1356],[177,98,1366],[142,127,1369],[93,138,1368]],
  ];
  const flank = (finish,rows,d,b) => shell(g,finish,
    rows.map(row => row.map(([x,y,z]) => [s*x,y,z])),d,b,s<0);
  flank('plate',band,22,hero?3:0);
  flank('shadow',[
    [[77,-165,1183],[95,-159,1179]],
    [[88,-158,1145],[101,-152,1146]],
    [[108,-163,1041],[119,-157,1042]],
    [[111,-152,1030],[122,-147,1031]],
    [[110,-83,1022],[120,-78,1023]],
  ],16,hero?1.8:0);
  if (!hero) return;
  flank('copper',[
    [[93,-159,1138],[95,-159,1138]],
    [[110,-164,1052],[112,-164,1052]],
  ],4,.5);
  flank('shadow',[
    [[53,-176,1225],[96,-167,1281],[152,-137,1349],[190,-88,1396],[204,-49,1420]],
    [[58,-178,1216],[102,-168,1273],[157,-139,1341],[193,-90,1386],[206,-51,1408]],
  ],8,1.4);
  flank('shadow',[
    [[102,-168,1273],[110,-166,1265],[124,-159,1237],[137,-146,1211]],
    [[98,-169,1270],[106,-168,1262],[120,-159,1234],[133,-148,1208]],
  ],6,.8);
  flank('copper',[
    [[106,-169,1277],[155,-140,1342],[191,-91,1390]],
    [[107,-170,1275],[156,-141,1340],[192,-92,1388]],
  ],6,.45);
  flank('shadow',[
    [[185,85,1449],[157,117,1450],[139,128,1450],[122,134,1450],[119,135,1450]],
    [[192,81,1364],[164,114,1367],[148,125,1369],[131,132,1370],[122,135,1371]],
  ],12,1.7);
  flank('plate',[
    [[184,88,1449],[160,117,1450],[133,133,1450],[125,136,1450]],
    [[192,83,1364],[167,115,1367],[140,132,1369],[129,136,1371]],
  ],10,2);
  for (const z of [1381,1436]) {
    rod(g,'rubber',mm([s*131,127,z]),mm([s*134,137,z]),.005,8);
    rod(g,'edge',mm([s*133,134,z]),mm([s*135,138,z]),.0028,6);
  }
}

// Braided muscles dive under the upper thigh cap and into the backplate.
function tendons(g, hero, s) {
  for (const [r,path] of [
    [15,[[177,23,1312],[198,28,1283],[207,17,1249],[218,-14,1219],[220,-54,1198],[201,-69,1169],[185,-75,1152],[159,-78,1138]]],
    [16,[[124,102,1179],[158,112,1147],[184,109,1117],[214,88,1096],[221,44,1076],[202,19,1058],[153,7,1060]]],
  ]) {
    const line = new CatmullRomCurve3(path.map(([x,y,z]) => new Vector3(.001*s*x,.001*y,.001*z)));
    g.add(new Mesh(new TubeGeometry(line,hero?21:6,r*.001,hero?12:5),material('copper')));
    if (!hero) continue;
    for (const t of [.14,.56]) {
      const a = line.getPointAt(t-.035), b = line.getPointAt(t+.035);
      rod(g,'shadow',a.toArray(),b.toArray(),.001*(r+2),12);
      a.lerp(b,.68);
      rod(g,'edge',a.toArray(),b.toArray(),.001*(r+2.5),12);
    }
  }
}

function hip(g, hero, s, leaves) {
  // A closed shroud carries the belt down to the lateral hip pivot.
  const shroud = [
    [1.236,.024,.036,s*.175,.061,.62],
    [1.257,.034,.056,s*.177,.065,.54],
    [1.304,.038,.062,s*.171,.061,.54],
    [1.355,.024,.059,s*.167,.051,.62],
    [1.376,.018,.035,s*.159,.036,.62],
  ];
  loft(leaves[1],'shadow',shroud,hero?20:8);
  // The lower two leaf pivots share a saddle under overlapping cheek plates.
  const guard = (group,finish,rows,d,b) => shell(group,finish,
    rows.map(row => row.map(([x,y,z]) => [s*x,y,z])),d,b,s>0);
  guard(leaves[1],'shadow',[
    [[95,130,1351],[132,124,1358],[170,108,1352]],
    [[95,131,1260],[137,127,1251],[179,112,1248]],
  ],24,hero?2:0);
  if (!hero) return;
  for (let i=0; i<2; i++) {
    const z = pivots[i]+6;
    guard(leaves[i],'plate',[
      [[112,132,z+16],[138,132,z+22],[178,122,z+18],[192,109,z+9]],
      [[108,133,z],[138,135,z-4],[176,128,z-8],[197,103,z-15]],
      [[115,132,z-11],[136,134,z-19],[175,127,z-26],[197,102,z-26]],
    ],18,1.8);
    rod(leaves[i],'rubber',mm([s*129,126,z]),mm([s*129,135,z]),.005,8);
    rod(leaves[i],'plate',mm([s*129,134,z]),mm([s*129,136,z]),.003,6);
  }
  const hub = (finish,x,r,len,segments=20) =>
    rod(g,finish,mm([s*(x-len),47,1282]),mm([s*x,47,1282]),r*.001,segments);
  hub('plate',216,32,24);
  hub('rubber',217,26,6);
  hub('edge',219,23,6);
  hub('shadow',220,20,6);
  hub('plate',221,16,6,10);
  hub('rubber',222,6,5,6);
  for (const [y,z] of [[80,1259],[17,1254]]) {
    rod(g,'shadow',mm([s*194,y,z]),mm([s*213,y,z]),.011,12);
    rod(g,'edge',mm([s*210,y,z]),mm([s*214,y,z]),.008,10);
    rod(g,'rubber',mm([s*211,y,z]),mm([s*215,y,z]),.0065,8);
  }
}

export function midriff(g,hero,joint,hipZ) {
  // The rack shares the original rigid assembly, batched by finish.
  const moving = hero && joint;
  const base = moving ? joint(g,'Pelvis',0,0,hipZ) : g;
  const leaves = pivots.map((z,i) => moving ? joint(g,'Lumbar '+(i+1),0,.138,z*.001) : g);
  loft(g,'weave',[
    [.970,.044,.054], [.995,.075,.094], [1.038,.154,.129], [1.075,.193,.143],
    [1.145,.217,.146,0,-.006], [1.24,.207,.149,0,-.013], [1.312,.195,.149,0,-.017],
    [1.378,.184,.151,0,-.021], [1.430,.194,.155,0,-.02], [1.54,.19,.145,0,-.01],
  ],hero?36:12);
  abdomen(g,hero);
  pelvis(base,hero);
  spine(base,leaves,hero);
  for (const s of sides) {
    belt(g,hero,s);
    tendons(base,hero,s);
    hip(base,hero,s,leaves);
  }
  if (!moving) return;

  // Undo the chest's ZXY rotation at the seat, within the travel of the
  // belt. Each leaf takes the angle at the midpoint of its third of the
  // bend. Rotating its offset as well opens the slides on the outside.
  const rest = pivots.map(z => new Vector3(0,.138,z*.001-hipZ));
  return () => {
    const pitch = MathUtils.clamp(-g.rotation.x,-.24,.08);
    const yaw = MathUtils.clamp(-g.rotation.z,-.12,.12);
    base.rotation.set(pitch,-g.rotation.y,yaw,'YXZ');
    for (let i=0; i<leaves.length; i++) {
      const leaf = leaves[i];
      leaf.quaternion.identity().slerp(base.quaternion,1-(i+.5)/leaves.length);
      leaf.position.copy(rest[i]).applyQuaternion(leaf.quaternion);
    }
  };
}

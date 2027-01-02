import { BufferGeometry, CatmullRomCurve3, Float32BufferAttribute, Group, MathUtils, Mesh, Vector3 } from 'three';
import { loft, material, rod } from './kit.mjs';
import { gauntlet } from './gauntlet.mjs';
import { glove } from './glove.mjs';

// Cross sections in mm, running from the front lip over the deltoid to the
// back lip. The distal ends of the sections fan out over the next plate.
const mantle = [
  [[183,-67,1860],[177,-57,1882],[170,-40,1903],[166,-20,1917],[163,  5,1924],[164, 31,1916],[166, 53,1893],[171, 68,1866],[178, 77,1835]],
  [[221,-94,1840],[224,-88,1855],[227,-68,1877],[231,-34,1895],[232,  0,1902],[231, 36,1895],[228, 70,1870],[229, 90,1834],[232, 95,1800]],
  [[268,-99,1821],[274,-92,1839],[282,-71,1860],[287,-36,1873],[291, -2,1878],[288, 37,1869],[286, 69,1842],[284, 88,1805],[281, 91,1775]],
  [[302,-89,1801],[309,-82,1819],[311,-61,1828],[313,-36,1838],[315, -6,1843],[314, 29,1833],[313, 61,1813],[310, 78,1782],[304, 82,1757]],
  [[318,-76,1787],[328,-70,1794],[339,-55,1799],[345,-34,1801],[348,-13,1801],[345, 15,1799],[340, 36,1791],[333, 52,1776],[322, 66,1759]],
];
const deltoid = [
  [[225,-77,1833],[233,-82,1835],[264,-66,1842],[282,-34,1849],[287,  0,1850],[282, 35,1846],[266, 62,1832],[243, 77,1815],[219, 73,1801]],
  [[235,-87,1808],[259,-94,1798],[293,-79,1796],[314,-45,1802],[319, -4,1804],[314, 37,1799],[294, 68,1789],[266, 83,1784],[235, 82,1777]],
  [[240,-90,1796],[274,-94,1770],[305,-76,1764],[326,-46,1771],[333, -7,1775],[328, 35,1770],[311, 67,1754],[282, 82,1745],[245, 83,1755]],
  [[243,-92,1784],[286,-94,1746],[315,-75,1720],[338,-45,1733],[347,-11,1739],[344, 30,1734],[330, 56,1720],[308, 76,1732],[256, 84,1740]],
];
const lowerLame = [
  [[261,-71,1779],[274,-81,1782],[296,-65,1783],[310,-43,1785],[315, -4,1789],[309, 33,1782],[300, 58,1775],[273, 75,1770],[239, 68,1754]],
  [[263,-83,1757],[281,-84,1740],[304,-70,1727],[325,-44,1724],[334, -4,1724],[325, 35,1720],[305, 65,1713],[279, 78,1710],[250, 77,1719]],
  [[259,-86,1725],[285,-86,1704],[312,-71,1677],[333,-46,1682],[339, -4,1685],[332, 32,1683],[315, 61,1681],[289, 77,1686],[253, 78,1695]],
  [[254,-86,1707],[282,-88,1664],[312,-73,1624],[339,-48,1628],[346, -6,1631],[343, 25,1632],[330, 51,1629],[300, 71,1638],[267, 76,1657]],
];
const brassard = [
  [[204,-36,1649],[225,-65,1670],[262,-70,1678],[297,-58,1683],[310,-46,1681],[320,-21,1685],[322,  0,1683],[311, 35,1675],[291, 60,1666],[260, 70,1660],[230, 62,1652],[210, 48,1642],[204, 24,1637]],
  [[216,-39,1604],[236,-65,1632],[267,-78,1645],[299,-76,1643],[319,-54,1641],[333,-31,1639],[338, -4,1636],[334, 26,1637],[312, 59,1621],[280, 78,1613],[244, 72,1601],[220, 55,1594],[211, 28,1580]],
  [[228,-36,1562],[245,-68,1578],[279,-84,1586],[316,-78,1584],[340,-63,1584],[347,-37,1581],[350, -4,1580],[345, 31,1571],[328, 58,1564],[298, 74,1556],[260, 68,1548],[237, 50,1549],[227, 27,1555]],
  [[247,-25,1489],[262,-59,1516],[285,-80,1539],[310,-83,1547],[346,-68,1535],[362,-48,1530],[365, -5,1527],[361, 26,1529],[350, 49,1522],[317, 65,1510],[277, 59,1510],[257, 45,1508],[245, 17,1490]],
];

// Grid normals follow the curvature of the shell. Splitting off the bevels
// gives each rolled rim a distinct reflection. Mirror the winding with X.
function grid(g, s, finish, rows, reverse=false) {
  const coords = [], indices = [];
  const n = rows[0].length;
  for (let j=0; j<rows.length; ++j) {
    for (let i=0; i<n; ++i) {
      const p = rows[j][i];
      coords.push(s*p.x*.001,p.y*.001,p.z*.001);
      if (!i || !j) continue;
      const a = j*n+i;
      if ((s<0) !== reverse) indices.push(a-n-1,a-n,a, a-n-1,a,a-1);
      else indices.push(a-n-1,a-1,a, a-n-1,a,a-n);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(coords,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  g.add(new Mesh(geometry,material(finish)));
}

function sample(points, n) {
  return new CatmullRomCurve3(points,false,'catmullrom',.45).getPoints(n);
}

function rim(rows) {
  const loop = [...rows[0],...rows.slice(1).map(r=>r.at(-1)),
    ...rows.at(-1).slice(0,-1).reverse(),...rows.slice(1,-1).reverse().map(r=>r[0])];
  return [...loop,loop[0]];
}

// The triceps crest sits higher than the biceps. Shape the plates and
// brace together before fitting their seams. Grow outboard from the
// shoulder axis to clear the vest, fading out before either joint.
function contour([x,y,z]) {
  const h = z-28*MathUtils.smoothstep(y,-55,55);
  const swell = .088*(MathUtils.smoothstep(h,1490,1560)-MathUtils.smoothstep(h,1595,1690));
  return new Vector3(x+swell*Math.max(0,x-241),y*(1+swell),z);
}

function shell(g, s, hero, profiles, origin, finish='plate') {
  const across = (profiles[0].length-1)*(hero ? 3 : 1);
  const down = (profiles.length-1)*(hero ? 3 : 1);
  const stations = profiles.map(row=>sample(row.map(contour),across));
  const columns = stations[0].map((_,i)=>sample(stations.map(r=>r[i]),down));
  const face = columns[0].map((_,j)=>columns.map(c=>c[j]));
  const center = new Vector3(...origin);
  const inside = face.map(row=>row.map(p=>p.clone().lerp(center,.087)));
  if (hero) {
    // Turn the skirt in over the copper gasket below the outer face.
    const edge = face.pop();
    const edgeStart = face.at(-1);
    const chamfer = edge.map((p,i)=>p.clone().lerp(center,.018));
    const line = edge.map((p,i)=>p.clone().lerp(edgeStart[i],.14).lerp(center,.011));
    grid(g,s,'shadow',[edgeStart,line]);
    grid(g,s,'copper',[line,chamfer]);
    grid(g,s,finish,face);
    face.push(chamfer);
  } else {
    grid(g,s,finish,face);
  }
  grid(g,s,'rubber',inside,true);
  const top = rim(face), bottom = rim(inside);
  if (!hero) {
    grid(g,s,'shadow',[top,bottom],true);
    return;
  }
  const bevel = top.map((p,i)=>p.clone().lerp(bottom[i],.24));
  const seal = top.map((p,i)=>p.clone().lerp(bottom[i],.46));
  grid(g,s,'shadow',[top,bevel],true);
  grid(g,s,'edge',[bevel,seal],true);
  grid(g,s,'shadow',[seal,bottom],true);
  return face;
}

// Locate a seam on the actual triangles, including the diagonal across each
// cell. This keeps the narrow inlays following the arch at shallow angles.
function seam(g, s, face, path, width=1) {
  function point(u,v) {
    const x = u*(face[0].length-1), y = v*(face.length-1);
    const i = Math.floor(x), j = Math.floor(y);
    const a = face[j][i], b = face[j+1][i+1];
    const h = x-i, k = y-j, mid = h>k ? face[j][i+1] : face[j+1][i];
    return a.clone().multiplyScalar(1-Math.max(h,k))
      .addScaledVector(mid,Math.abs(h-k)).addScaledVector(b,Math.min(h,k));
  }
  const samples = [];
  path.slice(1).forEach(([x,y],i)=>{
    const [u,v] = path[i];
    const n = Math.ceil(52*Math.hypot(x-u,y-v));
    for (let j=i ? 1 : 0; j<=n; ++j) samples.push([u+(x-u)*j/n,v+(y-v)*j/n]);
  });
  const trace = samples.map(([u,v])=>point(u,v));
  const strip = samples.map(([u,v],i)=>{
    const across = point(u+.003,v).sub(point(u-.003,v));
    const n = point(u,v+.003).sub(point(u,v-.003)).cross(across).normalize();
    const t = trace[Math.min(i+1,trace.length-1)].clone().sub(trace[Math.max(0,i-1)]);
    const lateral = n.clone().cross(t).normalize();
    return [-1,.37,1].map(w=>trace[i].clone().addScaledVector(lateral,width*w).addScaledVector(n,.45));
  });
  grid(g,s,'rubber',strip.map(r=>r.slice(0,2)));
  grid(g,s,'copper',strip.map(r=>r.slice(1)));
}

function sleeve(g, s, hero) {
  loft(g,'weave',[
    [1.414,.039,.043,s*.323,-.01,1], [1.454,.061,.068,s*.318,-.006,1],
    [1.488,.061,.071,s*.311,-.005,1], [1.549,.059,.071,s*.297,-.002,1],
    [1.635,.06,.07,s*.272,0,1], [1.714,.066,.067,s*.248,0,1],
    [1.77,.075,.077,s*.23,0,1], [1.824,.077,.078,s*.22,0,1],
    [1.862,.055,.047,s*.209], [1.88,.03,.023,s*.197],
  ],hero ? 28 : 8);
  // Flexible coupling under the raised front corner of each shoulder.
  function collar(finish, t, end, radius) {
    const p = u => [s*(.17+.095*u),-.058-.022*u,1.844-.048*u];
    rod(g,finish,p(t),p(end),radius,hero ? 16 : 6);
  }
  collar('copper',0,.94,.0155);
  if (hero) {
    collar('shadow',0,.36,.02);
    collar('edge',.35,.38,.019);
    collar('shadow',.8,1,.019);
    collar('steel',.79,.82,.018);
  }
}

// Outboard tension band sweeps behind the shoulder and seats in the elbow
// cutaway. Its angled face and rear flange bridge the exposed joint seal.
function brace(g, s, hero) {
  const path = [
    [[277, 76,1793],[286, 84,1792],[291, 81,1792],[296, 76,1791]],
    [[304, 81,1728],[316, 86,1727],[322, 84,1726],[329, 72,1724]],
    [[319, 66,1660],[326, 73,1664],[332, 69,1666],[339, 56,1667]],
    [[336, 49,1605],[342, 53,1610],[348, 44,1614],[350, 30,1617]],
    [[355, 18,1554],[362, 19,1561],[365,  8,1566],[363, -7,1574]],
    [[368, -7,1504],[378, -8,1511],[379,-19,1517],[374,-33,1525]],
    [[377,-16,1458],[388,-18,1465],[386,-29,1469],[379,-42,1475]],
    [[373,-17,1424],[384,-19,1424],[381,-28,1424],[375,-39,1424]],
  ];
  const rows = path.map(row=>row.map(contour).reverse());
  grid(g,s,'shadow',rows);
  const back = rows.map(row=>row.map(p=>p.clone().lerp(new Vector3(270,0,p.z),.14)));
  grid(g,s,'rubber',back,true);
  grid(g,s,'shadow',[rim(rows),rim(back)],true);
  if (!hero) return;

  const band = rows.map(row=>row.slice(1,3).map(p=>p.clone().lerp(new Vector3(270,0,p.z),-.007)));
  grid(g,s,'copper',band);
  const front = [
    [[276,-65,1554],[284,-73,1554],[291,-75,1554]],
    [[300,-78,1510],[309,-81,1510],[318,-79,1510]],
    [[318,-81,1472],[327,-80,1472],[336,-77,1472]],
    [[331,-73,1434],[340,-72,1434],[349,-70,1434]],
  ];
  shell(g,s,true,front,[306,0,1470],'copper');
  const rear = [
    [[303, 57,1555],[316, 54,1555],[321, 50,1555]],
    [[318, 76,1512],[334, 73,1512],[341, 69,1512]],
    [[335, 74,1465],[350, 68,1465],[359, 62,1465]],
    [[344, 58,1412],[355, 55,1412],[362, 51,1412]],
    [[340, 42,1402],[350, 40,1402],[357, 36,1402]],
  ];
  shell(g,s,true,rear.map(row=>row.reverse()),[305,0,1480],'shadow');
  // At full flexion the elbow rolls clear of the bracer. Round the exposed
  // end under the rear strap, then carry the folds up under the brassard.
  loft(g,'rubber',[
    [1.388,.012,.013,s*.328,-.006], [1.393,.033,.038,s*.327,-.006],
    [1.404,.048,.056,s*.326,-.006], [1.413,.053,.062,s*.325,-.006],
    [1.418,.051,.060,s*.324,-.006], [1.424,.059,.068,s*.323,-.005],
    [1.428,.059,.069,s*.323,-.005], [1.433,.056,.065,s*.322,-.005],
    [1.439,.064,.074,s*.321,-.005], [1.444,.064,.075,s*.32,-.005],
    [1.450,.061,.069,s*.319,-.005], [1.455,.066,.077,s*.318,-.004],
    [1.460,.066,.078,s*.317,-.004], [1.466,.062,.071,s*.316,-.004],
    [1.472,.066,.078,s*.315,-.004], [1.477,.066,.077,s*.314,-.004],
    [1.483,.062,.072,s*.312,-.004], [1.489,.064,.076,s*.311,-.004],
    [1.494,.063,.075,s*.31,-.004], [1.500,.058,.067,s*.308,-.005],
  ],24);
}

export function arm(shoulder, forearm, hand, side, detail) {
  const hero = detail === 'hero';
  // Align a temporary frame with the shoulder–elbow axis. Attach the plates
  // in rest coordinates before widening them so both pivots stay fixed.
  // The rig batches this frame away before it attaches the forearm.
  const frame = new Group(), upper = new Group();
  frame.position.set(side*.241,0,1.77);
  const elbow = new Vector3(side*.318,-.006,1.454);
  const axis = frame.position.clone().sub(elbow).normalize();
  frame.quaternion.setFromUnitVectors(new Vector3(0,0,1),axis);
  frame.attach(upper);
  frame.scale.set(1.1,1.1,1);
  shoulder.add(frame);
  sleeve(upper,side,hero);
  const biceps = shell(upper,side,hero,brassard,[275,0,1590],'shadow');
  const lower = shell(upper,side,hero,lowerLame,[252,0,1724]);
  const middle = shell(upper,side,hero,deltoid,[239,0,1812]);
  const cap = shell(upper,side,hero,mantle,[200,0,1770]);
  if (hero) {
    seam(upper,side,cap,[[.23,.996],[.186,.758],[.314,.561],[.422,.538],
      [.54,.538],[.657,.58],[.768,.755],[.727,.996]],1.3);
    seam(upper,side,cap,[[.084,.004],[.152,.292],[.167,.59],[.186,.758]],1.4);
    seam(upper,side,cap,[[.152,.292],[.324,.285],[.462,.263],[.79,.267],[.996,.228]]);
    seam(upper,side,cap,[[.768,.755],[.902,.698],[.996,.625]]);
    seam(upper,side,middle,[[.004,.668],[.285,.717],[.373,.537],
      [.455,.478],[.585,.478],[.658,.532],[.759,.723],[.996,.651]],1.4);
    seam(upper,side,middle,[[.285,.717],[.31,.996]]);
    seam(upper,side,middle,[[.759,.723],[.718,.996]]);
    seam(upper,side,lower,[[.004,.44],[.208,.661],[.286,.996]],1.15);
    seam(upper,side,biceps,[[.357,.312],[.39,.712],[.36,.996]]);
    seam(upper,side,biceps,[[.53,.305],[.526,.996]]);
  }
  brace(upper,side,hero);
  gauntlet(forearm,side,hero);
  glove(hand,side,hero);
}

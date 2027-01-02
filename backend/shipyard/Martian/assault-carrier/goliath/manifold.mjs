import { BufferGeometry, Float32BufferAttribute, Mesh, Vector3 } from 'three';
import { box, material } from './kit.mjs';

// The plume starts at the open lip, in the same rest-space metres as the rig.
export const sternJet = {
  position: [0,.204,1.45], axis: [0,.6,-.8], radius: .0145,
};

// The lateral liners share a 60° downward cant and splay clear of the belt.
export const outboardJets = [-1,1].map(s => ({
  position: [s*.155,.186,1.551],
  axis: new Vector3(s*.24,.44,-.87).normalize().toArray(),
  radius: .0125,
}));

function surface(g,finish,vertices,indices) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(vertices,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  g.add(new Mesh(geometry,material(finish)));
}

// Turn a profile of [radius, stand-off] in millimetres about the local normal.
// Each ring shares vertices all the way around to keep the bell walls smooth.
function lathe(g,{p,across,up,normal},count) {
  const radial = Array.from({length:count},(_,i) => {
    const angle = i*2*Math.PI/count;
    return across.clone().multiplyScalar(Math.cos(angle)).addScaledVector(up,Math.sin(angle));
  });
  return (finish,profile,cap=false) => {
    const vertices = [], indices = [];
    function ring([radius,height]) {
      const centre = p.clone().addScaledVector(normal,height);
      for (const r of radial) {
        const point = centre.clone().addScaledVector(r,radius);
        vertices.push(point.x*.001,point.y*.001,point.z*.001);
      }
    }
    // Blend adjacent bevels but keep the ridges of the threaded liners sharp.
    let slope;
    for (let k=1; k<profile.length; k++) {
      const [r,h] = profile[k-1], [nextR,nextH] = profile[k];
      const tangent = Math.atan2(nextH-h,nextR-r);
      if (k===1 || Math.cos(tangent-slope)<.5) ring(profile[k-1]);
      slope = tangent;
      const start = vertices.length/3-count;
      ring(profile[k]);
      for (let i=start; i<start+count; i++) {
        const j = (i+1)%count ? i+1 : start;
        indices.push(i,i+count,j, j,i+count,j+count);
      }
    }
    if (cap) {
      const end = vertices.length/3;
      ring(profile.at(-1));
      for (let i=1; i<count-1; i++) indices.push(end,end+i+1,end+i);
    }
    surface(g,finish,vertices,indices);
  };
}

function surrounds(cover) {
  // A single cast frame surrounds both rows of couplings.
  const pair = [
    [-40,1599],[40,1599],[56,1583],[42,1556],[36,1552],
    [-36,1552],[-42,1556],[-56,1583],
  ];
  const single = [[-35,1547],[35,1547],[41,1526],[17,1499],[-17,1499],[-41,1526]];
  for (const aperture of [pair,single]) cover('shadow',1,1,aperture);
  cover('plate',12,2,[
    [-75,1603],[75,1603],[77,1597],[50,1547],[58,1520],[19,1494],
    [-19,1494],[-58,1520],[-50,1547],[-77,1597],
  ],[pair,single]);

  for (const s of [-1,1]) {
    const mirror = path => path.map(([u,z]) => [s*u,z]);
    const well = mirror([[78,1590],[117,1579],[117,1536],[64,1522],[56,1545]]);
    cover('rubber',.5,1,well);
    cover('plate',9,2,mirror([
      [78,1597],[125,1584],[125,1532],[58,1516],[48,1546],
    ]),[well]);
    cover('oxide',10,1,mirror([[80,1596],[122,1584],[117,1580],[79,1591]]));
    cover('oxide',10,1,mirror([[63,1521],[118,1535],[123,1532],[60,1517]]));
    cover('oxide',12.8,.5,mirror([
      [44,1603],[51,1603],[57,1597],[73,1597],[47,1553],[44,1555],[66,1593],[53,1593],
    ]));
  }
  cover('plate',3,2,[
    [-55,1515],[-60,1497],[-63,1474],[-56,1459],[-31,1443],[-16,1438],
    [16,1438],[31,1443],[56,1459],[63,1474],[60,1497],[55,1515],[21,1498],[-21,1498],
  ]);
}

function coupling(turn) {
  turn('rubber',[[19.5,-5],[19.5,9],[18.8,11]]);
  turn('edge',[[18.8,11],[18,12],[16.1,12]]);
  turn('rubber',[[16.1,12],[15.4,10],[14.9,11],[14.4,10],[14,10.8],[13.6,10]]);
  turn('plate',[[13.6,10],[13,11.6],[11.8,11.6]]);
  turn('rubber',[[11.8,11.6],[11,9],[10.4,10],[9.8,8.6],[9.2,9.6],[8.6,8],[8,9],[7,8]]);
  turn('edge',[[7,8],[6.5,10],[2.2,10],[1.7,9]]);
  turn('rubber',[[1.7,9],[1.4,4]],true);
}

// Concentric steps in the liner catch light even inside the dark recess.
function inlet(turn,radius) {
  turn('shadow',[[radius,-6],[radius,9],[.94*radius,11]]);
  turn('plate',[[.94*radius,11],[.84*radius,11]]);
  const ribs = [[.84*radius,11]];
  for (let i=0; i<7; i++) {
    const r = (.8-.085*i)*radius;
    ribs.push([r,8-.8*i],[r-.65,9.5-.8*i]);
  }
  turn('shadow',ribs);
  turn('rubber',[ribs.at(-1),[.19*radius,3]],true);
}

function jetFrame({position,axis}) {
  const normal = new Vector3(...axis);
  const across = new Vector3(normal.y,-normal.x,0).normalize();
  const up = new Vector3().crossVectors(across,normal);
  return {p:new Vector3(...position).multiplyScalar(1000),normal,across,up};
}

// A folded hood runs from the curved pack to a round seat. Its top edge
// meets the door seam, its lower edge rests flush against the skirt.
function hood(g,hero,frame,jet) {
  const side = Math.sign(jet.position[0]);
  const foot = [
    [193,1523],[211,1539],[211,1585],[191,1602],
    [146,1602],[131,1584],[131,1539],[146,1523],
  ];
  if (side<0) foot.reverse();
  const {p,normal} = jetFrame(jet);
  // Clock the octagon so its first and last vertices straddle the bottom
  // of the opening, even on the mirrored side of the curved shell.
  const shell = frame(side*166,1551);
  const across = normal.clone().cross(shell.normal).normalize().applyAxisAngle(normal,3*Math.PI/8);
  const up = across.clone().cross(normal);
  const steps = hero ? 5 : 1, count = foot.length*steps;
  const strip = (finish,outer,inner) => {
    const positions = [], indices = [];
    for (const ring of [outer,inner]) {
      for (const v of ring) positions.push(v.x*.001,v.y*.001,v.z*.001);
    }
    for (let i=0; i<count; i++) {
      const j = (i+1)%count;
      indices.push(i,i+count,j, j,i+count,j+count);
    }
    surface(g,finish,positions,indices);
  };

  const path = Array.from({length:count},(_,i) => {
    const k = Math.floor(i/steps), t = i/steps-k;
    const [u,z] = foot[k], [nextU,nextZ] = foot[(k+1)%foot.length];
    return frame(side*(u+t*(nextU-u)), z+t*(nextZ-z));
  });
  const seat = h => path.map(({p,normal}) => p.clone().addScaledVector(normal,h));
  const rim = (r,h) => path.map((_,i) => {
    const a = 2*Math.PI*i/count;
    return p.clone().addScaledVector(normal,h)
      .addScaledVector(across,r*Math.cos(a)).addScaledVector(up,r*Math.sin(a));
  });
  const blend = (a,b,t) => a.map((v,i) => v.clone().lerp(b[i],t));
  const turn = lathe(g,{p,normal,across,up},count);
  const bore = jet.radius*1000;
  if (!hero) {
    strip('plate',seat(-3),rim(21,3));
    turn('shadow',[[21,3],[17,0]]);
    turn('plate',[[17,0],[bore,0]]);
    turn('rubber',[[bore,0],[8,-10]],true);
    return;
  }
  // Carry the eight flats to the flange. Match its edge segments to
  // the round retainer to avoid cracks at the transition.
  const corners = rim(28,.8);
  const flange = corners.map((_,i) => {
    const j = i-i%steps;
    return corners[j].clone().lerp(corners[(j+steps)%count],i%steps/steps);
  });
  const base = seat(.3), lip = rim(23.5,4);
  const shoulder = blend(base,flange,.08);
  strip('rubber',seat(-6),base);
  strip('shadow',base,shoulder);
  strip('plate',shoulder,flange);
  strip('plate',flange,lip);

  // A rolled armor lip protects a recessed heat shield and a distinct
  // replaceable liner. The plume starts on the machined edge of the liner.
  turn('edge',[[23.5,4],[22.8,4.6],[20,4.6],[19.5,4.1]]);
  turn('shadow',[[19.5,4.1],[19.1,2],[18.8,-1.6],[18.4,-2.8]]);
  turn('rubber',[[18.4,-2.8],[16,-3],[15.8,-1.5]]);
  turn('copper',[[15.8,-1.5],[15.5,-.8],[15.2,-.6]]);
  turn('steel',[[15.2,-.6],[14.8,0],[bore,0]]);
  turn('shadow',[[bore,0],[11,-2],[10,-5],[9,-6],[9,-9]]);
  turn('rubber',[[9,-9],[8,-10],[7,-16]],true);
}

function thruster(turn) {
  const bore = sternJet.radius*1000;
  turn('rubber',[[15,-42],[26,-22],[32,-20],[31,-17]]);
  turn('plate',[[31,-17],[29,-16],[28,-17],[28,-14],[27,-13]]);
  turn('shadow',[[27,-13],[25,-13],[24,-10],[24,-4],[23,-2],[22,-1]]);
  turn('rubber',[[22,-1],[20,-3],[19,-1]]);
  turn('plate',[[19,-1],[18,0],[bore,0]]);
  turn('rubber',[[bore,0],[14,-2],[14,-5],[13,-6],[13,-9],[11,-10]]);
  turn('shadow',[[11,-10],[9,-9],[8,-9]]);
  turn('rubber',[[8,-9],[7,-17]],true);
}

export function addManifold(g,hero,frame,cover) {
  if (hero) surrounds(cover);
  function port(mount,radius,sculpt,lip=11) {
    const turn = lathe(g,mount,hero ? 36 : 10);
    if (hero) return sculpt(turn,radius);
    // Keep a separate dark bore on the low-detail rack ports.
    turn('shadow',[[radius,lip-50],[radius*.91,lip]]);
    turn('plate',[[radius*.91,lip],[radius*.65,lip]]);
    turn('rubber',[[radius*.65,lip],[radius*.48,lip-6]],true);
  }
  for (const s of [-1,1]) {
    port(frame(s*24,1576),19.5,coupling);
    port(frame(s*89,1556),17.5,inlet);
  }
  for (const jet of outboardJets) hood(g,hero,frame,jet);
  port(frame(0,1525),22,inlet);
  const stern = jetFrame(sternJet);
  port(stern,30,thruster,0);
  const {across,normal,up} = stern;
  const lip = new Vector3(...sternJet.position);
  // Six locking dogs around the removable nozzle collar.
  if (hero) for (let i=0; i<6; i++) {
    const angle = (i+.5)*Math.PI/3;
    const p = lip.clone().addScaledVector(normal,-.006)
      .addScaledVector(across,.0235*Math.sin(angle)).addScaledVector(up,.0235*Math.cos(angle));
    const lug = box(g,'shadow',p.x,p.y,p.z,.004,.009,.004,.0006);
    lug.quaternion.setFromUnitVectors(new Vector3(0,1,0),normal);
    lug.rotateY(angle);
  }
}

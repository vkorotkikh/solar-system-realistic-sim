import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { batch } from '../../battlecruiser-precursor/model.mjs';
import { flightDisplays } from '../flightDeck.mjs';
import { plateUV } from '../../battlecruiser-heavy-v3/armour.mjs';
import { aftDoor, flightCell, marineCell } from '../dropshipHull.mjs';
import { missionBins } from '../companionway.mjs';
import { bulkheadFinish } from './bulkheads.mjs';

const sides = [-1,1];
const start = 4.745, pitch = (aftDoor-.22-start)/10;
const seatZ = (s,i) => 5.23+1.05*i+s*.435;

export function chariotFinishes() {
  const coating = bulkheadFinish('brushed');
  const paint = new T.MeshStandardMaterial({vertexColors:true,...coating});
  const metal = new T.MeshStandardMaterial({
    vertexColors:true,...coating,metalnessMap:null,metalness:.7,roughness:.74,
  });
  const fabric = new T.MeshStandardMaterial({vertexColors:true,roughness:.96});
  const bulbs = new T.MeshBasicMaterial({vertexColors:true,color:new T.Color(2,2,2)});
  const jump = new T.MeshBasicMaterial({name:'Jump lights'});

  // The viewer has a draw for every paint color. Bake color into each
  // vertex so we need only one draw per surface type on each moving part.
  function bake(group,casts) {
    const span = 1.38;
    batch(group,span,span);
    const sets = new Map();
    for (const {geometry,material} of group.children) {
      const finish = material===jump ? jump : material.emissive.getHex() ? bulbs
        : !material.metalness ? fabric : material.metalness>.5 ? metal : paint;
      if (finish.map && !geometry.hasAttribute('uv')) plateUV(geometry,span,span);
      if (finish.vertexColors) {
        const {r,g,b} = finish===bulbs ? material.emissive : material.color;
        const colors = new T.Uint8BufferAttribute(geometry.attributes.position.count*3,3,true);
        for (let i=0;i<colors.count;i++) colors.setXYZ(i,r,g,b);
        geometry.setAttribute('color',colors);
      }
      if (!sets.has(finish)) sets.set(finish,[]);
      sets.get(finish).push(geometry);
    }
    group.clear();
    for (const [finish,parts] of sets) {
      const mesh = new T.Mesh(parts.length===1 ? parts[0] : mergeGeometries(parts),finish);
      mesh.receiveShadow = Boolean(finish.isMeshStandardMaterial);
      mesh.castShadow = casts && mesh.receiveShadow;
      group.add(mesh);
    }
  }
  function bakeCabin(group) {
    bake(group,false);
    dressCabin(group,coating);
    flightDisplays(group);
  }
  return {bake,bakeCabin,jump};
}

// Bake spill around the actual lamp runs once. The offset of the seat
// indicators is handed, so opposing rows light different sides of a rib.
function illuminate(geometry) {
  const {position:p,normal:n,color:c} = geometry.attributes;
  for (let i=0;i<p.count;i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const a = Math.abs(x), up = n.getY(i);
    const flight = y>.1;
    const floor = flight ? .25 : marineCell.floor;
    const wall = flight ? flightCell.halfWidth-.09 : z<4.7 || z>aftDoor ? 2.24 : 2.92;
    const clearance = Math.min(y-floor,wall-a);
    const shade = .65+.35*Math.min(1,Math.max(0,clearance*3.6+up*.64));
    let white = 0, red = 0, blue = 0;
    if (flight) {
      white = .97/(1+3*(a-1.27)**2+2*(y-2.35)**2);
      blue = 1.55/(1+2*(z-8.1)**2+2*(y-1.55)**2);
    } else if (z<4.72) {
      white = 2.1/(1+5*(a-.58)**2+2*(z-3.84)**2+1.5*(y+.8)**2);
    } else if (z<aftDoor) {
      white = 1.4/(1+2*(a-.617)**2+1.75*(y+.24)**2);
      const offset = z-seatZ(Math.sign(x),0);
      const dz = offset-1.05*Math.min(5,Math.max(0,Math.round(offset/1.05)));
      red = Math.max(0,1-2*((a-2.57)**2+(y+.606)**2+dz*dz))**3;
    } else {
      white = 1/(1+3*(a-1.316)**2+2*(y+.11)**2);
    }
    const value = shade*(1.25+.19*up+white);
    c.setXYZ(i,
      Math.min(1,c.getX(i)*(value+3*red)+red*.11),
      Math.min(1,c.getY(i)*(value+.42*blue)+white*.006),
      Math.min(1,c.getZ(i)*(value+.88*blue)+white*.009+blue*.009));
  }
}

function canvasMap(width,height,draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const c = canvas.getContext('2d');
  if (!c) return null;
  draw(c);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function wear(c) {
  let seed = 773;
  const random = () => (seed=seed*16807%2147483647)/2147483647;
  const {width,height} = c.canvas;
  for (let i=0;i<width*height/69;i++) {
    c.fillStyle = i%4 ? '#10171f52' : '#ffefc73f';
    c.fillRect(random()*width,random()*height,1+random()**5*12,1+random()**3*2);
  }
}

// The broad removable plates beside the central drain take the boot load.
// Raised, alternating ribs are cast into their treads. Both lift handles
// and the outer rails remain solid geometry on the original deck.
function treads(cabin) {
  const map = canvasMap(640,576,c=>{
    const rim = c.createLinearGradient(0,0,384,0);
    for (const [u,tint] of [[0,'#2c333a'],[.13,'#626f79'],[.64,'#535f69'],[1,'#242c35']]) {
      rim.addColorStop(u,tint);
    }
    c.fillStyle = rim;
    c.fillRect(0,0,384,576);
    c.strokeStyle = '#2c353b';
    c.lineWidth = 4;
    c.strokeRect(12,12,360,552);
    c.lineCap = 'round';
    for (let i=0;i<10;i++) for (let j=0;j<14;j++) {
      const x = 39+34*i, y = 67+34*j, dy = (i+j)%2 ? 9 : -9;
      for (const [offset,width,color] of [[2,9,'#27303a'],[-1,8,'#a0a9ac'],[0,5,'#747f88']]) {
        c.beginPath();
        c.moveTo(x-9,y-dy+offset);
        c.lineTo(x+9,y+dy+offset);
        c.strokeStyle = color;
        c.lineWidth = width;
        c.stroke();
      }
    }
    // Serrated crossbars over a deep drain. Leave the end returns
    // unbroken under the two lift slots moulded into the cover.
    c.fillStyle = '#434f5b';
    c.fillRect(384,0,256,576);
    c.fillStyle = '#11151b';
    c.fillRect(393,58,238,460);
    for (let row=0;row<=23;row++) {
      const y = 58+20*row;
      c.fillStyle = '#343e47';
      c.fillRect(393,y,238,10);
      c.fillStyle = '#65737c';
      c.fillRect(393,y,238,6);
      c.fillStyle = '#9daaae';
      c.fillRect(393,y,238,2);
    }
    for (let j=0;j<5;j++) {
      c.fillStyle = '#48535c';
      c.fillRect(412+48*j,58,8,466);
      c.fillStyle = '#8c999f';
      c.fillRect(412+48*j,58,3,466);
    }
    wear(c);
  });
  if (!map) return;
  const covers = [];
  for (const s of sides) {
    for (const [x,y,w,d,u,v] of [[1.28,.017,.578,.137,1,383],[.388,.019,.414,.065,385,639]]) {
      const plate = new T.PlaneGeometry(w,pitch-d).rotateX(-Math.PI/2);
      const {uv} = plate.attributes;
      for (let i=0;i<uv.count;i++) uv.setX(i, (uv.getX(i) ? v : u)/640);
      covers.push(plate.translate(s*x,marineCell.floor+y,0));
    }
  }
  const tread = new T.InstancedMesh(mergeGeometries(covers),
    new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.023,roughness:.72,metalness:.32}),10);
  tread.receiveShadow = true;
  tread.name = 'Chariot · Tread plates';
  for (let i=0;i<10;i++) {
    tread.setMatrixAt(i,new T.Matrix4().makeTranslation(0,0,start+pitch*(i+.5)));
  }
  cabin.add(tread);
}

// One depth-tested, additive batch. Place diffusers flush with the lenses
// so that a door frame or an operator crossing the aisle masks the glare.
function diffusers(cabin) {
  const map = canvasMap(96,96,c=>{
    const halo = c.createRadialGradient(48,48,0,48,48,48);
    halo.addColorStop(0,'#fffe');
    halo.addColorStop(.42,'#fff4');
    halo.addColorStop(1,'#fff0');
    c.fillStyle = halo;
    c.fillRect(0,0,96,96);
  });
  if (!map) return;
  const lights = [];
  const half = Math.PI/2;
  for (const s of sides) {
    for (let i=0;i<6;i++) {
      lights.push([0xff3920,s*2.555,-.606,seatZ(s,i),.52,.49,0,-s*half]);
    }
    lights.push([0xa9c4e3,s*.58,-.785,3.765,.37,1.65,0,0]);
    for (let i=0;i<10;i++) {
      lights.push([0x95acc0,s*.617,-.159,start+pitch*(i+.5),.44,1.15,half,0]);
    }
    for (let i=0;i<3;i++) {
      lights.push([0x8d9eb8,s*.891,2.511,3.785+1.97*i,.43,1.8,half,0]);
    }
  }
  const glow = new T.InstancedMesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({
    map,blending:T.AdditiveBlending,transparent:true,depthWrite:false,toneMapped:false,
  }),lights.length);
  glow.name = 'Chariot · Diffusers';
  const frame = new T.Object3D();
  lights.forEach(([color,x,y,z,w,h,rx,ry],i)=>{
    frame.position.set(x,y,z);
    frame.scale.set(w,h,1);
    frame.rotation.set(rx,ry,0);
    frame.updateMatrix();
    glow.setMatrixAt(i,frame.matrix);
    glow.setColorAt(i,new T.Color(color));
  });
  cabin.add(glow);
}

// The landing directions face back into the marine bay. Keep the ramp
// warning and all switchable jump indications on their original circuits.
function stencils(cabin) {
  const cards = [];
  const map = canvasMap(1024,768,c=>{
    function card(u,v,w,h,x,y,z,width,height,rx=0,ry=0) {
      c.setTransform(1,0,0,1,u,v);
      const face = new T.PlaneGeometry(width,height).rotateX(rx).rotateY(ry).translate(x,y,z);
      const {uv} = face.attributes;
      for (let i=0;i<uv.count;i++) {
        uv.setXY(i,(u+uv.getX(i)*w)/1024,1-(v+(1-uv.getY(i))*h)/768);
      }
      cards.push(face);
    }
    function line(text,x,y,size,width,color) {
      c.font = '900 '+size+'px sans-serif';
      c.fillStyle = color;
      c.fillText(text,x,y,width);
    }
    c.textAlign = 'center';
    c.fillStyle = '#151e26';
    c.fillRect(0,0,1024,768);
    const bone = '#f0edde', amber = '#ffab49';
    card(8,8,672,202,0,-.127,8.131,.636,.195,.278);
    c.fillStyle = '#ad471e';
    c.fillRect(10,10,149,182);
    for (const y of [49,103]) {
      c.beginPath();
      c.moveTo(31,y+42);
      c.lineTo(84,y);
      c.lineTo(137,y+42);
      c.strokeStyle = bone;
      c.lineWidth = 22;
      c.stroke();
    }
    line('FLIGHT DECK',417,105,98,467,bone);
    line('A F T    /    L A D D E R',417,164,37,435,amber);
    for (const s of sides) {
      const row = s<0 ? 0 : 1;
      for (const [j,{name,x,y,z}] of missionBins(s).entries()) {
        card(8+512*row,220+72*j,496,64,x,y+.108,z+.006,.813,.158);
        c.fillStyle = name==='Medical' ? '#b03320' : '#ac4a24';
        c.fillRect(5,3,105,58);
        line((row ? 'S' : 'P')+'0'+(j+1),57,48,44,91,bone);
        line(name.toUpperCase(),278,48,44,296,bone);
        for (let i=0;i<10;i++) c.fillRect(445+i*4,11,i%3 ? 1 : 3,42);
      }
      for (let i=0;i<6;i++) {
        card(12+i*168,444+162*row,152,146,s*2.565,-.842,5.23+1.05*i+s*.429,
          .139,.133,0,-s*Math.PI/2);
        line(row ? 'STBD' : 'PORT',76,35,34,133,amber);
        line(String(6*row+1+i).padStart(2,'0'),76,131,113,135,bone);
      }
    }
    c.resetTransform();
    wear(c);
  });
  if (!map) return;
  const labels = new T.Mesh(mergeGeometries(cards),new T.MeshBasicMaterial({map}));
  labels.name = 'Chariot · Cabin stencils';
  cabin.add(labels);
}

export function dressCabin(cabin,brushed=bulkheadFinish('brushed')) {
  for (const mesh of cabin.children) {
    if (!mesh.material?.isMeshStandardMaterial) continue;
    const {geometry,material} = mesh;
    mesh.material = material.clone();
    if (material.map) {
      // Finer grain than the airframe, with the same base reflectance.
      mesh.material.map = brushed.map;
      mesh.material.normalMap = brushed.normalMap;
      mesh.material.roughnessMap = brushed.roughnessMap;
      if (material.metalnessMap) mesh.material.metalnessMap = brushed.metalnessMap;
      plateUV(geometry,.73,.73);
      mesh.material.normalScale.setScalar(1.48);
    } else {
      Object.assign(mesh.material,bulkheadFinish('quilt'));
      plateUV(geometry,.113,.113);
      // The fabric batch includes the oxide belts. Let the smaller weave
      // of the straps run through the buckles without the cushion seams.
      const {uv,color} = geometry.attributes;
      for (let i=0;i<uv.count;i++) {
        if (color.getX(i)>color.getZ(i)) uv.setXY(i,uv.getX(i)*12,uv.getY(i)*12);
      }
      mesh.material.normalScale.setScalar(.68);
    }
    illuminate(geometry);
  }
  if (typeof document==='undefined') return;
  treads(cabin);
  diffusers(cabin);
  stencils(cabin);
}

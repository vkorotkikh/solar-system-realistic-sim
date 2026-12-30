// UNN pressure hull. All paint, stains and contact shadows are baked in deck
// coordinates so they stay under the corresponding walls and light fixtures.
import * as T from 'three';
import {
  corridorDoors, corridorMarkings, corridorOverhead, doorAxis, strokeRoute, threshold,
} from './corridor.mjs';

const finish = [
  {paint:'#e69637',floor:'#495461',lining:'#53606b',rib:0x758592,lamp:0xffefd7,guide:0xffa248},
  {paint:'#31978e',floor:'#88999e',lining:'#b7c3c1',rib:0xa3b8b5,lamp:0xeaffff,guide:0x5fffe6},
  {paint:'#386b9a',floor:'#333d49',lining:'#4e6279',rib:0x536780,lamp:0xd7edff,guide:0x63c4ff},
];
const sides = [-1,1], white = '#d8dedc', dark = 0x18232d;

function texture(w,h,paint) {
  if (typeof document==='undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  paint(canvas.getContext('2d'));
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function pool(c,x,y,w,h,color) {
  c.save();
  c.translate(x,y);
  c.scale(w,h);
  const light = c.createRadialGradient(0,0,0,0,0,1);
  light.addColorStop(0,color);
  light.addColorStop(1,'transparent');
  c.fillStyle = light;
  c.fillRect(-1,-1,2,2);
  c.restore();
}

// The two stripes start at the corridor sills, follow walkable passages
// between workstations and run side by side through the last pair of screens.
export function supportRoute(s) {
  return [[doorAxis*s,0],[doorAxis*s,-2.3],[4.85*s,-2.3],[4.85*s,-19],
    [6.8*s,-19],[6.8*s,-31.9],[.12*s,-31.9],[.12*s,-37.96]];
}

function supportMarkings(c,doors) {
  c.save();
  for (const {x,y,w} of doors) threshold(c,x,y,w,.56);
  c.lineJoin = 'bevel';
  for (const {side,coat} of corridorDoors) {
    const route = supportRoute(side);
    c.beginPath();
    for (const [x,y] of route) c.lineTo(x,y);
    strokeRoute(c,coat);
    c.strokeStyle = white;
    c.lineWidth = .1;
    for (let i=1;i<route.length-1;i++) {
      const [x,y] = route[i-1], dx = route[i][0]-x, dy = route[i][1]-y;
      const length = Math.hypot(dx,dy);
      c.save();
      c.translate(x,y);
      c.rotate(Math.atan2(dy,dx));
      for (let u=1.2;u<length-.35;u+=4.5) {
        c.beginPath();
        c.moveTo(u-.18,-.34);
        c.lineTo(u+.06,0);
        c.lineTo(u-.18,.34);
        c.stroke();
      }
      c.restore();
    }
  }
  // A single pair of chevrons spans both colours at the lift entrance.
  for (const y of [-35.7,-36.1]) {
    c.beginPath();
    c.moveTo(-.5,y+.17);
    c.lineTo(0,y-.12);
    c.lineTo(.5,y+.17);
    c.stroke();
  }
  c.restore();
}

function markings(c,{deck,corridor},paint,doors) {
  if (deck===1) {
    supportMarkings(c,doors);
    corridorMarkings(c,corridor,paint);
    return;
  }
  c.lineWidth = .08;
  c.strokeStyle = paint;
  c.fillStyle = white;
  for (const s of sides) {
    if (deck===2) {
      const color = s>0 ? '#b6926b' : paint;
      c.fillStyle = color;
      c.fillRect(s*4.45,-20,s*.27,26);
      c.fillRect(s*4.45,-20,s*3.3,.27);
      c.fillRect(s*7.75,-26,-s*.27,6);
      for (const y of [0,-5,-10,-15]) {
        c.strokeStyle = color;
        c.strokeRect(s*10-1.9,y-1.15,3.8,2.3);
        if (s<0) {
          c.fillRect(-7.5,y-.14,.95,.28);
          c.fillRect(-7.16,y-.48,.28,.96);
        }
      }
    } else {
      c.fillStyle = paint;
      c.fillRect(s*2.84,-9,s*.24,16);
      c.fillStyle = white;
      c.fillRect(s*2.76,-9,s*.035,16);
    }
  }
  if (deck===3) {
    c.save();
    c.translate(0,-16);
    for (const r of [4.7,5,6.7]) {
      c.lineWidth = r===5 ? .28 : .045;
      c.beginPath();
      c.arc(0,0,r,0,Math.PI*2);
      c.stroke();
    }
    c.fillStyle = '#a5c5d2';
    for (let i=0;i<120;i++) {
      c.fillRect(-.025,5.25,.05,i%10 ? .15 : .69);
      c.rotate(Math.PI/60);
    }
    c.restore();
  }
}

// One noise field at several scales breaks up both the powder coating and
// the larger patches of rubbed paint. Work on the source canvases only.
export function grain(c,strength,blend='overlay') {
  const noise = document.createElement('canvas');
  noise.width = noise.height = 96;
  const ctx = noise.getContext('2d');
  const pixels = ctx.createImageData(96,96);
  let seed = 739;
  for (let i=0;i<pixels.data.length;i+=4) {
    const value = (seed=seed*16807%2147483647)%256;
    pixels.data[i] = pixels.data[i+1] = pixels.data[i+2] = value;
    pixels.data[i+3] = 255;
  }
  ctx.putImageData(pixels,0,0);
  c.save();
  c.resetTransform();
  c.globalCompositeOperation = blend;
  const pattern = c.createPattern(noise,'repeat');
  for (const [scale,alpha] of [[1,1],[4,.52],[21,.36]]) {
    pattern.setTransform(new DOMMatrix().scale(scale));
    c.fillStyle = pattern;
    c.globalAlpha = strength*alpha;
    c.fillRect(0,0,c.canvas.width,c.canvas.height);
  }
  c.restore();
}

// A two-metre plate. Use a separate repeating relief so a recessed screw
// stays sharp at boot level without a 15k texture for the entire deck.
export function plate(deck) {
  return texture(512,512,c=>{
    function inset(x,y,w,h,r,color) {
      c.beginPath();
      c.roundRect(x,y,w,h,r);
      c.fillStyle = color;
      c.fill();
    }
    c.fillStyle = '#171717';
    c.fillRect(0,0,512,512);
    inset(3,3,506,506,18,'#777');
    inset(5,5,502,502,16,'#bcbcbc');
    inset(8,8,496,496,14,'#858585');
    for (const x of [25,487]) for (const y of [25,487]) {
      inset(x-10,y-10,20,20,10,'#aaa');
      inset(x-9,y-9,18,18,9,'#242424');
      inset(x-6,y-6,12,12,6,'#929292');
      inset(x-5,y-1,10,2,1,'#303030');
    }
    for (const y of [29,483]) {
      inset(217,y-11,78,22,6,'#a4a4a4');
      inset(219,y-10,74,20,5,'#303030');
      inset(225,y-8,62,8,3,'#808080');
      inset(231,y-7,50,2,1,'#c0c0c0');
    }
    // Welded traction strips on both command floors. Medical gets
    // flush anti-slip inserts that can be wiped down.
    for (const x of [44,264]) {
      inset(x,64,204,384,12,'#686868');
      inset(x+2,66,200,380,10,deck===2 ? '#828282' : '#797979');
      if (deck===2) continue;
      for (let i=0;i<15;i++) {
        const y = 84+i*24;
        inset(x+10,y-2,184,8,4,'#555');
        inset(x+11,y-3,182,6,3,'#939393');
        inset(x+13,y-3,178,2,1,'#b0b0b0');
        // Broken knurling between raised bars grips a magnetic sole.
        c.fillStyle = '#8c8c8c';
        for (let j=0;j<12;j++) c.fillRect(x+16+j*15,y+10,7,2);
      }
    }
    grain(c,deck===2 ? .09 : .15);
  });
}

function deckMap(plan,style,lights,relief,doors) {
  const {minX,maxX,minY,maxY} = plan.bounds;
  const scale = 48, w = maxX-minX, h = maxY-minY;
  return texture(w*scale,h*scale,c=>{
    c.scale(scale,-scale);
    c.translate(-minX,-maxY);
    let seed = 241;
    const random = () => (seed=seed*16807%2147483647)/2147483647;
    c.fillStyle = style.floor;
    c.fillRect(minX,minY,w,h);
    for (let x=minX;x<maxX;x+=2) for (let y=minY;y<maxY;y+=2) {
      c.fillStyle = random()<.5 ? '#ffffff06' : '#0117280d';
      c.fillRect(x,y,2,2);
    }
    markings(c,plan,style.paint,doors);
    for (const [x,y] of lights) {
      const warm = plan.deck===1 && x<0 && y<0;
      pool(c,x,y,3.4,4.4,warm ? '#ffe3b43d' : '#d4e9ff3d');
    }
    // Align the paint breaks with the machined edges, even where bands
    // cross the plate joints. The CanvasTexture origin is at the top.
    c.save();
    c.translate(minX,maxY);
    c.scale(1,-1);
    const panel = c.createPattern(relief.image,'repeat');
    panel.setTransform(new DOMMatrix().scale(2/relief.image.width));
    c.globalCompositeOperation = 'overlay';
    c.fillStyle = panel;
    c.fillRect(0,0,w,h);
    c.restore();
    // Heel scuffs and small groups of parallel scrapes across joints.
    for (let i=0;i<220;i++) {
      c.save();
      c.translate(minX+random()*w,minY+random()*h);
      c.rotate(random()*Math.PI);
      const r = .28+random()*1.35;
      for (let j=0;j<6;j++) {
        c.beginPath();
        c.arc(0,0,r+random()*.058,random()*.2,.25+random()*.48);
        c.lineWidth = .008+random()*.024;
        c.strokeStyle = j===5 ? '#c5ced339' : '#09162118';
        c.stroke();
      }
      c.restore();
    }
    for (let i=0;i<12000;i++) {
      c.fillStyle = i%2 ? '#ced7d625' : '#07142128';
      c.fillRect(minX+random()*w,minY+random()*h,.012+random()*.035,.02+random()**6*.16);
    }
    // Feather the contact of permanent fixtures. No residual gate shadow
    // after breach.
    c.fillStyle = '#04101c12';
    for (const {x,y,hx,hy,kind} of plan.panels) {
      if (kind==='gate') continue;
      for (let i=1;i<=20;i++) {
        const r = .018+i*i*.0016;
        c.beginPath();
        c.roundRect(x-hx-r,y-hy-r,2*(hx+r),2*(hy+r),r);
        c.fill();
      }
    }
    c.strokeStyle = '#0009181a';
    for (let i=1;i<=14;i++) {
      c.lineWidth = .01*i*i;
      c.strokeRect(minX,minY,w,h);
    }
  });
}

// Sewn ballistic liner with reinforced corners, service hatches and kick grilles.
// One repeating pressure bay, approximately 3.5 m wide at full height.
const blankets = [8,152,296], cushions = [260,331,402,473];
function liner(style) {
  return texture(672,1056,c=>{
    c.scale(1.5,1.5);
    c.fillStyle = '#131e28';
    c.fillRect(0,0,448,704);
    for (const x of blankets) {
      c.fillStyle = style.lining;
      c.fillRect(x,149,140,500);
      c.fillStyle = '#202a34';
      c.fillRect(x+6,254,128,294);
      c.fillStyle = '#111b25';
      c.fillRect(x+15,569,110,64);
      for (let j=0;j<12;j++) {
        c.fillStyle = '#62707b';
        c.fillRect(x+18,571+j*5,104,1);
        c.fillStyle = '#27313c';
        c.fillRect(x+18,572+j*5,104,1.5);
      }
      c.fillStyle = '#121c25';
      c.fillRect(x+9,170,122,60);
      c.fillStyle = style.lining;
      c.fillRect(x+10,171,120,57);
      c.fillStyle = '#0b131c';
      c.fillRect(x+53,219,34,6);
      for (const y of [159,234,557,639]) {
        c.fillStyle = '#26323b';
        for (const a of [9,125]) c.fillRect(x+a,y,5,5);
      }
      for (const y of cushions) {
        const cushion = c.createLinearGradient(0,y,0,y+68);
        cushion.addColorStop(0,'#30404c');
        cushion.addColorStop(.12,'#5b6a74');
        cushion.addColorStop(.55,'#485665');
        cushion.addColorStop(1,'#222e39');
        c.fillStyle = cushion;
        c.beginPath();
        c.roundRect(x+10,y,120,68,8);
        c.fill();
        c.strokeStyle = '#75859088';
        c.lineWidth = 1.5;
        c.stroke();
        c.strokeStyle = '#16232d91';
        c.lineWidth = 4;
        c.beginPath();
        for (const s of sides) {
          c.moveTo(x+70+s*55,y+5);
          c.lineTo(x+70-s*55,y+63);
        }
        c.stroke();
        c.strokeStyle = '#bdc5c6a3';
        c.lineWidth = .65;
        c.setLineDash([2,1.5]);
        c.stroke();
        c.strokeRect(x+15,y+5,110,58);
        c.setLineDash([]);
        for (const a of [10,70,130]) pool(c,x+a,y+34,12,37,'#0d17259a');
        // Coarse ballistic weave between the piping and the cross stitches.
        c.fillStyle = '#000e1b27';
        for (let a=0;a<57;a++) c.fillRect(x+14+a*2,y+4,.55,60);
        c.fillStyle = '#ccd4dc1a';
        for (let b=0;b<30;b++) c.fillRect(x+13,y+5+b*2,114,.5);
      }
      c.fillStyle = style.paint;
      c.fillRect(x,250,140,20);
      c.fillStyle = white;
      c.fillRect(x,272,140,3);
      for (const a of [30,100]) for (const y of [240,534]) {
        c.fillStyle = '#0a1723';
        c.fillRect(x+a-3,y-1,15,26);
        c.fillStyle = '#b1bab8';
        c.fillRect(x+a,y,9,23);
        c.fillStyle = '#636f7b';
        for (let i=0;i<11;i++) c.fillRect(x+a,y+1+i*2,9,.6);
        c.fillStyle = '#1e2a37';
        c.fillRect(x+a-2,y+8,13,8);
        c.fillStyle = '#a7b1bb';
        c.fillRect(x+a-1,y+9,11,2);
        c.fillRect(x+a-1,y+13,11,2);
      }
    }
    // Bonded inspection tab on the centre blanket, below the pull straps.
    c.fillStyle = '#1c2832';
    c.fillRect(173,436,71,23);
    c.fillStyle = '#c6cec8';
    c.fillRect(174,437,69,20);
    c.fillStyle = '#1c2832';
    c.font = 'bold 6px monospace';
    c.fillText('UNN   /   LINER',177,445,62);
    for (let i=0;i<24;i++) c.fillRect(177+i*2.6,448,.7+(i*5%7)*.21,6);
    grain(c,.19);
    pool(c,224,209,252,214,'#dfedff85');
    pool(c,224,673,165,122,style.paint+'9a');
    for (const x of [0,448]) pool(c,x,354,90,630,'#000715d0');
  });
}

// The lining is instanced across wall bays. Build the puffed faces in the
// same pattern coordinates as the stitch map, pinching the centre where
// the seams cross. Maximum loft is 34 mm inside the existing 55 mm frame.
function paddedBay() {
  const pos = [], uv = [], indices = [];
  function point(x,y,loft) {
    pos.push(.5-x/448,loft,.5-y/704);
    uv.push(x/448,1-y/704);
  }
  point(0,0,0); point(448,0,0); point(0,704,0); point(448,704,0);
  indices.push(0,2,1,1,2,3);
  for (const left of blankets) for (const top of cushions) {
    const base = pos.length/3, x = left+70, y = top+34;
    for (const s of sides) for (const t of sides) {
      point(x+s*59,y+t*32,.002);
      point(x+s*48,y+t*23,.025);
    }
    point(x,y,.012);
    // Four edges, each with a rounded shoulder at mid-span.
    for (const [a,b,dx,dy] of [[0,2,-49,0],[2,6,0,24],[6,4,49,0],[4,0,0,-24]]) {
      const i = base+a, j = base+b, k = pos.length/3;
      point(x+dx,y+dy,.034);
      indices.push(i,j,k,i,k,i+1,j,j+1,k,i+1,k,base+8,k,j+1,base+8);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Cut each rail or row of fixtures at partitions and lift shafts. The
// pressure skin itself is continuous behind these framed openings.
function spans(blocks,alongX,at,radius,start,end) {
  let parts = [[start,end]];
  for (const {x,y,hx,hy} of blocks) {
    if (alongX ? Math.abs(y-at)>hy+radius : Math.abs(x-at)>hx+radius) continue;
    const lo = alongX ? x-hx : y-hy, hi = alongX ? x+hx : y+hy;
    parts = parts.flatMap(([a,b])=>{
      if (a>=hi || b<=lo) return [[a,b]];
      const clear = [];
      if (lo>a) clear.push([a,lo]);
      if (hi<b) clear.push([hi,b]);
      return clear;
    });
  }
  return parts;
}

// Read the two transverse bulkheads from the same solids as the suit.
// The lower passage and its two doors have their own framing.
function supportDoors({panels,bounds}) {
  const walls = panels.filter(p=>p.kind==='wall' && p.hx>p.hy && p.y<0);
  const rows = new Set(walls.map(p=>p.y));
  const doors = [];
  for (const y of rows) {
    for (const [a,b] of spans(walls,true,y,0,bounds.minX,bounds.maxX)) {
      doors.push({x:(a+b)/2,y,w:b-a});
    }
  }
  return doors;
}

// A deep boxed header links each pair of jambs. The lamp flanges stay
// above the boost limit and the light centres project onto the thresholds.
function doorHeaders(doors,blocks,frame,lamps,halos,lights) {
  for (const {x,y,w} of doors) {
    const trim = corridorDoors.find(door=>door.side===Math.sign(x))?.coat ?? 0x346294;
    blocks.push({x,y,hx:w/2,hy:.32});
    frame.push([dark,x,y,5.28,w,.49,.64],
      [0x758592,x,y,4.95,w,.64,.1],
      [dark,x,y,4.89,w-.36,.49,.064]);
    for (const s of sides) {
      frame.push([trim,x,y+s*.247,5.14,w-.08,.028,.14],
        [0x99aab5,x,y+s*.249,5.26,w-.08,.032,.03]);
      for (let i=-2;i<=2;i++) {
        frame.push([0x53606b,x+i*w/5,y+s*.25,5.43,w*.184,.049,.25]);
      }
      lamps.push([x<0 ? 0xffe1ae : 0xcbeaff,x,y+s*.099,4.85,w-.64,.135,.042]);
    }
    halos.push([0x698196,x,y,4.81,w,1.29,1,0,Math.PI]);
    lights.push([x,y]);
  }
}

function batch(parent,name,geometry,material,parts) {
  const mesh = new T.InstancedMesh(geometry,material,parts.length);
  const pose = new T.Object3D(), tint = new T.Color();
  parts.forEach(([color,x,y,z,w,d,h,yaw=0,tilt=0],i)=>{
    pose.position.set(x,y,z);
    pose.scale.set(w,d,h);
    pose.rotation.set(tilt,0,yaw,'ZXY');
    pose.updateMatrix();
    mesh.setMatrixAt(i,pose.matrix);
    mesh.setColorAt(i,tint.set(color));
  });
  mesh.name = name;
  parent.add(mesh);
  return mesh;
}

function perimeter(parent,blocks,style,frame,lamps) {
  const bays = [];
  for (const alongX of [true,false]) for (const s of sides) {
    const edge = alongX ? -15+s*29 : s*17;
    const yaw = alongX ? (s>0 ? Math.PI : 0) : s*Math.PI/2;
    const part = (parts,color,u,v,z,w,d,h,tilt=0)=>{
      const x = alongX ? u : edge-s*v;
      const y = alongX ? edge-s*v : u;
      parts.push([color,x,y,z,w,d,h,yaw,tilt]);
    };
    part(frame,dark,alongX ? 0 : -15,-.1,2.8,alongX ? 34 : 58,.2,5.6);
    const ranges = alongX ? spans(blocks,true,edge,1,-16.8,16.8)
      : spans(blocks,false,edge,1,-43.8,13.8);
    for (const [a,b] of ranges) {
      const count = Math.max(1,Math.round((b-a)/3.4));
      const w = (b-a)/count;
      if (w<1) continue;
      for (let i=0;i<count;i++) {
        const u = a+(i+.5)*w;
        part(bays,0xffffff,u,.002,2.8,w,1,5.6);
        part(frame,style.rib,u,.025,.12,w-.02,.05,.24);
        part(frame,dark,u,.026,.15,w*.6,.054,.098);
        part(lamps,style.guide,u,.056,.15,w*.54,.006,.045);
        // Keep the sloping return inside the suit's standoff at maximum boost.
        for (const sign of sides) {
          const pos = u+sign*(w/2-.046);
          part(frame,style.rib,pos,.022,1.95,.078,.055,3.36);
          part(frame,style.rib,pos,.26,4.63,.08,.25,1.91,-.285);
        }
        part(frame,style.rib,u,.12,3.82,w-.02,.28,.26);
        part(frame,dark,u,.274,3.82,w*.88,.034,.18);
        part(lamps,style.lamp,u,.298,3.82,w*.76,.02,.07);
        part(frame,dark,u,.24,4.63,w-.16,.08,1.59,-.285);
        for (let j=0;j<6;j++) {
          part(frame,0x4a5866,u,.135+j*.055,4.1+j*.19,w-.3,.17,.085,-.285);
        }
      }
    }
  }
  const map = liner(style);
  batch(parent,'Stitched pressure liners',paddedBay(),
    new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.32,roughness:.85}),bays).receiveShadow = true;
}

function overhead(parent,deck,blocks,style,frame,lamps,halos,lights) {
  const pitch = 58/12;
  // Removable service panels and the paired return air vents between rails.
  const map = texture(448,512,c=>{
    c.fillStyle = '#101724';
    c.fillRect(0,0,448,512);
    for (const x of [0,224]) for (const y of [0,256]) {
      c.fillStyle = deck===2 ? '#8a9699' : '#394757';
      c.fillRect(x+2,y+2,220,252);
      c.strokeStyle = '#101722';
      c.strokeRect(x+10,y+12,204,232);
      for (const a of [16,204]) for (const b of [18,234]) {
        c.fillStyle = '#20262e';
        c.fillRect(x+a,y+b,4,4);
      }
      c.fillStyle = '#151a24a8';
      for (let j=0;j<15;j++) c.fillRect(x+42+j*10,y+29,6,46);
      c.fillRect(x+95,y+224,34,7);
    }
    grain(c,.12);
    pool(c,224,256,216,480,'#070e19a3');
  });
  if (map) {
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.repeat.set(8,12);
  }
  const skin = new T.Mesh(new T.PlaneGeometry(34,58),
    new T.MeshPhongMaterial({map,emissiveMap:map,emissive:0x657689,shininess:7}));
  skin.name = 'Overhead service panels';
  skin.rotation.x = Math.PI;
  skin.position.set(0,-15,5.6);
  parent.add(skin);
  // Continuous I-section frames and alternating diagonal braces.
  for (let j=1;j<12;j++) {
    const y = -44+j*pitch;
    for (const [a,b] of spans(blocks,true,y,.23,-16.3,16.3)) {
      const x = (a+b)/2, w = b-a;
      frame.push([dark,x,y,5.32,w,.085,.52],[style.rib,x,y,5.51,w,.42,.16],
        [style.rib,x,y,5.05,w,.33,.07],[dark,x,y,5.01,w,.16,.024]);
      const n = Math.floor(w/1.45);
      for (let k=0;k<n;k++) {
        const length = w/n;
        for (const s of sides) {
          frame.push([0x596973,a+(k+.5)*length,y+s*.094,5.26,
            .066,Math.hypot(length,.35)-.02,.064,Math.PI/2,(k%2 ? 1 : -1)*Math.atan(.35/length)]);
        }
      }
    }
  }
  const lanes = deck===1 ? [1.9,5.5,doorAxis,14.25] : [2,6.6,10.5,14.2];
  for (const s of sides) for (const lane of lanes) {
    const x = s*lane;
    for (const [a,b] of spans(blocks,false,x,.76,-43.5,13.5)) {
      frame.push([dark,x,a+(b-a)/2,5.28,1.26,b-a,.32]);
      for (let j=0;j<12;j++) {
        const left = Math.max(a,-44+j*pitch+.29);
        const right = Math.min(b,-44+(j+1)*pitch-.29);
        const y = (left+right)/2, l = right-left;
        if (l<.68) continue;
        const width = deck===2 ? .78 : .42;
        frame.push([style.rib,x,y,5.1,1.08,l,.11],[dark,x,y,5.03,width+.1,l-.17,.06]);
        const lamp = deck===1 && s>0 ? 0xd6eeff : style.lamp;
        lamps.push([lamp,x,y,4.98,width,l-.35,.05]);
        for (const sign of sides) {
          frame.push([style.rib,x+sign*.56,y,5.06,.045,l,.23]);
          if (deck===1) frame.push([dark,x+sign*.15,y,4.947,.022,l-.23,.018]);
        }
        halos.push([0x5a7c94,x,y,4.91,2.35,l+.78,1,0,Math.PI]);
        lights.push([x,y]);
      }
    }
  }
}

// Recessed circular light well over the command plot.
function oculus(frame,lamps) {
  for (let i=0;i<72;i++) {
    const angle = i*Math.PI/36;
    const part = (parts,color,r,z,depth,height,gap=0)=>{
      parts.push([color,Math.sin(angle)*r,-16-Math.cos(angle)*r,z,
        2*r*Math.tan(Math.PI/72)-gap,depth,height,angle]);
    };
    part(frame,dark,4.8,5.24,1.04,.59);
    part(frame,0x6c8597,5.34,5.13,.11,.49,.012);
    part(frame,0x6c8597,4.26,5.13,.11,.49,.012);
    part(lamps,0xc4ebff,4.72,4.93,.24,.08,i%6 ? 0 : .13);
    part(lamps,0x4da7ff,5.11,4.93,.045,.08);
    if (i%3===0) part(frame,0x475b70,2.23,5.41,4.27,.26);
  }
}

export function vessel(parent,plan) {
  const {deck,bounds} = plan;
  const style = finish[deck-1], frame = [], lamps = [], halos = [], lights = [];
  const blocks = plan.panels.filter(p=>p.height>=4.8);
  const doors = deck===1 ? supportDoors(plan) : [];
  blocks.push({x:0,y:10.35,hx:3.65,hy:3.65});
  if (plan.exit) blocks.push({x:0,y:-40.9,hx:3.65,hy:3.1});
  perimeter(parent,blocks,style,frame,lamps);
  if (plan.corridor) {
    const {halfWidth,maxY} = plan.corridor;
    blocks.push({x:0,y:maxY/2,hx:halfWidth,hy:maxY/2});
    corridorOverhead(plan.corridor,bounds.ceiling,frame,lamps,halos,lights);
    doorHeaders(doors,blocks,frame,lamps,halos,lights);
  }
  if (deck===3) {
    blocks.push({x:0,y:-16,hx:5.55,hy:5.55});
    oculus(frame,lamps);
  }
  overhead(parent,deck,blocks,style,frame,lamps,halos,lights);
  const enamel = texture(256,128,c=>{
    c.fillStyle = '#e4e6e8';
    c.fillRect(0,0,256,128);
    c.strokeStyle = '#0f1b2444';
    c.lineWidth = 3;
    c.strokeRect(0,0,256,128);
    c.strokeStyle = '#fff';
    c.strokeRect(3,3,250,122);
    // Bare spots follow the rolled edges of the extrusions.
    for (const y of [2,125]) for (let x=5;x<244;x+=17) {
      c.fillStyle = '#75828b97';
      c.fillRect(x,y,2+(x*y)%7,1+(x+y)%3);
      c.fillStyle = '#faffff';
      c.fillRect(x+2,y-1,3+(x*y)%9,1);
    }
    grain(c,.47);
  });
  batch(parent,'Hull frames and trusses',new T.BoxGeometry(),
    new T.MeshStandardMaterial({map:enamel,metalness:.29,roughness:.53,emissive:0x111925}),frame);
  batch(parent,'Recessed deck lighting',new T.BoxGeometry(),
    new T.MeshBasicMaterial({toneMapped:false}),lamps);
  const glow = texture(128,128,c=>pool(c,64,64,64,64,'white'));
  batch(parent,'Light scatter',new T.PlaneGeometry(),
    new T.MeshBasicMaterial({map:glow,transparent:true,depthWrite:false,
      blending:T.AdditiveBlending,toneMapped:false}),halos);

  const w = bounds.maxX-bounds.minX, h = bounds.maxY-bounds.minY;
  const relief = plate(deck);
  const map = deckMap(plan,style,lights,relief,doors);
  if (relief) {
    // Keep height in red and exposed metal in blue, invert green for
    // roughness. Traffic polishes the ridges while the seams stay matte.
    const c = relief.image.getContext('2d');
    for (const [mode,color] of [['difference','#00ff00'],['lighter','#002500']]) {
      c.globalCompositeOperation = mode;
      c.fillStyle = color;
      c.fillRect(0,0,c.canvas.width,c.canvas.height);
    }
    relief.colorSpace = T.NoColorSpace;
    relief.wrapS = relief.wrapT = T.RepeatWrapping;
    relief.repeat.set(w/2,h/2);
  }
  const floor = new T.Mesh(new T.PlaneGeometry(w,h),
    new T.MeshStandardMaterial({map,bumpMap:relief,bumpScale:.84,
      roughnessMap:relief,roughness:1,metalnessMap:relief,metalness:.36}));
  floor.name = 'Magnetic deck plating';
  floor.position.y = (bounds.maxY+bounds.minY)/2;
  floor.receiveShadow = true;
  parent.add(floor);
  return lights;
}

// Fixed mission cover. Work in metres along each face, with positive depth
// into the solid. Keep even the fasteners inside the ballistic envelope.
import * as T from 'three';
import { surfaceTextures } from '../../battlecruiser-heavy-v3/armour.mjs';
import { corridorDoors } from './corridor.mjs';

const rubber = 0x191f26, slate = 0x354350, steel = 0x83919a;
const stone = 0xddd8ca, navy = 0x23558d, amber = 0xe4a451;
const deckTrim = [navy,0x346294,0x317c7b,0x325f91];
const deckPlate = [0xa7b2b8,0x8494a1,0xd2dad7,0x516477];

// A dragging load scores the coating in groups of short parallel tracks.
// Stamp these once into the blank normal buffer, before computing relief.
function abrasions(cuts,size,random) {
  for (let i=0;i<38;i++) {
    const x = random()*size, y = random()*size, angle = (random()-.5)*2.6;
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const tracks = 1+Math.floor(4*random()), reach = (random()**2*.14+.018)*size;
    for (let j=0;j<tracks;j++) {
      const length = reach*(1-.65*random()), offset = random()*9;
      for (let k=0;k<length;k++) {
        const u = Math.round(x+dx*k-dy*offset), v = Math.round(y+dy*k+dx*offset);
        if (u<0 || v<0 || u>=size || v>=size) continue;
        cuts[u+size*v] = (1-k/length)*random();
      }
    }
  }
}

// One set of maps per batch. Relief, roughness and exposed metal track the
// same wear so that chips catch the light as the camera moves past cover.
export function bulkheadFinish(pattern) {
  const fabric = pattern==='quilt', plate = pattern==='plate';
  const size = plate ? 512 : 256, count = size*size;
  const colour = new Uint8ClampedArray(count*4), normal = new Uint8ClampedArray(count*4);
  const response = new Uint8ClampedArray(count*4), height = new Float32Array(count);
  const cuts = new Float32Array(normal.buffer);
  let seed = 43;
  const random = () => (seed=seed*16807%2147483647)/2147483647;
  const dust = Float32Array.from({length:4096},()=>random()-.5);
  function grain(u,v) {
    const i = Math.floor(u), j = Math.floor(v), a = u-i, b = v-j;
    const row = k => dust[(k*64+i)&4095]*(1-a)+dust[(k*64+i+1)&4095]*a;
    return row(j)*(1-b)+row(j+1)*b;
  }
  if (!fabric) abrasions(cuts,size,random);
  for (let y=0;y<size;y++) for (let x=0;x<size;x++) {
    const i = x+size*y, k = i*4, grit = random()-.5;
    const u = (x+.5)/size, v = (y+.5)/size;
    let tone, rough, metal, relief, stain = 0;
    if (fabric) {
      // Bias-stitched aramid. A pair of indented seams pinches the loft
      // between diamonds. The thread and the woven yarn wrap at both ends.
      const p = u+v, q = u-v;
      const d = Math.min(Math.abs(p-Math.round(p)),Math.abs(q-Math.round(q)));
      const loft = Math.sqrt(Math.abs(Math.sin(Math.PI*p)*Math.sin(Math.PI*q)));
      const weave = ((x>>1)+(y>>1))%2 ? x%2-.5 : y%2-.5;
      const crease = Math.max(0,1-d*23), thread = d<.008 && x%8<5;
      const light = Math.sin(2*Math.PI*v)*Math.sign(q*(1-p));
      tone = 136+94*loft-43*crease+18*light+20*weave+34*grit+(thread ? 74 : 0);
      relief = 9*loft-1.3*crease+.18*weave+.19*grit+(thread ? .78 : 0);
      rough = 241-12*loft+14*weave;
      metal = 0;
    } else {
      const a = Math.min(u,1-u), b = Math.min(v,1-v);
      const edge = plate ? Math.min(a,b,(a+b-.07)*.707) : Math.min(a,b);
      const cloud = grain(7*u,7*v)+.46*grain(23*u,28*v);
      const brush = grain(8*u,size*v), streak = grain(115*u,9*v);
      const chip = grain(84*u,87*v)+.54*cloud+.42*grit;
      const wear = Math.max(0,1-28*Math.abs(edge-(plate ? .022 : .008)));
      const bare = wear+.58*chip>1.09 ? .47 : cuts[i]*.68;
      stain = Math.max(0,.21+cloud+.54*streak)*(.47+1.2*(1-v)**4);
      tone = 235+16*grit+7*brush+10*streak-44*stain+18*cloud+58*bare;
      rough = (plate ? 130 : 158)+42*cloud+31*brush+28*stain-67*bare;
      metal = (plate ? 18 : 39)+135*bare;
      relief = (plate ? .09 : .055)*grit+.044*brush+.073*cloud-.28*bare;
      if (plate) {
        // Octagonal ceramic insert, relief channel and exposed metal lip.
        const rim = Math.min(1,Math.max(0,(.052-edge)*220));
        const seal = Math.max(0,1-Math.abs(edge-.045)*173);
        const lip = Math.max(0,1-Math.abs(edge-.032)*130);
        tone += -32*rim-106*seal+35*lip-56*Math.max(0,1-edge*46);
        relief += -.97*rim-1.8*seal+.75*lip;
        rough += -51*rim+112*seal;
        metal += 84*rim-76*seal;
        // The paint thins over the shoulder of the pressed panel and
        // grit settles in the inner return, away from the corners.
        const field = Math.min(a,b,(a+b-.121)*.707);
        const bend = Math.max(0,1-Math.abs(field-.122)*43);
        const trough = Math.max(0,1-Math.abs(field-.145)*68);
        tone += 18*bend-43*trough-14*Math.min(1,Math.max(0,(field-.122)*36));
        relief += 1.5*bend-1.7*trough;
        rough += 44*trough-38*bend;
        // Swage the corners of the pressing. Each stiffener flattens
        // into the centre, with a dark return where the die lifts.
        if (field>.134 && Math.abs(a-b)<.082 && a+b<.78) {
          const end = Math.max(0,a+b-.633);
          const distance = Math.sqrt(((a-b)**2+end*end)*.5);
          const taper = Math.min(1,(field-.134)*31);
          const ridge = Math.max(0,Math.min(1,(.036-distance)*60))*taper;
          const groove = Math.max(0,1-Math.abs(distance-.039)*130)*taper;
          tone += 11*ridge-26*groove;
          relief += 1.56*ridge-.47*groove;
          rough += 19*groove-16*ridge;
        }
        // Paired lift slots in the reinforced margin. A turned-back lip
        // picks up a highlight just inside each rubber gasket.
        const slot = Math.max(0,.411-a)**2+(b-.079)**2;
        if (slot<.021**2) {
          const pocket = slot<.014**2;
          tone = pocket ? (v<.5 ? 63 : 42)+22*grit : 181+32*grit;
          relief += pocket ? -2.6 : .5;
          rough = pocket ? 224 : 91;
          metal = pocket ? 0 : 165;
          if (pocket && a>.435 && b>.077) {
            // Knurl only the inside edge that contacts the glove.
            const tooth = x%5===0;
            tone += tooth ? 8 : 47;
            relief += tooth ? .06 : .62;
          }
        }
        // A recessed hex socket, washer and grime caught under its seat.
        const dx = a-.085, dy = b-.085, r = Math.sqrt(dx*dx+dy*dy);
        if (r<.031) {
          const socket = Math.max(Math.abs(dx),Math.abs(dx)*.5+Math.abs(dy)*.866)<.008;
          if (socket || r>.019 && r<.024) {
            tone = 54+21*grit;
            relief = -1.8;
            metal = 46;
            rough = 183;
          } else if (r<=.019) {
            tone = 184+dy*1660+16*grit;
            relief += 1-r*39;
            metal = 166;
            rough = 88;
          } else {
            tone -= 78*(.031-r)/.007;
            relief -= (.031-r)*135;
          }
        }
      } else if (pattern!=='brushed') {
        // A folded return and contact shadow on each painted extrusion.
        const shadow = Math.max(0,1-24*edge);
        tone += -67*shadow+16*wear;
        relief -= .79*shadow;
        metal += 50*wear;
      }
    }
    colour[k] = tone+6*stain;
    colour[k+1] = tone;
    colour[k+2] = tone-12*stain;
    response[k] = colour[k+3] = response[k+3] = 255;
    response[k+1] = rough;
    response[k+2] = metal;
    height[i] = relief;
  }
  const mask = size-1;
  for (let y=0;y<size;y++) for (let x=0;x<size;x++) {
    const k = 4*(x+size*y);
    const dx = height[((x-1)&mask)+size*y]-height[((x+1)&mask)+size*y];
    const dy = height[x+size*((y-1)&mask)]-height[x+size*((y+1)&mask)];
    const scale = 127.5/Math.sqrt(1+dx*dx+dy*dy);
    normal[k] = 127.5+dx*scale;
    normal[k+1] = 127.5+dy*scale;
    normal[k+2] = 127.5+scale;
    normal[k+3] = 255;
  }
  return {...surfaceTextures({colour,normal,finish:response,size}),metalness:1};
}

// The hidden backs of the tiles sit inside the liner. Keep only the
// strike face and eight bevels. Local -Y is forward.
function ceramic() {
  const corners = [[-.43,-.5],[.43,-.5],[.5,-.43],[.5,.43],
    [.43,.5],[-.43,.5],[-.5,.43],[-.5,-.43]];
  const pos = [], uv = [], indices = [];
  function point(i,front) {
    const [x,z] = corners[i%8], scale = front ? .968 : 1;
    pos.push(x*scale,front ? -.5 : .5,z*scale);
    uv.push(x*scale+.5,z*scale+.5);
  }
  for (let i=0;i<8;i++) point(i,true);
  for (let i=1;i<7;i++) indices.push(0,i,i+1);
  for (let i=0;i<8;i++) {
    const start = pos.length/3;
    point(i,false); point(i+1,false); point(i+1,true); point(i,true);
    indices.push(start,start+1,start+2,start,start+2,start+3);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// A single folded sheet behind each pair of locking cams. Darker vertices
// shade the inside of the folds and the shadow of the top and bottom rails.
function corrugation() {
  const pos = [], uv = [], colors = [], indices = [];
  const profile = [[0,.5,.48]];
  for (const x of [.17,.34]) {
    profile.push([x-.052,.5,.71],[x-.03,-.5,1],[x+.03,-.5,1],[x+.052,.5,.71]);
  }
  profile.push([.5,.5,.48]);
  const columns = [...profile.slice(1).reverse().map(([x,y,v])=>[-x,y,v]),...profile];
  for (const [z,light] of [[-.5,.5],[0,1.12],[.5,.5]]) {
    for (const [x,y,value] of columns) {
      const k = pos.length/3, n = columns.length;
      pos.push(x,y,z);
      uv.push(x+.5,z+.5);
      colors.push(value*light,value*light,value*light);
      if (k>=n && k%n) indices.push(k-n-1,k-n,k,k-n-1,k,k-1);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function install(parent,name,parts,createGeometry,options,casts=false) {
  if (!parts.length) return;
  const mat = new T.MeshStandardMaterial(options);
  const mesh = new T.InstancedMesh(createGeometry(),mat,parts.length);
  const matrix = new T.Matrix4(), size = new T.Vector3(), tint = new T.Color();
  const turn = new T.Matrix4();
  parts.forEach(([color,x,y,z,w,d,h,angle],i)=>{
    matrix.makeRotationZ(angle).scale(size.set(w,d,h)).setPosition(x,y,z);
    // The cube and octagon are symmetric before scaling. Rotate the
    // wear on neighbouring panels without changing the collision fit.
    if (options.normalMap && createGeometry!==corrugation) {
      matrix.multiply(turn.makeRotationY(i%4*Math.PI/2));
    }
    mesh.setMatrixAt(i,matrix);
    tint.setHex(color);
    if (createGeometry===ceramic) tint.multiplyScalar(.94+.03*(i%5));
    mesh.setColorAt(i,tint);
  });
  mesh.name = name;
  mesh.castShadow = casts;
  mesh.receiveShadow = true;
  parent.add(mesh);
}

// One equipment identification plate per assembly, readable up close.
function identification(parent,parts,deck) {
  if (!parts.length || typeof document==='undefined') return;
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 168;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#939992';
  ctx.fillRect(0,0,384,168);
  ctx.fillStyle = '#dadbcf';
  ctx.fillRect(4,4,376,160);
  ctx.fillStyle = '#263441';
  ctx.fillRect(8,8,368,58);
  ctx.fillStyle = '#f1b761';
  ctx.font = 'bold 38px sans-serif';
  ctx.fillText('UNN',32,50);
  ctx.fillStyle = '#eaede8';
  ctx.font = 'bold 25px monospace';
  ctx.fillText(['CIVIL DEFENCE','COMMAND','HABITATION','OPERATIONS'][deck],143,46);
  ctx.fillStyle = '#29343d';
  for (let x=34;x<279;x+=5) ctx.fillRect(x,81,x%13<5 ? 4 : 2,35);
  ctx.font = 'bold 22px monospace';
  ctx.fillText('ASSET / '+['DIRECTORATE','D01 SUPPORT','MEDICAL','CIC'][deck],32,146,246);
  // Orientation stencil and four flush slotted screws.
  for (const x of [307,338]) {
    ctx.fillRect(x-4,92,8,39);
    ctx.beginPath();
    ctx.moveTo(x-14,96);
    ctx.lineTo(x,78);
    ctx.lineTo(x+14,96);
    ctx.fill();
  }
  ctx.fillRect(294,135,58,6);
  for (const x of [19,365]) for (const y of [21,147]) {
    ctx.fillStyle = '#777f81';
    ctx.beginPath();
    ctx.arc(x,y,7,0,2*Math.PI);
    ctx.fill();
    ctx.fillStyle = '#20262b';
    ctx.fillRect(x-5,y-1,10,2);
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 2;
  install(parent,'Equipment plates',parts,() => new T.PlaneGeometry().rotateX(Math.PI/2),
    {map,roughness:.56});
}

// Give the quilting a fixed stitch pitch, independent of the wall length.
function backing(parent,faces) {
  if (!faces.length) return;
  const pos = [], uv = [], indices = [];
  for (const [x,y,z,w,h,angle] of faces) {
    const start = pos.length/3;
    for (const j of [-1,1]) for (const i of [-1,1]) {
      pos.push(x+i*w*.5*Math.cos(angle),y+i*w*.5*Math.sin(angle),z+j*h*.5);
      uv.push(i*w/.8,j*h/.62);
    }
    indices.push(start,start+1,start+2,start+2,start+1,start+3);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new T.Mesh(geo,new T.MeshStandardMaterial({
    color:0x424a54,...bulkheadFinish('quilt'),
  }));
  mesh.name = 'Quilted ballistic liners';
  mesh.receiveShadow = true;
  parent.add(mesh);
}

function armored({w,h,box,liner,plate,label,trim},deck,full) {
  const color = deckPlate[deck];
  const count = Math.max(1,Math.round(w/1.38)), step = (w-.24)/count;
  liner();
  // Armoured kick plates and overhead service hatches. Keep a continuous
  // band of exposed padding behind the chest-height impact panels.
  const low = full ? .9 : h*.26, high = full ? 2.62 : h*.88;
  for (let i=0;i<count;i++) {
    const u = (i+.5-count*.5)*step;
    plate(slate,u,(low+.12)/2,step-.024,low-.12);
    plate(color,u,(high+low+.1)/2,step-.025,high-low-.1);
    if (full) {
      const hatchHeight = Math.min(1.93,h-3.37);
      if (hatchHeight>0) plate(deck===2 ? color : slate,u,3.315+hatchHeight/2,step-.022,hatchHeight);
      if (deck===1) {
        // Recessed service channel under the compartment band. Three
        // brushed louvres sit between the fasteners of adjacent plates.
        box(rubber,u,2.82,step-.056,.31,.023,.037);
        for (const z of [2.74,2.82,2.9]) box(steel,u,z,step-.102,.033,.008,.028);
      }
    }
    if (i) {
      const seam = u-step/2;
      box(steel,seam,h/2,.012,h-.29);
      // Small saddle clips bridge each exposed seam at the tile corners.
      for (const z of [low+.22,high-.12]) {
        box(slate,seam,z,.115,.056,.003,.019);
        box(steel,seam,z,.042,.031,.001,.01);
      }
    }
  }
  if (full) {
    box(trim,0,3.15,w-.28,.17,.002);
    box(steel,0,3.04,w-.28,.024,.002);
  } else {
    label((count-1)*step/2,high-.28);
    for (const s of [-1,1]) {
      const u = s*(w/2-.48);
      box(rubber,u,low/2+.04,.31,.111,.005);
      box(steel,u,low/2+.066,.263,.032,.002);
    }
  }
  for (const side of [-1,1]) {
    const x = side*(w/2-.074);
    box(slate,x,h/2,.116,h-.16);
    box(steel,x+side*.045,h/2,.018,h-.18,.001,.012);
    box(trim,x,high-.33,.103,.55,.003,.014);
    box(amber,x,high-.13,.094,.066,0,.012);
  }
}

function interior({w,h,box},reserved,display) {
  if (reserved) {
    box(stone,0,h/2,w-.006,h-.012,.001);
    return;
  }
  const count = Math.ceil(w/1.86), step = (w-.12)/count;
  for (let i=0;i<count;i++) {
    const u = (i+.5-count*.5)*step;
    // Stone above a replaceable metal kick panel. Reveal the dark
    // subframe between slabs and return the steel around each end.
    box(i%3===1 ? 0xd5d1c6 : stone,u,2.325,step-.014,2.25,.019);
    box(0x8b969c,u,.638,step-.018,.794,.014);
    box(0xbac0bf,u,4.45,step-.012,1.96,.019);
    if (i) box(steel,u-step/2,1.83,.026,3.22,.012,.024);
  }
  box(slate,0,.16,w-.1,.13);
  box(steel,0,.241,w-.1,.023,.003);
  box(slate,0,1.115,w-.09,.165,.008);
  box(navy,0,1.115,w-.1,.115,.004,.019);
  box(0xc8995c,0,1.16,w-.1,.014,.002,.01);
  box(navy,0,3.59,w-.09,.18,.006,.03);
  for (const s of [-1,1]) {
    box(steel,s*(w/2-.044),h/2,.066,h-.014,.001);
    box(steel,0,3.59+s*.093,w-.09,.014,.004,.02);
  }

  // Return air above the skirting, paired on the longest runs.
  for (const s of count>5 ? [-1,1] : [1]) {
    const u = s*(w-step-.12)/2, width = step*.54;
    box(rubber,u,.56,width,.234,.009,.024);
    for (let j=-2;j<=2;j++) box(steel,u,.56+j*.04,width-.042,.017,.003,.016);
  }

  if (display) {
    // The dispatch rosters in earthRooms sit 4 mm beyond the face.
    // A thin gasket and a brushed surround meet their existing edges.
    const [z,width,height] = display;
    box(steel,0,z,width+.196,height+.196,.003,.041);
    box(rubber,0,z,width+.145,height+.145,.001,.037);
    for (const s of [-1,1]) {
      box(slate,s*(width/2+.036),z,.061,height+.11,.0006,.028);
      box(0xc8995c,s*(width/2+.036),z-height*.39,.028,.14,0,.019);
    }
  }
}

function cabinet({w,h,box,trim,label},deck,reception) {
  if (reception) {
    box(navy,0,h/2,w-.08,h-.24,.003);
    return;
  }
  const count = Math.max(1,Math.round(w/1.12)), step = (w-.14)/count;
  for (let i=0;i<count;i++) {
    const u = (i+.5-count*.5)*step;
    box(deck ? deckPlate[deck] : stone,u,h/2,step-.016,h-.35,.028);
    box(slate,u,h-.31,step*.43,.075,.017,.016);
    box(steel,u,h-.297,step*.37,.021,.006,.017);
    if (deck===1 && !i && step>.62) label(u,h-.59);
    // Exposed hinge leaves on the bank of drawers, clear of the end caps.
    if (count>1) for (const s of [-1,1]) box(steel,u-step*.44,h/2+s*(h-.63)/2,.027,.094,.016,.016);
  }
  box(trim,0,.165,w-.1,.05,.018);
}

function freight({w,h,box,label,sheet},deck) {
  const rows = h>2 ? 2 : 1, height = h/rows;
  const count = Math.ceil(w/2.8), step = w/count;
  const coats = [0x636c67,0x506b81,0x895b3e,0x869195];
  for (let row=0;row<rows;row++) for (let i=0;i<count;i++) {
    const u = (i+.5-count*.5)*step, z = (row+.5)*height;
    const coat = deck===2 ? 0x96afaa : coats[(i+2*row+count)%coats.length];
    sheet(coat,u,z,step-.21,height-.19);
    // Cast corner shoes and a central locking bar.
    for (const sign of [-1,1]) {
      const side = u+sign*(step/2-.095);
      box(slate,side,z,.124,height-.012,.013);
      box(steel,side,z,.025,height-.34,.006);
      box(coat,u,z+sign*(height/2-.11),step-.21,.14,.01);
      // Bearing straps bridge the rod. Leave the dark socket visible
      // around the centre of each keeper and at the handling corners.
      const bearing = z+sign*height*.29;
      box(rubber,u,bearing,.206,.103,.009,.031);
      box(steel,u,bearing,.176,.067,.005,.019);

      box(rubber,side,z+sign*(height/2-.071),.078,.059,.006);
    }
    box(slate,u,z,.13,height-.3,.024);
    box(0xb37b3b,u,z,.054,height-.39,.013);
    box(amber,u-.016,z,.013,height-.39,.011,.012);
    // The folded handle seats in a gasketed recess under the orange keeper.
    box(slate,u,z,.32,.182,.01,.029);
    box(rubber,u,z,.291,.137,.007,.017);
    box(steel,u,z,.237,.036,.003,.015);
    box(steel,u-.115,z,.026,.105,.001,.019);
    box(amber,u+.101,z,.034,.075,.001,.018);
    if (i===0) label(u+step*.243,z+height*.19);
  }
}

function barrier({w,h,box,label,plate,trim},deck) {
  const count = Math.ceil(w/1.5), step = (w-.12)/count;
  for (let i=0;i<count;i++) {
    const u = (i+.5-count*.5)*step;
    if (deck===1) {
      plate(steel,u,h*.5,step-.018,h-.24);
      box(slate,u,h-.32,step-.033,.256,.009);
      box(trim,u,h-.32,step-.052,.164,.006);
    } else {
      box(deck ? steel : 0xbdbbb2,u,h*.5,step-.014,h-.26,.013);
    }
  }
  if (deck===1) {
    if (w>1.5) label(count%2 ? 0 : step/2,h-.72);
  } else {
    box(trim,0,h-.32,w-.1,.24,.007);
    label(w/2-.69,h-.66);
  }
  for (const s of [-1,1]) {
    const u = s*(w/2-.21);
    box(slate,u,h/2,.148,h-.12,.004);
    box(amber,u,h-.32,.146,.083,.001);
    box(rubber,u-s*.34,.18,.3,.125,.006);
    box(steel,u-s*.34,.18,.185,.032,.003,.019);
    box(rubber,u-s*.48,h-.31,.34,.085,.004);
    box(steel,u-s*.48,h-.282,.29,.019,.001);
  }
}

function palletLids(parts,x,y,hx,hy,h) {
  const nx = Math.ceil(2*hx/2.8), ny = Math.ceil(2*hy/2.8);
  const w = 2*hx/nx, d = 2*hy/ny;
  for (let i=0;i<nx;i++) for (let j=0;j<ny;j++) {
    const cx=x-hx+w*(i+.5), cy=y-hy+d*(j+.5);
    parts.push([slate,cx,cy,h-.038,w-.025,d-.025,.06,0]);
    for (const s of [-1,1]) {
      const u = cx+s*w*.29;
      parts.push([rubber,u,cy,h-.024,.14,d-.039,.044,0],
        [steel,u,cy,h-.011,.084,d-.076,.022,0]);
    }
  }
}

export function bulkheads(parent,plan) {
  const deck = plan.kind==='ship' ? plan.deck : 0;
  const cores = [], trim = [], tiles = [], liners = [], labels = [], sheets = [];
  for (const {kind,x,y,hx,hy,height:h} of plan.panels) {
    // The hatch, boarding pod and Chariot each supply their visible geometry.
    if (kind==='gate' || kind==='skiff' || kind==='pod') continue;
    const wall = kind==='wall', desk = kind==='console', pot = kind==='planter';
    function slab(batch,tint,z,height,inset) {
      batch.push([tint,x,y,z,2*(hx-inset),2*(hy-inset),height,0]);
    }
    const top = pot ? h-.06 : h-.035;
    slab(cores,pot ? 0x453629 : rubber,top/2,top,.053);
    if (kind==='crate') palletLids(trim,x,y,hx,hy,h);
    else if (!pot) slab(trim,desk && !deck ? stone : slate,h-.044,.088,0);
    slab(trim,rubber,.055,.11,desk ? .041 : 0);

    for (let face=0;face<4;face++) {
      const angle = face*Math.PI/2, c = Math.cos(angle), s = Math.sin(angle);
      const half = face%2 ? hx : hy, w = 2*(face%2 ? hy : hx);
      // The hull closes the backs of the outboard partitions. Their
      // cores and end caps still carry the full collision dimensions.
      if (wall && deck && plan.bounds) {
        const {minX,maxX,minY,maxY} = plan.bounds;
        if (face===0 && y-hy<=minY || face===1 && x+hx>=maxX ||
            face===2 && y+hy>=maxY || face===3 && x-hx<=minX) continue;
      }
      const front = face===2;
      function part(batch,tint,u,z,width,height,gap,depth) {
        const v = half-gap-depth/2;
        batch.push([tint,x+c*u+s*v,y+s*u-c*v,z,width,depth,height,angle]);
      }
      function box(tint,u,z,width,height,gap=.006,depth=.06) {
        part(trim,tint,u,z,width,height,gap,depth);
      }
      function plate(tint,u,z,width,height) {
        part(tiles,tint,u,z,width,height,.01,.046);
      }
      function sheet(tint,u,z,width,height) {
        part(sheets,tint,u,z,width,height,.018,.032);
      }
      function liner() {
        liners.push([x+s*(half-.041),y-c*(half-.041),h/2,w-.083,h-.18,angle]);
      }
      function label(u,z) {
        box(rubber,u,z,.456,.21,.003);
        part(labels,0xffffff,u,z,.419,.183,.0005,.001);
      }
      // In the central spine the opposite faces serve different rooms.
      // Keep the fascia shared by both entrances in UNN blue.
      const zone = x || (face%2 ? s : 0);
      const accent = deck===1 && zone
        ? corridorDoors.find(door=>door.side===Math.sign(zone)).coat : deckTrim[deck];
      const side = {w,h,box,plate,liner,label,sheet,trim:accent};
      if (pot) {
        box(0xb8b3a7,0,h/2,w-.022,h-.19);
        box(stone,0,h-.057,w-(face%2 ? .24 : 0),.114,0,.12);
      } else if (desk) {
        cabinet(side,deck,!deck && y===-9 && front);
      } else if (kind==='crate') {
        freight(side,deck);
      } else if (w<.85) {
        box(slate,0,h/2,w-.016,h-.11,.005);
        box(steel,0,h/2,w*.45,h-.24,.003);
        box(accent,0,h-.39,w-.02,.28,.001);
        if (deck===1 && wall) {
          // Flush latch keepers and paired marks on exposed door jambs.
          for (const z of [.52,1.55,2.58]) {
            box(rubber,0,z,w-.045,.22,.002,.026);
            box(accent,0,z+.047,w-.072,.073,0,.021);
            box(steel,0,z-.056,w-.072,.028,0,.021);
          }
        }
      } else if (kind==='barrier') {
        barrier(side,deck);
      } else if (wall && !deck) {
        // Reserve outer skins for the facade and the lobby seal.
        const roster = front && y===-22.25 ? [2.87,6.88,2.41]
          : y===-25.25 && Math.sign(x)===s ? [2.5,5.8,2.03] : null;
        interior(side,front && (y===0 || x===0 && y===-15.5),roster);
      } else if (wall && (y>=8 || y<=-38) && face%2 && Math.sign(x)===-s) {
        // Lift fixtures mount on the inner faces.
        box(slate,0,h/2,w-.015,h-.2);
      } else {
        armored(side,deck,wall || h>=5);
      }
    }
  }
  const block = () => new T.BoxGeometry();
  // Draw the largely occluded cores last, after the detailed faces.
  identification(parent,labels,deck);
  if (trim.length) {
    const coat = bulkheadFinish('coating');
    install(parent,'Fixtures and trim',trim,block,coat);
    install(parent,'Pressed freight doors',sheets,corrugation,{...coat,vertexColors:true,flatShading:true});
  }
  if (tiles.length) install(parent,'Strike plates',tiles,ceramic,bulkheadFinish('plate'));
  backing(parent,liners);
  install(parent,'Cover cores',cores,block,{roughness:.93},true);
}

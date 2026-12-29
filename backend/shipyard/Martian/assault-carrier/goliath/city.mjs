// Directorate forecourt, Z up. All scenery above the walking surface is
// either inside a planter or on the city side of the security perimeter.
import * as T from 'three';

const tau = 2*Math.PI;
const half = Math.PI/2;
const sides = [-1,1];

function canvas(w,h=w) {
  const image = document.createElement('canvas');
  image.width = w;
  image.height = h;
  return image.getContext('2d');
}

function texture(ctx) {
  const map = new T.CanvasTexture(ctx.canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

// One batch per material. The last three angles are local tilt about X,
// roll about Y and azimuth about world Z. Branches point along local Y.
function batch(parent,geometry,material,parts,shadow=true) {
  if (!parts.length) return;
  const mesh = new T.InstancedMesh(geometry,material,parts.length);
  const model = new T.Object3D();
  parts.forEach(([color,x,y,z,w,d,h,tilt=0,roll=0,azimuth=0],i)=>{
    model.position.set(x,y,z);
    model.scale.set(w,d,h);
    model.rotation.set(tilt,roll,azimuth,'ZXY');
    model.updateMatrix();
    mesh.setMatrixAt(i,model.matrix);
    mesh.setColorAt(i,new T.Color(color));
  });
  mesh.receiveShadow = mesh.castShadow = shadow;
  parent.add(mesh);
}

// Layer concrete mottling and aggregate at five different scales.
function aggregate(random) {
  const tile = canvas(512);
  tile.fillStyle = '#888';
  tile.fillRect(0,0,512,512);
  for (const size of [8,32,64,128,512]) {
    const layer = canvas(size);
    const noise = layer.createImageData(size,size);
    for (let i=0;i<noise.data.length;i+=4) {
      const shade = random()*255;
      noise.data[i] = noise.data[i+1] = noise.data[i+2] = shade;
      noise.data[i+3] = 255;
    }
    layer.putImageData(noise,0,0);
    tile.globalAlpha = size===512 ? .19 : .09;
    tile.drawImage(layer.canvas,0,0,512,512);
  }
  return tile.canvas;
}

function paving(ctx,plan,grain,random) {
  // Face all paint towards spawn. In this drawing X grows to the right
  // and Y towards the viewer, so only the plan's X coordinate is negated.
  ctx.translate(960,0);
  ctx.scale(48,48);
  ctx.fillStyle = '#383b3a';
  ctx.fillRect(-20,0,40,22);
  for (let y=0;y<22;y++) for (let x=-20;x<20;x+=2) {
    const aisle = x===-2 || x===0;
    ctx.fillStyle = aisle ? '#777875' : '#a6a59c';
    ctx.fillRect(x+.012,y+.012,1.976,.976);
    ctx.fillStyle = 'rgba(19,24,25,'+random()*.11+')';
    ctx.fillRect(x+.012,y+.012,1.976,.976);
    ctx.fillStyle = '#fff8e649';
    ctx.fillRect(x+.012,y+.012,1.976,.018);
    ctx.fillRect(x+.012,y+.012,.018,.976);
  }
  for (const side of sides) {
    // Cast iron trench drains at the edge of the approach and planting strip.
    for (const x of [2.11*side,10*side]) {
      ctx.fillStyle = '#4a4e4e';
      ctx.fillRect(x-.11,0,.22,22);
      ctx.fillStyle = '#1e2122';
      for (let i=0;i<22;i++) for (let j=0;j<12;j++)
        ctx.fillRect(x-.079,i+.03+j*.08,.158,.05);
      ctx.fillStyle = '#b7b8b2';
      ctx.fillRect(x-.105,0,.022,22);
    }
    ctx.fillStyle = '#d8b05d';
    ctx.fillRect(side*1.77-.05,0,.1,22);
    for (let j=0;j<22;j+=.5) ctx.fillRect(side*1.9-.024,j,.048,.24);
    for (const y of [3,12,19]) {
      const x = side*8;
      ctx.fillStyle = '#272e30';
      ctx.fillRect(x-.53,y-.53,1.06,1.06);
      ctx.fillStyle = '#6a7171';
      ctx.fillRect(x-.495,y-.495,.99,.99);
      ctx.fillStyle = '#333a3b';
      for (const s of sides) ctx.fillRect(x+s*.396-.031,y-.07,.062,.14);
    }
  }
  ctx.fillStyle = '#e4dec9';
  ctx.fillRect(-1.72,4.53,3.44,.13);
  ctx.textAlign = 'center';
  ctx.font = '900 .56px sans-serif';
  ctx.fillText('S T O P',0,5.27);
  for (const y of [9,16]) {
    ctx.beginPath();
    ctx.moveTo(0,y-.68);
    for (const [u,v] of [[.48,0],[.14,0],[.14,.78],[-.14,.78],[-.14,0],[-.48,0]])
      ctx.lineTo(u,y+v);
    ctx.fill();
  }
  ctx.resetTransform();
  ctx.globalCompositeOperation = 'overlay';
  ctx.fillStyle = ctx.createPattern(grain,'repeat');
  ctx.fillRect(0,0,1920,1056);
  ctx.globalCompositeOperation = 'source-over';

  // Contact darkening follows the actual cover. The moving gate is clear.
  ctx.translate(960,0);
  ctx.scale(48,48);
  for (const {x,y,hx,hy,kind} of plan.panels) {
    if (y<0 || kind==='gate') continue;
    ctx.fillStyle = '#1b17150e';
    for (let i=1;i<11;i++) {
      const r = .0045*i*i;
      ctx.beginPath();
      ctx.roundRect(-x-hx-r,y-hy-r,2*(hx+r),2*(hy+r),r);
      ctx.fill();
    }
    if (kind!=='planter') continue;
    for (let i=0;i<150;i++) {
      const a = random()*tau, r = 1+random()**2*3.2;
      const u = -x+Math.cos(a)*r, v = y+Math.sin(a)*(r+1.1);
      ctx.fillStyle = ['#786327','#555029','#a28449','#515330'][i%4];
      ctx.beginPath();
      ctx.ellipse(u,v,.048,.024,random()*tau,0,tau);
      ctx.fill();
    }
  }
}

function forecourt(parent,plan,random,grain) {
  const ctx = canvas(1920,1056);
  paving(ctx,plan,grain,random);
  const bump = new T.CanvasTexture(grain);
  bump.wrapS = bump.wrapT = T.RepeatWrapping;
  bump.repeat.set(12,7);
  const ground = new T.Mesh(new T.PlaneGeometry(40,22),new T.MeshStandardMaterial({
    map:texture(ctx),roughness:.73,bumpMap:bump,bumpScale:.009,
  }));
  ground.rotation.z = Math.PI;
  ground.position.y = 11;
  ground.receiveShadow = true;
  parent.add(ground);
}

// Draw a single leafy spray. Cutout cards point out from each shoot and
// throw broken shadows through both sides of the canopy, without blending.
function spray(random) {
  const ctx = canvas(256);
  const vein = (x,y,u,v,width)=>{
    ctx.beginPath();
    ctx.moveTo(x,y);
    ctx.lineTo(u,v);
    ctx.strokeStyle = '#736349';
    ctx.lineWidth = width;
    ctx.stroke();
  };
  vein(128,256,128,22,3);
  for (let i=0;i<13;i++) {
    const a = i*.05-.3;
    const y = 244-i*15;
    const tip = 128+(i%2 ? 1 : -1)*Math.cos(a)*(88+random()*22-i*i*.27);
    const end = Math.max(16,y-40-random()*58);
    vein(128,y,tip,end,2);
    for (let j=0;j<5;j++) {
      const x = 128+(tip-128)*j/5, v = y+(end-y)*j/5;
      const u = x+(tip-128)*.22, b = v-(j%2 ? 39 : -15);
      vein(x,v,u,b,1.2);
      for (let k=0;k<9;k++) {
        const p = x+(u-x)*k*.125, q = v+(b-v)*k*.125;
        const shade = Math.floor(134+random()*117);
        ctx.fillStyle = 'rgb('+shade+','+shade+','+shade*.82+')';
        ctx.beginPath();
        ctx.ellipse(p,q,7+random()*6,2+random()*4,random()*Math.PI,0,tau);
        ctx.fill();
      }
    }
  }
  return texture(ctx);
}

function trees(parent,plan,random,grain) {
  const branches = [], leaves = [];
  const bark = 0xcaaa8a;
  function branch(x,y,z,dx,dy,dz,r) {
    const length = Math.hypot(dx,dy,dz);
    branches.push([bark,x+dx/2,y+dy/2,z+dz/2,r,length+.025,r,
      Math.asin(dz/length),0,Math.atan2(-dx,dy)]);
  }
  function shoot(x,y,z,size,shade) {
    const azimuth = random()*tau, tilt = .12+random()*1.47;
    const spread = Math.cos(tilt)*size*.5;
    leaves.push([shade,x-Math.sin(azimuth)*spread,y+Math.cos(azimuth)*spread,
      z+.5*Math.sin(tilt)*size,size,size,1,tilt,random()*2-1,azimuth]);
  }
  function canopy(x,y,z,scale) {
    const lean = random()*.26-.13;
    const fork = z+2.28;
    branch(x,y,z,lean,0,2.28,.205);
    x += lean;
    branch(x,y,fork,0,0,3.34*scale,.133);
    const angle = random()*tau;
    // Across the boulevard only the silhouette of each tree is visible.
    for (let i=0;i<15;i+=z ? 1 : 2) {
      const a = angle+i*2.399, base = fork+scale*i*.165;
      const r = scale*(1.23+random()*.82)*(1.15-i/27);
      const dx = -r*Math.sin(a), dy = r*Math.cos(a), dz = scale*(.9+random());
      branch(x,y,base,dx*.48,dy*.48,dz*.67,.088-i*.003);
      for (let j=-1;j<=1;j++) {
        const u = x+dx-dy*j*.44, v = y+dy+dx*j*.44;
        const w = base+dz+random()*.57;
        const bx = x+dx*.48, by = y+dy*.48, bz = base+dz*.67;
        branch(bx,by,bz,u-bx,v-by,w-bz,.036);
        const hue = new T.Color(0x527c4c).lerp(new T.Color(0xbcd66a),random()*.65+i*.023);
        for (let k=0;k<(z ? 4 : 3);k++) shoot(u,v,w,(1.04+random()*.88)*scale,hue);
      }
    }
  }
  for (const {kind,x,y,hx,hy,height} of plan.panels) {
    if (kind!=='planter') continue;
    const soil = height-.06;
    canopy(x,y,soil,1+random()*.15);
    for (let i=0;i<152;i++) {
      const u = x+(random()*2-1)*(hx-.36), v = y+(random()*2-1)*(hy-.36);
      shoot(u,v,soil-.032,.28+random()*.21,i%3 ? 0x567138 : 0x86994d);
    }
  }
  // Smaller boulevard trees opposite the mission area.
  for (const side of sides) {
    for (const y of [-5,10,24]) canopy(side*35,y,0,.86);
    for (const x of [10,24]) canopy(x*side,37,0,.94);
  }
  const trunk = canvas(256,512);
  trunk.drawImage(grain,0,0,256,512);
  for (let i=0;i<1750;i++) {
    trunk.fillStyle = i%4 ? '#2a252431' : '#fbf6da5c';
    trunk.fillRect(random()*256,random()*512,random()*4,random()*37);
  }
  batch(parent,new T.CylinderGeometry(.52,1,1,7,1,true),
    new T.MeshLambertMaterial({map:texture(trunk)}),branches);
  // A central fold keeps the silhouette irregular at grazing angles.
  const frond = new T.PlaneGeometry(1,1,2,1);
  for (const i of [0,2,3,5]) frond.attributes.position.setZ(i,.18);
  frond.computeVertexNormals();
  batch(parent,frond,new T.MeshLambertMaterial({
    map:spray(random),side:T.DoubleSide,alphaTest:.41,emissive:0x101b0a,
  }),leaves);
}

// Repeat the street section on the three open sides of the compound.
// Local U runs along the kerb, V points away from the playable area.
function boulevard(parent,grain) {
  const parts = [], wheels = [];
  const curb = 0xbab7ac, steel = 0x434d50, dark = 0x242a30;
  const paint = 0xf2edda, amber = 0xf2ac42, blue = 0x23558d;
  const grit = new T.CanvasTexture(grain);
  grit.wrapS = grit.wrapT = T.RepeatWrapping;
  grit.repeat.set(16,16);
  const asphalt = new T.Mesh(new T.PlaneGeometry(260,260),new T.MeshLambertMaterial({
    color:0x525961,map:grit,
  }));
  asphalt.position.z = -.14;
  asphalt.receiveShadow = true;
  parent.add(asphalt);
  for (const side of [0,-1,1]) {
    const box = (color,u,v,z,w,d,h)=>parts.push(side ?
      [color,side*(20+v),u,z,d,w,h] : [color,u,22+v,z,w,d,h]);
    const length = side ? 22 : 40;
    const center = side ? 11 : 0;
    box(curb,center,1,-.075,length,2,.14);
    box(curb,center,16,-.075,length+12,6,.14);
    box(steel,center,2,-.09,length,.08,.09);
    box(steel,center,13,-.09,length+12,.08,.09);
    box(steel,center,.2,.78,length,.21,.13);
    box(steel,center,.19,1.41,length,.13,.082);
    box(curb,center,.19,1.464,length,.11,.024);
    for (let u=center-length/2+1;u<center+length/2;u+=2) {
      box(curb,u,.2,.36,1.986,.38,.73);
      box(steel,u,.2,1.1,.13,.19,.64);
      box(dark,u,.08,1.13,.132,.065,.28);
      box(amber,u,.045,1.13,.095,.02,.21);
      for (const offset of sides) box(steel,u+offset*.82,.01,.54,.058,.025,.058);
    }
    for (let u=center-length/2;u<center+length/2;u+=.24) box(steel,u,.2,1.1,.023,.04,.56);

    // Priority lane, crossing, traffic signals and suspended street luminaires.
    for (const v of [2.32,12.68]) box(paint,center,v,-.14,length,.1,.02);
    for (let u=center-length/2;u<center+length/2;u+=4) box(amber,u,7.5,-.14,2,.135,.02);
    for (const sign of sides) for (let i=0;i<7;i++) {
      const offset = sign*(length*.5+17+i*4);
      box(amber,center+offset,7.5,-.14,2,.135,.02);
    }
    for (let i=0;i<11;i++) box(paint,center,2.8+i*.94,-.135,3.4,.46,.023);
    for (const sign of sides) {
      const u = center+sign*(length/2-2.6);
      box(steel,u,1.57,3.14,.14,.14,6.55);
      box(steel,u,2.65,6.34,.16,2.3,.15);
      box(steel,u,4,6.32,.46,1.52,.15);
      box(paint,u,4,6.235,.42,1.31,.03);
      const signal = center+sign*2.7, v = sign===1 ? 1.62 : 13.4;
      box(steel,signal,v,1.95,.12,.12,4.1);
      box(dark,signal,v,3.68,.32,.47,1.24);
      for (const face of sides) for (let i=0;i<3;i++)
        box(i===0 ? 0xfe4b2c : steel,signal+face*.17,v,4.05-i*.37,.05,.27,.26);
      box(blue,signal,v-.08,2.64,1.31,.083,.39);
      box(paint,signal,v-.13,2.64,.8,.025,.05);
      for (let j=0;j<4;j++) box(paint,signal+(.2+j*.05)*sign,v-.14,2.64,.05,.025,.24-j*.05);
    }

    // Electric transit coach at the rear crossing, service vans at the curbs.
    const u = side ? 1 : -10, v = side===1 ? 4.2 : 10.72;
    const w = side ? 5.4 : 12.6, h = side ? 2.12 : 3.24;
    const shell = side===1 ? 0x688199 : 0xe4e2d4;
    box(0x161d21,u,v,-.136,w,2.6,.018);
    box(dark,u,v,.36,w-.48,2.15,.4);
    box(shell,u,v,.86,w,2.49,1.04);
    box(0x243b4a,u,v,h/2+.57,w-.21,2.43,h-1.47);
    box(shell,u,v,h-.13,w-.35,2.46,.26);
    box(steel,u,v,h+.12,w*.57,1.82,.24);
    for (const s of sides) {
      box(blue,u,v+s*1.25,1.2,w-.12,.03,.19);
      box(shell,u-s*(w*.5-.32),v,h/2+.52,.24,2.46,h-1.32);
      const end = u+s*w*.5;
      box(dark,end,v,.65,.125,2.43,.32);
      box(steel,end,v,.98,.1,2.3,.22);
      box(amber,end+s*.1,v,.65,.084,.54,.18);
      for (const a of sides) {
        box(s===1 ? paint : 0xdf4120,end+s*.06,v+a*.91,.97,.08,.37,.154);
        box(dark,end+s*.05,v+a*1.27,h-.5,.245,.38,.14);
      }
      for (let i=0;i<(side ? 2 : 6);i++)
        box(steel,u-w*.5+1.86+i*1.75,v+s*1.22,h/2+.6,.115,.05,h-1.4);
      const axle = u+s*w*.33;
      wheels.push(side ? [dark,side*(20+v),axle,.325,.47,2.57,.47,0,0,half] :
        [dark,axle,22+v,.325,.47,2.57,.47]);
      wheels.push(side ? [curb,side*(20+v),axle,.325,.19,2.59,.19,0,0,half] :
        [curb,axle,22+v,.325,.19,2.59,.19]);
      if (!side) {
        box(dark,u+2,v+1.26*s,1.67,1.73,.05,2.63);
        for (const a of sides) box(0x263d4e,u+2+a*.42,v+1.29*s,1.86,.72,.04,2.21);
      }
    }
  }
  batch(parent,new T.BoxGeometry(),new T.MeshLambertMaterial(),parts);
  batch(parent,new T.CylinderGeometry(1,1,1,12),new T.MeshLambertMaterial(),wheels);
}

function offices(random) {
  const ctx = canvas(512,768);
  ctx.fillStyle = '#2f4048';
  ctx.fillRect(0,0,512,768);
  for (let y=0;y<768;y+=64) {
    for (let x=0;x<512;x+=32) {
      const glass = ctx.createLinearGradient(x,y,x+8,y+48);
      glass.addColorStop(0,'#455865');
      glass.addColorStop(1,random()<.065 ? '#f9deb1' : '#a2bbca');
      ctx.fillStyle = glass;
      ctx.fillRect(x+1,y+5,30,45);
      ctx.fillStyle = random()<.42 ? '#d4d9cf59' : '#15243662';
      ctx.fillRect(x+1,y+5,30,random()*45);
    }
    ctx.fillStyle = '#8395a1';
    ctx.fillRect(0,y+53,512,10);
    ctx.fillStyle = '#b6c0bd';
    ctx.fillRect(0,y+53,512,2);
  }
  const map = texture(ctx);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  return map;
}

function skyline(parent,random) {
  // Preserve the module and storey spacing across differently sized towers.
  const position = [], uv = [], colors = [], indices = [], trim = [];
  function tower(x,y,w,d,floors) {
    const h = floors*3.6;
    const color = new T.Color().setHSL(.53+random()*.08,.2*random(),.52+random()*.35);
    for (const side of sides) for (const front of [false,true]) {
      const i = position.length/3;
      const u = (front ? w : d)/28.8, v = floors/12;
      for (const z of [0,h]) for (const end of sides) {
        const px = x+(front ? -end : 1)*side*w/2;
        const py = y+(front ? 1 : end)*side*d/2;
        position.push(px,py,z);
        uv.push(end===1 ? u : 0,z ? v : 0);
        const tint = z ? 1 : .42;
        colors.push(color.r*tint,color.g*tint,color.b*tint);
      }
      indices.push(i,i+1,i+2,i+1,i+3,i+2);
    }
    const ledge = random()<.5 ? 0xa9b3b6 : 0x546675;
    const ribbed = random()<.56;
    trim.push([ledge,x,y,h,w+.48,d+.48,.85],
      [0x65737b,x,y,h+1.64,w*.64,d*.66,3.28],
      [ledge,x,y,h+3.38,w*.65,d*.67,.27],
      [0x45525a,x+.17*w,y,h+5,.18,.18,9]);
    if (ribbed) {
      for (const side of sides) for (const offset of [-.49,-.26,.26,.49]) {
        trim.push([ledge,x+offset*w,y+side*d/2,h/2,.56,.83,h+1.4],
          [ledge,x+side*w/2,y+offset*d,h/2,.83,.56,h+1.4]);
      }
    } else {
      for (let z=3.6;z<h;z+=7.2) trim.push([ledge,x,y,z,w+.92,d+.92,.43]);
    }
    if (Math.abs(x)<=55 && Math.abs(y)<=55) {
      trim.push([0x41484b,x,y,4.49,w+4,d+4,.55],
        [ledge,x,y,4.8,w+4.12,d+4.12,.15]);
      for (const a of sides) for (const b of sides)
        trim.push([ledge,x+a*(w*.5+.74),y+b*(d*.5+.74),2,.85,.85,4.5]);
    }
  }
  for (const side of sides) {
    tower(50*side,-38,19,19,8);
    tower(50*side,-15,19,18,side===1 ? 14 : 7);
    tower(50*side,8,19,18,side===1 ? 4 : 3);
    tower(50*side,32,19,18,side===1 ? 10 : 16);
    tower(side*21,51,24,17,side===1 ? 4 : 7);
  }
  for (const radius of [79,111]) for (let i=0;i<16;i++) {
    if (radius===79 && i===2) continue;
    const a = i*tau/16+radius*.009;
    const r = radius+random()*7;
    tower(r*Math.cos(a),r*Math.sin(a),15+random()*11,17+random()*8,13+Math.floor(random()*18));
  }
  // Lower office blocks close the horizon between the free-standing towers.
  for (const side of sides) {
    tower(0,side*101,196,6,6);
    tower(side*101,0,6,196,4);
  }
  const shell = new T.BufferGeometry();
  shell.setAttribute('position',new T.Float32BufferAttribute(position,3));
  shell.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  shell.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  shell.setIndex(indices);
  shell.computeVertexNormals();
  parent.add(new T.Mesh(shell,new T.MeshLambertMaterial({
    map:offices(random),vertexColors:true,
  })));
  batch(parent,new T.BoxGeometry(),new T.MeshLambertMaterial(),trim,false);
}

export function city(parent,plan) {
  let seed = 7342;
  const random = ()=>(seed=seed*16807%2147483647)/2147483647;
  const grain = aggregate(random);
  forecourt(parent,plan,random,grain);
  trees(parent,plan,random,grain);
  boulevard(parent,grain);
  skyline(parent,random);
}

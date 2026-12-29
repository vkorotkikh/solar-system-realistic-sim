// The Directorate faces +Y. The entrance, plaza cover and collision surfaces
// belong to the plan. Keep this skin thin enough to show impacts on the walls.
import * as T from 'three';

const joint = 0x1a242d, steel = 0x34414d, alloy = 0x82919a, stone = 0xe0dbca;
const blue = 0x23558d, silver = '#efede2';
// Cladding only sits millimetres ahead of the ballistic surface. Separate
// the skin and its lettering in depth even from the far end of the pad.
const skin = {polygonOffset:true,polygonOffsetUnits:-1};

function print(width,height,paint) {
  if (typeof document==='undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  let seed = 773;
  paint(ctx,()=> (seed=seed*16807%2147483647)/2147483647);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

// Aged cladding. The gradient leaves a little grime under the upper seal
// and a deeper stain where water collects at the lower edge of each panel.
function weather(ctx,random,concrete) {
  const {width:w,height:h} = ctx.canvas;
  const pixels = ctx.createImageData(w,h);
  for (let i=0;i<pixels.data.length;i+=4) {
    const value = concrete ? 202+random()*53-random()**16*65 : 218+random()*37;
    pixels.data[i] = pixels.data[i+1] = pixels.data[i+2] = value;
    pixels.data[i+3] = 255;
  }
  ctx.putImageData(pixels,0,0);
  const gradient = ctx.createLinearGradient(0,0,0,h);
  gradient.addColorStop(0,'#28221e65');
  gradient.addColorStop(.06,'#28221e05');
  gradient.addColorStop(.78,'#28221e00');
  gradient.addColorStop(1,'#3b302682');
  ctx.fillStyle = gradient;
  ctx.fillRect(0,0,w,h);
  for (let i=0;i<w;i++) {
    ctx.fillStyle = random()<.7 ? '#4233230b' : '#f6f2e616';
    ctx.fillRect(random()*w,random()*-50,1+random()**4*28,random()**4*h*1.2);
  }
  for (const [inset,color] of [[0,'#10171688'],[3,'#ffffffbb']]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.strokeRect(inset,inset,w-inset*2,h-inset*2);
  }
}

function formwork(ctx,random) {
  weather(ctx,random,true);
  // Casting joints, pinholes and the plugged holes from the form ties.
  for (let x=192;x<768;x+=192) {
    ctx.fillStyle = '#312e282c';
    ctx.fillRect(x,0,1.5,384);
    ctx.fillStyle = '#ffffff64';
    ctx.fillRect(x+1.5,0,1,384);
  }
  for (let i=0;i<900;i++) {
    const x = random()*768, y = random()*384, r = .7+random()**3*2.2;
    ctx.fillStyle = '#fffaf29c';
    ctx.fillRect(x,y+1,r,r);
    ctx.fillStyle = '#473e3458';
    ctx.fillRect(x,y,r,r);
  }
  for (const x of [48,336,432,720]) for (const y of [39,345]) {
    for (const [offset,color] of [[2,'#faf9f2'],[0,'#7a7770'],[1,'#ada89d']]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x,y+offset,offset===1 ? 3 : 4,0,2*Math.PI);
      ctx.fill();
    }
  }
}

function rivets(ctx) {
  for (const x of [32,480]) for (const y of [32,480]) {
    for (const [r,offset,color] of [[7,1,'#ecede2'],[7,-1,'#151920'],[5,0,'#abb3b6'],[2,0,'#293038']]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x,y+offset,r,0,Math.PI*2);
      ctx.fill();
    }
  }
}

function enamel(ctx,random) {
  weather(ctx,random,false);
  for (let i=0;i<2400;i++) {
    ctx.fillStyle = i%2 ? '#fefeff3d' : '#212b3610';
    ctx.fillRect(random()*512,random()*512,random()*135,1);
  }
  // Rolled rim around the cassette, with small chips in the enamel.
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#1d2a3d69';
  ctx.strokeRect(12,12,488,488);
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#ffffffdc';
  ctx.strokeRect(15,15,482,482);
  for (let i=0;i<220;i++) {
    const x = random()*512, y = random()**4*18;
    ctx.fillStyle = i%3 ? '#28282847' : '#fbfff577';
    ctx.fillRect(x,i%2 ? y : 512-y,random()*8,random()*3);
  }
  rivets(ctx);
}

// A single skyline spans every pane on both wings. World-space UVs keep
// the rooflines aligned across storeys, including the shorter upper floors.
function glazing(ctx,random) {
  const sky = ctx.createLinearGradient(0,0,0,768);
  sky.addColorStop(0,'#54738a');
  sky.addColorStop(.7,'#98bace');
  sky.addColorStop(1,'#c2d3d4');
  ctx.fillStyle = sky;
  ctx.fillRect(0,0,1024,768);
  for (const color of ['#476175a0','#243b50cb']) {
    for (let x=-20;x<1024;) {
      const w = 32+random()*140, y = 276+random()*386;
      ctx.fillStyle = color;
      ctx.fillRect(x,y,w,768-y);
      ctx.fillRect(x+8,y-8,w*.4,9);
      ctx.fillStyle = '#06162142';
      ctx.fillRect(x,y,w*.25,768-y);
      for (let j=y+4;j<768;j+=12) ctx.fillRect(x+2,j,w-4,6);
      x += w+random()*75;
    }
  }
  for (const bottom of [2.07,6.46,10.46,14.46,18.46,22.46,26.46]) {
    const top = 768-24*(bottom+3.08);
    const shadow = ctx.createLinearGradient(0,top,0,top+74);
    shadow.addColorStop(0,'#0b1724d0');
    shadow.addColorStop(.25,'#19253422');
    shadow.addColorStop(1,'#0d192521');
    ctx.fillStyle = shadow;
    ctx.fillRect(0,top,1024,74);
    for (let i=0;i<40;i++) {
      const x = i*25.6;
      ctx.fillStyle = 'rgba(4,18,31,'+(.18+.48*random())+')';
      ctx.fillRect(x,top,25.6,74);
      if (random()<.15) {
        ctx.fillStyle = '#b0aba153';
        const length = 14+random()*50;
        for (let y=0;y<length;y+=2.4) ctx.fillRect(x,top+y,25.6,1.48);
      } else if (random()<.29) {
        ctx.fillStyle = '#fbf1cb94';
        ctx.fillRect(x+4,top+21,17,1.5);
        ctx.fillRect(x+7,top+27,11,1);
      }
    }
  }
  for (let i=0;i<4500;i++) {
    ctx.fillStyle = '#d0edfa0a';
    ctx.fillRect(random()*1024,random()*768,random()*3,random()*125);
  }
}

function ribbons(parent,panes) {
  const positions = [], uv = [], indices = [];
  for (const [x,y,z,w,h] of panes) {
    const first = positions.length/3;
    for (const px of [x+w/2,x-w/2]) for (const pz of [z-h/2,z+h/2]) {
      positions.push(px,y,pz);
      uv.push(.5-px/40,pz/32);
    }
    indices.push(first,first+2,first+1,first+1,first+2,first+3);
  }
  const glass = new T.BufferGeometry();
  glass.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  glass.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  glass.setIndex(indices);
  glass.computeVertexNormals();
  const map = print(1024,768,glazing);
  const mesh = new T.Mesh(glass,new T.MeshStandardMaterial({
    ...skin,map,color:map ? 0xffffff : 0x294255,metalness:.46,roughness:.19,envMapIntensity:.45,
  }));
  mesh.receiveShadow = true;
  mesh.name = 'Office glazing';
  parent.add(mesh);
}

function crest(ctx,x,y,r) {
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(r,r);
  ctx.strokeStyle = ctx.fillStyle = silver;
  ctx.lineWidth = .047;
  function ring(w,h) {
    ctx.beginPath();
    ctx.ellipse(0,0,w,h,0,0,2*Math.PI);
    ctx.stroke();
  }
  ring(.78,.78);
  ring(.42,.78);
  ring(.78,.35);
  ctx.fillRect(-.78,-.018,1.56,.036);
  ctx.lineWidth = .079;
  ctx.strokeStyle = '#e2c491';
  ctx.beginPath();
  ctx.ellipse(0,0,1.23,.325,-.55,.12,3.3);
  ctx.stroke();
  ctx.restore();
}

function lettering(ctx,text,x,y,size,tracking,width) {
  ctx.font = '700 '+size+'px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.letterSpacing = tracking+'px';
  ctx.fillStyle = silver;
  ctx.fillText(text,x,y,width);
}

// Gather rigid pieces by finish. Rotate the unit cube before scaling so
// the printed front reads left to right as the operator walks toward -Y.
function batch(parent,name,parts,material,cast=false) {
  const box = new T.BoxGeometry().rotateX(Math.PI/2).rotateZ(Math.PI);
  const mesh = new T.InstancedMesh(box,material,parts.length);
  const matrix = new T.Matrix4(), tint = new T.Color();
  for (const [i,[color,x,y,z,w,d,h]] of parts.entries()) {
    mesh.setMatrixAt(i,matrix.makeScale(w,d,h).setPosition(x,y,z));
    mesh.setColorAt(i,tint.setHex(color));
  }
  mesh.name = name;
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  parent.add(mesh);
}

function standard(parent) {
  const map = print(384,1024,(ctx,random)=>{
    ctx.fillStyle = '#225992';
    ctx.fillRect(0,0,384,1024);
    ctx.fillStyle = '#194575';
    for (let i=0;i<3;i++) {
      ctx.beginPath();
      ctx.moveTo(0,360-i*70);
      ctx.lineTo(384,80-i*70);
      ctx.lineTo(384,135-i*70);
      ctx.lineTo(0,415-i*70);
      ctx.fill();
    }
    crest(ctx,192,646,144);
    lettering(ctx,'UNN',197,904,106,9,297);
    ctx.fillRect(0,960,384,64);
    ctx.fillStyle = '#cbdce3';
    ctx.fillRect(0,956,384,5);
    ctx.fillRect(0,979,384,5);
    for (let i=0;i<8500;i++) {
      ctx.fillStyle = '#06172a11';
      ctx.fillRect(random()*384,random()*1024,1,random()*48);
    }
  });
  const cloth = new T.PlaneGeometry(3.22,8.6,48,16);
  const p = cloth.attributes.position;
  for (let i=0;i<p.count;i++) {
    const x = p.getX(i), drop = 4.3-p.getY(i);
    p.setZ(i,(.04+drop*.014)*Math.sin(x*6+drop*.35)+.032*Math.sin(x*13));
  }
  cloth.computeVertexNormals();
  const flag = new T.Mesh(cloth,new T.MeshStandardMaterial({
    map,color:map ? 0xffffff : blue,side:T.DoubleSide,roughness:1,
  }));
  flag.name = 'Directorate standard';
  flag.rotation.set(Math.PI/2,0,Math.PI,'ZXY');
  flag.position.set(6,1.33,11.35);
  flag.receiveShadow = true;
  parent.add(flag);
}

// The roof becomes visible above the canopy on the descent. Use the
// existing metal, precast and beacon batches for the plant and parapet.
function roofline(trim,concrete,lamps) {
  for (const [x,y,z,w,d,core] of [[0,-14,18.6,40,28,-12],[8,-11.25,30.6,24,16,12]]) {
    trim.push([steel,x,y,z,w,d,.26]);
    for (const side of [-1,1]) {
      trim.push([alloy,x,y+side*(d-.21)/2,z+.37,w,.21,.57],
        [alloy,x+side*(w-.21)/2,y,z+.37,.21,d,.57]);
    }
    concrete.push([stone,core,y-2,z+1.45,8.4,5.6,2.94]);
    trim.push([steel,core,y-2,z+2.98,8.76,5.92,.22]);
    for (const side of [-1,1]) {
      trim.push([joint,core+side*2,y+.88,z+1.45,3.28,.16,1.95]);
      for (let i=0;i<8;i++) {
        trim.push([alloy,core+side*2,y+1,z+.65+i*.23,3.18,.12,.094]);
      }
    }
  }
  // Antenna with two sector arrays and aircraft warning lights.
  trim.push([steel,12,-13.25,36.72,.31,.31,6.64],
    [alloy,12,-13.25,40.66,.092,.092,1.36]);
  lamps.push([0xff4120,12,-13.25,41.43,.16,.16,.21]);
  for (const side of [-1,1]) {
    trim.push([alloy,12+side*.69,-13.25,38,.34,.43,2.12],
      [steel,12+side*.36,-13.25,37.34,.68,.14,.14]);
    const x = 8+side*11.6;
    trim.push([joint,x,-3.65,31.47,.26,.26,.53]);
    lamps.push([0xff4120,x,-3.65,31.83,.16,.16,.19]);
  }
}

export function embassy(parent,plan) {
  const {gate} = plan;
  const trim = [], ground = [], concrete = [], windows = [], canopy = [], lamps = [];
  const face = gate.y+gate.hy, opening = gate.hx;
  const cement = print(768,384,formwork);
  const coating = print(512,512,enamel);
  const fascia = print(1536,128,ctx=>{
    ctx.fillStyle = '#172b3f';
    ctx.fillRect(0,0,1536,128);
    crest(ctx,194,64,51);
    lettering(ctx,'UNN',404,94,90,6,244);
    ctx.fillStyle = '#a2bac6';
    ctx.fillRect(559,24,3,80);
    lettering(ctx,'DIRECTORATE',965,91,80,15,742);
  });
  const plaque = print(512,512,ctx=>{
    ctx.fillStyle = '#173553';
    ctx.fillRect(0,0,512,512);
    ctx.strokeStyle = '#9faebb';
    ctx.lineWidth = 4;
    ctx.strokeRect(16,16,480,480);
    lettering(ctx,'ACCESS',262,88,51,11,391);
    lettering(ctx,'01',262,342,322,2,408);
    ctx.fillStyle = '#f0a348';
    ctx.fillRect(60,381,392,7);
    lettering(ctx,'AUTHORIZED ONLY',259,450,36,3,399);
    rivets(ctx);
  });

  const credentials = print(512,512,ctx=>{
    ctx.fillStyle = '#173553';
    ctx.fillRect(0,0,512,512);
    ctx.strokeStyle = '#9faebb';
    ctx.lineWidth = 4;
    ctx.strokeRect(16,16,480,480);
    ctx.strokeStyle = ctx.fillStyle = silver;
    ctx.lineWidth = 14;
    ctx.strokeRect(102,102,308,202);
    ctx.fillRect(102,140,308,18);
    ctx.fillRect(259,202,100,13);
    ctx.fillRect(259,239,75,13);
    ctx.beginPath();
    ctx.arc(181,209,25,0,Math.PI*2);
    ctx.moveTo(137,284);
    ctx.arc(181,284,44,Math.PI,2*Math.PI);
    ctx.fill();
    ctx.fillStyle = '#f0a348';
    ctx.fillRect(60,354,392,7);
    lettering(ctx,'PRESENT ID',259,438,48,5,398);
    rivets(ctx);
  });

  // Keep the cladding and glass within the 5 mm impact-mark offset. Only
  // the access readers and narrow strips beside the door stand proud.
  for (const s of [-1,1]) {
    // Keep the skirting below the cladding to avoid depth overlap.
    trim.push([joint,s*(10+opening/2),face+.001,.1,20-opening,.002,.2]);
    for (let col=0;col<3;col++) {
      const w = (8-opening)/3, x = s*(opening+(col+.5)*w);
      for (let row=0;row<3;row++) {
        const color = col===1 ? 0x284f75 : [0x526371,0x74818b,0x657583][row];
        ground.push([color,x,face+.002,1.16+row*1.78,w-.019,.002,1.763]);
      }
      const bay = s*(10+col*4);
      concrete.push([stone,bay,face+.002,1.12,3.98,.002,1.85],
        [stone,bay,face+.002,5.28,3.98,.002,.61]);
      windows.push([bay,face+.003,3.5,3.97,2.86]);
      for (let j=-1;j<=1;j++) {
        trim.push([joint,bay+j,face+.0035,3.5,.05,.001,2.86]);
      }
      trim.push([steel,bay-1.91,face+.0035,3.5,.18,.001,2.9],
        [alloy,bay,face+.004,2.05,4,.001,.08]);
      for (let i=0;i<5;i++) trim.push([steel,bay,face+.004,4.45+i*.107,4,.001,.055]);
    }

    const jamb = s*(opening+.14);
    trim.push([joint,jamb,face+.044,2.8,.28,.088,5.6],
      [alloy,jamb,face+.088,2.8,.18,.012,5.6],
      [steel,jamb,face+.097,2.8,.14,.012,5.5],
      [joint,s*2.76,face+.045,1.58,.32,.09,.54],
      [alloy,s*2.76,face+.091,1.58,.29,.01,.5],
      [joint,s*2.76,face+.098,1.58,.25,.01,.46]);
    for (let i=0;i<5;i++) trim.push([steel,s*2.76,face+.105,1.48+i*.025,.17,.004,.013]);
    lamps.push([0xffad45,s*2.76,face+.106,1.73,.17,.006,.037],
      [0xffcc7c,jamb,face+.107,3.14,.05,.008,3.61]);

    // Paired cameras mount below the soffit, above suit boost clearance.
    const x = s*4.84;
    trim.push([steel,x,2.54,5.53,.35,.28,.19],
      [joint,x,2.54,5.36,.11,.11,.21],
      [alloy,x,2.66,5.18,.35,.64,.24],
      [steel,x,2.98,5.18,.31,.056,.21],
      [joint,x,3.03,5.18,.16,.082,.15],
      [0x32516a,x,3.078,5.18,.096,.018,.1],
      [alloy,x,2.73,5.315,.41,.82,.047]);
    lamps.push([0xff5128,x+s*.118,3.016,5.18,.023,.018,.034]);
  }

  // Cantilever and the recessed lights in its louvered soffit.
  canopy.push([joint,0,1.42,6.15,13.9,3.3,.98],[steel,0,3.14,6.16,13.98,.2,1.05],
    [alloy,0,1.55,6.72,14.16,3.55,.09],[alloy,0,3.14,5.66,14.02,.28,.052]);
  for (let i=0;i<18;i++) {
    trim.push([0x826749,0,.42+i*.144,5.642,13.8,.093,.045]);
  }
  for (let i=-3;i<=3;i++) {
    trim.push([joint,i*2,1.65,5.63,.21,2.55,.03]);
    lamps.push([0xffefc5,i*2,1.65,5.607,.112,2.39,.014]);
  }
  lamps.push([0xf0e9ce,0,3.25,5.708,13.74,.022,.019]);

  // Podium and set-back office tower. Keep the roof clear of the interior
  // ceiling and out of the plaza shadow pass used for the ground floor.
  trim.push([joint,0,-24.1,6.12,40,47.8,.8],
    [steel,0,.054,6.03,40,.628,.86],
    [alloy,0,.72,6.42,40.46,.67,.094]);
  for (const s of [-1,1]) {
    const x = 13.54*s;
    trim.push([joint,x,.61,6.09,13.08,.59,.62],
      [alloy,x,.91,5.79,13.08,.044,.056]);
    for (let i=0;i<4;i++) trim.push([steel,x,.922,5.91+i*.123,13.08,.08,.073]);
  }
  // At street-facing levels, align the glazing with the ballistics plane.
  for (let level=0;level<6;level++) {
    const tower = level>=3, y = tower ? -3.25 : face-.067;
    const bays = tower ? 6 : 10, width = bays*4, center = 20-width/2;
    const z = 6.5+level*4;
    const depth = tower ? 16 : 28;
    trim.push([joint,center,y-depth/2-.1,z+1.92,width,depth,4.26],
      [steel,center,y+.36,z+3.08,width,.8,.1],
      [alloy,center,y+.77,z+3.1,width,.055,.052]);
    windows.push([center,y+.07,z+1.5,width,3.08]);
    for (let bay=0;bay<bays;bay++) {
      const x = 18-bay*4;
      concrete.push([bay%3 ? stone : 0xcdc9be,x,y+.24,z+3.57,3.979,.88,.84]);
      for (const dx of [-1,0,1]) {
        trim.push([joint,x+dx,y+.15,z+1.5,.073,.23,3.1],
          [alloy,x+dx,y+.27,z+1.5,.039,.024,3.1]);
      }
      trim.push([steel,x,y+.13,z+2.36,4,.11,.074]);
    }
    for (let i=0;i<=bays;i++) {
      const x = 20-4*i;
      concrete.push([stone,x,y+.45,z+1.98,.46,1.11,3.972]);
      trim.push([steel,x,y+1.015,z+1.98,.068,.02,3.97]);
    }
  }
  for (const s of [-1,1]) trim.push([steel,6+s*1.75,.62,15.68,.11,1.55,.14]);
  trim.push([alloy,6,1.33,15.67,3.79,.15,.14]);
  roofline(trim,concrete,lamps);
  standard(parent);

  batch(parent,'Precast frame',concrete,new T.MeshStandardMaterial({
    ...skin,map:cement,roughness:.92,bumpMap:cement,bumpScale:.25,
  }));
  ribbons(parent,windows);
  batch(parent,'Facade trim',trim,new T.MeshStandardMaterial({metalness:.36,roughness:.55}));
  batch(parent,'Entry panels',ground,new T.MeshStandardMaterial({
    ...skin,map:coating,roughness:.59,metalness:.21,bumpMap:coating,bumpScale:.15,
  }),true);
  batch(parent,'Canopy',canopy,new T.MeshStandardMaterial({metalness:.32,roughness:.51}),true);
  batch(parent,'Entry lighting',lamps,new T.MeshBasicMaterial({toneMapped:false}));
  if (fascia) batch(parent,'Directorate lettering',[[0xffffff,0,3.25,6.182,13.78,.013,.895]],
    new T.MeshBasicMaterial({map:fascia}));
  for (const [x,map] of [[5.05,plaque],[-5.05,credentials]]) {
    if (map) batch(parent,'Security plaque',[[0xffffff,x,face+.0038,3.1,1.58,.001,1.58]],
      new T.MeshStandardMaterial({...skin,polygonOffsetUnits:-2,map}));
  }
}

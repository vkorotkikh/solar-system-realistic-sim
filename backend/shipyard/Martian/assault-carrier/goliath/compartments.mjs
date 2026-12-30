// Equipment attached to the shipPlan solids. Metres, Z up. The panels
// supply the collision surfaces and the pod and lift have their own kit.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { corridorWalls } from './corridor.mjs';

const sides = [-1,1], pi = Math.PI;
const rubber = 0x101820, steel = 0x778995, plate = 0x344656, ceramic = 0xd3dad6;
const ice = 0x8adcff, gold = 0xffad4c, teal = 0x14837c;
const decks = [
  ['RECEIVING','FREIGHT','BAY A','BAY B','LIFT','STOWAGE'],
  ['HABITATION','MEDICAL','BERTHS','TRIAGE','MESS','LIFT'],
  ['COMMAND','COMBAT INFO','SENSORS','COMMS','FIRE CONTROL','UNN'],
];

// Shared atlas. The upper row holds one plot and four diagnostic feeds.
// Two placard rows, gauges and key legends, then four inventory tags.
const atlasHeight=1280;
const tags=[
  ['COLD STORES','AVIONICS','SPARES','CABIN AIR'],
  ['RATION A','RATION B','DRESSINGS','TRAUMA'],
  ['TRACKING','FIRE CTRL','RELAY','TACTICAL'],
];
const keys=['1','2','3','4','5','6','7','8','9','0','CLR','SET'];
function region(deck,id) {
  if (typeof id==='string') {
    if (id==='pressure') return [0,1024,1024,128];
    if (keys.includes(id)) return [1056+keys.indexOf(id)*80,1048,80,80];
    const tag=tags[deck-1].indexOf(id);
    if (tag>=0) return [tag*512,1152,512,128];
    const i = decks[deck-1].indexOf(id);
    return [i%3*680,512+Math.floor(i/3)*256,680,256];
  }
  if (!id) return [0,0,1024,512];
  return [1024+(id-1)%2*512,Math.floor((id-1)/2)*256,512,256];
}

function atlas({deck,panels,exit}) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = atlasHeight;
  const c = canvas.getContext('2d');
  const accent = ['#ffb150','#7df2d3','#69c6ff'][deck-1];
  function rect(color,x,y,w,h) {
    c.fillStyle = color;
    c.fillRect(x,y,w,h);
  }
  function text(color,str,x,y,size,width,font='monospace') {
    c.fillStyle = color;
    c.font = 'bold '+size+'px '+font;
    c.fillText(str,x,y,width);
  }
  rect('#071524',0,0,2048,atlasHeight);
  let seed=631;
  const random=()=>(seed=seed*16807%2147483647)/2147483647;
  for (const label of decks[deck-1]) {
    c.save();
    const [u,v] = region(deck,label);
    c.translate(u,v);
    // Enamel inserts sit under a rolled alloy lip. The deck number is
    // picked out in the same colour as the diagnostic instruments.
    const coat=c.createLinearGradient(0,0,0,256);
    coat.addColorStop(0,'#101c28');
    coat.addColorStop(.22,'#22425c');
    coat.addColorStop(1,'#122537');
    rect(coat,0,0,680,256);
    rect(accent,9,10,154,236);
    text('#142838','DECK',44,66,34,98);
    text('#142838','0'+deck,23,200,128,127,'sans-serif');
    rect('#0b1d2c',163,10,508,68);
    text(accent,'U N N',191,56,30,110);
    rect('#587084',307,27,3,34);
    text('#b9cbd3',['LOGISTICS','CREW SERVICES','OPERATIONS'][deck-1],331,55,26,241);
    for (let i=0;i<3;i++) rect(accent,601+i*13,32,8,23);
    text('#ecf5ef',label,187,193,101,466,'sans-serif');
    rect(accent,190,219,461,4);
    for (const i of [23,657]) for (const j of [25,231]) {
      for (const [r,tint] of [[9,'#0a192e'],[7,'#a6b6b8'],[4,'#283945']]) {
        c.beginPath();
        c.arc(i,j,r,0,2*pi);
        c.fillStyle=tint;
        c.fill();
      }
    }
    if (label==='LIFT') {
      text(accent,'❮',518,194,96,64,'sans-serif');
      if (deck===2) text(accent,'❯',593,194,96,64,'sans-serif');
    }
    // Scuffs collect near the clips and edges of the removable sign.
    for (let i=0;i<620;i++) {
      const d=12+random()**3*219;
      rect(i%2?'#ecf2fa30':'#0b101730',12+random()*648,i%3?d:256-d,1+random()**5*7,1.5);
    }
    rect('#f2f6eb59',8,9,664,3);
    rect('#02081198',8,241,664,6);
    c.restore();
  }
  const headers = [exit?'DECK PLAN':'ORBITAL PLOT','TELEMETRY','POWER BUS','AIR SUPPLY','RELAY'];
  for (let id=0;id<headers.length;id++) {
    const [u,v,w] = region(deck,id);
    c.save();
    c.translate(u,v);
    c.scale(w/1024,w/1024);
    rect('#162d41',0,0,1024,56);
    text('#e1f5ff','UNN   /   '+headers[id],24,39,30,600);
    text(accent,'CHANNEL    0'+(id+1),724,39,27,280);
    for (let x=24;x<680;x+=24) rect('#193447',x,82,1,408);
    for (let y=82;y<=490;y+=24) rect('#193447',24,y,648,1);
    if (id) {
      for (let i=0;i<3;i++) {
        const color = i===2 ? '#ffad53' : accent;
        c.strokeStyle = color;
        c.lineWidth = 4;
        c.beginPath();
        for (let x=0;x<648;x+=id%2?2:12) {
          const a = x*.029*id;
          const trace = Math.sin(a/6+i)+Math.sin(a+i)*.7+Math.sin(3*a)*.22;
          const y = 146+i*134-21*trace;
          if (id%2) c.lineTo(x+24,y);
          else rect(color,x+24,y,8,206+i*134-y);
        }
        c.stroke();
        const row=89+i*134;
        rect('#112637',697,row,303,124);
        rect(color,697,row,5,124);
        text('#aac5d9',['LINE','BUS','BANK','LINK'][id-1]+'   0'+(i+1),722,row+31,24,180);
        text(color,(54+30*Math.sin(id+i*24)).toFixed(1),721,row+102,65,185);
        text('#c6d9e8',['%','A','kPa','%'][id-1],910,row+100,27,69);
      }
    } else if (exit) {
      c.strokeStyle = '#799aac';
      c.lineWidth = 4;
      c.strokeRect(56,116,580,340);
      for (const {kind,x,y,hx,hy} of panels) {
        rect(kind==='wall'?'#4e6b80':'#63b8ce',196-(y+hy)*10,286-(x+hx)*10,hy*20,hx*20);
      }
      rect(accent,182-exit.y*10,272-exit.x*10,28,28);
      for (const [i,label] of decks[deck-1].entries()) {
        text(label==='LIFT'?accent:'#adcfde',label,714,153+i*54,32,280);
      }
    } else {
      c.strokeStyle = '#3883ae';
      c.lineWidth = 2;
      for (let r=1;r<=4;r++) {
        c.beginPath();
        c.arc(344,284,r*50,0,pi*2);
        c.stroke();
      }
      for (let i=0;i<12;i++) {
        const x=344+Math.cos(i*2.4)*(i+3)*15, y=284+Math.sin(i*2.4)*(i+3)*11;
        const color=i%5 ? accent : '#ff9951';
        rect(color,x-4,y-4,8,8);
        text(color,String(410+i),x+11,y+7,18,48);
      }
      for (let i=0;i<8;i++) {
        rect('#193447',698,86+i*51,297,42);
        text(i===2 ? '#ff9951' : accent,'0'+(i+1)+'    TRK   '+(411+i),712,115+i*51,25,268);
      }
    }
    c.restore();
  }
  const reflection=c.createLinearGradient(0,0,97,512);
  reflection.addColorStop(0,'#b5d9f018');
  reflection.addColorStop(.43,'#b5d9f008');
  reflection.addColorStop(.44,'#07122200');
  rect(reflection,0,0,2048,512);
  for (let y=0;y<512;y+=4) rect('#0b19361a',0,y,2048,1);
  // Printed scale and backlit readout for each bank of gas bottles.
  for (let i=0;i<2;i++) {
    const x=28+i*500;
    rect('#24435a',x-10,1034,484,108);
    rect('#0d1d2c',x-5,1039,474,98);
    text(accent,'SUPPLY  '+(i?'B':'A'),x+9,1076,25,180);
    text('#e7f1ed',i?'17.6':'18.2',x+215,1109,62,165);
    text('#83c6d2','MPa',x+394,1108,28,67);
    for (let j=0;j<18;j++) {
      rect(j<14-i ? accent : j>15 ? '#cc7536' : '#48586a',x+11+j*10,1090,7,24);
    }
  }
  for (const key of keys) {
    const [x,y]=region(deck,key);
    rect(key==='SET'?'#b35726':'#435361',x,y,80,80);
    rect('#ffffff58',x+9,y+6,62,2);
    rect('#00000058',x+9,y+71,62,3);
    c.textAlign='center';
    text('#edf3f1',key,x+40,y+55,43,57);
  }
  // Restrained contrast on printed inserts next to the backlit keys.
  c.textAlign='left';
  tags[deck-1].forEach((tag,i)=>{
    const [x,y]=region(deck,tag);
    rect('#2b3741',x,y,512,128);
    rect('#c7cbbe',x+6,y+6,500,116);
    rect(deck===2 && i>1 ? '#18857b' : '#33495a',x+10,y+10,101,108);
    text('#ebeade','0'+(i+1),x+17,y+89,66,86);
    text('#202a34',tag,x+129,y+65,48,350);
    text('#334655','UNN / '+deck+'-'+(113+i*17),x+129,y+104,25,183);
    for (let j=0;j<42;j++) rect('#29333d',x+322+j*4,y+78,(j*7+i)%3+1,29);
  });
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

// A single coat on the sheet metal, tube fittings and console housings.
// The green channel also modulates roughness across the brushed finish.
function brushed() {
  const n=384, data=new Uint8ClampedArray(n*n*4);
  let seed=984;
  const grain=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296-.5;
  for (let y=0;y<n;y++) {
    let brush=grain();
    for (let x=0;x<n;x++) {
      const lip=Math.min(x,y,n-1-x,n-1-y);
      brush=.96*brush+.14*grain();
      const chip=lip<3+grain()*9 && grain()>.21;
      const pit=grain()>.496;
      const tone=217+42*grain()+86*brush-53*Math.max(0,1-lip/12)+(chip ? 99 : pit ? -74 : 0);
      const i=(x+y*n)*4;
      data[i]=data[i+1]=data[i+2]=tone;
      data[i+3]=255;
    }
  }
  const map=new T.DataTexture(new Uint8Array(data.buffer),n,n);
  map.magFilter=T.LinearFilter;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=true;
  map.anisotropy=4;
  map.needsUpdate=true;
  return map;
}

function upholstery() {
  if (typeof document==='undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const c = canvas.getContext('2d');
  c.scale(2,2);
  c.fillStyle = '#f2f4f4';
  c.fillRect(0,0,256,256);
  c.fillStyle = '#10213820';
  for (let i=0;i<256;i+=1.5) {
    c.fillRect(0,i,256,.5);
    c.fillRect(i,0,.5,256);
  }
  // Depressed channels in the pad. Swell the surface between stitches.
  for (let x=32;x<241;x+=32) {
    const seam=c.createLinearGradient(x-14,0,x+14,0);
    seam.addColorStop(0,'#53687900');
    seam.addColorStop(.48,'#53687940');
    seam.addColorStop(.51,'#31445b9c');
    seam.addColorStop(.59,'#ffffff6b');
    seam.addColorStop(1,'#ffffff00');
    c.fillStyle=seam;
    c.fillRect(x-14,12,28,232);
  }
  // A compressed seam shadow along the piping, with double stitching.
  c.lineWidth = 6;
  c.strokeStyle = '#22304148';
  c.shadowBlur = 10;
  c.shadowColor = '#112238';
  c.strokeRect(9,9,238,238);
  c.shadowBlur = 0;
  c.lineWidth = 1;
  c.setLineDash([5,2]);
  for (const i of [13,17]) {
    c.strokeStyle='#5f6771';
    c.strokeRect(i,i,256-2*i,256-2*i);
    c.strokeStyle='#fff';
    c.strokeRect(i+.45,i+.45,256-2*i,256-2*i);
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

// Each mounting frame faces local -Y. Positive X reads left to right on
// the face. Instance the hardware, and batch all UV-mapped screens once.
function equipment(parent,plan) {
  const boxes = [], lamps = [], pads = [], drums = [], glass = [], leads = [];
  function mount(x,y,z=0,yaw=0) {
    const frame = new T.Matrix4().makeRotationZ(yaw).setPosition(x,y,z);
    function transform(u,v,h,pitch=0) {
      return new T.Matrix4().makeRotationX(pitch).setPosition(u,v,h).premultiply(frame);
    }
    function part(batch) {
      return (color,u,v,h,w,d,t,pitch) => {
        batch.push([color,transform(u,v,h,pitch).scale(new T.Vector3(w,d,t))]);
      };
    }
    function display(id,u,v,h,w,d,flat=false) {
      const panel = new T.PlaneGeometry(w,d);
      const uv = panel.attributes.uv;
      const [left,top,width,height] = region(plan.deck,id);
      for (let k=0;k<4;k++) {
        uv.setXY(k,(left+4+uv.getX(k)*(width-8))/2048,
          1-(top+4+(1-uv.getY(k))*(height-8))/atlasHeight);
      }
      glass.push(panel.applyMatrix4(transform(u,v,h,flat?0:pi/2)));
    }
    function cable(points,r) {
      const path = new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
      leads.push(new T.TubeGeometry(path,10,r,5).applyMatrix4(frame));
    }
    return {box:part(boxes),light:part(lamps),pad:part(pads),drum:part(drums),display,cable};
  }
  function finish() {
    function batch(parts,geometry,material) {
      const mesh = new T.InstancedMesh(geometry,material,parts.length);
      parts.forEach(([color,matrix],i)=>{
        mesh.setMatrixAt(i,matrix);
        mesh.setColorAt(i,new T.Color(color));
      });
      mesh.receiveShadow = true;
      parent.add(mesh);
    }
    const mapMetal=brushed();
    const metal = new T.MeshStandardMaterial({
      color:new T.Color().setScalar(1.17),metalness:.24,roughness:.58,
      map:mapMetal,roughnessMap:mapMetal,bumpMap:mapMetal,bumpScale:.39,
    });
    batch(boxes,new T.BoxGeometry(),metal);
    // Hide the longitudinal UV seam behind the tank, against its frame.
    batch(drums,new T.CylinderGeometry(1,1,1,16).rotateY(pi),metal);
    batch(lamps,new T.BoxGeometry(),new T.MeshBasicMaterial({toneMapped:false}));
    if (pads.length) {
      const pad=upholstery();
      batch(pads,new RoundedBoxGeometry(1,1,1,1,.15),
        new T.MeshStandardMaterial({map:pad,bumpMap:pad,bumpScale:.34,roughness:.89}));
    }
    parent.add(new T.Mesh(mergeGeometries(leads),new T.MeshStandardMaterial({color:rubber})));
    const map = atlas(plan);
    parent.add(new T.Mesh(mergeGeometries(glass),new T.MeshBasicMaterial({
      map,color:map?0xffffff:0x205576,toneMapped:false,
    })));
  }
  return {mount,finish};
}

function panel({box,light,display},id,x,z,w) {
  const placard = typeof id==='string', h = w*(placard ? .31 : .5);
  // Recess the glass so the impact decals at 5 mm clear it.
  display(id,x,-.0035,z,w,h);
  for (const s of sides) {
    const edge = x+s*(w/2+.031), lip = z+s*(h/2+.031);
    box(rubber,x,-.008,lip,w+.138,.038,.067);
    box(rubber,edge,-.008,z,.067,.038,h);
    box(plate,x,-.03,lip,w+.125,.019,.044,s*.38);
    box(steel,x,-.036,lip+s*.017,w-.05,.014,.009);
    box(plate,edge,-.03,z,.044,.02,h);
    for (const t of sides) {
      const clip = z+t*(h/2-.03);
      box(steel,edge,-.04,clip,.058,.024,.118);
      box(rubber,edge,-.055,clip,.022,.009,.063);
    }
    if (!placard) light(ice,x+s*w*.43,-.043,z-h*.5-.03,.114,.01,.013);
  }
}

// Twin regulator housings, braided returns and isolated gas bottles.
function manifold({box,light,drum,cable,display},accent) {
  box(plate,0,-.015,1.86,2.42,.04,2.92);
  box(rubber,0,-.04,1.87,2.23,.018,2.73);
  box(plate,0,-.094,1.806,.94,.083,.23);
  display('pressure',0,-.137,1.806,.85,.122);
  for (const z of [1.36,2.25]) {
    box(plate,0,-.092,z,.94,.114,.59);
    box(rubber,0,-.15,z,.81,.02,.47);
    for (let i=-2;i<=2;i++) box(steel,0,-.167,z+i*.078,.77,.025,.028,.29);
    for (const s of sides) for (const t of sides) {
      drum(steel,s*.435,-.151,z+t*.25,.019,.013,.019);
      box(rubber,s*.435,-.159,z+t*.25,.024,.006,.007);
    }
  }
  for (const s of sides) {
    const x = s*.79;
    // Folded retaining channels protect the bottles and carry their clamps.
    box(steel,s*1.121,-.072,1.87,.042,.098,2.73);
    box(plate,s*1.13,-.127,1.87,.084,.028,2.75);
    drum(steel,x,-.113,1.88,.199,1.73,.095,pi/2);
    for (const z of [1.12,1.93,2.6]) drum(plate,x,-.113,z,.218,.091,.114,pi/2);
    drum(accent,x,-.113,2.47,.201,.117,.097,pi/2);
    for (const z of [1.21,2.36,2.4,2.55]) drum(ceramic,x,-.113,z,.202,.011,.098,pi/2);
    for (const z of [1.12,1.93,2.6]) {
      box(steel,s*.81,-.079,z,.618,.069,.079);
      box(rubber,x,-.222,z,.093,.022,.067);
      box(steel,x,-.234,z,.067,.009,.042);
      box(steel,s*1.129,-.151,z,.101,.026,.096);
      box(rubber,s*1.129,-.166,z,.056,.009,.028);
    }
    box(steel,x,-.096,2.81,.23,.135,.18);
    box(plate,x,-.173,2.81,.173,.03,.128);
    box(accent,x,-.197,2.81,.133,.029,.04);
    box(ceramic,x,-.215,2.81,.019,.009,.03);
    drum(plate,x,-.112,2.933,.061,.086,.061,pi/2);
    for (const h of [1.066,2.561]) drum(steel,s*.2,-.122,h,.102,.156,.085,pi/2);
    for (const d of [0,.105]) {
      cable([[x,-.112,2.94],[x*.85,-.121,3.09+d],[s*.23,-.135,3.02+d],
        [s*.2,-.11,2.601]],.038);
      cable([[x,-.11,1.05],[x*.87,-.118,.68+d],[s*.18,-.115,.76+d],[s*.21,-.1,1.11]],.033);
    }
    box(rubber,s*.19,-.138,1.72,.324,.016,.037);
    light(s>0?ice:gold,s*.19,-.149,1.72,.29,.01,.018);
  }
}

// Segmented cushions, restraint webbing and support rails all sit within
// the bed's footprint. A folded blanket distinguishes the off-duty racks.
function bed({box,pad,light},medical) {
  pad(medical?teal:plate,0,0,.053,2.36,1.12,.106);
  pad(ceramic,.832,0,.15,.48,.82,.104);
  if (!medical) {
    pad(0x5c7796,-.225,0,.112,1.56,1.01,.051);
    pad(0x94a2ac,.45,0,.143,.224,1.01,.042);
  }
  for (const s of sides) {
    const x = -.2+s*.43;
    box(rubber,x,0,.107,.076,1.123,medical ? .018 : .072);
    const buckle=medical ? .123 : .149;
    box(steel,x,.051,buckle,.119,.13,.025);
    box(rubber,x,.051,buckle+.013,.088,.091,.009);
    box(medical?teal:0xc16d37,x,.051,buckle+.018,.068,.042,.009);
    for (const t of sides) box(steel,x,.051+t*.05,buckle+.014,.086,.012,.013);
    const y = s*.596;
    for (const u of [-.86,.52]) box(steel,u,y,.065,.064,.052,.13);
    pad(medical?ceramic:plate,-.17,y,.154,1.51,.085,.077);
    light(medical?0x64ffd2:gold,-.17,y,.194,.36,.042,.009);
  }
  if (medical) {
    box(teal,.832,0,.205,.21,.068,.009);
    box(teal,.832,0,.206,.068,.21,.009);
    box(rubber,-1.152,0,.111,.125,.538,.036);
    for (let i=-2;i<=2;i++) light(i<1?ice:gold,-1.152,i*.094,.132,.059,.051,.01);
  }
}

// A sterile pack between the restraints marks each of the two ready beds.
function dressingPack({pad,box,display}) {
  pad(0xb1c6ba,0,0,.057,.54,.348,.112);
  box(plate,0,0,.111,.376,.162,.009);
  display('DRESSINGS',0,0,.117,.35,.088,true);
  for (const s of sides) {
    box(teal,s*.213,0,.062,.039,.325,.112);
    box(steel,s*.213,-.091,.117,.056,.033,.011);
  }
}

// The med locker is built into the wide face of the treatment partition.
// Twin locking clips keep each removable case seated against its backstop.
function dispensary({box,light,display}) {
  box(rubber,0,-.003,1.41,4.73,.029,1.62);
  for (let i=0;i<6;i++) for (let j=0;j<2;j++) {
    const x=(i-2.5)*.765, z=1.04+j*.739;
    const trauma=i>3;
    box(plate,x,-.022,z,.734,.035,.705);
    box(trauma ? 0xa94b31 : teal,x,-.04,z,.698,.033,.661);
    box(rubber,x,-.059,z-.191,.354,.014,.099);
    box(steel,x,-.09,z-.172,.284,.031,.039,-.36);
    box(plate,x,-.059,z+.034,.53,.015,.161);
    display(trauma?'TRAUMA':'DRESSINGS',x,-.068,z+.034,.49,.121);
    for (const s of sides) {
      box(steel,x+s*.13,-.073,z-.174,.031,.045,.043);
      box(steel,x+s*.281,-.065,z+.25,.066,.027,.103);
      box(rubber,x+s*.281,-.082,z+.24,.048,.009,.057);
      box(steel,x+s*.281,-.084,z+.246,.042,.013,.014);
    }
  }
  light(0xcafff6,0,-.024,2.225,4.5,.044,.025);
}

// Fold-down ration trays with captive spoons, foil packs and sealed cups.
// Keep all solid pieces low and over the mess tables' existing footprints.
function galley(mount,{x,y,height}) {
  for (const s of sides) for (const i of [-1,0,1]) {
    if (!i && (y===-28 ? s<0 : s>0)) continue;
    const yaw=(s>0?pi:0)+.22*Math.sin(i+y+s);
    const u=x+1.12*i+.14*Math.sin(5*i+s-y);
    const {box,drum,display}=mount(u,y+s*.47+.07*Math.sin(y-i),height,yaw);
    box(plate,0,0,.014,.699,.428,.028);
    box(steel,0,0,.03,.675,.401,.008);
    box(rubber,-.101,0,.036,.396,.309,.008);
    box(i ? 0xbda378 : 0x8b9473,-.101,0,.057,.365,.279,.043);
    display(i?'RATION A':'RATION B',-.101,0,.08,.305,.077,true);
    for (const t of sides) {
      box(ceramic,-.101,t*.124,.08,.349,.008,.007);
      box(steel,t*.337,0,.044,.021,.413,.032);
    }
    box(plate,.131,-.039,.042,.019,.22,.016);
    drum(plate,.131,.092,.042,.032,.013,.041,pi/2);
    drum(rubber,.242,.025,.048,.079,.03,.079,pi/2);
    drum(ceramic,.242,.025,.095,.064,.085,.064,pi/2);
    drum(teal,.242,.025,.139,.067,.015,.067,pi/2);
    box(rubber,.242,-.012,.148,.033,.013,.005);
  }
}

// Guarded controls flank the touch panels at the combat stations. The
// index stripes indicate the setting of each independent rotary encoder.
function selectors({box,drum,display,light},id) {
  for (const s of sides) {
    const x=1.478*s;
    box(rubber,x,0,.029,.38,.647,.058);
    box(plate,x,0,.061,.355,.62,.009);
    display(id,x,.241,.068,.303,.072,true);
    drum(steel,x,.037,.082,.111,.033,.111,pi/2);
    drum(rubber,x,.037,.114,.09,.044,.09,pi/2);
    box(ceramic,x,.089,.137,.016,.067,.005);
    for (const t of sides) {
      box(steel,x+t*.136,-.197,.105,.024,.173,.079);
      box(t<0?0xc76636:steel,x+t*.056,-.198,.085,.083,.111,.044);
      light(t<0?gold:ice,x+t*.056,-.224,.108,.052,.01,.009);
    }
  }
}

function keypad({box,display,light},x,y,screen) {
  box(rubber,x,y,.017,1.12,.655,.034);
  for (const s of sides) {
    box(steel,x+s*.544,y,.033,.022,.637,.013);
    box(plate,x+s*.539,y+.229,.045,.027,.12,.024);
  }
  display(screen,x-.07,y+.03,.036,.922,.466,true);
  for (const [i,key] of keys.entries()) {
    const u=x-.485+i*.075;
    box(key==='SET'?0xdc7730:steel,u,y-.263,.041,.061,.067,.021);
    display(key,u,y-.263,.052,.056,.062,true);
  }
  for (let i=-2;i<=2;i++) light(i===2?gold:ice,x+.47,y+i*.098,.041,.053,.074,.014);
}

// A point-sampled globe leaves real sight lines through the plot. The
// coarse coastlines are longitude/latitude outlines in degrees east/north.
const land = [
  [[-168,71],[-94,74],[-66,65],[-55,48],[-78,33],[-81,24],[-94,30],[-78,8],[-104,18],[-126,50],[-140,60],[-166,55]],
  [[-72,12],[-39,-4],[-50,-26],[-68,-55],[-72,-44],[-71,-20],[-81,-6]],
  [[-62,80],[-20,82],[-43,60]],
  [[-17,15],[-5,36],[32,31],[43,11],[52,10],[41,-5],[33,-27],[18,-35],[9,1],[-11,5]],
  [[-10,36],[1,49],[26,58],[12,60],[28,70],[61,66],[91,76],[175,66],[142,54],[128,43],[119,23],[105,17],[104,4],[89,23],[77,7],[67,25],[58,25],[45,12],[35,34],[10,45]],
  [[112,-22],[133,-12],[150,-20],[153,-31],[136,-39],[128,-31],[113,-35]],
];
function globe(parent,x,y,z) {
  const dots = [];
  const radius = 1.12;
  for (let lat=-55;lat<=82;lat+=1.85) {
    const phi = lat*pi/180;
    for (let lon=-179;lon<180;lon+=1.85/Math.cos(phi)) {
      if (!land.some(path=>{
        let inside=false, [a,b]=path.at(-1);
        for (const [u,v] of path) {
          if ((b>lat)!==(v>lat) && lon<a+(u-a)*(lat-b)/(v-b)) inside=!inside;
          a=u;
          b=v;
        }
        return inside;
      })) continue;
      const theta=(lon+17)*pi/180;
      dots.push(-radius*Math.cos(phi)*Math.sin(theta),radius*Math.cos(phi)*Math.cos(theta),radius*Math.sin(phi));
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(dots,3));
  const glow = {transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false};
  const cloud = new T.Points(geometry,new T.PointsMaterial({...glow,color:ice,size:.042,opacity:.57}));
  cloud.position.set(x,y,z);
  parent.add(cloud);
  const paths = [];
  function ring(r,h,tilt) {
    for (let i=0;i<96;i++) for (const j of [i,i+1]) {
      const a=j*pi/48;
      paths.push(new T.Vector3(r*Math.cos(a),r*Math.sin(a),h).applyAxisAngle(new T.Vector3(1,0,0),tilt));
    }
  }
  for (let i=-4;i<=4;i++) {
    const a=i*pi/10;
    ring(radius*Math.cos(a),radius*Math.sin(a),0);
  }
  ring(radius,0,pi/2);
  ring(1.74,0,.48);
  ring(2.14,0,-.27);
  for (const r of [.4,.83,1.49]) ring(r,-1.39,0);
  const lines = new T.LineSegments(new T.BufferGeometry().setFromPoints(paths),
    new T.LineBasicMaterial({...glow,color:0x3ebeff,opacity:.44}));
  lines.position.copy(cloud.position);
  parent.add(lines);
}

function plot(parent,mount,{x,y,height}) {
  const {drum,light} = mount(x,y,height);
  drum(plate,0,0,.022,1.82,.044,1.82,pi/2);
  drum(rubber,0,0,.05,1.64,.025,1.64,pi/2);
  for (let i=0;i<36;i++) {
    const t=i*pi/18;
    light(i%6?ice:gold,1.72*Math.cos(t),1.72*Math.sin(t),.05,.074,.074,.016);
  }
  for (const s of sides) {
    const station = mount(x,y,height,s>0?pi:0);
    for (let i=-2;i<=2;i++) keypad(station,i*1.25,-2.13,i+2);
    keypad(mount(x,y,height,s*pi/2),0,-2.78,1);
  }
  globe(parent,x,y,height+1.47);
}

// Cargo straps wrap the exact pallet dimensions. The low-profile buckles
// and inventory pouch sit on the aisle faces, clear of the lid latches.
function straps(mount,{x,y,hx,hy,height:h},index) {
  const tint=[0xdc843c,0xb8b29b,0x4c6865,0xad5b36][index%4];
  const along=hy>hx, width=along?hy:hx, depth=along?hx:hy;
  const top=mount(x,y,h,along?pi/2:0);
  for (const s of sides) {
    const offset=s*(width-.31);
    top.box(tint,offset,0,.004,.137,2*depth+.03,.008);
    for (const edge of sides) top.box(plate,offset+edge*.056,0,.009,.007,2*depth+.03,.002);
    const yaw=(along?pi/2:0)+(s>0?pi:0);
    const face=mount(x-(along?s*depth:0),y+(along?0:s*depth),0,yaw);
    for (const end of sides) {
      const u=offset*end, z=h*.52;
      face.box(tint,u,-.006,h/2+.004,.137,.017,h+.008);
      for (const edge of sides) {
        face.box(plate,u+edge*.056,-.016,h/2,.006,.004,h);
        face.box(steel,u+edge*.075,-.025,z,.024,.044,.266);
        face.box(rubber,u,-.028,z+.109*edge,.132,.036,.021);
      }
      face.box(steel,u,-.048,z,.128,.03,.115,-.21);
      face.box(plate,u,-.068,z-.015,.108,.014,.043);
      face.box(rubber,u,-.079,z-.013,.081,.011,.019);
      face.box(steel,u,-.068,z+.043,.102,.014,.017);
    }
    face.box(rubber,0,-.009,h-.226,.675,.033,.184);
    face.display(tags[0][index%4],0,-.027,h-.226,.652,.161);
    for (const side of sides) {
      face.box(steel,side*.327,-.024,h-.226,.019,.021,.18);
      face.box(plate,side*.35,-.006,h-.226,.037,.021,.086);
    }
  }
}

function freight(mount) {
  // Keep the full legend in sight from the pod, under the low deckhead
  // and just clear of the first armoured screen.
  const wall = mount(.21,-13.8,0,pi);
  panel(wall,'FREIGHT',0,3.06,3.1);
  panel(wall,0,0,1.64,2.34);
  panel(mount(0,-14.2),'RECEIVING',0,2.75,3.66);
  panel(mount(9.5,-28.8,0,pi),'STOWAGE',0,3.11,4.6);
  panel(mount(-5.75,-28.8,0,pi),'LIFT',0,2.66,3.74);
  for (const s of sides) {
    panel(mount(s*11.3,-13.8,0,pi),s>0?'BAY A':'BAY B',0,2.74,3.86);
    manifold(mount(s*14.85,-13.8,0,pi),0xd0793a);
  }
  // Amber clearance lamps and capped rails flank the cargo tracks.
  for (const [x,y] of [[-8.26,-13.8],[8.26,-13.8],[3.24,-13.8],[-3.24,-13.8],
    [-13.26,-28.8],[-8.74,-28.8],[-2.76,-28.8],[2.76,-28.8]]) {
    const {box,light} = mount(x,y);
    box(rubber,0,.015,2.4,.37,.062,4.68);
    box(steel,0,.062,2.39,.22,.042,4.68);
    for (let i=0;i<9;i++) {
      box(i%2?rubber:0xe48a3e,0,.097,.32+i*.423,.19,.032,.407);
    }
    light(gold,0,.112,4.25,.132,.058,.694);
  }
}

function habitation(mount) {
  panel(mount(2.75,-4.65,0,pi),'HABITATION',0,2.12,3.56);
  panel(mount(-2.75,-15.65,0,pi),'MEDICAL',0,2.12,3.56);
  panel(mount(0,-21.8,0,pi),'LIFT',0,3.04,4.05);
  dispensary(mount(-8.5,-34.65,0,pi));
  for (const s of sides) {
    const ward = s>0?'BERTHS':'MEDICAL';
    panel(mount(s*11,6.4,0,pi),ward,0,1.92,3.36);
    panel(mount(s*13.5,-21.8,0,pi),s>0?'MESS':'TRIAGE',0,2.74,3.8);
    for (const y of [-1.5,-13]) {
      const interior = mount(s*5.7,y,0,s*pi/2);
      panel(interior,ward,0,3.54,3.64);
      panel(interior,y===-13?0:s>0?3:1,0,1.84,2.68);
    }
  }
}

function command(mount) {
  const wall = mount(0,-28.8,0,pi);
  panel(wall,0,0,2.64,7.62);
  panel(mount(0,-29.2),'FIRE CONTROL',0,3.18,5.24);
  panel(mount(0,-43.94,0,pi),'UNN',0,2.61,4.05);
  for (const s of sides) {
    panel(wall,s>0?1:3,s*5.4,1.68,2.62);
    panel(wall,s>0?2:4,s*5.4,3.34,2.62);
    panel(mount(s*6.4,1.2,0,pi),s>0?'COMMAND':'COMBAT INFO',0,3.17,4.32);
    panel(mount(s*8,.8),s>0?'SENSORS':'COMMS',0,3.04,4.21);
    for (const y of [-9,-23]) {
      const pylon = mount(s*6.5,y,0,-s*pi/2);
      panel(pylon,y===-9?2:1,0,1.83,1.68);
      for (const u of sides) pylon.light(ice,u*.84,-.038,3.66,.044,.076,1.88);
    }
  }
}

export function compartments(parent,plan) {
  const {deck,panels} = plan;
  const {mount,finish} = equipment(parent,plan);
  for (const s of sides) {
    for (const y of plan.corridor ? [-11.5,-33] : [0,-10,-33]) {
      manifold(mount(s*16.94,y,0,-s*pi/2),[0xe48a3e,teal,0x4774c6][deck-1]);
    }
    if (!plan.corridor) panel(mount(s*10.8,13.94),decks[deck-1][0],0,2.57,3.72);
  }
  if (plan.corridor) corridorWalls(mount,plan);
  if (deck===1) {
    freight(mount);
    panels.filter(p=>p.kind==='crate').forEach((p,i)=>straps(mount,p,i));
  }
  if (deck===2) habitation(mount);
  if (deck===3) command(mount);
  for (const p of panels) {
    if (p.kind!=='console') continue;
    const {x,y,hx,hy,height} = p;
    if (deck===2 && Math.abs(x)===10) {
      bed(mount(x,y,height,x>0?0:pi),x<0);
      if (x<0 && (y===0 || y===-10)) dressingPack(mount(x+.2,y,height+.106,pi+.09));
    } else if (deck===2 && x>6) {
      galley(mount,p);
    } else if (deck===3 && hx>3) {
      plot(parent,mount,p);
    } else {
      const station = mount(x,y,height,hx>hy?pi:-Math.sign(x)*pi/2);
      for (const s of sides) keypad(station,s*.7,0,s>0?0:1);
      if (deck===3) selectors(station,y<-29 ? 'FIRE CTRL' : x<0 ? 'RELAY' : x>0 ? 'TRACKING' : 'TACTICAL');
    }
  }
  finish();
}

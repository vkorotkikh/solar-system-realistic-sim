// The trainer keeps the flight article's eight flats, wear rings, berth
// indicator and lock dogs. The two aft leaves pocket between the skins.
import * as T from 'three';
import { bulkheadFinish } from './bulkheads.mjs';

const black=0x111920, iron=0x36414a, slate=0x53626c, edge=0x83959e, steel=0xb9c3c4;
const oxide=0xc45223, cream=0xe8dfc7, amber=0xffad48, white=0xe9faff;
const sides=[-1,1], center=1.375, half=Math.PI/2;

// Sweep the chamfered section from the forward gasket around the aft
// shoulder and back to the rectangular opening. Each flat has its own
// normal, including the narrow bevels between successive rings.
function casing(group,start) {
  const positions=[],uv=[],colors=[],indices=[];
  let previous;
  function section(color,y,h,w=h,cut=h*(2-Math.SQRT2)) {
    const a=w-cut,b=h-cut;
    const points=[[-a,h],[a,h],[w,b],[w,-b],[a,-h],[-a,-h],[-w,-b],[-w,b]]
      .map(([x,z])=>[x,y,z+center]);
    if (previous) for (let i=0;i<8;i++) {
      const j=(i+1)%8,k=positions.length/3;
      positions.push(...previous[i],...previous[j],...points[j],...points[i]);
      indices.push(k,k+1,k+2,k,k+2,k+3);
      uv.push(0,0,1,0,1,1,0,1);
      const tint=new T.Color(color).multiplyScalar(i%2 ? .91 : 1);
      for (let n=0;n<4;n++) colors.push(tint.r,tint.g,tint.b);
    }
    previous=points;
  }
  section(black,start-.07,2.006,1.629,.024);
  section(oxide,start-.07,2.873);
  section(edge,start,2.96);
  section(black,7.44,3.04);
  section(steel,7.56,3.19);
  section(slate,13.35,3.13);
  section(black,13.46,3.13);
  section(steel,13.54,3.19);
  section(edge,13.84,3.19);
  section(steel,14.02,3.04);
  section(edge,14.02,2.94);
  section(black,13.88,2.86);
  section(black,13.88,2.77);
  section(oxide,14.01,2.68);
  section(oxide,14.01,2.52);
  section(iron,13.96,2.46);
  section(slate,13.96,center,1.225,.02);
  section(black,13.69,center,1.225,.02);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const skin=new T.Mesh(geo,new T.MeshStandardMaterial({
    ...bulkheadFinish('brushed'),vertexColors:true,side:T.DoubleSide,
  }));
  skin.receiveShadow=true;
  skin.name='Mosquito pressure casing';
  group.add(skin);
}

function flanges({boxes,pads,pipes,lamps,halos}) {
  for (let i=0;i<8;i++) {
    const a=i*Math.PI/4, s=Math.sin(a), c=Math.cos(a);
    const x=(r,t=0)=>s*r+c*t,z=(r,t=0)=>center+c*r-s*t;
    // Reinforced shoulder, radial ribs and countersunk fasteners.
    for (const y of [8.27,11.98,13.29]) {
      boxes.push([black,x(3.17),y,z(3.17),2.65,.21,.092,0,a],
        [edge,x(3.23),y,z(3.23),2.677,.126,.063,0,a]);
    }
    for (const t of [-1.03,-.77,-.51,.51,.77,1.03]) {
      pipes.push([black,x(2.989,t),14.021,z(2.989,t),.036,.011,.036],
        [steel,x(2.989,t),14.031,z(2.989,t),.022,.022,.022]);
    }
    pads.push([iron,x(2.904),14.02,z(2.904),.71,.105,.321,0,a],
      [edge,x(2.919),14.083,z(2.919),.65,.073,.251,0,a]);
    boxes.push([black,x(2.923),14.122,z(2.923),.49,.018,.096,0,a]);
    if (i%2) {
      lamps.push([white,x(2.923),14.134,z(2.923),.41,.017,.055,0,a]);
      halos.push([0x687e84,x(2.923),14.16,z(2.923),.85,.52,1,-half,0,a]);
    } else {
      for (let n=-3;n<=3;n++) boxes.push([slate,x(2.923,.064*n),14.133,
        z(2.923,.064*n),.021,.022,.079,0,a+.38]);
    }
    for (const t of [-1,1]) {
      boxes.push([black,x(2.602,.935*t),14.014,z(2.602,.935*t),.09,.011,.165,0,a],
        [cream,x(2.602,.842*t),14.014,z(2.602,.842*t),.059,.011,.165,0,a]);
    }
  }
}

// The four cold bells retain their gimbals. Red blanking plugs and
// crossbars cover the throats where the propellant lines were removed.
function drives({batch,pipes,boxes}) {
  const bells=[];
  for (const s of sides) for (const t of sides) {
    const x=s*2.058,z=center+t*.855;
    bells.push([0x64727d,x,14,z,1,1,1]);
    pipes.push([black,x,13.978,z,.544,.118,.544],[edge,x,14.052,z,.497,.045,.497],
      [black,x,14.086,z,.454,.037,.454],[oxide,x,14.139,z,.231,.046,.231],
      [black,x,14.162,z,.151,.014,.151]);
    for (const a of [-.785,.785]) boxes.push([oxide,x,14.184,z,.408,.042,.043,0,a]);
    for (let i=0;i<12;i++) {
      const a=i*Math.PI/6,dx=Math.sin(a),dz=Math.cos(a);
      pipes.push([steel,x+.47*dx,14.082,z+.47*dz,.017,.023,.017]);
      boxes.push([edge,x+.369*dx,14.235,z+.369*dz,.04,.32,.027,.29*dz,0,-.29*dx]);
    }
  }
  const profile=[[.413,.04],[.377,.09],[.308,.119],[.4,.348],[.426,.363],
    [.426,.397],[.408,.415],[.375,.415],[.361,.398],[.255,.172],[.208,.123]];
  const bell=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),32);
  batch(bells,bell,new T.MeshStandardMaterial({metalness:.64,roughness:.34})).name='Isolated drives';
}

function identification({group,boxes,pipes,lamps,paint:{texture,text,chips,placard}}) {
  const tag=texture(448,208,c=>{
    c.fillStyle='#111a1e';
    c.fillRect(0,0,448,208);
    c.fillStyle='#eb9a3a';
    c.fillRect(7,6,434,87);
    text(c,'DRIVE ISOLATED',224,72,63,408,'#212425');
    text(c,'DO NOT ENERGIZE',224,153,45,385,'#fff4d5');
    for (let i=0;i<39;i++) {
      c.fillStyle=i%3 ? '#b1c4bc' : '#586066';
      c.fillRect(27+i*5,169,1+i%4,18);
    }
    text(c,'MCRN   /   047-01',318,185,19,191);
    chips(c,510);
  });
  for (const s of sides) {
    boxes.push([black,s*2.064,14.008,center,.823,.124,.44],
      [edge,s*2.064,14.07,center,.768,.03,.389]);
    placard(group,tag,s*2.064,14.089,center,.731,.341);
    // Recess the feeds beside the upper and lower bells.
    for (const t of sides) {
      const z=center+.806*t;
      boxes.push([black,s*2.718,14.005,z,.208,.061,.836],
        [edge,s*2.718,14.025,z+t*.397,.208,.073,.066]);
      for (let i=-4;i<=4;i++) {
        boxes.push([i%2 ? edge : slate,s*2.718,14.041,z+i*.076,.167,.039,.034,.395]);
      }
      for (const x of [1.414,1.502]) {
        pipes.push([x>1.45 ? steel : oxide,s*x,14.023,z,.032,.631,.032,half]);
        for (const d of sides) pipes.push([black,s*x,14.023,z+.287*d,.049,.073,.049,half]);
      }
    }
  }
  boxes.push([black,0,14.004,3.25,2.96,.135,.806],
    [edge,0,14.083,3.25,2.87,.036,.715]);
  const sign=texture(1024,240,c=>{
    c.fillStyle='#152028';
    c.fillRect(0,0,1024,240);
    c.fillStyle='#ce5321';
    c.fillRect(804,0,220,240);
    text(c,'MOSQUITO',402,146,167,743,'#fff5de');
    text(c,'01',915,191,206,176,'#fff3d5');
    c.fillStyle='#bdbdb3';
    for (const x of [36,531]) c.fillRect(x,195,239,6);
    text(c,'TRAINING',403,218,53,232,'#ffc574');
    chips(c,2500);
  });
  placard(group,sign,0,14.103,3.25,2.80,.656);
  // The leftmost amber tile identifies berth 01 from the approach.
  boxes.push([black,0,13.997,3.765,1.88,.11,.174]);
  for (let i=0;i<6;i++) (i ? boxes : lamps).push([i ? edge : amber,
    .75-.3*i,14.054,3.765,.22,.036,.093]);
}

function aftLock({batch,boxes,pipes,lamps,pads,halos,paint:{texture,placard,text,chips}}) {
  const signals=[],leaves=[];
  for (const s of sides) {
    // Pocket sidewall, guides and the inner release controls.
    boxes.push([black,s*1.884,13.62,center,1.35,.117,2.81],
      [slate,s*1.834,13.551,center,1.136,.05,2.56],
      [steel,s*1.233,13.787,center,.055,.549,2.75],
      [black,s*1.316,13.99,center,.188,.147,2.743],
      [edge,s*1.393,14.06,center,.039,.055,2.741]);
    for (const y of [13.51,14.065]) {
      for (const z of [.484,2.232]) {
        signals.push([0xffffff,s*1.301,y,z,.057,.022,.704]);
      }
    }
    for (const y of [13.485,14.083]) {
      pads.push([black,1.463*s,y,1.356,.335,.111,.794]);
      for (let i=-4;i<=4;i++) boxes.push([i===4 ? oxide : edge,s*1.463,
        y+(y>14 ? .056 : -.056),1.356+.074*i,.196,.032,.042]);
    }
    for (const x of [1.767,1.89]) {
      pipes.push([x<1.8 ? oxide : steel,x*s,13.498,center,.044,2.45,.044,half]);
      for (const z of [.207,1.375,2.521]) pipes.push([iron,x*s,13.498,z,.069,.13,.069,half]);
    }
    lamps.push([white,2.174*s,13.519,1.565,.115,.029,1.465]);
    halos.push([0x546b72,2.174*s,13.496,1.565,.59,1.972,1,half]);
    // Both sides of the sliding slab are finished. Keep handles and
    // locking bars within the 280 mm pocket behind each fixed jamb.
    const pieces=[[black,.621*s,13.815,center,1.244,.113,2.777]];
    for (const d of sides) {
      const y=13.815+.063*d;
      pieces.push([edge,.626*s,y,center,1.177,.038,2.651],
        [iron,.626*s,y+.02*d,center,1.127,.021,2.57],
        [slate,.626*s,y+.034*d,center,1.004,.02,2.399],
        [cream,.626*s,y+.049*d,1.774,1.121,.015,.145],
        [black,.347*s,y+.048*d,1.247,.269,.038,.649],
        [oxide,.347*s,y+.075*d,1.247,.051,.042,.465]);
      for (const z of [1.019,1.474]) {
        pieces.push([steel,.347*s,y+.057*d,z,.165,.078,.064]);
      }
      for (let i=0;i<8;i++) pieces.push([i%2 ? black : amber,
        (.2+i*.117)*s,y+.056*d,.476,.089,.021,.141,0,s*.48]);
      for (const z of [.699,2.193]) for (let i=0;i<4;i++) {
        pieces.push([iron,.823*s,y+.049*d,z+i*.058,.43,.031,.031]);
      }
    }
    const leaf=batch(pieces,new T.BoxGeometry());
    leaf.name='Aft transfer door';
    const stencil=texture(512,122,c=>{
      c.fillStyle='#182027';
      c.fillRect(0,0,512,122);
      text(c,s<0 ? 'MCRN' : 'SCIROCCO',256,87,82,448,'#eae1c7');
      chips(c,820);
    });
    placard(leaf,stencil,s*.625,13.683,1.774,.866,.206,true);
    leaves.push(leaf);
  }
  boxes.push([black,0,13.78,2.809,2.48,.568,.091],
    [edge,0,13.99,2.709,2.431,.202,.03]);
  lamps.push([white,0,14.051,2.748,1.567,.047,.053]);
  const signal=new T.MeshBasicMaterial({toneMapped:false});
  batch(signals,new T.BoxGeometry(),signal).name='Aft lock signal';
  return closure=>{
    const travel=T.MathUtils.smoothstep(closure,0,1);
    leaves.forEach((leaf,i)=>{leaf.position.x=sides[i]*1.249*(1-travel);});
    signal.color.setHex(closure<=0 ? 0x63ffce : closure>=1 ? 0xff5b2a : amber);
  };
}

export function trainerMosquito(kit,gate) {
  casing(kit.group,gate.collar.y+gate.collar.hy);
  flanges(kit);
  drives(kit);
  identification(kit);
  return aftLock(kit);
}

// Scaffolding and fixed hardware on the carrier side of the breach. The
// walkway and pit are drawn in the same metre scale as the occupied pod.
import * as T from 'three';
import { bay } from '../boardingBay.mjs';
import { bulkheadFinish } from './bulkheads.mjs';
import { podFittings } from './pod.mjs';
import { trainerMosquito } from './trainerMosquito.mjs';

const {halfWidth:w,front,maxY,pitch}=bay;
const length=maxY-front, midY=(front+maxY)/2, aft=14;
const sides=[-1,1], half=Math.PI/2;
const black=0x101921, recess=0x1c2934, frame=0x344756, plate=0x536879;
const edge=0x8598a5, steel=0xb7c6c9, oxide=0xba481c, gold=0xff9e33;
const ice=0xcbf2ff, amber=0xff962f, chalk=0xe7dfc4;

// Die-stamped centre tread with non-slip lozenges and abraded paint.
// The outside grates remain physically open down to the maintenance pit.
function tread({paint:{texture,chips}}) {
  const map=texture(384,512,c=>{
    c.fillStyle='#121b23';
    c.fillRect(0,0,384,512);
    const face=c.createLinearGradient(0,0,384,0);
    for (const [at,color] of [[0,'#22303a'],[.1,'#606e78'],[.6,'#84929a'],[1,'#384954']]) {
      face.addColorStop(at,color);
    }
    c.fillStyle=face;
    c.beginPath();
    c.roundRect(4,4,376,504,15);
    c.fill();
    for (let j=0;j<22;j++) for (let i=0;i<12;i++) {
      c.save();
      c.translate(38+28*i,38+21*j);
      c.rotate((i+j)%2 ? .69 : -.69);
      c.fillStyle='#1e2830';
      c.fillRect(-11,-2,22,6);
      c.fillStyle='#b0b9bd';
      c.fillRect(-11,-3,22,3);
      c.restore();
    }
    for (const x of [19,365]) for (const y of [19,256,493]) {
      for (const [r,color] of [[13,'#bec5c9'],[11,'#12181d'],[6,'#657179']]) {
        c.fillStyle=color;
        c.beginPath();
        c.arc(x,y,r,0,Math.PI*2);
        c.fill();
      }
    }
    c.globalAlpha=.74;
    c.strokeStyle='#faf4d8';
    c.lineWidth=22;
    for (const y of [256,318]) {
      c.beginPath();
      c.moveTo(61,y+16);
      c.lineTo(192,y-61);
      c.lineTo(323,y+16);
      c.stroke();
    }
    chips(c,3200);
  });
  return new T.MeshStandardMaterial({
    color:map ? 0xffffff : plate,map,bumpMap:map,bumpScale:.022,metalness:.38,roughness:.58,
  });
}

function bridge(kit) {
  const {batch,boxes,pipes,lamps}=kit;
  const span=maxY-aft,y=aft+span/2,steps=[];
  // The seat deck laps this fixed sill. A continuous stringer supports
  // the centreline underneath the 5 mm expansion joints between treads.
  boxes.push([steel,0,aft+.018,-.018,2.414,.11,.041],
    [recess,0,y,-.118,.738,span,.128]);
  for (let i=0;i<span;i++) {
    const row=aft+i+.5;
    steps.push([0xffffff,0,row,-.026,.738,.995,.052,0,0,Math.PI]);
    boxes.push([frame,0,row,-.097,2.46,.073,.152]);
    // Bearing bars run across the deck, with thinner tie bars below.
    for (let j=-10;j<=10;j++) {
      boxes.push([j%3 ? edge : plate,0,row+j/21,-.031,2.287,.023,.058]);
    }
    for (const s of sides) {
      boxes.push([black,s*1.088,row,-.036,.139,.973,.071],
        [gold,s*1.088,row,-.014,.079,.763,.028],
        [steel,s*.406,row,-.038,.036,.97,.076]);
      for (const t of sides) boxes.push([chalk,s*1.088,row+t*.44,-.012,.079,.054,.024]);
    }
  }
  batch(steps,new T.BoxGeometry(),tread(kit)).name='Gangway tread';
  for (const s of sides) {
    const x=s*1.26;
    for (let k=0;k<10;k++) boxes.push([frame,s*(.464+.062*k),y,-.082,.015,span,.055]);
    boxes.push([recess,s*1.18,y,-.17,.165,span,.339],
      [edge,s*1.18,y,-.303,.234,span,.051],
      [plate,s*1.222,y,.059,.046,span,.131],
      [oxide,s*1.222,y,.126,.051,span,.027]);
    pipes.push([gold,x,y,1.139,.044,span,.044],[edge,x,y,.631,.025,span,.025]);
    for (let i=0;i<=6;i++) {
      const station=aft+.115+i*(span-.23)/6;
      boxes.push([plate,x,station,.428,.088,.089,1.348],
        [black,x,station,.161,.111,.161,.389],
        [edge,x,station,.668,.102,.137,.129],
        [oxide,x,station,.983,.107,.124,.193],
        [plate,x,station,.288,.105,.182,.124]);
      lamps.push([ice,s*1.202,station,.288,.016,.139,.048]);
      pipes.push([frame,x,station,1.139,.06,.216,.06]);
      for (const t of sides) {
        pipes.push([steel,x,station+t*.116,1.139,.053,.027,.053],
          [steel,x,station+t*.055,.192,.021,.125,.021,0,0,half]);
      }
      if (!i) continue;
      boxes.push([frame,x,station-.899,-.585,.104,1.945,.087,i%2 ? -.38 : .38],
        [recess,x,station-.899,-.966,.143,1.822,.141]);
    }
  }
}

function pit({boxes,pads,pipes,lamps}) {
  boxes.push([black,0,midY,-pitch-.08,2*w,length,.16],
    [recess,0,front+.11,-pitch/2,2*w,.22,pitch]);
  for (const y of [8.27,11.98]) boxes.push([frame,0,y,-2.167,6.52,.51,.617]);
  for (const s of sides) {
    for (const u of [1.8,2.34,3.1,3.77]) {
      const r=u===3.1 ? .34 : .234, x=s*u;
      pipes.push([u===2.34 ? oxide : frame,x,midY,-3.43,r,length,r]);
      for (let i=0;i<6;i++) {
        pipes.push([plate,x,front+1+3.1*i,-3.43,r+.036,.159,r+.036]);
      }
    }
    // Two split saddles support the casing above the isolated plumbing.
    for (const y of [8.27,11.98]) {
      boxes.push([oxide,s*2.279,y,-.914,.547,.61,2.337,0,s*.786],
        [black,s*2.948,y,-1.419,.59,.461,3.096],
        [plate,s*2.948,y,-2.694,1.143,.886,.566]);
      pipes.push([steel,s*2.948,y,-3.421,.276,1.156,.276,half]);
    }
    // Locking dogs on the aft handling frame, linked by diagonal stays.
    pads.push([oxide,3.289*s,13.81,1.375,.901,.72,1.18]);
    pipes.push([black,s*3.334,14.147,1.375,.347,.146,.347],
      [edge,s*3.334,14.23,1.375,.212,.116,.212],
      [frame,s*3.334,14.298,1.375,.126,.059,.126]);
    boxes.push([plate,s*3.449,13.656,-1.44,.412,.527,5.099],
      [edge,s*3.449,13.958,-1.461,.507,.099,4.788],
      [frame,s*3.976,13.663,1.376,1.677,.514,.48],
      [oxide,s*3.442,13.961,-.064,.628,.384,.667]);
    for (let i=-2;i<=2;i++) boxes.push([black,s*3.44,14.167,-.064+i*.108,.647,.035,.056]);
    for (const y of [15.5,19.3,23.1]) {
      boxes.push([plate,s*2.826,y,-2.815,4.342,.349,.241],
        [frame,s*1.961,y,-1.87,.183,.281,2.348,0,-s*.631],
        [recess,s*3.855,y,-2.612,1.521,.762,.221]);
      lamps.push([amber,s*3.855,y,-2.482,1.247,.262,.045]);
    }
  }
}

// The target has three separately braced storeys. The actual replaceable
// plate, blast damage and inner doors are owned by the breach sequence.
function target({boxes,batch,lamps,group,paint:{texture,text,placard,chips}},gate) {
  const {hx}=gate.collar, tiles=[];
  for (let i=0;i<3;i++) {
    const z=i*pitch, top=z+pitch-.2;
    const tagZ=i===1 ? z+3.072 : i===2 ? z+2.049 : 3.568;
    for (const s of sides) {
      boxes.push([recess,s*(w+hx)/2,front+.091,z+1.91,w-hx,.182,3.82],
        [frame,s*(w+hx)/2,front+.238,z+1.91,.183,.228,3.82]);
      for (let j=0;j<2;j++) for (let k=0;k<2;k++) {
        tiles.push([i===2 ? 0x8092a1 : 0x677984,s*(hx+(.5+j)*(w-hx)/2),
          front+.242,z+.966+k*1.86,(w-hx)/2-.07,.128,1.768]);
      }
    }
    boxes.push([black,0,front+.173,top,2*w,.346,.222],
      [edge,0,front+.365,top,2*w,.062,.078]);
    if (i) {
      boxes.push([recess,0,front+.089,z+1.904,2*hx,.178,3.808],
        [plate,0,front+.232,z+1.871,2*hx-.152,.149,3.579],
        [black,0,front+.333,tagZ,2.962,.102,i===1 ? 1.108 : 1.656]);
      for (const s of sides) {
        boxes.push([oxide,s*1.547,front+.303,z+1.881,.114,.103,3.556]);
        lamps.push([ice,s*1.056,front+.361,z+(i===1 ? 2.386 : 3.321),1.008,.082,.123]);
      }
    } else {
      boxes.push([black,0,front+.11,3.572,2*hx,.22,.424]);
      // Captive rails hold the insert flush with the hull, outside the cut.
      for (const s of sides) {
        boxes.push([oxide,s*(hx+.071),front+.281,1.68,.141,.25,3.36]);
        for (let j=0;j<7;j++) boxes.push([steel,s*(hx+.084),front+.42,.21+j*.49,.138,.08,.158]);
      }
    }
    const id=texture(512,256,c=>{
      c.fillStyle='#19272f';
      c.fillRect(0,0,512,256);
      c.fillStyle='#ac4928';
      c.fillRect(277,0,235,256);
      text(c,'DECK',137,127,83,222);
      text(c,'0'+(i+1),394,209,214,192);
      text(c,['HULL WATCH','SICKBAY','COMMAND'][i],137,190,39,218,'#ffce8c');
      chips(c,1800);
    });
    placard(group,id,0,front+.388,tagZ,i ? 2.912 : .73,i===1 ? 1.026 : i===2 ? 1.456 : .365);
  }
  batch(tiles,new T.BoxGeometry(),new T.MeshStandardMaterial(bulkheadFinish('plate'))).name='Target armor';
}

function gallery({boxes,pipes,lamps},s,z) {
  const x=s*(w-.913);
  boxes.push([frame,s*(w-.487),midY,z-.139,.933,length,.217],
    [edge,x,midY,z-.129,.096,length,.27],
    [oxide,x,midY,z-.034,.115,length,.058]);
  for (const h of [.519,1.027]) pipes.push([h>1 ? gold : plate,x,midY,z+h,.036,length,.036]);
  for (let i=0;i<12;i++) {
    const y=front+.12+i*length/12;
    boxes.push([plate,x,y,z+.474,.062,.073,1.111],
      [frame,s*(w-.49),y,z-.522,.99,.118,.12,0,-s*.678]);
    if (i%3!==1) continue;
    boxes.push([black,x,y,z-.233,.146,1.011,.088]);
    lamps.push([ice,x,y,z-.241,.159,.841,.046]);
  }
}

function hangar(kit) {
  const {boxes,lamps,halos,pipes}=kit;
  const spacing=length/4;
  boxes.push([black,0,midY,3*pitch+.072,2*w,length,.144],
    [recess,0,maxY+.08,pitch,w*2,.16,4*pitch]);
  for (const s of sides) {
    boxes.push([black,s*(w+.08),midY,pitch,.16,length,pitch*4]);
    gallery(kit,s,pitch);
    gallery(kit,s,2*pitch);
    // Independent pipe risers and a trunk line high above the galleries.
    for (const t of sides) {
      pipes.push([t<0 ? oxide : plate,s*(w-.226),midY,10.827+t*.235,.164,length,.164]);
    }
    for (let i=0;i<4;i++) {
      const y=front+(i+.5)*spacing;
      for (let j=-1;j<3;j++) {
        const z=(j+.5)*pitch;
        for (const t of sides) {
          boxes.push([j===0 ? plate : frame,s*(w-.077),y+t*1.064,z,.142,2.081,3.751],
            [recess,s*(w-.142),y+t*1.064,z,.088,1.79,3.518]);
          for (let k=-3;k<=3;k++) {
            boxes.push([frame,s*(w-.22),y+t*1.064+k*.225,z,.076,.112,3.411]);
          }
        }
        boxes.push([frame,s*(w-.272),y,z,.16,spacing-.17,.163],
          [j===0 ? edge : plate,s*(w-.273),y,z,.168,.194,5.607,((i+j)%2 ? 1 : -1)*.861],
          [recess,s*(w-.245),y,z+1.756,.317,spacing,.349],
          [plate,s*(w-.42),y,z+1.701,.064,spacing,.163]);
        if (j<=0) {
          const x=s*(w-.429);
          boxes.push([black,x,y,z,.192,.361,2.22]);
          for (const t of sides) lamps.push([j ? amber : ice,x,y+t*.068,z,.21,.082,1.976]);
          halos.push([j ? 0x7f360e : 0x466c83,x-s*.14,y,z,1.15,3,1,0,-s*half]);
        }
      }
      const rib=y+spacing/2-.12;
      boxes.push([plate,s*(w-.382),rib,pitch,.332,.336,4*pitch],
        [frame,s*(w-.55),rib,pitch,.097,.536,4*pitch],
        [edge,s*(w-.594),rib,1.914,.052,.092,3.392]);
      for (let j=-1;j<3;j++) {
        const z=(j+.5)*pitch;
        pipes.push([s>0 ? oxide : edge,s*(w-.35),rib-.303,z,.095,pitch,.095,half]);
        for (const t of sides) pipes.push([recess,s*(w-.35),rib-.303,z+t*1.44,.14,.254,.14,half]);
      }
    }
    // Flanged rails take the travelling hoist over all three target levels.
    boxes.push([plate,s*2.735,midY,11.375,.182,length,.978],
      [edge,s*2.735,midY,10.898,.431,length,.117]);
  }
  for (let i=0;i<4;i++) {
    const y=front+(i+.5)*spacing;
    boxes.push([frame,0,y+.719,11.754,2*w,.269,.432],
      [plate,0,y,11.747,4.971,.936,.407],
      [black,0,y,11.51,4.784,.812,.081]);
    for (const s of sides) {
      lamps.push([ice,1.149*s,y,11.452,2.114,.431,.056]);
      halos.push([0x617983,1.149*s,y,11.416,3.251,2.06,1,0,Math.PI]);
    }
  }
  boxes.push([oxide,0,12.25,10.526,6.08,.537,.637],
    [recess,0,12.25,10.178,5.832,.372,.121],
    [frame,-1.925,12.25,9.941,1.238,.977,.654]);
  for (const s of sides) {
    pipes.push([steel,-1.925+s*.219,12.25,8.5,.026,2.24,.026,half]);
    boxes.push([gold,-1.925+s*.221,12.25,7.41,.219,.384,.417]);
  }
  boxes.push([black,-1.925,12.25,7.395,.587,.371,.358]);
}

// A removable feed from the overhead gallery supplies the trainer after
// flight power is disconnected. The return takes a separate, slack loop.
function services({group,boxes,pipes,lamps,batch,paint:{placard,texture,text,chips}}) {
  const mark=texture(1024,256,c=>{
    c.fillStyle='#1f2c32';
    c.fillRect(0,0,1024,256);
    c.fillStyle='#c14b23';
    c.fillRect(24,22,142,212);
    for (let k=0;k<3;k++) {
      c.fillStyle='#f6dec2';
      c.fillRect(51,56+k*58,87,24);
    }
    c.letterSpacing='18px';
    text(c,'MCRN',603,204,209,743,'#e4d7bc');
    chips(c,1900);
  });
  for (const s of sides) {
    const x=s*4.435,y=18.172;
    boxes.push([black,x,y,6.417,.202,4.089,1.433],
      [plate,x-s*.07,y,6.417,.11,3.906,1.268]);
    const banner=placard(group,mark,x-s*.13,y,6.417,3.781,1.119);
    banner.rotation.z=-s*half;
    // The caged diffusers share the frame of the service panel.
    for (let j=0;j<4;j++) {
      const row=front+(j+.5)*length/4;
      for (const z of [.934,1.553,2.447,3.066]) {
        boxes.push([plate,s*(w-.541),row,z,.049,.34,.042]);
      }
    }
    for (const z of [.367,.465,3.261]) {
      pipes.push([z===.465 ? steel : oxide,s*4.271,midY,z,.038,length,.038]);
      for (let j=0;j<12;j++) {
        pipes.push([recess,s*4.271,front+.54+j*length/12,z,.065,.099,.065]);
      }
    }
    // A small twin-port terminal on the cradle post.
    boxes.push([black,3.324*s,14.194,1.919,.562,.077,.103]);
    for (const t of sides) {
      lamps.push([t>0 ? amber : ice,s*3.324+t*.126,14.236,1.919,.186,.023,.049]);
      boxes.push([edge,s*3.321+t*.29,14.167,1.003,.064,.062,.065,.785]);
    }
  }
  for (const y of [16.654,20.033]) {
    boxes.push([black,4.129,y,1.741,.481,.721,1.99],
      [plate,3.871,y,1.741,.103,.671,1.871],
      [recess,3.817,y,1.25,.051,.498,.657],
      [oxide,3.814,y,2.501,.07,.617,.147]);
    for (let i=0;i<8;i++) boxes.push([edge,3.787,y,1.028+i*.061,.069,.458,.029]);
    for (let i=0;i<4;i++) {
      boxes.push([black,3.791,y,1.728+i*.188,.075,.536,.141]);
      lamps.push([i===2 ? amber : ice,3.749,y+.174,1.731+i*.188,.019,.088,.051]);
    }
    for (const z of [.928,2.423]) {
      boxes.push([plate,4.531,y,z,.571,.58,.181],
        [frame,4.507,y,z-.06,.551,.64,.153]);
    }
    pipes.push([black,4.012,y,3.17,.077,1.018,.077,half]);
  }
  const path=new T.CatmullRomCurve3([[0,0,3.707],[.1,.12,3.25],[.23,.09,2.465],
    [.37,-.02,.57],[.756,-.74,.262],[.76,-1.25,.653],[.631,-1.44,1.61]]
    .map(p=>new T.Vector3(...p)));
  batch([[black,-4.075,15.225,0,1,1,1],[oxide,-4.075,15.385,0,.968,1.08,.98]],
    new T.TubeGeometry(path,36,.066,10)).name='Trainer service lines';
}

function aftBulkhead({group,boxes,lamps,paint:{texture,text,placard,chips}}) {
  const label=texture(1024,192,c=>{
    c.fillStyle='#1b2b34';
    c.fillRect(0,0,1024,192);
    c.fillStyle='#be4921';
    c.fillRect(0,0,291,192);
    text(c,'MCRN',146,127,93,249);
    text(c,'SCIROCCO',661,144,151,642);
    chips(c,1800);
  });
  placard(group,label,0,maxY-.183,3.243,2.57,.482,true);
  boxes.push([plate,0,maxY-.086,3.233,2.725,.18,.628],
    [recess,0,maxY-.102,2.82,2.83,.151,.193]);
  for (const s of sides) {
    boxes.push([frame,s*1.402,maxY-.113,1.442,.278,.226,2.884],
      [plate,s*.613,maxY-.023,1.387,1.212,.043,2.741],
      [recess,s*.619,maxY-.065,1.351,1.11,.052,2.471],
      [plate,s*.618,maxY-.101,1.351,.926,.042,2.351],
      [steel,s*.617,maxY-.127,1.351,1.067,.011,.139],
      [black,s*.312,maxY-.141,1.048,.236,.102,.397]);
    lamps.push([amber,s*1.392,maxY-.231,1.432,.05,.024,2.023]);
    for (let i=-1;i<3;i++) {
      const z=pitch*(i+.5);
      boxes.push([frame,s*3.211,maxY-.106,z,3.131,.191,3.685],
        [recess,s*3.211,maxY-.224,z,2.912,.071,3.146]);
      for (let j=-4;j<=4;j++) boxes.push([plate,s*3.211,maxY-.32,z+j*.31,2.698,.161,.14,.42]);
    }
  }
}

export function trainerGantry(parent,plan) {
  const kit=podFittings(parent,'Boarding gantry');
  bridge(kit);
  pit(kit);
  target(kit,plan.gate);
  hangar(kit);
  aftBulkhead(kit);
  services(kit);
  const update=trainerMosquito(kit,plan.gate);
  kit.finish();
  const work=new T.PointLight(0xdaf3ff,23,6);
  work.position.set(0,15.65,4.513);
  const spill=new T.PointLight(0xff7335,16,5.2);
  spill.position.set(0,18.827,-2.207);
  kit.group.add(work,spill);
  update(0);
  return update;
}

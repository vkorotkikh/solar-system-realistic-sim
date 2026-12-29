import { ExtrudeGeometry, Group, LatheGeometry, MathUtils, Mesh, Object3D, Shape, Vector2 } from 'three';
import { batch } from '../../battlecruiser-precursor/model.mjs';
import { stencil } from '../panels.mjs';
import { box, loft, material, rod } from './kit.mjs';
import { rifleReload } from './reload.mjs';

// A suit-sized interpretation of the black and red Martian guard prop.
// Draw the profiles in millimetres in the YZ plane and bake in metres.
// The two palms close about vertical grips at Y = 0 and -340.
function panel(g,finish,width,bevel,points,x=0) {
  const shape = new Shape(points.map(([y,z]) => new Vector2(y,z)));
  const depth = width-2*bevel;
  const geometry = new ExtrudeGeometry(shape,{
    depth, bevelEnabled:bevel>0, bevelThickness:bevel, bevelSize:bevel, bevelSegments:1,
  });
  geometry.translate(0,0,-depth/2).rotateX(Math.PI/2).rotateZ(Math.PI/2);
  const part = new Mesh(geometry,material(finish));
  part.position.x = x;
  g.add(part);
}

function stock(g) {
  panel(g,'shadow',54,4,[
    [-405,95],[-400,88],[-76,88],[-58,77],[60,77],[82,53],[166,45],
    [171,19],[183,19],[198,94],[198,153],[4,153],[-38,167],[-380,167],[-405,145],
  ]);
  panel(g,'rubber',58,4,[
    [174,20],[177,14],[190,14],[193,23],[208,94],[208,149],[202,155],[189,155],[189,94],
  ]);
  // The lower pad slopes away from the chest as the operator looks down.
  for (let i=0;i<11;i++) {
    const z = 27+i*11;
    const y = 212-Math.max(0,94-z)*15/71;
    box(g,'shadow',0,y,z,40,2,5).rotation.x = z<94 ? -Math.atan(15/71) : 0;
  }
  panel(g,'plate',62,3,[[0,149],[24,126],[169,126],[185,136],[185,155],[6,155]]);
  // Inset cheek pad and shallow traction grooves catch the visor light.
  box(g,'rubber',0,104,157,45,132,4,1.8);
  for (let i=0;i<6;i++) box(g,'shadow',0,71+15*i,159,34,3,1).rotation.z = -.21;
  for (const x of [-14,14]) {
    rod(g,'shadow',[x,25,157],[x,25,159],5);
    rod(g,'edge',[x,25,159],[x,25,160],2.8,6);
  }
  panel(g,'steel',61,2,[[72,74],[90,47],[162,40],[180,73],[172,82],[80,82]]);
  panel(g,'rubber',49,2,[[77,68],[129,68],[155,35],[145,25],[91,30]]);

  // A red guard ties the heel of the grip to the stock.
  panel(g,'orange',36,3,[
    [10,-73],[22,-73],[48,-54],[154,32],[141,47],[96,48],[29,-52],
  ]);
  for (const s of [-1,1]) {
    panel(g,'shadow',3,1,[[48,-45],[135,30],[100,30],[48,-32]],18*s);
    panel(g,'orange',3,1,[[58,-28],[121,25],[102,25],[58,-24]],19*s);
    box(g,'rubber',33*s,130,64,6,56,15,2.5);
    box(g,'edge',36*s,131,64,5,43,9,2);
    for (const y of [111,149]) rod(g,'rubber',[36*s,y,64],[39*s,y,64],3,6);
  }
  const labels = new Group();
  labels.rotation.x = Math.PI/2;
  for (const s of [-1,1]) stencil(labels,'MCRN',13,27.2*s,103,-118,s);
  // Seat the carrier's thin hull marking into the receiver.
  for (const face of labels.children) face.scale.z = 12;
  labels.traverse(part => {
    if (part.isMesh) part.material = material('steel');
  });
  g.add(labels);
}

function grips(g) {
  for (const y of [0,-340]) {
    const rake = y===0 ? 13 : -3;
    const heel = y===0 ? 4 : y+rake;
    loft(g,'rubber',[
      [-76,20,23,0,heel,.6],[-65,22,25,0,heel,.62],[0,20,23,0,y,.66],
      [54,20,24,0,y-rake,.67],[70,24,29,0,y-rake,.58],[91,24,34,0,y-rake,.53],
    ],16);
    for (let i=-3;i<=2;i++) {
      const z = i*19, c = y-z*(z<0 ? heel-y : rake)/60;
      loft(g,'shadow',[[z,22,25,0,c,.58],[z+8,22,25,0,c,.58]],12);
    }
    box(g,'plate',0,heel,-75,48,54,16,5);
  }
  // Keep the knuckle bow open for the oversized pressure glove.
  panel(g,'plate',23,2,[
    [-141,92],[-100,-45],[-68,-75],[-17,-75],[-17,-67],[-63,-67],[-90,-39],[-124,92],
  ]);
  panel(g,'edge',15,1,[[-62,79],[-64,64],[-59,45],[-65,31],[-57,34],[-49,47],[-50,79]]);
}

function handguard(g) {
  panel(g,'plate',59,2,[
    [-403,111],[-402,142],[-387,149],[-21,149],[3,126],[23,126],[41,105],
    [-38,105],[-71,112],
  ]);
  panel(g,'steel',61,2,[[-394,108],[-394,92],[-385,82],[-292,82],[-272,108]]);
  panel(g,'shadow',63,2,[[-398,143],[-368,166],[-59,166],[-30,151],[-41,135],[-379,135]]);
  panel(g,'edge',46,2,[[-385,81],[-365,74],[-309,74],[-299,81]]);
  for (const s of [-1,1]) {
    for (const start of [-355,-344]) {
      panel(g,'shadow',2,0,[
        [start,88],[start-7,95],[start,102],[start+5,102],[start-2,95],[start+5,88],
      ],30*s);
    }
    panel(g,'orange',3,1,[[-342,118],[-332,134],[-322,118]],30*s);
    box(g,'rubber',32*s,-332,124,2,2,7);
    for (let i=0;i<5;i++) {
      box(g,'rubber',32*s,-328+60*i,151,3,48,9,1.4);
      box(g,'plate',33*s,-328+60*i,149,2,42,3);
    }
    box(g,'rubber',30*s,-192,123,3,147,17,1.4);
    for (const y of [-91,-48]) box(g,'rubber',30*s,y,123,3,33,8,1.4);
    for (const [y,z] of [[-382,122],[-282,121],[-40,119],[15,112]]) {
      rod(g,'rubber',[29*s,y,z],[32*s,y,z],5);
      rod(g,'edge',[32*s,y,z],[33*s,y,z],3,6);
    }
    // Side selector, pivot and enamel witness mark.
    rod(g,'rubber',[26*s,-14,93],[32*s,-14,93],11);
    box(g,'plate',33*s,-5,99,7,32,9,3).rotation.x = .6;
    rod(g,'edge',[36*s,-14,93],[38*s,-14,93],4,6);
    box(g,'orange',37*s,4,105,2,6,3).rotation.x = .6;
  }
}

// Leave the well open below the receiver. The moving magazine's origin
// is the centre of the support palm, also used by the two-bone arm solver.
function feed(g,magazine,slide) {
  for (const s of [-1,1]) {
    panel(g,'plate',9,2,[[-255,95],[-247,51],[-179,51],[-161,95]],28*s);
    box(g,'edge',28*s,-211,54,12,73,8,2);
    box(g,'rubber',0,-211+37*s,74,52,8,42,2);
    box(g,'orange',33*s,-190,72,3,16,7,1);
    box(slide,'edge',32*s,-222,123,4,73,13,2);
    box(slide,'shadow',36*s,-203,123,9,26,11,2);
    for (let i=0;i<4;i++) box(slide,'steel',41*s,-212+i*6,123,2,3,8);
  }
  box(magazine,'shadow',0,0,22,40,57,179,6);
  box(magazine,'edge',0,0,108,42,59,12,3);
  box(magazine,'rubber',0,0,-67,48,68,17,4);
  box(magazine,'orange',0,0,-56,45,64,7,2);
  for (const x of [-10,0,10]) box(magazine,'light',x,34,-67,7,2,5);
  for (const s of [-1,1]) {
    box(magazine,'plate',20*s,0,15,4,46,126,1.5);
    for (const y of [-13,0,13]) box(magazine,'shadow',22*s,y,18,3,6,105,1);
    box(magazine,'orange',20*s,0,93,3,37,6,1);
    box(magazine,'steel',0,29*s,87,28,2,11);
  }
}

// Sample the drill clock directly so pausing, changing view and restoring
// an interrupted reload all give the same hand and magazine transforms.
export function animateReload(rifle,reload=0) {
  const {release,swap,insert,seat,chamber} = rifleReload;
  const ease = (a,b) => MathUtils.smoothstep(reload,a,b);
  const magazine = rifle.getObjectByName('Rifle magazine');
  const spent = rifle.getObjectByName('Spent magazine');
  const slide = rifle.getObjectByName('Rifle slide');
  // Pull clear before swinging back to the belt. Reverse the arc from
  // the next pocket, straighten for insertion, then push firmly home.
  const out = ease(release,.32)-ease(.62,seat);
  const belt = ease(.28,swap)-ease(insert,.66);
  const pocket = ease(swap,insert);
  magazine.position.set((.047-.088*pocket)*belt,-.211+(.223+.046*pocket)*belt,
    -.036-.186*out-.314*belt);
  magazine.rotation.set(-.27*belt,-.35*belt,-.26*belt);
  spent.position.copy(magazine.position);
  spent.quaternion.copy(magazine.quaternion);
  spent.visible = reload>=release && reload<swap;
  magazine.visible = reload<release || reload>=insert;
  slide.position.y = .065*(ease(seat,(seat+chamber)/2)-ease((seat+chamber)/2,chamber));
  return ease(0,release)-ease(chamber,1);
}

function sight(g) {
  box(g,'rubber',0,-211,172,31,332,10,3);
  for (let i=0;i<27;i++) box(g,'plate',0,-367+i*12,179,36,8,7);
  box(g,'shadow',0,-165,185,49,120,14,4);
  // Open optic hood with a wide clear aperture and luminous rear pips.
  for (const s of [-1,1]) {
    panel(g,'orange',7,2,[
      [-225,190],[-172,221],[-128,229],[-108,229],[-105,190],
    ],21*s);
    panel(g,'shadow',3,1,[[-200,194],[-156,215],[-128,215],[-128,194]],25*s);
    rod(g,'edge',[26*s,-148,204],[29*s,-148,204],8);
    rod(g,'rubber',[29*s,-148,204],[30*s,-148,204],5,6);
    box(g,'rubber',s*21,-105,211,5,4,13);
    box(g,'light',s*21,-103,211,3,2,7);
  }
  box(g,'plate',0,-125,229,49,44,8,3);
  box(g,'rubber',0,-124,194,34,40,7,2);
  for (const x of [-16,16]) rod(g,'shadow',[x,-125,232],[x,-125,234],3,6);
  box(g,'light',0,-104,195,9,2,2);
  box(g,'shadow',0,-350,189,32,28,15,3);
  box(g,'edge',0,-350,201,6,9,19,2);
  box(g,'orange',0,-345,207,5,2,7);
}

const tipY = -478, tipZ = 149;
function shrouds(g) {
  for (const z of [tipZ,109]) {
    const y = z===tipZ ? tipY : tipY+14;
    rod(g,'rubber',[0,y+11,z],[0,-387,z],13,24);
    rod(g,'edge',[0,y+19,z],[0,-396,z],16,24);
    rod(g,'shadow',[0,-422,z],[0,-399,z],18,16);
    rod(g,'plate',[0,y+12,z],[0,y+23,z],17,16);
    // Turn the lip inward so the bore has depth at glancing angles.
    const rim = new LatheGeometry([
      [9,13],[9,2],[11,0],[14,0],[16,2],[16,13],
    ].map(([r,d]) => new Vector2(r,d)),24);
    g.add(new Mesh(rim.translate(0,y,z),material('shadow')));
    for (let i=0;i<12;i++) {
      const angle = i*Math.PI/6;
      const vent = box(g,'rubber',16*Math.sin(angle),y+29,z+16*Math.cos(angle),4,11,1.4);
      vent.rotation.y = angle;
    }
  }
  panel(g,'orange',25,1,[[-454,164],[-445,169],[-405,169],[-397,163],[-399,158],[-445,158]]);
}

export function makeRifle() {
  const g = new Group();
  g.name = 'MCRN rifle';
  stock(g);
  grips(g);
  handguard(g);
  sight(g);
  shrouds(g);
  const magazine = new Group(), slide = new Group();
  magazine.name = 'Rifle magazine';
  slide.name = 'Rifle slide';
  feed(g,magazine,slide);
  // Share each private finish across the rifle's independently moving parts.
  const finishes = new Map();
  for (const group of [g,magazine,slide]) {
    batch(group);
    for (const part of group.children) {
      part.geometry.scale(.001,.001,.001);
      if (!finishes.has(part.material)) finishes.set(part.material,part.material.clone());
      part.material = finishes.get(part.material);
      if (part.material.name==='Goliath orange') part.material.color.setHex(0xb13b2b);
    }
  }
  const spent = magazine.clone();
  spent.name = 'Spent magazine';
  // The three witness lights on the heel go dark at release.
  for (const part of spent.children) {
    if (part.material===finishes.get(material('light'))) part.visible = false;
  }
  g.add(magazine,spent,slide);
  animateReload(g);
  const muzzle = new Object3D();
  muzzle.name = 'Rifle muzzle';
  muzzle.position.set(0,tipY/1000,tipZ/1000);
  g.add(muzzle);
  return g;
}

import { Group } from 'three';
import { block, drum } from '../battlecruiser-precursor/forms.mjs';
import { reserveBedY } from './bay.mjs';
import { lander, landingStations } from './dropshipHull.mjs';
import { dropshipInterior } from './dropshipInterior.mjs';
import layout from './layout.json' with { type:'json' };

const sides = [-1,1];

// The service plug carries the weight through two runners and a crosshead
// under each pair of folded skids. The chocks bear on the rubber soles.
function skidSeat(g,x,z,sole) {
  const leg = (paint,r,from,to) =>
    drum(g,paint,x,(from+to)/2,z,r,to-from,12).rotateX(-Math.PI/2);
  block(g,'plate',x,.68,z,1.48,.14,1.24);
  leg('steel',.5,.75,1.57);
  leg('oxide',.55,1.57,1.75);
  leg('edge',.31,1.75,sole-.48);
  leg('steel',.44,sole-.48,sole-.32);
  block(g,'plate',x,sole-.21,z,1.59,.22,2.14);
  block(g,'black',x,sole-.05,z,1.12,.10,1.7);
  for (const s of sides) {
    block(g,'oxide',x+s*.65,sole+.01,z,.18,.22,1.5);
    block(g,'oxide',x,sole-.01,z+s*.94,.94,.18,.18);
    for (const t of sides) {
      drum(g,'edge',x+s*.62,.795,z+t*.48,.09,.09,6).rotation.x = Math.PI/2;
    }
  }
}

export function reserveChariot(g) {
  const [x,y,center] = layout.reserveChariotM;
  const aft = center - layout.deckOffsetM - layout.dropshipLengthM/2;
  const craft = lander();
  craft.name = 'Stowed Chariot';
  dropshipInterior(craft,false,false);
  craft.position.set(x,y,aft);
  g.add(craft);

  const sled = new Group();
  sled.name = 'Skid cradle';
  sled.position.set(x,reserveBedY,aft);
  g.add(sled);
  const [[,,runner,rear],[,,,front]] = landingStations;
  for (const side of sides) {
    const u = side*runner;
    block(sled,'slate',u,.135,(front+rear)/2,1.18,.27,front-rear+4);
    for (const z of [rear-1.58,front+1.58]) {
      block(sled,'oxide',u,.31,z,1.18,.08,.5);
      for (const s of sides) drum(sled,'edge',u+s*.35,.4,z,.14,.1,6).rotation.x = Math.PI/2;
    }
  }
  // Match the retracted foot and its rubber sole in dropshipHull.gear.
  const sole = y - 3.78 - reserveBedY;
  for (const [,,skid,z] of landingStations) {
    for (const h of [.31,.57]) block(sled,'steel',0,h,z,13.12,.08,1.45);
    block(sled,'slate',0,.44,z,13.12,.18,.69);
    for (const s of sides) skidSeat(sled,s*skid,z,sole);
  }
}

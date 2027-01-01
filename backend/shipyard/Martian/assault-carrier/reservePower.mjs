import { block, drum, loft } from '../battlecruiser-precursor/forms.mjs';
import { carrierDecks } from './deckTour.mjs';
import { hullScale } from './scale.mjs';
import { shoulder } from './section.mjs';

// Alternate shoulders. Keep each local circuit beside its own load, outside
// the pressure wall. All coordinates here are in deck metres.
export const reserveBanks = [
  ['D20',-1,2], // Pump controls
  ['D13', 1,2], // Boarding locks
  ['D08',-1,2], // Air and water controls
  ['D01', 1,3], // Avionics
].map(([deck,side,height]) => ({
  deck, side, z:carrierDecks.find(d => d.id === deck).z + height,
}));

function cabinet(g,side,z) {
  const slab = (finish,x,y,d,w,h,l,a) => block(g,finish,side*x,y,z+d,w,h,l,a);
  // Two saddles on the inner face of the .9 drawing-unit shoulder plate.
  const roof = (shoulder.y-.9)*hullScale, rise = roof-.18-19.69;
  for (const x of [16.05,18.95]) {
    slab('steel',x,roof-.09,0,.82,.18,1.2);
    for (const d of [-.43,.43]) slab('plate',x,19.69+rise/2,d,.28,rise,.26);
    slab('edge',x,19.78,0,.56,.18,1.2);
  }
  for (const sign of [-1,1]) {
    slab('steel',17.5,19.69+rise/2,sign*.43,Math.hypot(2.9,rise),.13,.14,sign*Math.atan2(rise,2.9));
  }

  // The backplane sits behind the drawers. Their handles face the bow.
  slab('black',17.45,17.85,-.73,4.4,3.68,.14);
  for (const x of [15.35,19.55]) slab('plate',x,17.85,-.03,.2,3.68,1.26);
  slab('plate',18.13,17.85,-.03,.16,3.4,1.26);
  for (const y of [16.08,19.62]) slab('steel',17.45,y,-.03,4,.14,1.26);
  for (const y of [17.26,18.44]) slab('steel',16.75,y,-.03,2.6,.14,1.26);
  for (const x of [16.1,17.4]) for (const y of [16.67,17.85,19.03]) {
    loft(g,'steel',[-.66,.52].map(d => [z+d,side*x,y,.61,.52,.13]));
    slab('cream',x,y,.585,1.13,.86,.13);
    slab('black',x,y,.68,.87,.36,.06);
    for (const offset of [-.31,.31]) slab('steel',x+offset,y,.75,.09,.18,.08);
    slab('oxide',x,y,.825,.76,.1,.07);
    slab('ion',x+.31,y+.295,.67,.18,.055,.04);
  }

  // Finned converter, state-of-charge strip and a guarded rotary disconnect.
  slab('slate',18.83,17.85,-.035,1.24,3.4,1.25);
  slab('black',18.85,18.5,.62,1,1.39,.06);
  for (let i=-4;i<=4;i++) slab('edge',18.85,18.5+i*.15,.725,.91,.065,.15);
  slab('black',18.85,17.51,.62,.96,.24,.06);
  for (let i=-2;i<=2;i++) slab('ion',18.85+i*.17,17.51,.67,.13,.1,.04);
  for (const x of [18.36,19.34]) slab('steel',x,16.86,.77,.09,.91,.36);
  drum(g,'edge',side*18.85,16.86,z+.67,.38,.16,16);
  drum(g,'black',side*18.85,16.86,z+.855,.31,.21,16);
  slab('oxide',18.85,16.86,.99,.75,.16,.06,side*.52);

  // Charge from the upper flank tray, jogging over its shield. A separate
  // short pair lands on the local pressure-wall feedthrough.
  slab('steel',21.99,11.35,0,.58,.32,.38);
  slab('steel',15.78,15.01,0,.66,.24,.5);
  for (const [sign,finish] of [[-1,'oxide'],[1,'edge']]) {
    const x = 18.85+sign*.13, tap = 21.99+sign*.13, y = 13.05+sign*.15;
    slab(finish,x,(16.01+y)/2,0,.13,16.01-y,.16);
    slab(finish,(x+tap)/2,y,0,tap-x,.13,.16);
    slab(finish,tap,(11.51+y)/2,0,.13,y-11.51,.16);
    for (const u of [x,tap]) slab('plate',u,y,0,.22,.22,.24);
    slab(finish,15.78+sign*.13,15.57,0,.13,.88,.16);
  }
}

export function reservePower(g) {
  for (const {side,z} of reserveBanks) cabinet(g,side,z);
}

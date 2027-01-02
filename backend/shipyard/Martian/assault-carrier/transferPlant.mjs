import { block, drum, loft } from '../battlecruiser-precursor/forms.mjs';
import { hallStations } from './marineHallStations.mjs';
import { marineHallDecks, marineHall } from './marineHallLayout.mjs';
import { hallShell, lift, liftSlab, lockerY, marking } from './marineHall.mjs';
import layout from './layout.json' with { type: 'json' };

const sides = [-1, 1];

// The lockers face inboard. Each boot chest doubles as a seat, with a
// spare pressure garment, helmet and breathing bottle secured above it.
function locker(g, s, y, floor) {
  const x = s*17.24;
  block(g,'black',x,y,floor+1.42,1.08,1.32,2.84);
  block(g,'steel',s*16.57,y,floor+.21,1.12,1.26,.42);
  block(g,'slate',s*16.57,y,floor+.46,1.12,1.24,.08);
  block(g,'edge',s*15.99,y,floor+.28,.045,.29,.063);
  block(g,'plate',s*16.71,y,floor+2.56,.39,1.26,.53);
  marking(g,'lamp',s*16.51,y,floor+2.33,.044,.79).rotation.y = -s*Math.PI/2;
  for (const t of sides) block(g,'steel',s*16.68,y+t*.63,floor+1.41,.64,.065,2.82);

  const u = s*16.58, v = y+.18;
  loft(g,'oxide',[
    [floor+.63,u,v,.15,.18,.06], [floor+1.14,u,v,.16,.21,.07],
    [floor+1.52,u,v,.18,.31,.08], [floor+1.63,u,v,.14,.18,.06],
  ]);
  for (const t of sides) block(g,'slate',s*16.415,v+t*.131,floor+1.14,.056,.074,.91);
  block(g,'black',s*16.4,v,floor+1.03,.061,.445,.116);
  block(g,'edge',s*16.36,v,floor+1.03,.034,.147,.089);
  // Collar and bottle terminate inside their shoulders. Keep those
  // ends open on all 36 sets of gear, including the seat-mounted base.
  drum(g,'steel',u,v,floor+1.675,.145,.094,8,.145,true);
  drum(g,'cream',u,v,floor+1.904,.196,.37,8);
  block(g,'black',s*16.42,v,floor+1.91,.136,.351,.155);
  block(g,'steel',s*16.72,y-.34,floor+1.28,.271,.28,1.51);
  drum(g,'edge',u,y-.34,floor+1.18,.132,1.36,8,.132,true);
  drum(g,'oxide',u,y-.34,floor+1.922,.132,.124,8,.045);
  for (const h of [.81,1.58]) block(g,'slate',u,y-.34,floor+h,.32,.29,.086);
}

// Recessed boot tracks and shoulder couplers leave the test rig empty
// between transfers. The outboard pressure display faces the technician.
function suitCheck(g, x, floor) {
  const y = -16.43;
  block(g,'slate',x,y+.79,floor+1.41,1.69,.38,2.82);
  block(g,'steel',x,y,floor+.065,1.69,1.39,.13);
  block(g,'plate',x,y+.09,floor+2.74,1.73,1.42,.24);
  block(g,'lamp',x,y-.31,floor+2.599,.94,.23,.045);
  for (const t of sides) {
    block(g,'black',x+t*.21,y-.1,floor+.146,.31,.83,.034);
    block(g,'oxide',x+t*.21,y-.516,floor+.19,.31,.08,.119);
    block(g,'edge',x+t*.22,y+.45,floor+1.56,.138,.32,.94);
    drum(g,'oxide',x+t*.22,y+.237,floor+1.85,.091,.124,6).rotation.x = Math.PI/2;
    block(g,'steel',x+t*.72,y+.2,floor+1.36,.165,.88,2.58);
    marking(g,'lamp',x+t*.72,y-.246,floor+1.55,.077,1.56).rotation.x = Math.PI/2;
    drum(g,'steel',x+t*.43,y+1.23,floor+1.305,.28,2.61,8,.28,true);
    drum(g,'edge',x+t*.43,y+1.23,floor+2.682,.28,.15,8,.08);
    for (const h of [.48,2.25]) block(g,'oxide',x+t*.43,y+1.19,floor+h,.62,.68,.122);
  }
  block(g,'black',x-.72,y-.372,floor+1.46,.358,.32,.58);
  for (const [i,w] of [.22,.16,.094].entries()) {
    marking(g,i===2?'hot':'ion',x-.85+w/2,y-.539,floor+1.59-i*.116,w,.042).rotation.x = Math.PI/2;
  }
}

// A captive trolley draws sealed stores from either rack. Its hoist passes
// through the central gap in the keel frames to a flush hatch in the room.
function reserveStores(g, s, floor) {
  // The racks end below the transverse keel saddles. Only the two lifts
  // pass through their 12.32 m centre gap to reach the embarkation floor.
  const base = floor-7.68, track = lift.y;
  block(g,'steel',s*9.9,-20.24,base,16,9.2,.22);
  liftSlab(g,s,1.9,17.9,-15.64,-24.84,base+5.34,.22);
  for (const t of sides) {
    const y = -20.24+t*3;
    block(g,'slate',s*9.9,y+t*1.47,base+2.61,16,.26,5.02);
    block(g,'plate',s*9.9,y,base+2.175,16,2.78,.17);
    block(g,'steel',s*9.9,track+t*1.18,base+4.8,16,.27,.63);
    block(g,'edge',s*9.9,track+t*1.18,base+4.48,16,.45,.09);
    for (let i=0;i<5;i++) {
      const x = s*(3.49+i*3.2);
      block(g,'edge',x+s*1.51,y-t*1.24,base+2.61,.14,.17,5.02);
      for (const h of [1.13,3.28]) {
        const mid = base+h;
        block(g,'slate',x,y,mid,2.88,1.77,1.94);
        block(g,'plate',x,y,mid,2.94,1.61,1.72);
        marking(g,'cream',x-s*1.478,y,mid+.34,.24,.71).rotation.y = -s*Math.PI/2;
        for (const v of sides) block(g,'oxide',x,y+v*.58,mid,2.99,.115,1.96);
      }
    }
  }
  const x = s*lift.x;
  // The trolley's paired side beams keep the case path open right up
  // to the lid, even with the roller flanges at their inboard stops.
  const top = floor-marineHall.slab, height = top-(base+5.34);
  for (const t of sides) {
    block(g,'oxide',x,track+t*1.153,base+4.73,3.34,.264,.51);
    block(g,'oxide',x+t*1.618,track,base+4.73,.14,2.042,.51);
    block(g,'steel',x+t*1.65,track,top-height/2,.1,lift.depth,height);
    block(g,'slate',x,track+t*1.05,top-height/2,3.2,.1,height);
  }
  block(g,'edge',x,track,floor-marineHall.slab/2,lift.width,lift.depth,marineHall.slab);
  block(g,'slate',x,track,floor+.002,3.2,2,.004);
  for (const t of sides) {
    block(g,'steel',x,track+t*1.18,base+2.32,.26,.16,4.26);
    block(g,'oxide',x,track+t*1.18,base+.31,3.28,.29,.28);
  }
}

// Twin service skids feed the adjacent locks between the three berths.
function chargingSkid(g, s, z) {
  for (const h of [.15,4.21]) block(g,'slate',s*10,-20.24,z+h,15.8,9.04,.3);
  for (const side of sides) {
    const y = -20.24+side*2.95;
    block(g,'steel',s*10,y,z+3.69,15.8,1.61,.61);
    block(g,'steel',s*9.72,y,z-.02,1.62,1.63,.04);
    drum(g,'oxide',s*10,y-side*.81,z+3.86,.131,15.47,8).rotation.y = Math.PI/2;
    for (let i=0;i<6;i++) {
      const x = s*(3.65+i*2.54);
      if (i % 2) {
        block(g,'plate',x,y,z+1.84,2.12,2.6,3.08);
        block(g,'black',x-s*1.07,y,z+1.84,.062,2.32,2.73);
        for (let row=0;row<3;row++) {
          block(g,'steel',x-s*1.15,y,z+.956+row*.88,.14,2.19,.77);
          marking(g,'ion',x-s*1.224,y+.71,z+1.06+row*.88,.084,.46).rotation.y = -s*Math.PI/2;
        }
      } else {
        for (const t of sides) {
          const u = y+t*.72;
          drum(g,'edge',x,u,z+1.62,.56,2.64,8,.56,true);
          drum(g,'steel',x,u,z+3.16,.56,.45,8,.21);
        }
        for (const h of [.75,2.51]) block(g,'slate',x,y,z+h,1.29,2.75,.163);
      }
    }
  }
  for (const y of [-19.07,-21.41]) {
    block(g,'steel',s*10,y,z+3.59,15.8,.37,.93);
    block(g,'lamp',s*10,y,z+3.108,14.7,.094,.051);
  }
}

export function transferPlant(g) {
  for (const [i,floor] of marineHallDecks.entries()) {
    hallShell(g,floor,i);
    for (const s of sides) {
      for (let j=0;j<layout.dropshipSeats/2;j++) locker(g,s,lockerY(j),floor);
      for (const x of [9.6,12.6]) suitCheck(g,s*x,floor);
      reserveStores(g,s,floor);
      if (i < marineHallDecks.length-1) chargingSkid(g,s,floor+3.8);
      hallStations(g,s,floor,i);
    }
  }
}

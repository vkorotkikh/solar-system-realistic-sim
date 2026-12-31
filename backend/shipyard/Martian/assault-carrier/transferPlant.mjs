import { block, drum, loft } from '../battlecruiser-precursor/forms.mjs';
import { carrierDecks } from './deckTour.mjs';
import { hullScale } from './scale.mjs';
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
  block(g,'lamp',s*16.48,y,floor+2.33,.09,.79,.044);
  for (const t of sides) block(g,'steel',s*16.68,y+t*.63,floor+1.41,.64,.065,2.82);

  const u = s*16.58, v = y+.18;
  loft(g,'oxide',[
    [floor+.63,u,v,.15,.18,.06], [floor+1.14,u,v,.16,.21,.07],
    [floor+1.52,u,v,.18,.31,.08], [floor+1.63,u,v,.14,.18,.06],
  ]);
  for (const t of sides) block(g,'slate',s*16.415,v+t*.131,floor+1.14,.056,.074,.91);
  block(g,'black',s*16.4,v,floor+1.03,.061,.445,.116);
  block(g,'edge',s*16.36,v,floor+1.03,.034,.147,.089);
  drum(g,'steel',u,v,floor+1.675,.145,.094,10);
  drum(g,'cream',u,v,floor+1.904,.196,.37,10);
  block(g,'black',s*16.42,v,floor+1.91,.136,.351,.155);
  block(g,'steel',s*16.72,y-.34,floor+1.28,.271,.28,1.51);
  drum(g,'edge',u,y-.34,floor+1.22,.132,1.28,8);
  drum(g,'oxide',u,y-.34,floor+1.922,.108,.124,8,.045);
  for (const h of [.81,1.58]) block(g,'slate',u,y-.34,floor+h,.32,.29,.086);
}

// Recessed boot tracks and shoulder couplers leave the test rig empty
// between transfers. The outboard pressure display faces the technician.
function suitCheck(g, s, y, floor) {
  block(g,'slate',s*9.22,y,floor+1.41,.38,1.69,2.82);
  block(g,'steel',s*8.43,y,floor+.065,1.39,1.69,.13);
  block(g,'plate',s*8.52,y,floor+2.74,1.42,1.73,.24);
  block(g,'lamp',s*8.12,y,floor+2.599,.23,.94,.045);
  for (const t of sides) {
    block(g,'black',s*8.33,y+t*.21,floor+.146,.83,.31,.034);
    block(g,'oxide',s*7.914,y+t*.21,floor+.19,.08,.31,.119);
    block(g,'edge',s*8.88,y+t*.22,floor+1.56,.32,.138,.94);
    drum(g,'oxide',s*8.667,y+t*.22,floor+1.85,.091,.124,8).rotation.y = Math.PI/2;
    block(g,'steel',s*8.63,y+t*.72,floor+1.36,.88,.165,2.58);
    block(g,'lamp',s*8.18,y+t*.72,floor+1.55,.059,.077,1.56);
    drum(g,'steel',s*9.755,y+t*.43,floor+1.37,.28,2.49,10);
    drum(g,'edge',s*9.755,y+t*.43,floor+2.682,.28,.15,10,.08);
    for (const h of [.48,2.25]) block(g,'oxide',s*9.695,y+t*.43,floor+h,.683,.62,.122);
  }
  block(g,'black',s*8.058,y-.72,floor+1.46,.32,.358,.58);
  for (const [i,w] of [.22,.16,.094].entries()) {
    block(g,i===2?'hot':'ion',s*7.885,y-.85+w/2,floor+1.59-i*.116,.035,w,.042);
  }
}

function readyRoom(g, s, z, rise) {
  const floor = z-1.38;
  // An inner pressure lining and spaced outer plates face the berth.
  for (const h of [-.1,3.22]) block(g,'steel',s*9.9,-20.24,floor+h,16.16,9.22,.2);
  for (const y of [-15.73,-24.75]) block(g,'slate',s*9.9,y,floor+1.56,16.16,.2,3.12);
  for (const x of [1.92,17.88]) block(g,'plate',s*x,-20.24,floor+1.56,.2,8.82,3.12);
  for (let i=0;i<4;i++) {
    const x = s*(3.84+i*4.04);
    block(g,'black',x,-24.93,floor+1.56,.43,.19,3.24);
    block(g,'steel',x,-25.065,floor+1.56,3.99,.16,3.47);
  }
  for (let i=0;i<layout.dropshipSeats/2;i++) locker(g,s,-16.68-i*1.425,floor);
  for (const y of [-17.19,-19.48]) suitCheck(g,s,y,floor);

  // The forward tube slopes down from the taller CIC deck. Match the
  // 67% collar, stopping short of the lintel, and split the rise into treads.
  const sill = floor + .35 + Math.min(.54,.33*rise);
  const steps = Math.ceil((sill-floor)/.18);
  block(g,'black',s*1.77,-22,sill+1.03,.12,1.96,2.32);
  block(g,'black',s*2.05,-22,sill+1.03,.1,1.98,2.26);
  for (const t of sides) {
    block(g,'plate',s*2.145,-22+t*.416,sill+1.03,.093,.8,2.06);
    block(g,'oxide',s*2.207,-22+t*.416,sill+.88,.04,.8,.17);
    block(g,'edge',s*2.245,-22+t*.115,sill+.88,.048,.063,.38);
    block(g,'lamp',s*2.11,-22+t*.934,sill+1.03,.061,.074,1.71);
    block(g,'oxide',s*9.57,-22+t*.954,floor+.017,11.52,.082,.033);
    const run = .31*steps, y = -22+t*.927;
    for (const [x,h] of [[2.23,sill],[2.23+run,floor]]) {
      drum(g,'edge',s*x,y,h+.46,.039,.92,8);
    }
    const rail = drum(g,'oxide',s*(2.23+run/2),y,(floor+sill)/2+.92,.042,Math.hypot(run,sill-floor),8);
    rail.rotation.y = -s*Math.atan2(run,sill-floor);
  }
  for (let i=0;i<steps;i++) {
    const h = (sill-floor)*(steps-i)/steps;
    block(g,'steel',s*(2.38+i*.31),-22,floor+h/2,.31,1.82,h);
    block(g,'edge',s*(2.493+i*.31),-22,floor+h,.073,1.82,.024);
  }
  for (const x of [4.6,7.8,11,14.2]) {
    for (const t of sides) block(g,'cream',s*x,-22+t*.187,floor+.017,.55,.089,.033,t*s*.75);
    block(g,'steel',s*x,-22,floor+3.012,.24,1.87,.217);
    block(g,'lamp',s*x,-22,floor+2.882,.094,1.343,.044);
  }
}

// A captive trolley draws sealed stores from either rack. Its hoist passes
// through the central gap in the keel frames to a flush hatch in the room.
function reserveStores(g, s, z) {
  const base = z-8.88, track = -19.86;
  for (const h of [0,5.23]) block(g,'steel',s*9.9,-20.24,base+h,16,9.2,.22);
  for (const t of sides) {
    const y = -20.24+t*3;
    block(g,'slate',s*9.9,y+t*1.47,base+2.61,16,.26,5.02);
    block(g,'plate',s*9.9,y,base+2.175,16,2.78,.17);
    block(g,'steel',s*9.9,track+t*1.04,base+4.8,16,.27,.63);
    block(g,'edge',s*9.9,track+t*1.04,base+4.48,16,.45,.09);
    for (let i=0;i<5;i++) {
      const x = s*(3.49+i*3.2);
      block(g,'edge',x+s*1.51,y-t*1.24,base+2.61,.14,.17,5.02);
      for (const h of [1.13,3.28]) {
        const mid = base+h;
        block(g,'slate',x,y,mid,2.88,1.77,1.94);
        block(g,'plate',x,y,mid,2.94,1.61,1.72);
        block(g,'cream',x-s*1.478,y,mid+.34,.039,.71,.24);
        for (const v of sides) block(g,'oxide',x,y+v*.58,mid,2.99,.115,1.96);
      }
    }
  }
  const x = s*4.12;
  block(g,'oxide',x,track,base+4.73,3.34,2.22,.51);
  block(g,'slate',x,track,z-2.56,3.4,2.2,1.96);
  block(g,'edge',x,track,z-1.377,3.4,2.2,.008);
  block(g,'slate',x,track,z-1.37,3.2,2,.008);
  for (const t of sides) {
    block(g,'steel',x,track+t*1.04,base+2.32,.26,.16,4.26);
    block(g,'oxide',x,track+t*1.04,base+.31,3.28,.29,.28);
  }
}

// Twin service skids feed the adjacent locks between the three berths.
function chargingSkid(g, s, z) {
  for (const h of [.15,4.21]) block(g,'slate',s*10,-20.24,z+h,15.8,9.04,.3);
  for (const side of sides) {
    const y = -20.24+side*2.95;
    block(g,'steel',s*10,y,z+3.69,15.8,1.61,.61);
    block(g,'steel',s*9.72,y,z-.215,1.62,1.63,.43);
    drum(g,'oxide',s*10,y-side*.81,z+3.86,.131,15.47,8).rotation.y = Math.PI/2;
    for (let i=0;i<6;i++) {
      const x = s*(3.65+i*2.54);
      if (i % 2) {
        block(g,'plate',x,y,z+1.84,2.12,2.6,3.08);
        block(g,'black',x-s*1.07,y,z+1.84,.062,2.32,2.73);
        for (let row=0;row<3;row++) {
          block(g,'steel',x-s*1.15,y,z+.956+row*.88,.14,2.19,.77);
          block(g,'ion',x-s*1.23,y+.71,z+1.06+row*.88,.03,.46,.084);
        }
      } else {
        for (const t of sides) {
          const u = y+t*.72;
          drum(g,'edge',x,u,z+1.62,.56,2.64,10);
          drum(g,'steel',x,u,z+3.16,.56,.45,10,.21);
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
  for (const [i,station] of layout.dropshipStations.entries()) {
    const z = station*hullScale-layout.deckOffsetM;
    const deck = carrierDecks.find(d => d.z <= z);
    for (const s of sides) {
      readyRoom(g,s,z,deck.z+deck.height/2-z);
      reserveStores(g,s,z);
      if (i < layout.dropshipStations.length-1) chargingSkid(g,s,z+2.37);
    }
  }
}

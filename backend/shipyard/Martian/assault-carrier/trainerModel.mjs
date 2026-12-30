// Low-detail counterpart of the playable drill. Build in training coordinates
// so the collision map, lift openings and hull section all share one scale.
import { ExtrudeGeometry, Group, Mesh, Path, Shape } from 'three';
import { block, drum, material } from '../battlecruiser-precursor/forms.mjs';
import { shell, stencil } from './panels.mjs';
import { bay } from './boardingBay.mjs';
import { trainerPlan } from './goliath/trainerPlan.mjs';

const { halfWidth, minY, maxY, pitch, front } = bay;
const sides = [-1, 1];
const width = 2*halfWidth, length = maxY-minY, mid = (minY+maxY)/2;

// Stencilling on a side bulkhead reads along the direction of travel.
function marking(g, text, size, x, y, z, side = 1) {
  const sign = new Group();
  sign.position.set(x,y,z);
  sign.rotation.x = Math.PI/2;
  g.add(sign);
  stencil(sign, text, size, 0,0,0,side);
}

function compartment(g) {
  // The outer shell sits between the two transverse braces, providing
  // exactly four clear storeys between the pit floor and the roof.
  const skin = .16;
  for (const z of [-pitch-skin/2,3*pitch+skin/2]) {
    block(g,'steel',0,mid,z,width+2*skin,length+2*skin,skin);
  }
  for (const s of sides) {
    block(g,'slate',s*(halfWidth+skin/2),mid,pitch,skin,length,4*pitch);
  }
  block(g,'plate',0,minY-skin/2,pitch,width+2*skin,skin,4*pitch);

  // Cut a full-height suit hatch in the carrier end of the room.
  const y = maxY+skin/2;
  block(g,'plate',0,y,-pitch/2,width+2*skin,skin,pitch);
  block(g,'plate',0,y,(3*pitch+2.8)/2,width+2*skin,skin,3*pitch-2.8);
  for (const s of sides) {
    block(g,'steel',s*(halfWidth+skin+1.3)/2,y,1.4,halfWidth+skin-1.3,skin,2.8);
    block(g,'edge',s*1.39,maxY-.1,1.4,.16,.23,2.8);
    block(g,'oxide',s*1.53,maxY-.1,1.4,.12,.24,2.8);
  }
  block(g,'lamp',0,maxY-.08,2.84,2.9,.16,.09);

  // Open bracing in the service well supports the three-deck mock hull.
  const spacing = (front-minY-.64)/4;
  for (let i=0;i<=4;i++) {
    const y = minY+.32+i*spacing;
    block(g,'steel',0,y,-.55,8.5,.67,.4);
    for (const s of sides) {
      block(g,'plate',s*3.67,y,-2.15,.54,.41,3.7);
      block(g,'oxide',s*3.67,y,-3.76,.81,.74,.48);
      if (i<4) block(g,'edge',s*3.67,y+spacing/2,-2.26,.23,6.77,.25).rotation.x = (i%2 ? 1 : -1)*.485;
    }
  }
  const depth = maxY-front, middle = (front+maxY)/2;
  for (const s of sides) {
    for (const [z,paint] of [[-2.4,'steel'],[-2.87,'oxide']]) {
      drum(g,paint,s*4.35,mid,z,.17,length,8).rotation.x = Math.PI/2;
    }
    for (const y of [front,11.4,15.85,20.3,24.75]) {
      block(g,'steel',s*4.65,y,pitch,.7,.45,4*pitch);
      block(g,'plate',s*4.29,y,pitch,.11,.62,4*pitch);
      for (const z of [0,4,8]) block(g,'oxide',s*4.23,y,z,.12,.62,.36);
      block(g,'lamp',s*4.21,y,9.9,.11,.18,1.8);
    }
    block(g,'black',s*4.25,18,6.45,.18,12.5,2.88);
    marking(g,'MCRN',1.69,s*4.13,18,6.45,-s);
    // Maintenance galleries on the two upper levels.
    for (const z of [pitch,2*pitch]) {
      block(g,'plate',s*4.53,middle,z-.13,.94,depth,.26);
      block(g,'oxide',s*4.07,middle,z,.1,depth,.1);
      for (const h of [.52,1.03]) block(g,'edge',s*4.08,middle,z+h,.06,depth,.06);
      for (let i=0;i<12;i++) {
        const y = front+.12+i*depth/12;
        block(g,'steel',s*4.08,y,z+.51,.07,.08,1.08);
        if (i%3===1) block(g,'lamp',s*4.05,y,z-.21,.12,.89,.06);
      }
    }
  }

  // Overhead travelling hoist for removing the pod from its saddles.
  for (const s of sides) {
    block(g,'steel',s*2.8,middle,11.62,.34,depth,.76);
    block(g,'oxide',s*2.8,middle,11.24,.61,depth,.15);
    block(g,'edge',s*2.8,12.25,11.07,.95,1.87,.24);
  }
  block(g,'oxide',0,12.25,10.67,6.6,.84,.62);
  block(g,'plate',-1.34,12.25,10.05,1.24,.98,.66);
  for (const s of sides) block(g,'edge',-1.34+s*.22,12.25,8.56,.06,.06,2.36);
  block(g,'oxide',-1.34,12.25,7.41,.67,.42,.42);
}

function gangway(g) {
  const start = 14, run = maxY-start, center = (start+maxY)/2;
  // The grating, sills and passenger floor all meet at z = 0.
  block(g,'plate',0,center,-.035,.738,run,.07);
  for (let i=0;i<72;i++) block(g,'edge',0,start+run*(i+.5)/72,-.04,2.4,.101,.07);
  for (const s of sides) {
    const x = s*1.26;
    block(g,'plate',s*.48,center,-.14,.095,run,.16);
    block(g,'steel',x,center,-.22,.21,run,.44);
    block(g,'oxide',x,center,.069,.094,run,.138);
    block(g,'edge',x,center,.56,.05,run,.05);
    block(g,'oxide',x,center,1.14,.077,run,.077);
    for (let i=0;i<=6;i++) {
      const y = start+.11+i*(run-.22)/6;
      block(g,'edge',x,y,.57,.081,.081,1.14);
      block(g,'lamp',x,y,.99,.085,.088,.08);
      if (i%2) {
        block(g,'plate',x,y,-2.17,.21,.28,3.66);
        block(g,'steel',x,y,-3.88,.46,.63,.24);
        for (const d of sides) block(g,'steel',x,y+d*.69,-.98,.16,1.97,.14).rotation.x=d*.72;
      }
    }
  }
}

// The flight barrels are tapered octagons. Use the same flats and bevels
// but leave the retired barrel hollow, with two real apertures for suits.
function mosquito(g) {
  const barrel = new Group();
  const axis = 1.375, saddles = [8.27,11.98];
  barrel.position.set(0,14,axis);
  barrel.rotation.x = Math.PI/2;
  g.add(barrel);
  function octagon(z,r) {
    const a = (Math.SQRT2-1)*r;
    return [[-a,-r],[a,-r],[r,-a],[r,a],[a,r],[-a,r],[-r,a],[-r,-a]].map(([x,y])=>[x,y,z]);
  }
  function band(finish, aft, fore, r, end = r) {
    shell(barrel,[octagon(aft,r),octagon(fore,end)],Array(8).fill(finish),.105);
  }
  band('steel',0,.54,3.04,3.19);
  band('slate',.54,6.44,3.13,3.19);
  band('steel',6.44,7.2,3.19,2.96);
  for (const y of [...saddles,13.29]) {
    const z=14-y;
    band('oxide',z-.15,z+.15,3.2);
    band('edge',z-.063,z+.063,3.26);
  }
  band('black',.08,.36,3.19);
  band('edge',.04,.17,3.23);
  band('black',6.53,7.2,3.13);
  band('oxide',6.61,6.91,3.18);
  for (const [z,r,hx,top] of [[0,3.04,1.225,2.75],[5.8,3.17,1.6,2.5]]) {
    const seal = new Shape();
    for (const [i,[x,y]] of octagon(z,r).entries()) {
      if (!i) seal.moveTo(x,y); else seal.lineTo(x,y);
    }
    seal.closePath();
    const throat = new Path();
    throat.moveTo(-hx,-axis).lineTo(-hx,top-axis).lineTo(hx,top-axis).lineTo(hx,-axis).closePath();
    seal.holes.push(throat);
    const ring = new Mesh(new ExtrudeGeometry(seal,{depth:.18,bevelEnabled:false}),material('steel'));
    ring.position.z = z;
    barrel.add(ring);
  }
  block(g,'plate',0,10.4,-.09,4.65,7.2,.18);
  block(g,'slate',0,10.99,2.84,4.66,5.62,.16);
  block(g,'black',0,7.42,2.63,3.34,1.24,.26);
  for (const s of sides) {
    // Locking dogs, sidewall drives and the pair of fixed saddles.
    for (let i=0;i<6;i++) block(g,'oxide',s*1.81,8.32,.22+i*.43,.36,.31,.18);
    for (const dz of [-.855,.855]) {
      drum(barrel,'black',s*2.058,dz,-.1,.38,.22,8,.52);
      drum(barrel,'plate',s*2.058,dz,-.225,.29,.035,8);
      block(barrel,'oxide',s*2.058,dz,-.251,.45,.09,.031);
    }
    for (const y of saddles) {
      block(g,'steel',s*2.95,y,-1.42,.59,.46,3.1);
      block(g,'oxide',s*2.95,y,-2.69,1.14,.89,.57);
      drum(g,'edge',s*2.95,y,-3.42,.28,1.16,8);
      block(g,'oxide',s*2.28,y,-.92,.55,.61,2.34).rotation.y=s*Math.PI/4;
    }
    // Four fold-down jump seats on each side. Keep the aisle and
    // headroom the same as the playable pod, even at the boot rests.
    block(g,'plate',s*2.44,11,1.35,.17,5.48,2.7);
    block(g,'lamp',s*1.31,11,2.71,.12,5.1,.1);
    for (let i=0;i<4;i++) {
      const y=9.14+i*1.2;
      block(g,'black',s*2.24,y,1.23,.26,.92,1.53);
      block(g,'steel',s*2.04,y,.54,.81,.9,.12);
      block(g,'black',s*2,y,.65,.73,.84,.1);
      block(g,'plate',s*1.54,y,.065,.64,.9,.13);
      block(g,'edge',s*2.13,y,1.9,.31,.5,.36);
      for (const d of sides) block(g,'oxide',s*2.09,y+d*.21,1.25,.055,.11,1.11).rotation.x=d*.18;
      block(g,'lamp',s*2.11,y,2.23,.12,.39,.052);
    }
  }
  for (const y of saddles) block(g,'steel',0,y,-2.17,6.52,.51,.62);
}

function deckFitting(g,z,{kind,x,y,hx,hy,height},accent) {
  const w = 2*hx, d = 2*hy;
  if (kind === 'wall') {
    block(g,'plate',x,y,z+height/2,w,d,height);
    block(g,'slate',x,y,z+.37,w+.025,d+.025,.46);
    block(g,accent,x,y,z+1.56,w+.035,d+.035,.1);
    block(g,'edge',x,y,z+height-.41,w+.045,d+.045,.09);
    if (d>3 && w>.22) for (const s of sides) {
      block(g,'slate',x+s*(hx+.02),y,z+2.35,.065,d-.31,.99);
      for (let i=0;i<4;i++) block(g,'edge',x+s*(hx+.06),y,z+2.13+i*.145,.023,d-.54,.045);
    }
  } else if (kind === 'barrier') {
    block(g,'black',x,y,z+height/2,w,d,height);
    block(g,'steel',x,y,z+height*.54,w+.025,d+.025,height*.63);
    block(g,accent,x,y,z+height-.09,w+.045,d+.045,.11);
  } else if (kind === 'console') {
    block(g,'slate',x,y,z+height/2,w-.21,d-.21,height);
    block(g,'edge',x,y,z+height-.1,w,d,.2);
    block(g,'black',x,y,z+height,w-.16,d-.16,.02);
    block(g,'ion',x,y,z+height+.015,Math.min(w-.3,1.45),Math.min(d-.3,.55),.013);
    block(g,'plate',x,y,z+height*.45,w-.18,d-.18,.57);
    block(g,accent,x,y,z+.73,w-.17,d-.17,.064);
  }
}

function targetHull(g) {
  const first = trainerPlan(1), {y:lift} = first.exit;
  const lip = 2*lift-minY, shaft = lip-minY;
  const span = front-lip, center = (front+lip)/2;
  const slab = pitch-first.bounds.ceiling, breach = first.gate.hx;
  for (let deck=1;deck<=3;deck++) {
    const plan = deck===1 ? first : trainerPlan(deck);
    const z = (deck-1)*pitch;
    const accent = ['oxide','cream','ion'][deck-1];
    // Continuous cut-out at every landing. Only the car at deck one
    // fills this hole, so one can look up all three stops from the cabin.
    block(g,'steel',0,center,z-slab/2,width,span,slab);
    for (const s of sides) {
      block(g,'steel',s*3.75,lift,z-slab/2,2.5,shaft,slab);
      block(g,accent,s*1.54,center,z+.006,.085,span,.012);
      block(g,'edge',s*2.27,lift,z+1.15,.09,shaft-.17,.08);
      block(g,'black',s*2.29,lift,z+2.08,.1,2.25,1.73);
      marking(g,String(deck),1.26,s*2.21,lift,z+2.08,-s);
      for (const y of [lift-1.68,lift+1.68]) block(g,'ion',s*2.29,y,z+1.81,.08,.053,3.41);
      for (let i=0;i<6;i++) {
        const y = lip+span*(i+.5)/6;
        block(g,'plate',s*4.94,y,z+1.76,.12,span/6-.082,3.52);
        block(g,'slate',s*4.86,y,z+.49,.055,span/6-.17,.56);
        block(g,'slate',s*4.84,y,z+2.51,.08,span/6-.085,.24);
        block(g,'lamp',s*4.79,y,z+2.51,.044,2.22,.066);
        block(g,accent,s*4.86,y,z+1.56,.08,span/6-.17,.1);
        if (deck===2 && i%2===1) {
          block(g,'cream',s*4.81,y,z+1.78,.05,1.02,1.02);
          block(g,'oxide',s*4.77,y,z+1.78,.05,.71,.24);
          block(g,'oxide',s*4.76,y,z+1.78,.04,.24,.71);
        }
      }
    }
    for (const p of plan.panels) deckFitting(g,z,p,accent);
    // Armored end bulkhead with a bolted, replaceable plate below.
    if (deck===1) {
      block(g,'oxide',0,front-.15,1.68,2*breach,.3,3.36);
      for (const s of sides) {
        block(g,'steel',s*(halfWidth+breach)/2,front-.2,1.68,halfWidth-breach,.4,3.36);
        for (let i=0;i<6;i++) block(g,'edge',s*(breach-.12),front+.025,.31+i*.55,.15,.13,.16);
      }
    } else {
      block(g,'steel',0,front-.2,z+1.68,width,.4,3.36);
      block(g,'oxide',0,front+.03,z+1.61,width,.08,.28);
    }
    block(g,'slate',0,front-.19,z+3.505,width,.48,.29);
    block(g,'edge',0,front+.05,z+3.72,width,.17,.14);
  }
  block(g,'steel',0,(front+minY)/2,3*pitch-slab/2,width,front-minY,slab);
  block(g,'plate',0,lift,-.18,4.62,shaft-.08,.36);
  for (const s of sides) {
    block(g,'edge',s*1.41,minY+.19,5.83,.21,.26,11.66);
    block(g,'oxide',s*1.41,minY+.31,1.59,.35,.13,3.17);
    block(g,'hot',s*1.56,lip,.017,.14,.29,.034);
  }
}

export function boardingTrainer(g) {
  g.rotation.z = -Math.PI/2;
  g.position.set(-mid,bay.offsetY,bay.station+pitch);
  compartment(g);
  targetHull(g);
  mosquito(g);
  gangway(g);
}

import { block, drum, loft } from '../battlecruiser-precursor/forms.mjs';

const sides = [-1,1];

// Four tiers of strapped cases leave a picking aisle between the rows.
// The nearest case on each rail presents its latch to the transfer trunk.
function supplies(g, side, floor) {
  for (const row of sides) {
    const y = -15 + row*2.3;
    block(g,'black',10.45*side,y,floor+.08,12.3,2.47,.16);
    for (const col of [6.3,10.45,14.6]) {
      const x = col*side, lid = floor+2.39;
      loft(g,row > 0 ? 'plate' : 'cream',[
        [floor+.16,x,y,1.8,1.07,.19],[lid,x,y,1.8,1.07,.19],
      ]);
      block(g,'slate',x,y,lid+.07,3.28,1.91,.14);
      for (const end of sides) {
        block(g,'oxide',x+end*1.13,y,floor+1.37,.18,2.21,2.42);
      }
      block(g,'edge',x,y,lid+.16,1.15,.44,.04);
    }
    block(g,'black',4.46*side,y,floor+1.36,.08,1.49,.98);
    block(g,'edge',4.38*side,y,floor+1.36,.08,1.06,.19);
  }
}

function workshop(g, side) {
  // A diagnostic station at the near end overlooks the rotary fixtures.
  block(g,'slate',side*4.99,-12.7,168.46,.24,1.17,1.2);
  block(g,'black',side*4.85,-12.7,168.62,.1,1.78,1.19);
  for (const end of sides) {
    block(g,'ion',side*4.77,-12.7+end*.39,168.62,.06,.66,.83);
  }
  block(g,'steel',side*10.4,-12.7,167.25,11,2,.9);
  block(g,'edge',side*10.4,-12.7,167.78,11.44,2.39,.16);
  for (const col of [6,10.4,14.8]) {
    const x = side*col;
    drum(g,'black',x,-12.7,168.03,.87,.34,12);
    drum(g,'oxide',x,-12.7,168.41,.59,.42,12,.76);
    for (const jaw of sides) block(g,'edge',x+jaw*.68,-12.7,168.72,.22,.62,.52);
    block(g,'slate',x,-17.65,168.42,3.66,1.83,3.24);
    for (let i=0;i<4;i++) {
      block(g,'plate',x,-16.68,167.22+i*.76,3.39,.11,.65);
      block(g,'edge',x,-16.57,167.31+i*.76,1.22,.11,.09);
    }
    block(g,'lamp',x,-17.65,170.08,2.75,.21,.08);
  }
  for (const z of [167.2,167.71,168.22,168.73,169.24,169.75]) {
    block(g,'edge',4.13*side,-17.65,z,.08,1.15,.12);
  }
}

// Each inspection drone sits on a quick-release cradle inside the span
// of the shutter. Twin thruster pods flank the forward camera and lamp.
function cradle(g, side) {
  const x = 6*side, y = -15.5;
  block(g,'black',x,y,171.98,3.82,4.64,.36);
  drum(g,'steel',x,y,172.47,1.48,.62,8,1.23);
  loft(g,'cream',[
    [172.78,x,y,1.08,1.22,.32],[174.78,x,y,1.08,1.22,.32],
    [175.46,x,y,.79,.87,.27],
  ]);
  drum(g,'black',x,y,175.63,.68,.34,10);
  drum(g,'edge',x,y,175.88,.54,.16,10,.46);
  drum(g,'ion',x,y,176.02,.31,.12,10);
  for (const end of sides) {
    const u = x+end*1.42, v = y+end*1.68;
    block(g,'steel',x,v,173.01,1.37,.4,1.7);
    block(g,'oxide',x,y+end*1.55,173.98,1.36,.66,.24);
    block(g,'lamp',x,v,174.14,.77,.17,.08);
    drum(g,'black',u,y,173.24,.54,.92,8,.35);
    drum(g,'plate',u,y,174.51,.51,1.62,8);
    drum(g,'oxide',u,y,175.43,.51,.22,8);
    drum(g,'black',u,y,175.78,.28,.48,8,.43,true);
    drum(g,'edge',u,y,174.42,.54,.22,8,.54,true);
  }

  // The outboard cabinets feed the two contact shoes on the stand.
  for (const v of [-17.18,-13.82]) {
    block(g,'oxide',side*8.95,v,171.98,2.08,.2,.35);
    block(g,'steel',side*13,v,172,6.02,2.27,.4);
    for (const col of [11,13,15]) {
      const u = side*col;
      loft(g,'slate',[[172.2,u,v,.86,1,.2],[175.94,u,v,.86,1,.2]]);
      block(g,'plate',u,v,176.03,1.36,1.6,.18);
      for (const end of sides) block(g,'edge',u,v+end*.51,176.21,.93,.23,.18);
      block(g,'ion',u,v,176.16,.52,.12,.08);
    }
  }
}

// A travelling hoist rides on both ventral runners. Its retracted forks
// leave the centre of the trunk clear all the way to the shutter.
function hoist(g) {
  block(g,'slate',0,-18.52,160.65,7,.68,1.92);
  block(g,'oxide',0,-18.09,160.65,6.3,.18,1.41);
  block(g,'black',0,-17.93,160.65,5.96,.14,.64);
  for (const side of sides) {
    block(g,'steel',1.13*side,-17.72,160.65,.74,.28,1.19);
    block(g,'edge',1.13*side,-17.4,160.65,.42,.36,.71);
    block(g,'lamp',2.45*side,-17.82,160.65,.59,.08,.17);
  }
}

// The patch skids sit aft of two keel frames, away from the magazines.
// Telescoping shores clip into the opposite row, across a picking aisle.
function damageControl(g, side) {
  for (const z of [143,146]) {
    block(g,'slate',side*8.8,-15.2,z+.13,14,6.6,.26);
    block(g,'lamp',side*1.75,-15.2,z+.13,.1,1.65,.09);
    for (const col of [4.3,8.8,13.3]) {
      const x = side*col;
      block(g,'steel',x,-13.3,z+.42,4.17,2.56,.32);
      for (let i=0;i<4;i++) {
        block(g,i%2 ? 'edge' : 'plate',x,-13.3,z+.84+i*.52,3.94,2.25,.52);
      }
      block(g,'black',x,-17,z+.42,4.17,1.97,.32);
      block(g,'steel',x,-13.3,z+2.69,1.39,.49,.06);
      for (const end of sides) {
        const u = x+end*1.1;
        block(g,'oxide',u,-13.3,z+1.65,.19,2.35,2.14);
        drum(g,'steel',u,-17,z+1.22,.58,1.28,8);
        drum(g,'oxide',u,-17,z+1.96,.64,.2,8);
        drum(g,'edge',u,-17,z+2.35,.38,.58,8);
        block(g,'plate',u,-17,z+2.74,1.26,1.42,.2);
        block(g,'edge',u,-17,z+2.87,.83,.36,.06);
      }
    }
    for (const x of [1.98,15.62]) for (const y of [-18.28,-12.12]) {
      const length = z === 146 ? 2.84 : 2.74;
      block(g,'steel',side*x,y,z+.26+length/2,.36,.41,length);
    }
  }
  block(g,'slate',side*8.8,-15.2,149.19,14,6.6,.18);
}

export function forwardStores(g) {
  hoist(g);
  for (const side of sides) {
    damageControl(g,side);
    // Only the longitudinal runners continue through the openings
    // in the heavy keel frames at stations 166 and 171.
    for (const y of [-18.55,-11.45]) {
      block(g,'steel',3.85*side,y,164.6,.46,.54,24.1);
      block(g,'edge',3.56*side,y,164.6,.12,.21,24.1);
      for (const z of [154,158,168,174]) {
        block(g,'lamp',3.47*side,y,z,.06,.16,1.62);
      }
    }
    for (const [aft,fore] of [[152.56,165.45],[166.56,170.45],[171.56,176.65]]) {
      block(g,'slate',16.845*side,-15,(aft+fore)/2,.29,7.8,fore-aft);
    }
    for (const floor of [152.8,156.15,159.5,162.85,166.8,171.8]) {
      block(g,'steel',10.39*side,-15,floor-.12,12.62,7.8,.24);
      block(g,'oxide',4*side,-15,floor-.12,.16,6.49,.24);
      // Lit outboard service hatches line up with the picking aisles.
      block(g,'black',16.64*side,-15,floor+1.2,.12,2.04,2.4);
      for (const leaf of sides) {
        block(g,'plate',16.5*side,-15+leaf*.46,floor+1.14,.16,.84,2.07);
      }
      block(g,'lamp',16.54*side,-15,floor+2.28,.08,1.21,.07);
      if (floor < 166) supplies(g,side,floor);
    }
    workshop(g,side);
    cradle(g,side);
  }
}

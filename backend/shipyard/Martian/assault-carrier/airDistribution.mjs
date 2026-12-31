import { block, drum, loft } from '../battlecruiser-precursor/forms.mjs';

// Motor, damper vanes and a retaining hoop are visible through the
// transverse inspection cut. Leave the sleeve and hoop open at both ends.
function damper(g,x,z) {
  drum(g,'steel',x,18.35,z,1.26,.24,16);
  drum(g,'edge',x,18.35,z+.16,1.28,.22,16,1.28,true);
  for (let j=0; j<10; j++) {
    const a = Math.PI*j/5;
    block(g,'plate',x+.77*Math.cos(a),18.35+.77*Math.sin(a),z+.18,.91,.19,.11,a+.18);
  }
  drum(g,'black',x,18.35,z+.23,.44,.22,12);
  drum(g,'edge',x,18.35,z+.33,.32,.14,12);
}

// Deck coordinates in metres. Two isolated air paths on each side of
// the pressure hull. The outer tiles float above the inner splinter deck.
export function airDistribution(g) {
  const aft = 86.2, pitch = 10.68, bays = 8;
  for (let i = 0; i <= bays; i++) {
    const bulkhead = aft + i * pitch;
    block(g,'steel',0,18.37,bulkhead,29.6,3.88,.14);
    if (i === bays) break;
    const z = bulkhead + pitch / 2;
    block(g,'slate',0,20.41,z,29.6,.2,pitch);
    for (const side of [-1,1]) {
      for (const row of [0,1]) {
        const x = side*(3.7+row*7.4);
        block(g,'plate',x,20.91,z,7.34,.24,pitch-.08);
        for (const end of [-1,1]) block(g,'black',x,20.65,z+end*4.72,6.4,.28,.15);
      }
      // Inboard supply and outboard return. Show a damper and separate
      // heat exchanger per branch, with space for pulling the cassettes.
      for (const [x,finish] of [[4.6,'ion'],[10.8,'hot']]) {
        const u = side*x;
        drum(g,'black',u,18.35,z,1.35,pitch-.14,16,1.35,true);
        damper(g,u,z+1.58);
        for (const d of [-4.2,-1.4,1.4,4.2]) {
          drum(g,'edge',u,18.35,z+d,1.45,.18,16,1.45,true);
        }
        loft(g,'steel',[-1.34,-1,1,1.34].map(d => {
          const r = Math.abs(d)>1 ? 1.43 : 1.72;
          return [z+d,u,18.35,r,r,.51];
        }));
        for (let j=-3; j<=3; j++) block(g,'plate',u,18.35,z+.28*j,3.56,2.36,.14);
        block(g,finish,u-side*1.8,18.35,z,.05,.13,1.74);
        drum(g,'oxide',u-side*2.05,19.6,z,.13,pitch-.14,8);
      }
      for (const [x,finish] of [[4.6,'edge'],[6.2,'slate']]) {
        block(g,finish,side*x,16.64,z,1.24,1,1.37);
      }
      block(g,'slate',side*8.8,17.06,z,4.1,.76,1.37);
    }
  }
}

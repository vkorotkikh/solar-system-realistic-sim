import { Mesh, RingGeometry } from 'three';
import { block, drum, material } from '../battlecruiser-precursor/forms.mjs';
import layout from './layout.json' with { type: 'json' };

export const banks = [
  { side:-1, stationM:120 },
  { side:1, stationM:135 },
  { side:-1, stationM:151 },
  { side:1, stationM:167 },
];

// Nominal capacity of the straight bores, excluding the dished ends.
const bore = 1.08, length = 9, radius = 1.14;
export const bankLitres = Math.round(4*Math.PI*bore**2*length*1000);

function finish(name,hex) {
  const paint = material('plate').clone();
  paint.name = 'Freshwater '+name;
  paint.color.setHex(hex);
  paint.roughness = .38;
  return paint;
}
const jacket = finish('jacket',0x35d7d4);
const liner = finish('liner',0x087884);
const rim = new RingGeometry(bore,1.22,24);
const baffle = new RingGeometry(.81,bore,24);
const boss = new RingGeometry(.155,.223,16);

function vessel(g,x,y,z) {
  function ring(geometry,paint,offset) {
    const part = new Mesh(geometry,paint);
    part.position.set(x,y,z+offset);
    g.add(part);
  }
  // Double wall and an annular anti-slosh baffle behind the inspection cut.
  drum(g,'steel',x,y,z,radius,length,24,radius,true).material = jacket;
  drum(g,'steel',x,y,z,bore,length,24,bore,true).material = liner;
  ring(baffle,jacket,-.75);
  drum(g,'steel',x,y,z-.84,.81,.18,24,.81,true);
  // Four radial webs brace the center boss against the baffle.
  // Leave the channels between the webs open to the rest of the tank.
  ring(boss,material('edge'),-.789);
  drum(g,'steel',x,y,z-.895,.223,.212,16,.223,true);
  for (let i=0;i<4;i++) {
    const a=(i+.5)*Math.PI/2;
    block(g,'plate',x+.516*Math.cos(a),y+.516*Math.sin(a),z-.86,.61,.061,.158,a);
    block(g,'edge',x+.516*Math.cos(a),y+.516*Math.sin(a),z-.777,.61,.029,.018,a);
  }
  drum(g,'plate',x,y,z-1.04,.205,.09,16).material = liner;

  // Three load bands seat in the transverse frames. The middle band ends
  // just aft of the cut so its flange and individual fasteners stay visible.
  for (const d of [-3.68,-.23,3.68]) {
    drum(g,'steel',x,y,z+d,1.22,.34,24,1.22,true);
    ring(rim,material('edge'),d+.17);
    ring(rim,material('plate'),d-.17);
  }
  for (let i=0;i<12;i++) {
    const a=i*Math.PI/6;
    block(g,'slate',x+1.153*Math.cos(a),y+1.153*Math.sin(a),z-.043,.073,.092,.04,a);
  }
  for (const sign of [-1,1]) {
    // Shoulder and short axial service plug beyond the cylindrical bore.
    const body = drum(g,'edge',x,y,z+sign*4.707,radius,.414,24,.722,true);
    if (sign<0) body.rotation.x=Math.PI;
    drum(g,'steel',x,y,z+sign*4.966,.722,.104,24).material = liner;
    drum(g,'plate',x,y,z+sign*5.095,.296,.17,12);
    drum(g,'edge',x,y,z+sign*5.201,.177,.057,12);
  }
}

function cradle(g,s,z) {
  for (const x of [6.23,12.17]) {
    for (const y of [26.09,32.78]) {
      block(g,'steel',s*x,y,z,.24,.24,10.37);
      for (const d of [-3.68,3.68]) block(g,'plate',s*x,y,z+d,.389,.47,.49);
    }
  }
  for (const d of [-3.68,-.23,3.68]) {
    for (const x of [6.23,12.17]) {
      block(g,'plate',s*x,29.43,z+d,.198,6.59,.314);
      const u = x<9 ? 6.36 : 12.04;
      for (const y of [27.94,31.12]) block(g,'steel',s*u,y,z+d,.252,.876,.257);
    }
    for (const y of [26.09,32.78]) {
      block(g,'edge',s*9.2,y,z+d,5.93,.169,.16);
      for (const sign of [-1,1]) {
        const face = y>29 ? 1 : -1;
        block(g,'plate',s*(9.2+sign*2.64),y-face*.336,z+d,.973,.132,.118,s*sign*face*Math.PI/4);
      }
    }
    if (d!==-.23) {
      block(g,'slate',s*9.2,29.53,z+d,.22,6.66,.302);
      block(g,'slate',s*9.2,29.53,z+d,5.92,.215,.302);
      for (const y of [27.94,31.12]) block(g,'steel',s*9.2,y,z+d,.87,.79,.293);
    }
  }
}

function manifold(g,s,z) {
  const header = z-.415;
  function pipe(x,y,r,h,axis,paint=liner,at=header) {
    const tube = drum(g,'steel',s*x,y,at,r,h,12);
    tube.material = paint;
    if (axis==='x') tube.rotation.y=Math.PI/2;
    if (axis==='y') tube.rotation.x=-Math.PI/2;
  }
  const steel=material('steel'), edge=material('edge');
  // Paired service valves intercept the individual vessel taps.
  pipe(9.2,29.53,.122,3.14,'x');
  for (const x of [7.63,10.77]) {
    pipe(x,29.53,.088,1.1,'y');
    for (const sign of [-1,1]) {
      pipe(x,29.53+sign*.387,.148,.116,'y',edge);
      pipe(x,29.53+sign*.273,.112,.093,'y',steel);
    }
    drum(g,'steel',s*x,29.53,z-.313,.248,.321,16);
    drum(g,'oxide',s*x,29.53,z-.151,.202,.087,16);
    block(g,'cream',s*x,29.53,z-.085,.307,.052,.048,Math.PI/4);
    drum(g,'slate',s*x,29.53,z-.068,.061,.065,8);
  }

  // Mechanical pressure dial, with the stem on the bank side of the union.
  drum(g,'slate',s*9.2,29.53,z-.332,.478,.46,24);
  drum(g,'edge',s*9.2,29.53,z-.147,.441,.111,24);
  drum(g,'cream',s*9.2,29.53,z-.103,.378,.056,24);
  for (let i=-6;i<=6;i++) {
    const a=i*.349;
    block(g,i>=5?'oxide':'black',s*9.2+.32*Math.sin(a),29.53+.32*Math.cos(a),
      z-.064,.023,i%2?.052:.09,.027,-a);
  }
  block(g,'black',s*9.2+.061,29.621,z-.047,.034,.286,.033,-.596);
  drum(g,'oxide',s*9.2,29.53,z-.038,.066,.058,12);

  // Bring the transfer line forward through the bottom rail to the
  // transverse branch. The mating cuff in airDistribution ends at y=25.75.
  pipe(9.2,27.955,.115,3.15,'y',jacket);
  for (const y of [26.82,28.69]) pipe(9.2,y,.161,.135,'y',edge);
  pipe(8.23,26.38,.101,1.94,'x',jacket);
  block(g,'steel',s*9.2,26.38,header,.292,.304,.292);
  pipe(7.26,26.38,.115,.522,'z',steel,z-.207);
  pipe(7.26,26.065,.079,.63,'y',jacket,z);
  pipe(7.26,25.91,.14,.183,'y',edge,z);
}

export function freshwater(g) {
  for (const {side,stationM} of banks) {
    const z = stationM-layout.deckOffsetM;
    for (const x of [7.63,10.77]) for (const y of [27.94,31.12]) vessel(g,side*x,y,z);
    cradle(g,side,z);
    manifold(g,side,z);
  }
}

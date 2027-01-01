import { Mesh, RingGeometry } from 'three';
import { block, drum, material } from '../battlecruiser-precursor/forms.mjs';
import layout from './layout.json' with { type: 'json' };
import { hullScale } from './scale.mjs';
import { shoulder } from './section.mjs';
import { banks, bore, length, potable, radius, tankOffsetX, tankOffsetY } from './freshwaterLayout.mjs';

export { banks, bankLitres } from './freshwaterLayout.mjs';
const sides = [-1,1];
const centerBand = -.23;
const bands = [-3.68,centerBand,3.68];
const roof = (shoulder.y-.9)*hullScale;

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
  for (const d of bands) {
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

// Each band bears on a transverse frame suspended from the inner face
// of the shoulder plate. Leave the central frame open for the valves.
function cradle(g,x,y,z) {
  // Lift the lower rail clear of the branch running under the cradle.
  const bottom = y-2.7, top = y+2.8, span = top-bottom, half = 2.88;
  const rise = roof-top;
  for (const side of sides) {
    for (const rail of [bottom,top]) block(g,'steel',x+side*half,rail,z,.2,.2,10.37);
  }
  for (const d of bands) {
    const at = z+d;
    for (const rail of [bottom,top]) block(g,'edge',x,rail,at,2*half,.17,.16);
    for (const side of sides) {
      const u = x+side*half;
      block(g,'plate',u,bottom+span/2,at,.2,span,.314);
      for (const rail of [bottom,top]) block(g,'plate',u,rail,at,.32,.32,.36);
      for (const row of sides) {
        block(g,'steel',x+side*2.73,y+row*tankOffsetY,at,.18,.72,.257);
        block(g,'steel',x+side*tankOffsetX,y+row*2.64,at,.61,.2,.26);
      }
      block(g,'plate',x+side*2.58,top+rise/2,at,.3,rise,.28);
      block(g,'steel',x+side*2.58,roof-.052,at,.72,.104,.61);
    }
    if (d!==centerBand) {
      block(g,'slate',x,bottom+span/2,at,.22,span,.302);
      block(g,'slate',x,y,at,2*half,.22,.302);
      for (const sign of sides) {
        block(g,'steel',x,y+sign*tankOffsetY,at,.65,.63,.293);
        block(g,'steel',x+sign*tankOffsetX,y,at,.63,.31,.293);
      }
    }
  }
}

function manifold(g,x,y,z) {
  const header = z-.415;
  function pipe(u,v,r,h,axis,paint=liner,level=header) {
    const tube = drum(g,'steel',u,v,level,r,h,12);
    tube.material = paint;
    if (axis==='x') tube.rotation.y=Math.PI/2;
    if (axis==='y') tube.rotation.x=-Math.PI/2;
  }
  const edge=material('edge');
  // Each valve isolates a pair of tanks. Offset the handles inboard
  // to leave both rows of barrel flanges clear.
  pipe(x,y,.099,2*tankOffsetX,'x');
  for (const side of sides) {
    // Set the taps aft of the central band so they enter the jackets
    // without piercing the load-bearing flanges.
    const tap = x+side*tankOffsetX, u = x+side*.98;
    pipe(tap,y,.088,.68,'y',liner,header-.16);
    pipe(tap,y,.088,.16,'z',liner,header-.08);
    pipe(x+side*1.23,y,.127,.111,'x',edge);
    drum(g,'steel',u,y,z-.313,.188,.321,16);
    drum(g,'oxide',u,y,z-.151,.156,.087,16);
    block(g,'cream',u,y,z-.085,.256,.047,.048,Math.PI/4);
    drum(g,'slate',u,y,z-.068,.057,.065,8);
  }

  // Mechanical pressure dial, with the stem on the bank side of the union.
  drum(g,'slate',x,y,z-.332,.478,.46,24);
  drum(g,'edge',x,y,z-.147,.441,.111,24);
  drum(g,'cream',x,y,z-.103,.378,.056,24);
  for (let i=-6;i<=6;i++) {
    const a=i*.349;
    block(g,i>=5?'oxide':'black',x+.32*Math.sin(a),y+.32*Math.cos(a),
      z-.064,.023,i%2?.052:.09,.027,-a);
  }
  block(g,'black',x+.061,y+.091,z-.047,.034,.286,.033,-.596);
  drum(g,'oxide',x,y,z-.044,.066,.07,12);

  // Turn forward between the lower barrels to clear the bottom rail.
  // The branch in airDistribution lands on the same transverse plane.
  const turn = y-2.24;
  pipe(x,(y+turn)/2,.115,y-turn,'y',jacket);
  for (const v of [y-.73,y-1.93]) pipe(x,v,.161,.135,'y',edge);
  pipe(x,turn,.113,z-header,'z',jacket,(z+header)/2);
  pipe(x,(turn+potable.y)/2,potable.radius,turn-potable.y,'y',jacket,z);
  pipe(x,turn-.16,.117,.096,'y',edge,z);
}

export function freshwater(g) {
  for (const {x,y,stationM} of banks) {
    const z = stationM-layout.deckOffsetM;
    for (const col of sides) for (const row of sides) {
      vessel(g,x+col*tankOffsetX,y+row*tankOffsetY,z);
    }
    cradle(g,x,y,z);
    manifold(g,x,y,z);
  }
}

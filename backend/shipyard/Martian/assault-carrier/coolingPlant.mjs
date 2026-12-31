import { block, drum, material } from '../battlecruiser-precursor/forms.mjs';
import { hullScale } from './scale.mjs';
import layout from './layout.json' with { type: 'json' };

const coolant = material('plate').clone();
coolant.name = 'Coolant return';
coolant.color.setHex(0x3978ae);

// Deck metres. The banks split across a clear central service aisle. The
// two outboard collectors align with the keel lines beyond the D20 frame.
export function coolingPlant(g) {
  const pitch = layout.tankLengthM*hullScale/4;
  const mid = (layout.tankAftM+layout.tankLengthM/2)*hullScale-layout.deckOffsetM;
  for (const s of [-1,1]) {
    const slab = (paint,x,y,z,w,h,d) => block(g,paint,s*x,y,z,w,h,d);
    function across(paint,x,y,z,r,length) {
      const pipe = drum(g,paint,s*x,y,z,r,length,12);
      pipe.rotation.y = Math.PI/2;
      return pipe;
    }
    for (const [u,paint] of [[18,'oxide'],[20,'edge']]) {
      const x = s*u*hullScale, y = -16.8*hullScale;
      drum(g,paint,x,y,68.6,.39,32.4,12);
      for (const z of [52.68,84.55]) drum(g,'steel',x,y,z,.49,.42,12);
    }
    for (let i=0; i<4; i++) {
      const z = mid + (i-1.5)*pitch + .85;
      slab('slate',12.2,-22.49,z-pitch/2,21.6,4.28,.19);
      if (i===3) slab('slate',12.2,-22.49,z+pitch/2,21.6,4.28,.19);
      // Three replaceable plate stacks over a segmented keel spreader.
      for (const x of [5.1,12.2,19.3]) {
        slab('plate',x,-24.49,z,7,.28,pitch-.19);
        slab('black',x,-24.17,z,6.71,.36,6.3);
        slab('plate',x,-23.45,z-2,1.24,1.2,1.05);
        slab('steel',x,-22.62,z+.98,6.65,2.74,3.52);
        for (let j=-6; j<=6; j++) slab('edge',x,-22.62,z+.98+j*.26,6.96,2.97,.09);
        for (const y of [-21.48,-23.76]) slab('slate',x,y,z+.98,7.04,.18,3.79);
      }
      // An inboard circulation pump and two headers serve just this bay.
      const p = z-2;
      across('steel',12.2,-22.26,p,.71,21.2);
      across('plate',2.14,-22.26,p,1.05,1.55);
      across('black',1.32,-22.26,p,.84,.13);
      across('edge',1.22,-22.26,p,.62,.11);
      across('oxide',1.13,-22.26,p,.26,.12);
      for (let j=0; j<6; j++) {
        const a = j*Math.PI/3;
        slab('steel',1.14,-22.26+.47*Math.cos(a),p+.47*Math.sin(a),.09,.1,.1);
      }
      slab('plate',1.81,-22.26,z+1.91,.69,.85,.85);
      slab('black',1.42,-22.26,z+1.91,.1,.66,.68);
      for (let j=0; j<3; j++) slab(j===2?'oxide':'edge',1.34,-22.08-j*.18,z+1.91,.09,.08,.48);
      for (const [u,d] of [[18,1],[20,-1]]) {
        const end = u*hullScale, y = -22.26+d*1.17;
        const pipe = across('oxide',(end+1.5)/2,y,p,.23,end-1.5);
        if (d<0) pipe.material = coolant;
        for (const x of [4,11.1,18.2]) drum(g,'plate',s*x,y,p+.84,.19,1.68,10);
        for (const x of [2.4,8.65,15.75,end]) {
          drum(g,'plate',s*x,(y-22.26)/2,p,.22,1.17,10).rotation.x = Math.PI/2;
          across('edge',x,y,p,.32,.18);
        }
        drum(g,'steel',s*end,-22.26,p,.48,.91,12);
      }
    }
  }
}

import { ExtrudeGeometry, Mesh, Path, PlaneGeometry, Shape } from 'three';
import { block } from '../battlecruiser-precursor/forms.mjs';
import { sectorPlans } from './compartments.mjs';
import { lifeGlass as glass, supportPaint } from './lifeFinishes.mjs';
import { lifeDoors } from './seals.mjs';
import layout from './layout.json' with { type: 'json' };

const floor = layout.lifeSupportDeck, top = 3.76, head = 2.65;
const sides = [-1,1], end = 19.37;
const decal = new PlaneGeometry();

// Both cuts intercept the same five pipe runs on each side of the ship.
// Match the octagonal cross sections of the lines in train and serviceBays.
const feeds = [
  [5.39,3.21,.086], [7.26,3.16,.079], [14.42,3.21,.086],
  [14.84,3.21,.086], [16.86,3.08,.054],
];
function headers(g) {
  const plate = new Shape();
  plate.moveTo(-end,head).lineTo(end,head).lineTo(end,top).lineTo(-end,top);
  function mount(profile,depth,paint,x,z) {
    const section = new ExtrudeGeometry(profile,{depth,bevelEnabled:false});
    section.rotateX(Math.PI/2);
    for (const cut of sectorPlans.D08.cuts) {
      const part = new Mesh(section,supportPaint(paint));
      part.position.set(x,cut+depth/2,floor+z);
      g.add(part);
    }
  }
  for (const s of sides) for (const [u,z,r] of feeds) {
    const x = s*u, w = r+.054;
    const hole = new Path();
    hole.moveTo(x-w,z-w).lineTo(x+w,z-w).lineTo(x+w,z+w).lineTo(x-w,z+w);
    plate.holes.push(hole);
    const flange = new Shape(), bore = new Path();
    flange.moveTo(-w,-w).lineTo(w,-w).lineTo(w,w).lineTo(-w,w);
    // The skewed inlet to the outer water line turns its section through
    // 7.14 degrees. Allow a tenth of a millimetre of radial clearance.
    const tilt = u===14.84 ? s*.1246 : 0, radius = r+.0001;
    bore.moveTo(radius*Math.cos(tilt),radius*Math.sin(tilt));
    for (let i=1;i<8;i++) {
      const a = tilt+i*Math.PI/4;
      bore.lineTo(radius*Math.cos(a),radius*Math.sin(a));
    }
    flange.holes.push(bore);
    mount(flange,.194,'edge',x,z);
  }
  mount(plate,.12,'steel',0,0);
}

export function lifePartitions(g) {
  headers(g);
  for (const cut of sectorPlans.D08.cuts) {
    const f = Math.sign(cut), code = f>0 ? 'air' : 'water';
    const [main,inner,outer] = lifeDoors(cut).filter(door=>door.x>=0);
    for (const s of sides) {
      function panel(paint,a,b,lo,hi,depth=.12,offset=0) {
        const part = block(g,'steel',s*(a+b)/2,cut-f*offset,floor+(lo+hi)/2,b-a,depth,hi-lo);
        part.material = paint === glass ? glass : supportPaint(paint);
        if (offset>0) part.userData.walkSurface = true;
      }
      function stripe(paint,a,b,lo,hi,offset) {
        const part = new Mesh(decal,supportPaint(paint));
        part.position.set(s*(a+b)/2,cut-f*offset,floor+(lo+hi)/2);
        part.rotation.x = f*Math.PI/2;
        part.scale.set(b-a,hi-lo,1);
        part.userData.walkSurface = true;
        g.add(part);
      }
      function jamb(a,b) {
        panel('slate',a,b,0,head);
        stripe('black',a+.012,b-.012,.13,2.51,.061);
        stripe('ion',a+.025,b-.025,1.47,1.515,.062);
        for (const h of [.24,.32,2.27,2.35]) stripe('reject',a+.017,b-.017,h,h+.036,.062);
      }
      // Guard the manual isolation lever on both sides. The guards stop
      // just behind the line of the rail and clear the shutter pocket.
      function isolator(x) {
        panel('plate',x-.159,x+.159,1.309,1.895,.022,.071);
        stripe(code,x-.159,x+.159,1.826,1.895,.083);
        stripe('black',x-.134,x+.134,1.628,1.797,.083);
        stripe('ion',x-.109,x-.011,1.725,1.755,.084);
        for (const u of [-.078,0,.078]) stripe(u?'steel':'edge',x+u-.028,x+u+.028,1.66,1.696,.084);
        for (const u of [-.105,.105]) panel('edge',x+u-.014,x+u+.014,1.35,1.59,.024,.094);
        stripe('black',x-.061,x+.061,1.368,1.43,.083);
        stripe('black',x-.061,x+.061,1.506,1.57,.083);
        panel('oxide',x-.08,x+.08,1.43,1.506,.021,.0925);
      }
      function visionPane(left,right) {
        panel(glass,left,right,1.22,2.30,.026);
        // Flush louvred covers beneath the panes, with captive end catches.
        const x = (left+right)/2, w = Math.min(.758,(right-left)/2-.092);
        stripe('steel',x-w,x+w,.364,.731,.061);
        for (const h of [.438,.525,.612]) stripe('black',x-w+.138,x+w-.138,h,h+.036,.062);
        for (const u of [x-w+.067,x+w-.067]) stripe('edge',u-.021,u+.021,.468,.627,.062);
      }
      function bay(lo,hi,left,right,split) {
        const a = lo+.12, b = hi===end ? hi : hi-.12;
        jamb(lo,a);
        if (hi!==end) jamb(b,hi);
        panel('slate',a,b,0,.182,.094);
        stripe(code,a,b,.109,.151,.048);
        panel('ceramic',a,b,.182,.91);
        // The recessed channel gives clearance behind the grab rail.
        panel(code,a,b,.91,1.108,.064);
        panel('edge',a+.093,b-.093,.989,1.031,.034,.091);
        const spans = Math.ceil((b-a-.26)/2.8);
        for (let i=0;i<=spans;i++) {
          const u = a+.13+(b-a-.26)*i/spans;
          panel('steel',u-.034,u+.034,.973,1.047,.042,.053);
        }
        panel('steel',a,b,1.108,1.22);
        panel('ceramic',a,left,1.22,2.30);
        panel('ceramic',right,b,1.22,2.30);
        stripe('steel',left-.056,left,1.22,2.30,.061);
        stripe('steel',right,right+.056,1.22,2.30,.061);
        if (left-a>.8) isolator(a+.428);
        if (split) {
          visionPane(left,split-.05);
          panel('steel',split-.05,split+.05,1.22,2.30);
          visionPane(split+.05,right);
        } else visionPane(left,right);
        panel('slate',a,b,2.30,head);
        // A projecting lip shields the lamp. Leave the fascia above it
        // flush for the machine names facing the lift passage.
        panel('steel',left,right,2.344,2.374,.049,.0845);
        stripe('lamp',left+.05,right-.05,2.307,2.344,.061);
      }
      const air = f>0;
      bay(main.half,inner.x-inner.half,...(air ? [2.76,5.37] : [3.61,8.13,5.87]));
      bay(inner.x+inner.half,outer.x-outer.half,...(air ? [10.26,15.44,12.85] : [13.33,15.59]));
      bay(outer.x+outer.half,end,18.02,19.15);

      // Rebate each return around the landing posts, freight sill stripe,
      // lift header and the sloping ceiling cover, as on the medical deck.
      panel('steel',end,s<0 ? 19.545 : 19.55,s<0 ? 0 : .018,2.538);
      panel('steel',end,19.542,2.538,2.94);
      panel('steel',end,19.55,2.94,top-.28);
      panel('ceramic',end,19.40,top-.28,top);
    }
  }
}

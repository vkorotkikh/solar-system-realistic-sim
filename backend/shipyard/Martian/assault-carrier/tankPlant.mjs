import { Mesh, RingGeometry } from 'three';
import { block, drum, material } from '../battlecruiser-precursor/forms.mjs';
import { engineeringPlant } from './engineeringPlant.mjs';
import layout from './layout.json' with { type: 'json' };
import { keel, shoulder } from './section.mjs';
import { riser, riserAft, riserFore, tankLines } from './tankPlumbing.mjs';

const { tankAftM: aft, tankLengthM: length, tankRadiusM: radius } = layout;
const mid = aft + length/2, fore = aft + length;
const baffles = [mid-length/4,mid,mid+length/4];
const sides = [-1, 1];
const liner = material('edge').clone();
liner.name = 'CO₂ liner';
liner.color.setHex(0x4f9cbd);

function span(g, finish, x, y, u, v, z, r) {
  const pipe = drum(g,finish,(x+u)/2,(y+v)/2,z,r,Math.hypot(u-x,v-y),12);
  pipe.rotation.set(0,Math.PI/2,Math.atan2(v-y,u-x),'ZYX');
  return pipe;
}

// Load each hoop at two shoes, 22.5° either side of the crown. Spread the
// feet to the inner face of the .9-unit dorsal or keel armor in hull.mjs.
function cradle(g, x, y, z) {
  const sy = Math.sign(y), a = Math.PI/8;
  const skin = (sy > 0 ? shoulder.y : keel.y) - sy*.9;
  for (const side of sides) {
    const u = x + side*(radius+.19)*Math.sin(a);
    const v = y + sy*(radius+.19)*Math.cos(a);
    const foot = x + side*3.4;
    block(g,'plate',u,v,z,1.32,.22,.56,-side*sy*a);
    drum(g,'oxide',u,v,z,.15,.62,10);
    span(g,'edge',u,v,foot,skin-sy*.19,z,.215);
    // Keep the entire foot on the flat, clear of the aft hull taper.
    block(g,'steel',foot,skin-sy*.15,z,1.32,.3,.58);

    // Each line clamp picks up the same hoop, clear of the pressure decks.
    const [rx, ry] = riser(x,y,side);
    block(g,'plate',x+Math.sign(x)*(radius+.24),ry,z,.46,.49,.32);
    drum(g,'steel',rx,ry,z,.73,.39,12);
  }
}

export function tankage(g) {
  const band = new RingGeometry(radius,radius+.13,32);
  const baffle = new RingGeometry(radius*.7,radius,32);
  const riserMid = (riserAft+riserFore)/2;
  for (const [x,y] of layout.tankAxes) {
    function annulus(profile, z) {
      const face = new Mesh(profile,material('edge'));
      face.position.set(x,y,z);
      g.add(face);
    }
    drum(g,'edge',x,y,mid,radius,length,32).material = liner;
    drum(g,'slate',x,y,mid,.8,length,12);
    for (const side of sides) {
      drum(g,side > 0 ? 'edge' : 'oxide',...riser(x,y,side),riserMid,.65,riserFore-riserAft,12);
    }
    // Keep the end bands flush so the pipe bridges can cross the lids.
    for (const z of [aft+.3,...baffles,fore-.3]) {
      drum(g,'steel',x,y,z,radius+.13,.6,32,radius+.13,true);
      for (const side of sides) annulus(band,z+side*.3);
      cradle(g,x,y,z);
    }
    for (const z of baffles) {
      annulus(baffle,z);
      drum(g,'steel',x,y,z,radius*.7,.37,32,radius*.7,true);
    }
  }
}

// The D20 headers are in deck metres. Bridge each offset with a flanged
// transverse pipe in the gap between the corresponding pair of unions.
function bridge(g, finish, x, y, u, v, z, r) {
  const pipe = span(g,finish,x,y,u,v,z,r);
  for (const t of [.24,.76]) {
    const collar = drum(g,'steel',x+t*(u-x),y+t*(v-y),z,r+.05,.14,16);
    collar.quaternion.copy(pipe.quaternion);
  }
}

export function machinery(g) {
  engineeringPlant(g);
  for (const {kind,socket,bore,neck,points} of tankLines) {
    const [[x,y,start],[,,bend],[u,v],[,,end]] = points;
    const from = start-layout.deckOffsetM, z = bend-layout.deckOffsetM;
    const paint = kind === 'suction' || kind === 'discharge' ? 'edge' : 'oxide';

    // Reduce each drawing-scale port to the service bore. Long straight
    // spools run up beside D21 into the fixed manifold under D20.
    drum(g,'plate',x,y,from+.25,socket,.5,24,bore+.06);
    drum(g,'steel',x,y,from+.07,socket+.03,.14,24);
    drum(g,paint,x,y,(from+z)/2,bore,z-from,16);
    for (const at of [from+.56,(from+z)/2,z-.63]) {
      drum(g,'steel',x,y,at,bore+.09,.15,16);
    }

    // Capped elbows join both ends of the crossover without projecting
    // past the mating face of the pump skid.
    drum(g,'plate',x,y,z,bore+.13,2*(bore+.05),16);
    drum(g,'steel',u,v,z,neck,2*(end-bend),24);
    bridge(g,paint,x,y,u,v,z,bore);
  }
}

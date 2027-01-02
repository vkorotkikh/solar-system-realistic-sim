import { Mesh, RingGeometry } from 'three';
import { block, drum, material } from '../battlecruiser-precursor/forms.mjs';
import { hullScale } from './scale.mjs';
import { carrierDecks } from './deckTour.mjs';
import { station, stencil } from './panels.mjs';
import { lightHoist } from './spine.mjs';
import layout from './layout.json' with { type:'json' };

const { main, light } = layout.launchers;
const sides = [-1,1];
const mouth = 180.8;

// The same +Z round fits the rack, transfer carriage and bore. Keep the
// flared tail and recognition band within the nominal outer diameter.
export function launchRound(g, kind, x, y, z) {
  const { radius:r, length:l } = layout.launchers[kind];
  const heavy = kind === 'main', segments = heavy ? 12 : 8;
  const round = station(g,heavy ? 'Main round' : 'Light round',x,y,z);
  const band = (finish, a, b, rear, front = rear, open = true) =>
    drum(round,finish,0,0,l*(a+b)/2,r*rear,l*(b-a),segments,r*front,open);
  band('black',-.5,-.41,.76,.58,false);
  band('steel',-.41,-.32,.58,1);
  band(heavy ? 'cream' : 'edge',-.32,.18,1);
  band(heavy ? 'oxide' : 'ion',.18,.24,1);
  band('plate',.24,.42,1,.5);
  band('black',.42,.5,.5,.18,false);
  // A cut through the body exposes the internal collar behind the band.
  ring(round,0,0,.36*r,.94*r,-.27*l,heavy ? 'oxide' : 'edge');
  return round;
}

export const mainReloadStations = [155.5,162.2,175.5];

function ring(g, x, y, inner, outer, z = mouth, finish = 'edge') {
  const mesh = new Mesh(new RingGeometry(inner,outer,z===mouth ? 24 : 12),material(finish));
  mesh.position.set(x,y,z);
  g.add(mesh);
}

function tube(g, kind, x, y) {
  const { length, radius } = layout.launchers[kind];
  const heavy = kind === 'main';
  const bore = radius + (heavy ? .07 : .06);
  const sleeve = heavy ? .78 : .47;
  const breech = heavy ? 172.4 : 175.3;
  const z = (mouth+breech)/2;
  for (const [paint,r] of [['slate',bore],['steel',sleeve]]) {
    drum(g,paint,x,y,z,r,mouth-breech,16,r,true);
  }
  ring(g,x,y,bore,sleeve);
  drum(g,'black',x,y,breech-.19,sleeve,.38,16);
  for (const at of [breech+.34,z,mouth-.36]) {
    const r = sleeve+.08;
    drum(g,'plate',x,y,at,r,.48,12,r,true);
    drum(g,'oxide',x,y,at,r+.01,.16,12,r+.01,true);
  }
  launchRound(g,kind,x,y,mouth-.75-length/2);
}

// Two axial pockets on each shelf. All three racks roll toward the
// same open hoist well between the second and third racks.
function magazine(g, x, z) {
  for (const side of sides) {
    block(g,'slate',x+side*2.24,-1.5,z,.29,5.04,6.1);
    for (const y of [0,-3]) {
      const u = x+side*main.offset;
      launchRound(g,'main',u,y,z);
      const depth = y===0 ? .68 : .4;
      block(g,'steel',u,y-.62-depth/2,z,1.46,depth,6.1);
      block(g,'edge',u-side*.66,y-.52,z,.13,.25,6.1);
      for (const end of sides) {
        const clamp = z+end*1.48;
        drum(g,'black',u,y,clamp,.63,.31,12,.63,true);
        block(g,'oxide',u-side*.77,y-.57,clamp,.16,.28,.39);
      }
    }
  }
  // Inspection aisle along the top of each rack, behind a splinter liner.
  block(g,'steel',x+2.12,3.4,z,.24,3.98,5.7);
  block(g,'slate',x+1.94,3.4,z,.13,2.95,5.68);
  block(g,'oxide',x+1.83,3.4,z-1.83,.1,1.92,1.28);
  stencil(g,String(mainReloadStations.indexOf(z)+1),1.2,x+1.75,3.4,z-1.83);
  for (const y of [2.7,3.2,3.7,4.2]) block(g,'plate',x+1.8,y,z+.88,.17,.28,3.19);
  for (const y of [-4.22,-1.5,1.22]) {
    block(g,'plate',x,y,z,4.8,.4,6.1);
    for (const side of sides) {
      block(g,'edge',x,y,z+side*3.1,4.8,.19,.1);
    }
  }
}

function hoist(g, x) {
  const mid = 168.8, guides = [167.3,169.9];
  for (const side of sides) {
    const u = x+side*2.15;
    for (const z of guides) {
      block(g,'steel',u,2.98,z,.43,16.48,.52);
      block(g,'edge',u-side*.24,2.98,z,.1,16.48,.24);
      block(g,'oxide',u,2.46,z,.64,1.32,.69);
      block(g,'hot',u-side*.34,2.46,z,.05,.34,.27);
    }
    // Raised carriage, with both cradles clear of the lower rack faces.
    block(g,'plate',x+side*main.offset,2.29,mid,1.46,.24,5.55);
    for (const offset of sides) {
      block(g,'edge',x+side*main.offset+offset*.64,2.57,mid,.11,.34,5.45);
    }
  }
  for (const z of guides) {
    block(g,'steel',x,2.02,z,4.38,.33,.49);
    block(g,'plate',x,11.39,z,4.76,.34,.52);
  }
}

function mainBank(g, x) {
  // The outer collar stays on the original octagonal cover. Each quadrant
  // has an independent sleeve and a telescoping ram behind the hoist.
  ring(g,x,main.y,2.32,2.68);
  for (const sign of sides) {
    const u = x+sign*main.offset;
    block(g,'slate',x+sign*2.2,8.81,175.82,.28,5.73,7.34);
    block(g,'plate',x+sign*2.17,main.y,158.39,.22,5.31,13.72);
    for (const z of [153.58,158.52,163.46,173.24,178.18]) {
      block(g,'steel',x+sign*1.96,main.y,z,.24,5.31,.43);
      block(g,'oxide',x+sign*1.8,main.y,z,.1,.75,.59);
    }
    for (const level of sides) {
      const y = main.y+level*main.offset;
      tube(g,'main',u,y);
      drum(g,'steel',u,y,155.85,.51,8.65,12);
      drum(g,'edge',u,y,162.34,.27,4.33,12);
      drum(g,'oxide',u,y,164.81,.49,.62,12);
    }
  }
  for (const z of [174.2,178.72]) block(g,'steel',x,main.y,z,4.39,.49,.44);
  block(g,'plate',x,main.y,180.51,.31,5.14,.47);
  block(g,'plate',x,main.y,180.51,5.14,.31,.47);
  for (const z of [152.14,159.77,164.3]) {
    block(g,'slate',x,main.y,z,5.1,.46,.54);
    for (const side of sides) {
      block(g,'slate',x+side*1.67,main.y,z,.37,5.72,.54);
      block(g,'steel',x,main.y+side*2.43,z,3.34,.31,.49);
    }
  }
  for (const z of mainReloadStations) magazine(g,x,z);
  hoist(g,x);
}

function lightBank(g, x) {
  ring(g,x,light.y,.47,1.14);
  tube(g,'light',x,light.y);
  for (const side of sides) {
    block(g,'edge',x+side*.32,light.y-.31,165.16,.11,.19,19);
  }
  for (const z of [159.1,167.1]) {
    launchRound(g,'light',x,light.y,z);
    for (const end of sides) {
      block(g,'plate',x,12.6,z+end*.65,1.22,.95,.43);
    }
  }
  block(g,'slate',x,12.63,177.97,1.91,1.01,5.48);
}

// Armored service trench below the hoists. Put the isolation valves
// between banks, within reach of the outboard service cabinets.
function service(g, x) {
  block(g,'slate',x,-10.16,165.16,4.03,.55,27.28);
  for (const side of sides) {
    const u = x+side*.98;
    drum(g,side>0 ? 'edge' : 'oxide',u,-8.75,165,.32,26.94,10);
    for (const z of [155.5,162.2,168.8,175.5]) {
      block(g,'steel',u,-9.52,z,1.41,.73,1.44);
      drum(g,'plate',u,-8.75,z,.62,1.12,8);
      block(g,'black',u,-7.96,z,.79,.51,.84);
      block(g,'oxide',u,-7.64,z,1.19,.18,.28);
    }
  }
  block(g,'plate',x,-5.44,165.16,4.03,.36,27.28);
  for (const z of mainReloadStations) {
    block(g,'slate',x,-4.84,z,4.03,.84,4.55);
    block(g,'edge',x,-6.04,z,3.44,.82,3.68);
    block(g,'black',x,-6.57,z,3.04,.24,3.43);
    block(g,'ion',x,-6.73,z,2.64,.09,.17);
  }
}

function cabinets(g, side) {
  const x = side*18.86;
  block(g,'slate',x,-2.96,165.16,2.18,8.33,27.22);
  for (const y of [-4.22,1.05]) block(g,'steel',side*16.58,y,165.16,2.42,.34,26.12);
  for (let i=0;i<6;i++) {
    const z = 153.94+i*4.49;
    block(g,'steel',x-side*1.26,-2.96,z,.36,7.94,4.24);
    for (let j=0;j<5;j++) {
      const y = -.31-j*1.31;
      block(g,'plate',x-side*1.54,y,z,.23,1.15,3.84);
      block(g,'edge',x-side*1.72,y,z+.43,.14,.16,2.41);
      block(g,j ? 'ion' : 'hot',x-side*1.7,y,z-1.29,.1,.32,.42);
    }
  }
}

export function launchPlant(g) {
  const avionics = carrierDecks[0];
  const aft = (avionics.stationM+avionics.height)/hullScale;
  block(g,'slate',0,.68,aft+.29,29.98,22.24,.58);
  block(g,'steel',0,13.3,aft+.29,26.72,3,.58);
  // Split deck over the storage bays leaves the full hoist stroke open.
  for (const [a,b] of [[151.53,165.25],[172.14,179.5]]) {
    block(g,'slate',0,5.67,(a+b)/2,32.2,.56,b-a);
    block(g,'lamp',0,5.33,(a+b)/2,29.7,.13,.19);
  }
  block(g,'plate',0,11.9,166.12,27.2,.45,29.18);
  // Transverse shuttle under the open transfer trunk at hull station 153.5.
  const shuttle = (lightHoist.aft+lightHoist.fore)/2;
  for (const side of sides) {
    const z = (side<0 ? lightHoist.aft : lightHoist.fore)-side*.12;
    // Keep the center light lane open through the forward jamb.
    for (const sign of sides) block(g,'steel',sign*.78,13.46,z,.72,2.68,.24);
    block(g,'steel',0,14.31,z,.84,.86,.24);
    block(g,'oxide',0,14.66,z,2.31,.26,.28);
    block(g,'edge',0,13.1,shuttle+side*.85,23.48,.2,.24);
    for (let i=-2;i<=2;i++) {
      block(g,'plate',i*light.pitch,12.56,shuttle+side*.85,.97,.89,.33);
    }
    cabinets(g,side);
  }
  for (let i=-2;i<=2;i++) {
    mainBank(g,i*main.pitch);
    service(g,i*main.pitch);
    lightBank(g,i*light.pitch);
  }
}

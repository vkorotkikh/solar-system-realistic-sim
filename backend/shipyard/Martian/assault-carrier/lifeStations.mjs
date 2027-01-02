import { block, drum } from '../battlecruiser-precursor/forms.mjs';
import { lifeGlass, supportPaint } from './lifeFinishes.mjs';
import layout from './layout.json' with { type: 'json' };

// The samples and the process board face one another. Recess the board
// into the end wall. Keep the top 42 cm open for the maintenance lights
// and cable ladder, with a deeper notch for the return pipe and its clamp.
function consoleWall(panel, trim) {
  // Seal the light leaks at the rounded corners of the case.
  panel('plate',2.76,5.52,7,7.012,0,2.179);
  panel('plate',2.4,2.76,6.84,7,0,2.179);
  panel('plate',5.52,5.59,6.84,7,0,2.179);
  panel('steel',2.4,5.59,6.84,7,2.179,3.067);
  panel('steel',2.4,5.25,6.84,7,3.067,3.34);
  panel('steel',5.53,5.59,6.84,7,3.067,3.34);
  trim('black',2.76,5.24,6.814,6.84,2.57,2.92);
  for (let i=0;i<4;i++) {
    const z = 2.61+i*.079;
    trim('edge',2.8,5.2,6.781,6.814,z,z+.033);
  }

  // Continue the analyser worktop to the crossing bulkhead. A pair of
  // recessed lids give access to the services behind the sample bottles.
  panel('slate',2.4,5.59,1.31,2.124,0,.921);
  panel('edge',2.4,5.59,1.31,2.124,.921,.994);
  for (const x of [2.52,4.04]) {
    trim('black',x,x+1.44,1.405,2.04,.994,1.001);
    trim('plate',x+.02,x+1.42,1.425,2.02,1.001,1.014);
    trim('edge',x+.55,x+.89,1.894,1.948,1.014,1.043);
  }
  panel('steel',2.4,3.235,2.124,3.186,0,.921);
  panel('edge',2.4,3.235,2.124,3.186,.921,1.0135);
  trim('air',2.46,3.175,3.186,3.209,.138,.824);
  trim('black',2.629,3.006,3.209,3.236,.679,.761);
  trim('edge',2.65,2.985,3.236,3.27,.718,.757);
}

// Deep return to the spine glazing. The face toward the bulkhead leaves
// the pair of extinguishers accessible through the spine's emergency recess.
function serviceWall(panel, trim, socket) {
  panel('plate',2.28,2.4,1.31,2.26,0,3.76);
  panel('plate',1.49,2.4,2.26,3.1,0,3.76);
  panel('plate',1.49,2.4,5.6,6.98,0,3.76);
  panel('slate',1.49,2.4,3.1,5.6,0,1.12);
  panel('plate',1.49,2.4,3.1,5.6,2.25,3.76);
  panel('glass',2.314,2.346,3.1,5.6,1.12,2.25);
  for (const z of [1.055,2.25]) trim('edge',2.4,2.47,3.043,5.657,z,z+.065);
  for (const y of [3.043,5.6]) trim('steel',2.4,2.47,y,y+.057,1.12,2.25);
  for (const y of [3.23,4.375]) {
    trim('plate',2.4,2.427,y,y+1.095,.155,.984);
    trim('air',2.427,2.439,y+.033,y+1.062,.81,.957);
    trim('edge',2.439,2.483,y+.342,y+.753,.858,.922);
  }

  // Two shielded linear lights sit tight to the wall, keeping an open
  // view down onto the bench and keys from the deck plan.
  trim('steel',2.4,2.762,2.36,6.43,2.63,2.784);
  trim('slate',2.433,2.734,2.415,6.375,2.59,2.63);
  for (const y of [2.47,4.45]) trim('lamp',2.494,2.657,y,y+1.864,2.563,2.59);
  trim('air',2.4,2.427,2.397,6.385,2.813,2.934);

  // Test lead sockets with paired contacts and colour-coded plates.
  trim('slate',2.4,2.446,2.41,2.958,1.166,1.568);
  for (const [y,code] of [[2.559,'water'],[2.809,'air']]) {
    trim(code,2.446,2.459,y-.098,y+.098,1.195,1.52);
    socket('edge',2.483,y,1.393,.079,.048);
    socket('black',2.51,y,1.393,.057,.006);
    for (const dy of [-.021,.021]) socket('cream',2.517,y+dy,1.393,.008,.008);
    trim('ion',2.459,2.472,y-.043,y+.043,1.243,1.261);
  }
}

// The leaves park in opposing pockets along the outboard wall. Keep the
// lamp, tracks and sign above the 2.07 m opening, with no raised coaming.
function entrance(panel, trim) {
  panel('plate',5.59,5.73,1.31,2.42,0,2.55);
  panel('plate',5.59,5.73,6.71,7,0,2.55);
  panel('plate',5.59,5.73,1.31,7,2.55,2.737);
  panel('plate',5.59,5.73,1.31,2.513,2.737,2.981);
  panel('plate',5.59,5.73,2.757,7,2.737,2.981);
  panel('plate',5.59,5.73,1.31,7,2.981,3.34);
  panel('plate',5.59,5.73,1.31,6.79,3.34,3.76);
  // Square gland around the high tee from the potable-water header.
  for (const y of [2.513,2.713]) trim('steel',5.563,5.757,y,y+.044,2.737,2.981);
  for (const z of [2.737,2.937]) trim('steel',5.563,5.757,2.557,2.713,z,z+.044);
  trim('black',5.601,5.719,3.53,5.6,2.492,2.55);
  trim('lamp',5.622,5.698,3.813,5.317,2.465,2.492);
  trim('edge',5.592,5.728,3.53,5.6,0,.012);
  trim('air',5.622,5.698,3.53,5.6,.012,.018);

  // Removable air intake cover beside the forward pocket.
  trim('slate',5.73,5.737,1.433,2.319,.171,2.368);
  trim('ceramic',5.737,5.743,1.47,2.282,.212,2.327);
  trim('air',5.743,5.748,1.47,2.282,.945,1.1);
  trim('black',5.743,5.748,1.544,2.221,.317,.82);
  for (let i=0;i<6;i++) {
    const z = .354+.079*i;
    trim('steel',5.748,5.757,1.56,2.2,z,z+.039);
  }
  trim('steel',5.743,5.758,2.148,2.209,1.289,1.6);
  for (const z of [.611,1.977]) trim('edge',5.743,5.756,1.47,1.539,z,z+.152);

  for (const d of [-1,1]) {
    const lip = d<0 ? 3.53 : 5.6;
    function leaf(make, name, x0,x1, from,to, z0,z1) {
      const a = lip+d*from, b = lip+d*to;
      make(name,x0,x1,Math.min(a,b),Math.max(a,b),z0,z1);
    }
    function faces(name,base,rise,from,to,z0,z1) {
      leaf(trim,name,5.66-base-rise,5.66-base,from,to,z0,z1);
      leaf(trim,name,5.66+base,5.66+base+rise,from,to,z0,z1);
    }
    leaf(panel,'steel',5.605,5.715,0,.131,0,2.55);
    leaf(panel,'steel',5.59,5.73,.97,1.11,0,2.55);
    leaf(panel,'slate',5.616,5.704,.131,.97,0,1.125);
    leaf(panel,'glass',5.644,5.676,.131,.97,1.125,2.235);
    leaf(panel,'slate',5.616,5.704,.131,.97,2.235,2.55);
    faces('ceramic',.044,.018,.171,.93,.26,.911);
    faces('air',.044,.022,.131,.97,.945,1.1);
    faces('edge',.044,.015,.131,.97,.082,.185);
    faces('ion',.044,.017,.254,.844,2.311,2.359);
    faces('black',.055,.017,.031,.099,.229,2.359);
    faces('hot',.072,.004,.041,.089,1.489,1.901);
    faces('black',.07,.011,.991,1.089,.969,1.437);
    faces('ion',.081,.008,1.016,1.064,1.326,1.394);
  }
}

export function lifeStations(g) {
  const deck = layout.lifeSupportDeck;
  for (const s of [-1,1]) {
    function panel(name,x0,x1,y0,y1,z0,z1) {
      const part = block(g,'slate',s*(x0+x1)/2,(y0+y1)/2,deck+(z0+z1)/2,x1-x0,y1-y0,z1-z0);
      part.material = name==='glass' ? lifeGlass : supportPaint(name);
      return part;
    }
    function trim(...args) {
      panel(...args).userData.walkSurface = true;
    }
    function socket(name,x,y,z,r,h) {
      const part = drum(g,name,s*x,y,deck+z,r,h,10);
      part.rotation.y = s*Math.PI/2;
      part.userData.walkSurface = true;
    }
    consoleWall(panel,trim);
    serviceWall(panel,trim,socket);
    entrance(panel,trim);
  }
}

import { CatmullRomCurve3, CylinderGeometry, Mesh, PlaneGeometry, TorusGeometry, TubeGeometry, Vector3 } from 'three';
import { block, drum, loft, material } from '../battlecruiser-precursor/forms.mjs';
import { aidStation } from './aidStation.mjs';
import layout from './layout.json' with { type: 'json' };

const sides = [-1, 1];
const quarter = Math.PI / 2;

// A small shared palette keeps the trim and pipework batched by finish.
function finish(name, hex) {
  const paint = material('cream').clone();
  paint.name = name;
  paint.color.setHex(hex);
  return paint;
}
const white = finish('Enamel', 0xdce5e7);
const blue = finish('Water and refrigeration', 0x3978ae);
const amber = finish('Valve identification', 0xffb740);
const jacket = finish('CO₂ insulation', 0x40888f);
const webbing = finish('Cargo webbing', 0xa2482f);
webbing.metalness = 0;
webbing.roughness = .91;

function panel(g, paint, ...dimensions) {
  const mesh = block(g, 'cream', ...dimensions);
  mesh.material = paint;
  return mesh;
}

// Extrude a clipped metal face in Y. Local up is deck +Z.
function fascia(g, paint, x, y, z, w, depth, h, clip) {
  const section = [-depth/2, depth/2].map(d => [d, 0, 0, w/2, h/2, clip]);
  const mesh = loft(g, paint, section);
  mesh.position.set(x, y, z);
  mesh.rotation.x = quarter;
  return mesh;
}

function pipe(g, paint, r, points) {
  const path = new CatmullRomCurve3(points.map(p => new Vector3(...p)));
  g.add(new Mesh(new TubeGeometry(path, points.length * 2, r, 10), paint));
}

// All loads fit the freight lift without rotating. The corner castings,
// including their sockets, share a footprint with the crane spreader.
const lockX = 1.41, lockY = 1.07;
function pallet(g, x, y, z, face, row, level, load) {
  for (const side of sides) {
    for (const end of sides) {
      block(g, 'edge', x+side*lockX, y+end*lockY, z, .21, .26, .98);
      block(g, 'black', x+side*lockX, y+end*(lockY+.135), z, .11, .02, .23);
    }
    // Only the ends of the rack expose their restraint hardware.
    if (row === (side === Math.sign(x) ? 3 : 0)) {
      for (const s of sides) {
        panel(g,webbing,x+side*1.486,y,z,.026,2.16,.079).rotation.x = s*.36;
      }
      block(g,'slate',x+side*1.506,y,z,.045,.252,.217);
      block(g,'edge',x+side*1.531,y,z,.027,.128,.079);
    }
  }
  if (!load) {
    container(g,x,y,z,face,row,level);
    return;
  }

  // Removable loads sit between the same bearing plates as sealed cases.
  // The toe rail traps loose parts in the tray when the drive is off.
  for (const end of sides) {
    block(g,'steel',x,y,z+end*.41,2.95,2.36,.10);
    block(g,'edge',x,y-face*1.193,z+end*.4,2.63,.052,.12);
    block(g,'plate',x+end*.96,y,z+.461,.13,2.32,.03);
  }
  block(g,'slate',x,y+face*1.125,z,2.66,.11,.76);
  block(g,'oxide',x,y-face*1.224,z-.316,2.67,.057,.083);
  load(g,x,y,z,face);
}

function supplyCases(g,x,y,z,face) {
  for (const offset of [-.86,0,.86]) {
    const u = x+offset, front = y-face*1.122;
    fascia(g,'cream',u,y,z-.016,.817,2.14,.687,.072).material = white;
    fascia(g,'steel',u,front,z-.018,.75,.113,.565,.063).material = blue;
    block(g,'black',u,front-face*.057,z+.121,.403,.045,.145);
    block(g,'edge',u,front-face*.094,z+.136,.329,.051,.051);
    for (const s of sides) panel(g,webbing,u+s*.306,y,z,.06,2.39,.72);
    block(g,'cream',u,front-face*.064,z-.12,.261,.032,.104);
  }
}

// Horizontal high-pressure bottles. The shoulder tapers into a guarded
// valve at the aisle end, with the bottle held between two cradle lips.
function bottles(g,x,y,z,face) {
  for (let i = 0; i < 4; i++) {
    const u = x+(i-1.5)*.65;
    const cylinder = (paint,d,r,length,top=r) => {
      const part = drum(g,paint,u,y-face*d,z,r,length,10,top);
      part.rotation.x = face*quarter;
      return part;
    };
    cylinder('plate',-.08,.296,1.96).material = blue;
    cylinder('edge',.873,.311,.079);
    cylinder('plate',1.009,.294,.202,.123).material = blue;
    cylinder('black',1.148,.115,.097,.091);
    block(g,'oxide',u,y-face*1.21,z,.153,.054,.049);
    block(g,'black',u,y,z-.31,.454,2.15,.097);
  }
}

// Cable reels mount on removable spindle blocks with three captive dogs.
function reels(g,x,y,z,face) {
  for (const offset of [-.846,0,.846]) {
    const u = x+offset;
    drum(g,'black',u,y,z,.317,2.12,12).rotation.x = quarter;
    drum(g,'plate',u,y-face*1.09,z,.359,.073,12).rotation.x = quarter;
    drum(g,'black',u,y-face*1.129,z,.278,.028,12).rotation.x = quarter;
    for (let j=0; j<3; j++) {
      const a = j*2*Math.PI/3;
      panel(g,amber,u+.173*Math.cos(a),y-face*1.16,z+.173*Math.sin(a),.315,.048,.064).rotation.y = -a;
    }
    drum(g,'edge',u,y-face*1.176,z,.112,.12,8).rotation.x = quarter;
    block(g,'steel',u,y-face*1.206,z-.166,.141,.055,.384);
  }
}

// Print the barcode directly on the adhesive label. A two-triangle face
// replaces each solid bar and shares its carrier's collision envelope.
const ink = new PlaneGeometry();
function container(g, x, y, z, face, row, level) {
  const front = y - face * 1.19, trim = level ? 'plate' : 'cream';
  fascia(g, 'steel', x, y, z, 2.94, 2.34, .92, .13);
  fascia(g, 'black', x, front, z, 2.89, .08, .8, .12);
  fascia(g, trim, x, front - face*.05, z, 2.56, .06, .63, .08);
  for (const side of sides) {
    // Paired textile slings wrap the case, with a cam buckle on the door.
    panel(g, row % 2 ? webbing : material('steel'), x + side*1.04, y, z, .14,2.52,.96);
    block(g, 'slate', x + side*1.04, front - face*.09, z, .21, .06, .22);
    block(g, 'edge', x + side*1.04, front - face*.127, z, .145, .04, .155);
    block(g,'black',x+side*1.04,front-face*.151,z,.092,.023,.102);
    block(g,'oxide',x+side*1.04,front-face*.17,z+.01,.122,.029,.039);
    for (let r=0; r<3; r++) {
      block(g, 'steel', x + side*(.5 + .14*r), front-face*.09, z, .07, .027, .47);
    }
  }
  block(g, 'black', x, front-face*.09, z, .66, .065, .31);
  block(g, 'cream', x, front-face*.13, z, .46, .025, .16);
  for (let r=0; r<8; r++) {
    const bar = new Mesh(ink, material('slate'));
    bar.position.set(x-.19+.042*r,front-face*.144,z);
    bar.scale.set(r%3 ? .024 : .012,.12,1);
    bar.rotation.x = face*quarter;
    bar.userData.walkSurface = true;
    g.add(bar);
  }
  block(g, level ? 'hot' : 'ion', x+.26, front-face*.13, z+.08, .034, .03, .055);
}

// Suspended spreader parked above the clear walking envelope. Its four
// dogs land on the same 2.82 × 2.14 m pattern as the pallet sockets.
function crane(g, x) {
  const y = -8;
  fascia(g,'oxide',x,y,93.096,1.32,3.38,.342,.081);
  for (const side of sides) {
    const v = y+side*1.45;
    block(g,'steel',x+side*.52,y,92.925,.18,3.27,.16);
    for (const end of sides) {
      const u = x+end*.451;
      drum(g,'black',u,v,93.191,.133,.396,12).rotation.x = quarter;
      drum(g,'edge',u,v,93.191,.073,.422,10).rotation.x = quarter;
    }
    // Piston rods terminate in trunnions between the spreader beams.
    drum(g,'black',x,y+side*.68,92.873,.179,.262,12);
    drum(g,'edge',x,y+side*.68,92.658,.098,.257,12);
    drum(g,'plate',x,y+side*.68,92.541,.139,.637,12).rotation.y = quarter;
    block(g,'steel',x+side*.3,y,92.553,.123,2.15,.177);
    fascia(g,'steel',x,y+side*lockY,92.548,3.092,.203,.213,.054);
    panel(g,amber,x,y+side*lockY,92.432,2.55,.138,.025);
    for (const end of sides) {
      const u = x+side*lockX, w = y+end*lockY;
      fascia(g,'oxide',u,w,92.5,.291,.289,.262,.057);
      drum(g,'black',u,w,92.34,.067,.091,8);
      block(g,'edge',u,w,92.294,.096,.171,.056);
      block(g,'lamp',u+side*.148,w,92.528,.026,.142,.051);
    }
  }
  drum(g,'black',x,y,92.837,.258,.207,16);
  drum(g,'hot',x,y,92.726,.146,.024,16);
  pipe(g,webbing,.035,[[x-.34,y+.82,92.968],[x-.627,y+.565,92.761],
    [x-.667,y+.115,92.593],[x-.306,y-.202,92.558]]);
}

function rollerStop(g) {
  // Only the port terminus has buffers. The starboard end feeds the lift.
  const wall = -19.38;
  block(g, 'slate', wall, -8, 91.86, .54, 6.32, 3.72);
  block(g, 'black', wall+.29, -8, 91.65, .16, 3.73, 3.22);
  for (let i=0; i<9; i++) {
    block(g, 'plate', wall+.4, -8, 90.46+i*.278, .14, 3.22, .245);
  }
  block(g, 'oxide', wall+.48, -8, 91.67, .13, .56, 2.78);
  block(g, 'lamp', wall+.47, -8, 93.21, .16, 3.17, .078);
  for (const s of sides) {
    block(g, 'black', wall+.49, -8+s*2.34, 91.51, .53, .86, 2.91);
    for (let i=0; i<5; i++) {
      const z=90.42+.52*i;
      block(g, 'steel', wall+.77, -8+s*2.34, z, .27, .73, .45);
      block(g, 'edge', wall+.92, -8+s*2.34, z, .08, .37, .074);
    }
    block(g, 'steel', wall+.64, -8+s*.83, 90.43, .46, .69, .86);
    drum(g, 'black', wall+.98, -8+s*.83, 90.53, .27, .35, 12).rotation.y=quarter;
    panel(g, amber, wall+1.16, -8+s*.83, 90.53, .05, .36, .066);
  }
}

// Only the upper semicircle projects above the roller bed. Keep the
// original eight-facet profile and both end caps on the exposed half.
const crown = new CylinderGeometry(.045,.045,1,4,1,false,-quarter,Math.PI);
function roller(g,x,y,length,across) {
  const part = new Mesh(crown,material('edge'));
  part.position.set(x,y,90.095);
  part.scale.y = length;
  if (across) part.rotation.z = quarter;
  g.add(part);
}

// Flush cross-transfer tables let freight step sideways from the door to
// the crane aisle. Changing roller direction avoids swinging a long pallet
// against the pressure wall. Roller crowns stay below the 20 cm step limit.
function liftFeed(g) {
  const x = 17.88;
  block(g, 'slate', x, -4, 90.035, 3.28, 11.12, .07);
  for (const y of [0,-8]) {
    block(g,'black',x,y,90.078,3.11,2.81,.034);
    for (let i=-3; i<=3; i++) {
      const u = x+i*.44;
      block(g,'plate',u,y,90.097,.405,2.73,.027);
      for (let j=-2; j<=2; j++) {
        roller(g,u,y+j*.548,.278,(i+j)%2);
      }
    }
    for (const s of sides) {
      for (let i=-3; i<=3; i++) {
        panel(g,amber,x+i*.405,y+s*1.475,90.093,.219,.135,.042,.27);
      }
    }
  }
  for (const s of sides) {
    block(g,'oxide',x+s*1.55,-4,90.092,.12,4.88,.044);
    block(g,'black',x+s*.92,-4,90.083,.406,5.14,.043);
    for (let i=0; i<11; i++) {
      roller(g,x+s*.92,-1.68-i*.464,.31,true);
    }
    for (let i=0; i<5; i++) {
      const y = -1.98-i*.98;
      block(g,'ion',x+s*1.28,y,90.096,.05,.35,.035);
      block(g,'edge',x+s*.212,y,90.087,.52,.115,.037,s*.54);
    }
  }
  // Inset guide lamps behind the transfer table signal the turn.
  block(g,'slate',19.624,-8,91.83,.09,3.66,3.66);
  for (const s of sides) {
    block(g,'lamp',19.565,-8+s*1.7,91.83,.039,.071,3.21);
    for (let i=-1; i<=1; i++) {
      block(g,'oxide',19.566,-8+i*.89,91.81+s*.226,.035,.674,.158).rotation.x = -s*.74;
    }
  }
}

function transferLane(g) {
  rollerStop(g);
  liftFeed(g);
  // The central passage crosses the continuous track on removable treads.
  const center = -.93, length = 34.34;
  block(g,'slate',center,-8,90.035,length,3.26,.07);
  for (let i=0; i<35; i++) {
    const x = center+(i-17)*.98;
    block(g,'black',x,-8,90.085,.94,1.13,.04);
    for (let k=-2; k<=2; k++) block(g,'steel',x+k*.17,-8,90.112,.086,.9,.019);
  }
  for (const s of sides) {
    block(g,'oxide',center,-8+s*1.45,90.09,length,.17,.04);
    block(g,'black',center,-8+s*.8,90.077,length,.38,.038);
    for (let i=0; i<70; i++) {
      const x = center+(i-34.5)*.49;
      roller(g,x,-8+s*.8,.31,false);
      if (i%3 === 0) block(g,'ion',x,-8+s*1.28,90.094,.35,.043,.03);
    }
    const y = -8+s*1.45;
    block(g,'steel',.63,y,93.52,37.54,.22,.43);
    block(g,'edge',.63,y,93.31,37.54,.38,.09);
    block(g,'black',.63,-8+s*1.12,93.64,37.54,.24,.19);
    for (let i=0; i<14; i++) {
      block(g,'lamp',.63+(i-6.5)*2.65,-8+s*1.12,93.53,2.34,.1,.025);
    }
  }
  crane(g,12);
  crane(g,-6);
}

// Hand stores face the cross passage so picking a small case never ties
// up the cranes. Coordinates on each shelf run across, then toward the
// operator. The same frame takes raw stock beside the machine tools.
function shelves(g, x, y, angle, count, stock = false) {
  const width = .96*count;
  const c = Math.cos(angle), s = Math.sin(angle);
  function part(paint,u,v,z,w,d,h) {
    return block(g,paint,x+c*u-s*v,y+s*u+c*v,z,w,d,h,angle);
  }
  part('slate',0,-.48,91.483,width,.119,2.966);
  for (const side of sides) {
    part('steel',side*width/2,stock ? .47 : 0,91.483,.114,stock ? .12 : 1.06,2.966);
    part('edge',side*width/2,.513,91.483,.099,.065,2.966);
  }
  part('steel',0,.446,92.916,width,.16,.1);
  part('lamp',0,.538,92.925,width-.07,.048,.045);
  for (let row=0; row<3; row++) {
    const z = 90.14+row*.934;
    part('steel',0,0,z-.067,width,1.06,.134);
    part('oxide',0,.537,z+.037,width,.062,.105);
    if (stock) {
      for (const side of sides) {
        const u = x+side*.208;
        // Hollow extrusion ends remain visible from the lift landing.
        if (row === 0) {
          part('plate',0,side*.208,z+.24,width-.18,.389,.48);
          part('edge',0,side*.208,z+.52,width-.18,.389,.08);
        } else {
          const r = row===1 ? .196 : .154;
          for (const h of [r,3*r]) {
            drum(g,'edge',u,y,z+h,r,width-.18,10,r,true).rotation.x = quarter;
          }
        }
        part('black',side*1.96,0,z+.397,.14,.87,.8);
        part('oxide',side*1.96,.446,z+.434,.173,.069,.127);
      }
      continue;
    }
    for (let i=0; i<count; i++) {
      const u = (i-(count-1)/2)*.96;
      const paint = row === 0 ? 'plate' : (x<0 ? 'cream' : 'steel');
      part(paint,u,.027,z+.338,.872,.886,.676);
      part('edge',u,.03,z+.706,.901,.92,.067);
      part('black',u,.471,z+.414,.461,.051,.18);
      part('edge',u,.505,z+.446,.356,.043,.052);
      part(i%2 ? 'cream' : 'oxide',u-.306,.488,z+.655,.094,.049,.16);
    }
  }
}

// Rigging stays at the inboard end of each pallet bank. The webbing
// hangs in closed loops on pegs, above the cases for the shackles.
function riggingLocker(g, side) {
  // The back sits flush with the raised pallet deck at |x| = 2.87.
  const x = side*2.38, y = -4;
  block(g,'slate',side*2.794,y,91.662,.152,3.156,1.62);
  block(g,'steel',x,y,90.426,.98,3.4,.852);
  block(g,'steel',x,y,92.536,.98,3.4,.128);
  block(g,'lamp',side*1.994,y,92.452,.169,3.1,.04);
  for (const s of sides) {
    block(g,'steel',x,y+s*1.639,91.662,.98,.122,1.62);
    const v = y+s*.786;
    block(g,'plate',side*1.867,v,90.436,.052,1.52,.676);
    block(g,'black',side*1.839,v,90.519,.032,.623,.194);
    block(g,'edge',side*1.817,v,90.552,.022,.521,.064);
    block(g,'edge',side*2.366,v,92.226,.704,.339,.105);
    block(g,'oxide',side*1.986,v,92.274,.056,.363,.231);
    for (const t of sides) {
      panel(g,webbing,side*2.19,v+t*.252,91.728,.239,.101,1.31);
    }
    for (const h of [91.125,92.331]) panel(g,webbing,side*2.19,v,h,.239,.433,.105);
    block(g,'slate',side*2.19,v+s*.252,91.721,.291,.153,.287);
    panel(g,amber,side*2.031,v+s*.252,91.755,.032,.124,.156);
  }
}

function freight(g) {
  transferLane(g);
  for (const side of sides) {
    riggingLocker(g,side);
    shelves(g,side*17.88,-12.17,0,3);
    shelves(g,side*18.95,6.12,side*quarter,6,side>0);
  }
  // Four banks, four bays per bank, three tiers per bay. The bottom
  // tier carries sealed bulk stores. Each pair specifies middle and top
  // loads, with sealed cases filling the unassigned slots.
  for (const [side,face,bays] of [
    [-1,-1, [[reels], [null,bottles], [supplyCases], [bottles,supplyCases]]],
    [-1, 1, [[null,supplyCases], [reels], [bottles], [null,reels]]],
    [ 1,-1, [[bottles], [null,supplyCases], [reels], [supplyCases,reels]]],
    [ 1, 1, [[null,reels], [bottles], [supplyCases], [null,bottles]]],
  ]) {
    const y = -8 + face*3.71;
    block(g,'slate',side*9.65,y,90.035,13.56,4.16,.07);
    for (const [i,loads] of bays.entries()) {
      const x = side*(4.61+3.35*i);
      if (face>0) shelves(g,x,-2.42,0,3);
      for (const s of sides) {
        // Retractable skids guide the pallet out to the roller bed.
        block(g,'steel',x+s*lockX,y-face*1.65,90.094,.219,.864,.048);
        block(g,'oxide',x+s*lockX,y-face*2.007,90.122,.23,.128,.031);
      }
      for (let j=0; j<3; j++) pallet(g,x,y,90.56+.98*j,face,i,j,j ? loads[j-1] : null);
    }
  }
}

// Ten narrow refrigerated cases occupy the dorsal bank. The supply and
// return run over the cases, clear of both the vent grilles and cold aisle.
function coldStores(g) {
  const y = 12.32;
  block(g,'slate',-9.6,y,90.045,13.12,3.47,.09);
  for (const h of [93.32,93.5]) {
    const line = drum(g,'steel',-9.6,13.78,h,.065,12.72,10);
    line.material = h > 93.4 ? blue : material('edge');
    line.rotation.y = quarter;
  }
  for (let i=0; i<10; i++) {
    const x = -15.45+i*1.3;
    block(g,'slate',x,13.78,93.38,.195,.24,.34);
    panel(g,white,x,y,91.65,1.24,3.31,3.12);
    fascia(g,'black',x,10.64,91.48,1.17,.11,2.46,.11);
    fascia(g,'steel',x,10.55,91.48,1.09,.12,2.32,.09).material = blue;
    fascia(g,'plate',x-.066,10.475,91.46,.658,.04,1.93,.061);
    for (const s of sides) {
      block(g,'steel',x-.491,10.496,91.47+s*.78,.152,.12,.19);
      block(g,'steel',x+.411,10.424,91.41+s*.384,.097,.154,.123);
    }
    drum(g,'edge',x+.411,10.365,91.41,.036,.778,8,.036,true);
    drum(g,'black',x+.411,10.365,91.41,.047,.463,8);
    for (let n=0; n<4; n++) block(g,'black',x,10.651,92.8+n*.084,.992,.057,.042);
    block(g,'black',x-.066,10.439,91.067,.529,.045,.221);
    for (let j=0; j<5; j++) block(g,j<=2 ? 'ion' : 'steel',x-.256+j*.095,
      10.411,91.067,.069,.021,.065);
    block(g,'ion',x,10.591,92.931,.792,.067,.075);
    for (let j=0; j<3; j++) {
      panel(g,white,x-.066,10.443,91.74,.518,.032,.039).rotation.y = j*Math.PI/3;
      block(g,'slate',x,y+.7*(j-1),93.239,.921,.42,.058);
    }
  }
}

// The work holder tilts between two trunnions on the X axis. Keep the
// platen, rim and clamping shoes in the same local frame as it banks.
function turntable(g, x, tilt) {
  const y = 6.21, z = 91.563;
  const mount = (part, dx, dy, dz) => {
    part.position.set(x+dx, y+dy*Math.cos(tilt)-dz*Math.sin(tilt), z+dy*Math.sin(tilt)+dz*Math.cos(tilt));
    part.rotation.x = tilt;
  };
  mount(drum(g,'plate',0,0,0,1.04,.251,24),0,0,0);
  mount(drum(g,'black',0,0,0,.961,.039,24),0,0,.137);
  mount(drum(g,'edge',0,0,0,.636,.089,24),0,0,.197);
  mount(drum(g,'steel',0,0,0,.446,.037,24),0,0,.238);
  for (const s of sides) {
    const u = x+s*1.32;
    fascia(g,'plate',u,y,91.366,.364,.654,.752,.105);
    drum(g,'steel',x+s*1.252,y,z,.115,.716,12).rotation.y=quarter;
    drum(g,'oxide',x+s*1.475,y,z,.227,.141,16).rotation.y=quarter;
    drum(g,'edge',x+s*1.574,y,z,.158,.075,12).rotation.y=quarter;
    for (const t of sides) {
      mount(block(g,'oxide',0,0,0,.322,.157,.103),s*.607,t*.363,.205);
      mount(drum(g,'edge',0,0,0,.051,.046,6),s*.68,t*.363,.275);
    }
  }
  // An operator pendant on the inboard side faces the working aisle.
  const u = x+(x<10 ? 1.99 : -1.99);
  block(g,'steel',u,5.381,91.671,.164,1.27,.174);
  fascia(g,'slate',u,4.755,91.591,.715,.237,.831,.089);
  fascia(g,'black',u,4.63,91.693,.607,.058,.439,.048);
  for (let i=0; i<4; i++) {
    const w = .241+.174*(1+Math.sin(i+x))*.5;
    block(g,i ? 'edge':'ion',u-.235+w/2,4.592,91.82-.081*i,w,.027,.022);
  }
  drum(g,'oxide',u+.211,4.596,91.332,.069,.133,12).rotation.x=quarter;
  for (let i=0;i<3;i++) block(g,'edge',u-.238+i*.1,4.61,91.336,.069,.101,.087);
}

function workshop(g) {
  // Wall benches with tool boards, drawer chests and strip lighting.
  for (const x of [5.2,9.6,14]) {
    block(g, 'black', x, 13.84, 91.41, 4.26, .4, 2.82);
    fascia(g, 'edge', x, 13.13, 91.04, 4.29, 1.76, .16,.052);
    block(g, 'lamp', x, 13.6, 92.68, 3.87, .18, .11);
    for (const s of sides) {
      block(g, 'oxide', x + s * 1.43, 13.15, 90.48, 1.17, 1.58, .96);
      for (const h of [.28,.57,.86]) {
        fascia(g,'slate',x+s*1.43,12.342,90+h-.067,1.058,.094,.256,.032);
        block(g, 'edge', x + s * 1.43, 12.25, 90 + h, .748, .109, .041);
      }
    }
    for (let i = 0; i < 6; i++) {
      const a = x - 1.48 + i * .59;
      const length = .69-i*.057, radius = .112-i*.008;
      block(g,'edge',a,13.586,92.28-length/2-radius,.058,.071,length);
      const ring = new Mesh(new TorusGeometry(radius,.022,5,12),material('edge'));
      ring.position.set(a,13.586,92.28);
      ring.rotation.x = quarter;
      g.add(ring);
      drum(g,'oxide',a,13.563,92.28+radius-.046,.024,.216,8).rotation.x=quarter;
      block(g,'oxide',a,13.581,92.317-length-radius,.089,.105,.17);
    }
    // A screw vise and handle anchored at the front of the worktop.
    const u = x-1.235;
    drum(g,'slate',u,12.697,91.166,.356,.092,16);
    block(g,'plate',u,12.637,91.25,.344,.731,.139);
    for (const s of sides) {
      fascia(g,'oxide',u,12.62+s*.197,91.357,.464,.188,.241,.044);
      block(g,'edge',u,12.62+s*.134,91.458,.478,.09,.071);
    }
    drum(g,'steel',u,12.356,91.327,.061,.58,12).rotation.x=quarter;
    drum(g,'edge',u,12.108,91.331,.019,.461,8).rotation.y = .52;
  }
  // Open machine frames with a travelling head above each slotted bed.
  for (const x of [6.28,13.12]) {
    block(g, 'slate', x, 6.21, 90.52, 4.6, 3.13, 1.04);
    for (let j = -2; j <= 2; j++) block(g, 'edge', x, 6.21 + .52 * j, 91.1, 4.27, .37, .12);
    for (const s of sides) {
      for (const t of [-1.3,1.3]) {
        drum(g,'steel',x+s*1.79,6.21+t,91.1,.11,.45,12);
        drum(g,'edge',x+s*1.79,6.21+t,91.34,.18,.05,12);
      }
      drum(g,'edge',x+s*1.72,6.21,92,.074,1.7,12);
      block(g, 'plate', x + s * 2.08, 6.21, 92, .38, .94, 2.05);
      block(g, 'oxide', x + s * 2.08, 6.21, 92.34, .43, 1, .34);
    }
    block(g, 'edge', x, 6.21, 92.91, 4.55, .69, .35);
    block(g, 'oxide', x, 6.21, 92.48, 1.06, 1.08, 1.06);
    drum(g, 'steel', x, 6.21, 91.948, .112, .181, 16, .344);
    turntable(g,x,x<10 ? .175 : -.132);
  }
}

// D20 machinery. Each skid has a tank standpipe, inlet isolation valve,
// electric centrifugal pump and metered discharge to the outboard riser.
// Local +Y is away from the walkway, and +X runs outboard in each quadrant.
function feedSkid(g, pumpX, pumpY) {
  const sx = Math.sign(pumpX), sy = Math.sign(pumpY);
  const inlet = Math.abs(pumpX), line = Math.abs(pumpY);
  const outlet = inlet + 7.35, returnY = line + 1;

  function plate(name, x, y, z, w, d, h) {
    return block(g, name, sx*x, sy*y, z, w, d, h);
  }
  function face(name, x, y, z, w, d, h, bevel) {
    return fascia(g, name, sx*x, sy*y, z, w, d, h, bevel);
  }
  function turned(axis, name, x, y, z, r, length, count=16) {
    const part = drum(g, name, sx*x, sy*y, z, r, length, count);
    if (axis === 'x') part.rotation.y = quarter;
    if (axis === 'y') part.rotation.x = quarter;
    return part;
  }
  function hose(finish, r, ...points) {
    pipe(g, finish, r, points.map(([x,y,z]) => [sx*x,sy*y,z]));
  }

  // Sleeved pipe elbows have true circular sections even at the knuckles.
  // The tangent lengths leave straight lands for the bolted flanges.
  function elbow(x, y, z, radius, width, side) {
    const bend = new Mesh(new TorusGeometry(radius, width, 16, 12, quarter), jacket);
    bend.position.set(sx*x, sy*y, z);
    bend.rotation.x = quarter;
    bend.rotation.y = side*sx < 0 ? Math.PI : 0;
    g.add(bend);
  }
  function coupling(x, y, z, r) {
    turned('x', 'black', x, y, z, r+.038, .18);
    for (const direction of sides) {
      turned('x', 'edge', x+direction*.061, y, z, r+.074, .073);
    }
    for (let i=0; i<8; i++) {
      const a = i*Math.PI/4;
      turned('x', 'slate', x, y+(r+.048)*Math.cos(a), z+(r+.048)*Math.sin(a), .021, .244, 6);
    }
  }

  // Bolt the perimeter frame to the walkway structure. The middle remains
  // open so both standpipes actually penetrate the machinery well.
  for (const y of [7.43,10.55]) {
    plate('slate', 12.4, y, 86.094, 8.78, .26, .188);
    plate('steel', 12.4, y, 86.206, 8.78, .284, .058);
    for (const x of [8.14,16.66]) {
      plate('steel', x, y, 87.87, .158, .22, 3.29);
      for (const z of [86.34,88.97]) plate('oxide', x, y, z, .25, .26, .19);
    }
    plate('slate', 12.4, y, 89.46, 8.78, .263, .17);
  }
  for (const x of [8.14,10.39,11.52,12.42,14.74,16.66]) {
    plate('steel', x, 8.99, 86.112, .191, 3.13, .188);
    plate('steel', x, 8.99, 89.458, .183, 3.13, .211);
  }
  for (const x of [9.15,15.54]) {
    plate('black', x, 7.59, 89.285, 1.65, .24, .123);
    plate('lamp', x, 7.548, 89.212, 1.53, .127, .041);
  }
  face('steel', 12.3, 7.493, 89.19, 4.05, .195, .474, .083);
  face('black', 12.3, 7.387, 89.19, 3.95, .072, .371, .042);

  // Standpipe and pressure line end on the common machinery datum, z=86.
  for (const [x,y,r,top] of [[inlet,line,.29,86.97],[outlet,returnY,.238,87.6]]) {
    turned('z', 'steel', x, y, (86+top)/2, r, top-86).material = jacket;
    for (const z of [86.14,86.44]) {
      turned('z', 'steel', x, y, z, r+.106, .127);
      turned('z', 'edge', x, y, z, r+.123, .047);
    }
    turned('z', 'oxide', x, y, 86.67, r+.014, .132);
  }
  elbow(inlet+.39, line, 86.97, .39, .29, -1);
  turned('x', 'plate', 10.6, line, 87.36, .29, 2.42).material = jacket;
  coupling(9.717, line, 87.36, .29);
  coupling(11.105, line, 87.36, .29);
  elbow(outlet-.44, returnY, 87.6, .44, .238, 1);
  turned('x', 'plate', 13.955, returnY, 88.04, .238, 3.91).material = jacket;
  coupling(12.97, returnY, 88.04, .238);
  coupling(15.156, returnY, 88.04, .238);

  // Automatic isolation on suction and discharge. Ribbed servo motors and
  // encoder housings sit above the valve gear, clear of the small override.
  function actuator(x,y,z) {
    turned('x', 'steel', x, y, z, .399, .729);
    turned('z', 'edge', x, y, z+.379, .188, .342);
    turned('z', 'black', x, y, z+.521, .26, .113);
    face('slate', x, y, z+.717, .62, .674, .368, .085);
    turned('x', 'plate', x+.471, y, z+.717, .201, .514);
    for (let i=0; i<6; i++) turned('x','edge',x+.345+i*.058,y,z+.717,.219,.027,12);
    turned('x', 'oxide', x+.721, y, z+.717, .178, .078);
    face('steel', x, y-.332, z+.72, .5, .087, .226, .044);
    plate('black', x, y-.382, z+.72, .371, .046, .123);
    plate('ion', x-.098, y-.41, z+.72, .112, .028, .036);
    plate('edge', x+.079, y-.41, z+.72, .169, .028, .036);
    turned('z', 'steel', x, y, z+.939, .231, .113);
    turned('z', 'edge', x, y, z+1.024, .171, .058);
    plate('oxide', x, y, z+1.064, .275, .069, .036);
  }
  actuator(10.39,line,87.36);
  actuator(13.721,returnY,88.04);
  plate('plate',10.39,line,86.596,.394,.54,.807);
  plate('edge',10.39,line,86.312,.566,.817,.179);
  // Recessed manual clutch. A captive bar across the handwheel prevents
  // accidental operation while the electric drive is engaged.
  const manual = 10.39;
  face('steel', manual, 7.598, 87.455, 1.118, .213, .86, .097);
  face('black', manual, 7.488, 87.402, .892, .092, .565, .065);
  turned('y','edge',manual,7.484,87.398,.079,.243);
  const wheel = new Mesh(new TorusGeometry(.161,.016,6,24),material('oxide'));
  wheel.position.set(sx*manual,sy*7.39,87.398);
  wheel.rotation.x = quarter;
  g.add(wheel);
  for (let i=0; i<3; i++) plate('oxide',manual,7.391,87.398,.317,.031,.023).rotation.y=i*Math.PI/3;
  for (const d of sides) {
    plate('slate',manual+.392*d,7.39,87.402,.117,.158,.479);
    plate('edge',manual+.392*d,7.362,87.38,.131,.112,.117);
  }
  plate('steel',manual,7.324,87.38,.703,.048,.052);
  plate('oxide',manual+.292,7.318,87.379,.079,.058,.113);
  face('black',manual,7.411,87.75,1.074,.118,.238,.021);

  // Longitudinal pump shaft. The motor sits behind the volute, with its
  // bolted inspection cover and condition sensors facing the service aisle.
  const pump = 11.97;
  turned('y','plate',pump,8.465,87.36,.796,1.435,24);
  turned('y','edge',pump,7.734,87.36,.777,.148,24);
  turned('y','slate',pump,7.635,87.36,.661,.141,24);
  turned('y','steel',pump,7.548,87.36,.513,.094,24);
  turned('y','black',pump,7.494,87.36,.369,.082,24);
  turned('y','edge',pump,7.455,87.36,.272,.065,24);
  turned('y','plate',pump,7.422,87.36,.223,.065,8);
  for (let i=0; i<16; i++) {
    const a=i*Math.PI/8;
    turned('y','black',pump+.707*Math.cos(a),7.649,87.36+.707*Math.sin(a),.037,.086,6);
    if (i%2===0) {
      plate('plate',pump+.452*Math.cos(a),7.477,87.36+.452*Math.sin(a),.167,.094,.089).rotation.y=-sx*a;
    }
  }
  turned('y','steel',pump,9.767,87.36,.546,1.358,20);
  for (let i=0;i<9;i++) turned('y','plate',pump,9.342+i*.107,87.36,.612,.049);
  turned('y','oxide',pump,10.317,87.36,.567,.117);
  for (const d of sides) {
    plate('slate',pump+d*.45,8.96,86.541,.269,2.52,.693);
    plate('edge',pump+d*.45,8.96,86.278,.4,2.74,.112);
  }

  // Closed cooling circuit. The plate heat exchanger lies along the
  // aisle, with paired headers running back to the motor water jacket.
  plate('steel',14.34,8.141,86.133,3.679,.42,.166);
  face('slate',14.537,8.075,86.963,2.905,.942,1.107,.114);
  plate('black',14.537,7.588,86.974,2.628,.067,.897);
  for (let i=0;i<26;i++) {
    const x=13.331+i*.096;
    plate('edge',x,7.556,86.974,.033,.093,.806);
  }
  for (const d of sides) {
    const x=14.537+d*1.229;
    plate('steel',x,8.141,86.392,.27,.57,.434);
    plate('slate',x,7.482,86.977,.236,.115,.979);
    for (const z of [86.576,87.318]) turned('y','edge',x,7.405,z,.049,.074,6);
    const z=87.713+d*.138;
    const coolant = d < 0 ? blue : material('edge');
    turned('x','steel',14.54,7.743,z,.078,2.601).material = coolant;
    for (const u of [13.7,14.96,15.41]) turned('x','slate',u,7.743,z,.092,.109,12);
    const port = 8.05 + d*.166;
    hose(coolant,.075,[15.76,7.743,z],[15.98,7.743,z],[16.032,port,z],
      [16.032,port,87.239],[15.83,port,87.239]);
    const y=9.72+d*.29;
    hose(coolant,.075,[13.261,7.743,z],[13.109,7.743,z],[13.004,8.023,z],
      [13.004,y,87.42+d*.165],[12.449,y,87.42+d*.165]);
  }
  // Rear distribution cabinet, protected feeder cables and junction boxes.
  face('slate', 9.72, 9.92, 87.7, 2.835, 1.014, 3.074, .167);
  for (const x of [9.04,10.399]) {
    face('steel',x,9.382,87.737,1.245,.097,2.731,.077);
    for (let i=0;i<5;i++) plate('black',x,9.317,88.345+i*.115,.872,.057,.047);
    face('black',x,9.311,87.752,.94,.073,.62,.044);
    for (let i=0; i<5; i++) {
      plate('plate',x-.328+i*.163,9.253,87.745,.132,.093,.49);
      plate(i===0?'hot':'ion',x-.328+i*.163,9.195,87.855,.071,.034,.034);
    }
  }
  for (const d of sides) {
    const y=9.595+d*.133;
    const cable = material('black');
    hose(cable,.065,[10.414,y,89.118],[11.373,y,89.119],[11.83,y,88.74],[11.83,y,87.889]);
    hose(cable,.04,[10.42+d*.12,8.094,88.096],[10.42+d*.12,8.484,88.282],
      [10.604+d*.12,8.751,88.758],[10.604+d*.12,9.547,88.766]);
    hose(cable,.042,[10.858,y,89.023],[12.62,y,89.061],
      [13.63,y,88.786],[13.63,9.084,88.786]);
  }

  // Remote terminal and hard-wired trip. Screen, skid identifier and
  // guarded override placard share one service plane with the walk overlays.
  face('slate',9,7.94,88.31,1.661,1.044,1.231,.105);
  face('edge',9,7.414,88.31,1.65,.096,.978,.065);
  face('black',9,7.372,88.31,1.581,.042,.871,.029);
  for (const x of [8.44,9.56]) plate('steel',x,7.936,89.095,.17,.433,.474);
  for (let i=0;i<6;i++) plate(i<3?'ion':'plate',8.54+i*.128,7.391,87.755,.076,.056,.042);
  turned('y','black',9.492,7.414,87.749,.078,.086);
  turned('y','oxide',9.492,7.358,87.749,.056,.061);
}

export function support(g) {
  freight(g);
  coldStores(g);
  aidStation(g,{white,blue,amber});
  workshop(g);
  for (const [x,y] of layout.pumpAxes) feedSkid(g,x,y);
}

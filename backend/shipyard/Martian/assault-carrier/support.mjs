import { CatmullRomCurve3, Mesh, TorusGeometry, TubeGeometry, Vector3 } from 'three';
import { block, drum, loft, material } from '../battlecruiser-precursor/forms.mjs';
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

function container(g, x, y, z, face, row, level) {
  // Twist-lock corners carry the stack load past the removable cargo door.
  const front = y - face * 1.49, trim = level ? 'plate' : 'cream';
  fascia(g, 'steel', x, y, z, 3.12, 2.94, .92, .13);
  fascia(g, 'black', x, front, z, 2.92, .08, .8, .12);
  fascia(g, trim, x, front - face*.05, z, 2.56, .06, .63, .08);
  for (const side of sides) {
    for (const end of sides) {
      block(g, 'edge', x + side*1.41, y + end*1.35, z, .21, .26, .98);
      block(g, 'black', x + side*1.41, y + end*1.485, z, .11, .02, .23);
    }
    block(g, row % 2 ? 'oxide' : 'edge', x + side*1.04, y, z, .14, 3.12, .96);
    block(g, 'slate', x + side*1.04, front - face*.09, z, .21, .06, .22);
    block(g, 'edge', x + side*1.04, front - face*.13, z, .12, .04, .14);
    for (let r=0; r<3; r++) {
      block(g, 'steel', x + side*(.5 + .14*r), front-face*.09, z, .07, .027, .47);
    }
  }
  block(g, 'black', x, front-face*.09, z, .66, .065, .31);
  block(g, 'cream', x, front-face*.13, z, .46, .025, .16);
  for (let r=0; r<8; r++) block(g, 'slate', x-.19+.042*r, front-face*.145, z, r % 3 ? .024 : .012, .012, .12);
  block(g, level ? 'hot' : 'ion', x+.26, front-face*.13, z+.08, .034, .03, .055);
}

function freight(g) {
  for (const side of sides) {
    const center = side * 9.65;
    // The outboard bulkhead carries spare cargo restraints and a roller stop.
    const wall = side * 19.38;
    block(g, 'slate', wall, -8, 91.86, .54, 6.32, 3.72);
    block(g, 'black', wall-side*.29, -8, 91.65, .16, 3.73, 3.22);
    for (let i=0; i<9; i++) {
      block(g, 'plate', wall-side*.4, -8, 90.46+i*.278, .14, 3.22, .245);
    }
    block(g, 'oxide', wall-side*.48, -8, 91.67, .13, .56, 2.78);
    block(g, 'lamp', wall-side*.47, -8, 93.21, .16, 3.17, .078);
    for (const s of sides) {
      block(g, 'black', wall-side*.49, -8+s*2.34, 91.51, .53, .86, 2.91);
      for (let i=0; i<5; i++) {
        const z=90.42+.52*i;
        block(g, 'steel', wall-side*.77, -8+s*2.34, z, .27, .73, .45);
        block(g, 'edge', wall-side*.92, -8+s*2.34, z, .08, .37, .074);
      }
      block(g, 'steel', wall-side*.64, -8+s*.83, 90.43, .46, .69, .86);
      drum(g, 'black', wall-side*.98, -8+s*.83, 90.53, .27, .35, 12).rotation.y=quarter;
      panel(g, amber, wall-side*1.16, -8+s*.83, 90.53, .05, .36, .066);
    }
    block(g, 'slate', center, -8.2, 90.035, 13.7, 11.37, .07);
    for (const y of [-6.54,-9.44]) {
      block(g, 'oxide', center, y, 90.09, 13.7, .17, .04);
      // The transfer crane travels along tracks flanking the loading aisle.
      block(g, 'steel', center, y, 93.52, 13.7, .22, .43);
      block(g, 'edge', center, y, 93.31, 13.7, .38, .09);
    }
    // Removable tread plates give a secure footing between the roller tracks.
    for (let i=0; i<14; i++) {
      const x = side * (3.28 + i * .98);
      block(g, 'black', x, -8, 90.085, .94, 1.13, .04);
      for (let k=-2; k<=2; k++) {
        block(g, 'steel', x+k*.17, -8, 90.112, .086, .9, .019);
      }
    }
    // Recessed cargo rollers and inset low light along the transfer aisle.
    for (const s of sides) {
      block(g, 'black', center, -8+s*.8, 90.077, 13.66, .38, .038);
      for (let i=0; i<28; i++) {
        const x = side*(3.06+i*.49);
        drum(g, 'edge', x, -8+s*.8, 90.095, .045, .31, 8).rotation.x=quarter;
        if (i%3 === 0) block(g, 'ion', x, -8+s*1.28, 90.094, .35, .043, .03);
      }
      block(g, 'black', center, -8+s*1.12, 93.64, 13.7, .24, .19);
      for (let i=0; i<5; i++) {
        block(g, 'lamp', side*(4.52+2.56*i), -8+s*1.12, 93.53, 2.34, .1, .025);
      }
    }
    const crane = side * (side > 0 ? 12 : 6);
    block(g, 'oxide', crane, -8, 93.1, 1.32, 3.38, .34);
    for (const s of sides) {
      block(g, 'steel', crane+s*.52, -8, 92.93, .18, 3.27, .16);
      for (const k of sides) {
        block(g, 'edge', crane+s*.34, -8+k*1.39, 92.74, .19, .28, .49);
        block(g, 'black', crane+s*.34, -8+k*1.27, 92.53, .22, .39, .12);
      }
    }
    block(g, 'black', crane, -8, 92.84, .88, .9, .22);
    block(g, 'hot', crane, -8, 92.71, .52, .26, .06);
    for (const face of sides) {
      const y = -8 + face * 3.71;
      for (let i = 0; i < 4; i++) {
        const x = side * (4.61 + 3.35 * i);
        const count = 1 + ((i + (face === side ? 1 : 0)) % 3);
        for (let j = 0; j < count; j++) {
          const z = 90.56 + .98 * j;
          container(g, x, y, z, face, i, j);
        }
      }
    }
  }
}

function coldStores(g) {
  for (const y of [5.85,12.32]) {
    // Gasketed cold lockers, separate compressor grilles and lever latches.
    block(g, 'slate', -9.6, y, 90.07, 13.2, 3.69, .14);
    for (let i = 0; i < 5; i++) {
      const x = -4.4 - i * 2.6;
      panel(g, white, x, y, 91.65, 2.5, 3.31, 3.12);
      block(g, 'black', x, y - 1.66, 91.48, 2.32, .11, 2.46);
      panel(g, blue, x, y - 1.74, 91.48, 2.18, .12, 2.32);
      for (const s of sides) {
        block(g, 'steel', x-.98, y-1.81, 91.47+s*.78, .26, .12, .19);
        block(g, 'slate', x, y+s*.95, 90.29, 2.48, .14, .18);
      }
      for (let n=0; n<4; n++) block(g, 'black', x, y-1.66, 92.8+n*.084, 2.06, .08, .042);
      block(g, 'edge', x + .81, y - 1.89, 91.41, .12, .23, .84);
      block(g, 'ion', x, y - 1.69, 92.93, 1.85, .09, .09);
      for (let j = 0; j < 3; j++) {
        panel(g, white, x - .14, y - 1.81, 91.74, .94, .035, .083).rotation.y = j * Math.PI / 3;
        block(g, 'slate', x, y + .7 * (j - 1), 93.23, 1.79, .42, .07);
      }
    }
  }
}

function workshop(g) {
  // Wall benches with tool boards, drawer chests and strip lighting.
  for (const x of [5.2,9.6,14]) {
    block(g, 'black', x, 13.84, 91.41, 4.26, .4, 2.82);
    block(g, 'edge', x, 13.13, 91.04, 4.29, 1.76, .16);
    block(g, 'lamp', x, 13.6, 92.68, 3.87, .18, .11);
    for (const s of sides) {
      block(g, 'oxide', x + s * 1.43, 13.15, 90.48, 1.17, 1.58, .96);
      for (const h of [.28,.57,.86]) {
        block(g, 'steel', x + s * 1.43, 12.31, 90 + h, .88, .11, .08);
      }
    }
    for (let i = 0; i < 6; i++) {
      const a = x - 1.48 + i * .59;
      const length = .88 - i * .08;
      block(g, 'edge', a, 13.59, 92.28 - length / 2, .09, .13, length);
      block(g, 'oxide', a, 13.59, 92.26, .39, .16, .14);
    }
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
    drum(g, 'steel', x, 6.21, 91.78, .13, .45, 10, .41);
    drum(g, 'plate', x, 6.21, 91.32, 1.04, .32, 12);
    drum(g, 'black', x, 6.21, 91.49, .59, .03, 12);
  }
}

// Engineering is a control room and a set of feed skids. The single reactor
// is at the 30 m station in the central thrust frame, outside this room.
function propulsionControl(g) {
  // A single wide panel spans the console. Live telemetry overlays the
  // recessed dark face in the walk view. The aft service aisle stays clear.
  fascia(g, 'slate', 0, 10.56, 87.82, 7.7, .83, 3.64, .39);
  fascia(g, 'edge', 0, 10.12, 88.18, 7.13, .12, 2.39, .15);
  fascia(g, 'black', 0, 10.055, 88.18, 6.96, .11, 2.28, .1);
  block(g, 'steel', 0, 10.22, 89.52, 6.87, .88, .27);
  block(g, 'lamp', 0, 9.76, 89.48, 5.69, .06, .075);
  for (const side of sides) {
    const x=side*1.76;
    // Hinged underfloor access to the console harness.
    block(g,'slate',x,8.35,86.04,3.43,3.45,.08);
    block(g,'edge',x,6.79,86.081,3.19,.051,.015);
    for (const s of sides) {
      block(g,'black',x+s*1.05,7.68,86.082,.69,1.37,.017);
      for (let i=0; i<12; i++) {
        block(g,'steel',x+s*1.05,7.12+i*.1,86.096,.57,.055,.016);
      }
    }
    for (const h of [86.49,87.65,88.86]) {
      fascia(g, 'plate', 3.72*side, 10.13, h+.09, .37, .33, 1.1, .088);
      block(g, 'oxide', 3.72*side, 9.95, h+.09, .21, .065, .69);
    }
    // Recessed knee well and angled input shelf beneath each half of the display.
    for (const s of sides) {
      block(g, 'slate', x+s*1.37, 9.67, 86.48, .38, 1.4, .96);
      fascia(g, 'plate', x+s*1.37, 8.94, 86.46, .32, .09, .8, .05);
      for (let i=0; i<6; i++) block(g, 'black', x+s*1.37, 8.89, 86.28+i*.056, .24, .03, .023);
    }
    block(g, 'black', x, 9.45, 86.95, 3.43, 1.24, .22);
    block(g, 'edge', x, 8.84, 86.96, 3.44, .09, .14);
    block(g, 'oxide', x, 8.78, 86.96, 2.85, .04, .046);
    block(g, 'plate', x, 9.54, 87.09, 3.14, .85, .07).rotation.x=.14;
    for (const s of sides) {
      block(g, 'black', x+s*.58, 9.56, 87.145, 1.01, .64, .04).rotation.x=.14;
      for (let i=0; i<6; i++) {
        const xx=x+s*(.19+i*.151);
        const yy=9.49+.16*Math.sin(i*2+side);
        block(g,'edge',xx,9.53,87.173,.033,.51,.012).rotation.x=.14;
        block(g, i%3 ? 'plate' : 'hot', xx, yy, 87.2+(yy-9.53)*.14, .108, .104, .068);
        block(g,'ion',xx,9.78,87.216,.078,.022,.014);
      }
      for (let i=0; i<3; i++) {
        drum(g, i === 2 ? 'oxide' : 'steel', x+s*1.31, 9.3+i*.22, 87.16+i*.033, .079, .14, 12);
        block(g,'cream',x+s*1.31,9.26+i*.22,87.235+i*.033,.022,.047,.009);
      }
    }
    // Braced pedestal seats with a captive foot bar and split shoulder pads.
    drum(g, 'slate', x, 8.05, 86.1, .51, .2, 12, .35);
    drum(g, 'edge', x, 8.05, 86.35, .13, .47, 12);
    fascia(g, 'steel', x, 8.05, 86.58, .91, .85, .19, .065);
    fascia(g, 'black', x, 8.05, 86.72, .84, .78, .18, .072);
    fascia(g, 'plate', x, 7.64, 87.02, .83, .15, .92, .15).rotation.x += .12;
    fascia(g, 'black', x, 7.54, 87.11, .59, .13, .53, .085).rotation.x += .12;
    block(g,'oxide',x,7.46,87.12,.44,.045,.081).rotation.x=.12;
    for (let i=0; i<4; i++) {
      block(g,'steel',x,7.482-.007*i,86.948+.043*i,.35,.045,.022);
    }
    for (const s of sides) {
      block(g,'edge',x+s*.324,7.55,87.01,.042,.068,.61).rotation.x=.12;
      drum(g,'black',x+s*.419,7.66,86.68,.093,.086,12).rotation.y=quarter;
      drum(g,'edge',x+s*.463,7.66,86.68,.054,.026,8).rotation.y=quarter;
      block(g, 'steel', x+s*.42, 7.96, 86.8, .097, .12, .47);
      block(g, 'black', x+s*.42, 8, 87.05, .14, .59, .09);
      block(g, 'steel', x+s*.3, 8.38, 86.34, .075, .075, .36);
    }
    drum(g, 'edge', x, 8.38, 86.18, .047, .69, 10).rotation.y=quarter;
  }
}

// Pressure indication at the valve itself still works if the board is dark.
function isolationValve(g, x, y, face, z) {
  function shaft(finish, offset, r, depth) {
    drum(g,finish,x,y-face*offset,z,r,depth,16).rotation.x=quarter;
  }
  shaft('black', .23, .221, .28);
  shaft('edge', .42, .147, .22);
  shaft('steel', .55, .079, .15);
  const wheel = new Mesh(new TorusGeometry(.29,.036,6,24), material('oxide'));
  wheel.position.set(x,y-face*.62,z);
  wheel.rotation.x=quarter;
  g.add(wheel);
  for (let i=0; i<3; i++) {
    block(g,'oxide',x,y-face*.62,z,.57,.044,.038).rotation.y=i*Math.PI/3;
  }
  shaft('edge', .64, .081, .08);
  drum(g,'steel',x,y,z+.36,.048,.35,10);
  z+=.66;
  shaft('slate',.083,.213,.23);
  shaft('edge',.21,.191,.054);
  shaft('cream',.244,.166,.021);
  for (let i=-4; i<=4; i++) {
    const a=i*Math.PI/6;
    block(g,i===4?'oxide':'black',x+.136*Math.sin(a),y-.26*face,z+.136*Math.cos(a),
      .014,.013,.036).rotation.y=a;
  }
  block(g,'oxide',x+.04,y-face*.275,z+.047,.015,.024,.158).rotation.y=.7;
}

// Each CO₂ vessel is below the deck on its own axis. Distinct jacketed
// supply and smaller return paths run through the pumps to the outer risers.
function manifold(g, x, y) {
  const side=Math.sign(x), face=Math.sign(y);
  const valveY=y;
  block(g, 'slate', side*9.61, y, 86.066, 10.46, 2.52, .132);
  // The inboard service frame carries the gauge cluster, nameplate and manual isolation.
  for (const end of [4.42,7.48]) {
    block(g, 'black', side*end, y, 87.62, .24, 1.04, 3.24);
    block(g, 'edge', side*end, y-face*.55, 87.66, .16, .091, 3.06);
    for (const h of [86.26,88.19,89.05]) block(g, 'oxide', side*end, y-face*.58, h, .24, .12, .23);
  }
  // The skid's inboard edge doubles as a zero-g handhold in the cross aisle.
  const rim=side*4.29;
  block(g, 'steel', rim, y, 87.64, .068, .93, 2.99);
  for (const z of [86.79,88.51]) {
    block(g, 'black', rim-side*.04, y, z, .041, .71, .78);
    for (let i=-3; i<=3; i++) block(g, 'plate', rim-side*.073, y, z+i*.09, .048, .66, .036);
  }
  for (const z of [87.28,88.02]) block(g,'edge',rim-side*.1,y,z,.21,.095,.096);
  drum(g,'oxide',rim-side*.19,y,87.65,.045,.82,10);
  fascia(g, 'plate', side*5.95, y+face*.4, 87.65, 3.05, .35, 3.09, .17);
  fascia(g, 'black', side*5.95, y+face*.205, 87.68, 2.8, .08, 2.81, .12);
  for (const z of [86.36,87.03]) {
    drum(g, 'edge', side*6.8, valveY, z, .114, 4.6, 12).rotation.y=quarter;
    for (const xx of [4.95,6.31,7.27,8.08]) {
      drum(g,'slate',side*xx,valveY,z,.157,.14,12).rotation.y=quarter;
    }
  }
  for (const xx of [5.36,6.54]) {
    drum(g, 'steel', side*xx, valveY, 86.82, .154, 1.21, 12);
    drum(g, 'edge', side*xx, valveY, 87.19, .249, .38, 10);
    isolationValve(g, side*xx, valveY, face, 87.19);
    for (const h of [86.48,86.88]) drum(g,'oxide',side*xx,valveY,h,.17,.084,12);
  }
  fascia(g, 'edge', side*5.95, face*7.83, 88.55, 2.88, .49, .62, .07);
  fascia(g, 'black', side*5.95, face*7.58, 88.55, 2.79, .095, .55, .042);
  block(g, 'lamp', side*5.95, face*7.74, 88.21, 2.51, .11, .036);
  // Tank penetrations and quick-disconnect flanges.
  for (const [dy,h,r] of [[0,87.2,.29],[.68,88.52,.18]]) {
    const line=y+face*dy;
    drum(g,'black',x,line,86.2,r+.13,.29,16);
    drum(g,'steel',x,line,(h+86.19)/2,r,h-86.19,16).material=jacket;
    drum(g,'edge',x,line,h,r+.04,.4,12);
    for (const offset of [.49,h-86.35]) drum(g,'edge',x,line,86+offset,r+.05,.094,16);
    const end=side*14.31;
    drum(g,'steel',side*11.69,line,h,r,5.38,16).rotation.y=quarter;
    for (const xx of [9.51,10.09,13.09,13.59]) {
      drum(g,'slate',side*xx,line,h,r+.057,.126,16).rotation.y=quarter;
      drum(g,'edge',side*(xx+.058),line,h,r+.065,.054,16).rotation.y=quarter;
    }
    drum(g,'steel',end,line,(h+86.13)/2,r,h-86.13,16);
    drum(g,'edge',end,line,h,r+.038,.38,12);
    drum(g,'black',end,line,86.21,r+.11,.32,16);
    drum(g,'oxide',end,line,86.61,r+.015,.2,16);
  }
  // Radial pump and motor ribs. Cables stay within the protected equipment bay.
  drum(g,'plate',side*11.66,y,87.2,.54,2.44,16).rotation.y=quarter;
  for (let i=0; i<10; i++) {
    drum(g,i===1?'oxide':'edge',side*(10.68+.214*i),y,87.2,.602,.083,16).rotation.y=quarter;
  }
  for (const xx of [10.72,12.6]) {
    block(g,'steel',side*xx,y,86.43,.33,.94,.65);
    block(g,'edge',side*xx,y,86.23,.66,1.14,.18);
  }
  for (const offset of [0,.12]) {
    pipe(g, material('black'),.051,[
      [side*(11.45+offset),y,87.72], [side*(11.45+offset),y,88.06],
      [side*10.27, y-face*(.55+offset), 88.17], [side*8.95,y-face*(.65+offset),88.85],
      [side*7.46,y,89.08],
    ]);
  }
  block(g,'black',side*9.68,y,89.29,10.82,1.65,.23);
  block(g,'lamp',side*9.65,y-face*.74,89.15,10.5,.085,.048);
  // Protective guard with a gap for the two manual shutoffs.
  for (const yy of [y-face*1.24,y+face*1.24]) {
    for (const xx of [8.14,11.34,14.54]) drum(g,'steel',side*xx,yy,86.56,.061,1.09,10);
    for (const z of [86.58,87.08]) drum(g,'edge',side*11.34,yy,z,.053,6.43,10).rotation.y=quarter;
    for (const xx of [8.35,11.34,14.33]) drum(g,'oxide',side*xx,yy,87.08,.059,.46,10).rotation.y=quarter;
  }
}

function switchgear(g, x, face) {
  const at = offset => face*(12.2+offset);
  fascia(g,'slate',x,at(1.11),87.78,2.75,2.17,3.56,.18);
  fascia(g,'black',x,at(.019),87.82,2.55,.096,3.19,.16);
  for (const sign of sides) {
    const a=x+sign*.62;
    fascia(g,'plate',a,at(-.055),87.82,1.15,.12,2.98,.084);
    block(g,'black',a,at(-.13),87.91,.97,.047,1.82);
    for (let i=0; i<6; i++) {
      const z=87.17+i*.29;
      block(g,'steel',a,at(-.17),z,.91,.08,.26);
      block(g,'edge',a+sign*.2,at(-.24),z,.22,.093,.056);
      block(g,i === 0 ? 'hot' : 'ion',a-sign*.28,at(-.22),z,.066,.025,.044);
    }
    for (let i=0; i<4; i++) block(g,'black',a,at(-.126),86.47+i*.09,.8,.045,.037);
    block(g,'edge',a,at(-.14),89.06,.74,.04,.16);
  }
}

function engineering(g) {
  propulsionControl(g);
  for (const [x,y] of layout.tankAxes) manifold(g,x,y);
  for (const face of sides) for (const side of sides) {
    for (const offset of [5.73,8.53,11.33,14.13]) switchgear(g,side*offset,face);
    // Conduits at the overhead visibly link each skid with the switchgear.
    // Route in pairs to leave open headroom over the central access path.
    for (const sign of sides) {
      const x = side*(8.95+sign*.22);
      drum(g,sign>0?'oxide':'steel',x,10.12*face,89.51,.138,5.78,10).rotation.x=quarter;
      for (const d of [7.4,8.6,9.8,11,12.2]) drum(g,'edge',x,d*face,89.51,.165,.12,10).rotation.x=quarter;
    }
    block(g,'black',side*9.65,face*4.21,89.6,12.58,.49,.24);
    for (const i of [0,1,2,3]) {
      const x=side*(5.02+3.07*i);
      block(g,'lamp',x,face*4.21,89.46,2.64,.19,.05);
      block(g,'plate',x,face*4.21,86.028,2.99,1.37,.048);
      for (const sign of sides) {
        block(g,'steel',x,face*4.21+sign*.56,86.055,2.79,.038,.015);
        block(g,'ion',x-1.23,face*4.21+sign*.56,86.07,.25,.04,.021);
      }
    }
    // Amber diagonal bands identify the equipment-side limit of the aisle.
    for (let i=0; i<28; i++) {
      panel(g,amber,side*(4.39+i*.39),face*6.55,86.025,.125,.35,.034,.53);
    }
    for (const i of [-1,1]) {
      const x=side*(17.34+i*.25);
      drum(g,i>0?'slate':'steel',x,face*4,89.27,.225,8,12).rotation.x=quarter;
      for (const d of [1,3,5,7]) drum(g,'edge',x,face*d,89.27,.247,.21,12).rotation.x=quarter;
    }
    block(g,'steel',side*17.35,face*7.93,87.72,1.08,.41,3.42);
    block(g,'oxide',side*17.35,face*7.68,88.84,.92,.14,.33);
    // Full-height electrical bus distribution housed along the wall.
    for (const y of [1.19,3.61,6.03]) {
      block(g,'slate',side*18.83,face*y,87.84,1.63,2.31,3.68);
      block(g,'plate',side*17.99,face*y,87.9,.14,2.19,3.18);
      for (const z of [86.62,88.74]) {
        block(g,'black',side*17.9,face*y,z,.08,1.96,.54);
        for (const dh of [-.15,0,.15]) block(g,'steel',side*17.84,face*y,z+dh,.09,1.82,.069);
      }
      block(g,'hot',side*17.9,face*y,88.27,.08,1.26,.038);
    }
  }
  // Stowed diagnostic tools opposite the main console.
  for (const side of sides) {
    const x=side*1.96;
    fascia(g,'black',x,-13.51,87.64,3.67,1.79,3.28,.27);
    fascia(g,'plate',x,-12.6,87.84,3.35,.18,2.59,.19);
    block(g,'edge',x,-12.06,87.03,3.63,1.17,.11);
    block(g,'lamp',x,-12.41,88.94,2.91,.12,.084);
    for (const offset of [-1,0,1]) {
      block(g,'steel',x+offset*1.08,-12.24,86.45,1.01,1.17,.9);
      for (let j=0;j<3;j++) block(g,'edge',x+offset*1.08,-11.59,86.24+j*.26,.72,.14,.062);
      const a=x+offset*.89;
      fascia(g,'black',a,-12.42,87.96,.72,.17,1.19,.089);
      block(g,'ion',a,-12.32,88.26,.53,.05,.21);
      for (const s of sides) {
        drum(g,'steel',a+s*.15,-12.31,87.92,.094,.12,10).rotation.x=quarter;
        pipe(g,material(s>0?'oxide':'black'),.032,[
          [a+s*.15,-12.26,87.92],[a+s*.15,-12.06,87.72],[a+s*.29,-12.04,87.39],
          [a+s*.38,-12.26,87.55],[a+s*.38,-12.45,88.1],
        ]);
      }
    }
  }
}

export function support(g) {
  freight(g);
  coldStores(g);
  workshop(g);
  engineering(g);
}

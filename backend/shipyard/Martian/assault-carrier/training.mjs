import { CylinderGeometry, Mesh, MeshStandardMaterial, PlaneGeometry, RingGeometry, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { block, drum, loft, material } from '../battlecruiser-precursor/forms.mjs';
import layout from './layout.json' with { type: 'json' };

const sides = [-1, 1];
const briefing = layout.briefingDeck, gym = 126;

// Keep the panel finish off the rubber, upholstery and woven restraints.
const mat = new MeshStandardMaterial({ name: 'Exercise mat', color: 0x576578, roughness: .92 });
const tread = new MeshStandardMaterial({ name: 'Belt rubber', color: 0x293341, roughness: .9 });
const bolster = new MeshStandardMaterial({ name: 'Graphite bolster', color: 0x455366, roughness: .84 });
const webbing = new MeshStandardMaterial({ name: 'Safety webbing', color: 0xcf5a31, roughness: .91 });

const film = new PlaneGeometry();
function stripe(g, finish, x, y, z, width, depth, yaw = 0) {
  const part = new Mesh(film, finish.isMaterial ? finish : material(finish));
  part.position.set(x,y,z);
  part.scale.set(width,depth,1);
  part.rotation.z = yaw;
  part.userData.walkSurface = true;
  g.add(part);
}

// Let the mounting plate take the collision for the trim on its face.
function trim(g, finish, ...dimensions) {
  const part = block(g, finish, ...dimensions);
  part.userData.walkSurface = true;
  return part;
}

const padding = new RoundedBoxGeometry(1, 1, 1, 1, .11);
function pad(g, finish, x, y, z, width, depth, height) {
  const mesh = new Mesh(padding, finish.isMaterial ? finish : material(finish));
  mesh.position.set(x, y, z);
  mesh.scale.set(width, depth, height);
  g.add(mesh);
  return mesh;
}

function ring(g, finish, x, y, z, r, width, vertical = false) {
  const mesh = new Mesh(new RingGeometry(r - width, r, 48), material(finish));
  mesh.position.set(x, y, z);
  if (vertical) mesh.rotation.x = -Math.PI / 2;
  mesh.userData.walkSurface = true;
  g.add(mesh);
  return mesh;
}

// Two squad rooms face the ventral bulkhead. The large plot shows the
// approach tracks and the two side panels carry the squad status strips.
function tacticalDisplay(g, x) {
  const z = briefing + 1.93;
  block(g, 'steel', x, -14.21, z, 11.38, .62, 3.38);
  block(g, 'black', x, -13.85, z, 6.7, .12, 2.96);
  for (const s of sides) {
    block(g, 'oxide', x + 3.49*s, -13.81, z, .15, .33, 3.35);
    block(g, 'black', x + 4.54*s, -13.85, z, 1.76, .12, 2.96);
    block(g, 'hot', x + 4.54*s, -13.77, z + 1.16, 1.43, .05, .05);
    for (let i = 0; i < 6; i++) {
      const h = z + .83 - i*.37;
      block(g, 'ion', x + 5.13*s, -13.77, h, .13, .04, .13);
      block(g, 'plate', x + 4.34*s, -13.77, h, 1.1, .04, .14);
      const length = .35 + ((i*3 + s + 1) % 7)*.11;
      block(g, 'edge', x + (4.89 - length/2)*s, -13.74, h, length, .025, .06);
    }
    block(g, 'plate', x + 5.59*s, -14.01, briefing + 1.76, .3, .98, 3.52);
    block(g, 'oxide', x + 5.59*s, -13.49, z + .38, .29, .08, .58);
  }
  for (let i = -5; i <= 5; i++) block(g, 'slate', x + i*.55, -13.78, z, .016, .02, 2.68);
  for (let i = -2; i <= 2; i++) block(g, 'slate', x, -13.78, z + i*.55, 6.4, .02, .016);
  for (const r of [.31, .71, 1.19]) ring(g, 'ion', x - .55, -13.747, z, r, .019, true);
  for (const s of sides) {
    block(g, 'edge', x + .7, -13.73, z + s*.42, 3.4, .02, .025).rotation.y = -s*.32;
    for (let i = 0; i < 3; i++) {
      block(g, 'hot', x + 1.8 - i*.76, -13.7, z + s*(.78 - i*.25), .13, .036, .13).rotation.y = .785;
    }
  }
  block(g, 'lamp', x - .55, -13.69, z, .17, .04, .17).rotation.y = .785;

  // Waist-high plotting table, with a broad knee recess under the rim.
  const y = -10.88;
  loft(g, 'steel', [
    [0,0,0,1.8,.75,.28], [.17,0,0,1.8,.75,.28],
    [.35,0,0,1.37,.43,.16], [.83,0,0,1.37,.43,.16],
    [1,0,0,2.16,.92,.33],
  ]).position.set(x,y,briefing);
  loft(g, 'edge', [[1,0,0,2.16,.92,.33],[1.09,0,0,2.16,.92,.33]]).position.set(x,y,briefing);
  block(g, 'black', x, y, briefing + 1.1, 3.63, 1.58, .04);
  for (const r of [.23, .44, .68]) ring(g, 'ion', x, y, briefing + 1.125, r, .014);
  block(g, 'edge', x, y, briefing + 1.13, 3.28, .02, .01, -.31);
  for (const s of sides) {
    block(g, 'oxide', x + s*1.49, y + .92, briefing + 1.02, .57, .04, .13);
    const bx = x + 1.45*s;
    bar(g,'steel',.033,[bx-.49,y+.989,briefing+.91],[bx+.49,y+.989,briefing+.91]);
    for (const t of sides) {
      bar(g,'edge',.029,[bx+.436*t,y+.561,briefing+.987],[bx+.436*t,y+.989,briefing+.912]);
      for (let j=0; j<3;j++) {
        const a = bx+t*(.052+j*.111);
        block(g,'plate',a,y+.413,briefing+1.126,.093,.271,.016);
        block(g,j===1 ? 'hot' : 'ion',a,y+.473,briefing+1.136,.041,.061,.008);
      }
    }
    for (let j=0;j<7;j++) {
      const b = y-.481+j*.098;
      block(g,'slate',bx,b,briefing+1.124,.471,.067,.016);
      const length = .317 + .138*Math.sin(j*.88);
      block(g,'ion',bx+.227-length/2,b,briefing+1.136,length,.017,.009);
    }
    for (let i = 0; i < 3; i++) {
      block(g, 'hot', x + s*(.48 + i*.42), y - s*(.16 + i*.13), briefing + 1.14, .084, .084, .02, .785);
    }
  }
}

// Standing teams compare the approach track on their way between the
// simulators and briefing rooms. Keep the two shutter slots at y = ±3 clear.
function planningTable(g, side, end) {
  const x = side*2.65, y = end*2.12, z = briefing;
  loft(g,'steel',[
    [0,0,0,1.09,.52,.15],[.15,0,0,1.09,.52,.15],
    [.31,0,0,.89,.35,.09],[.84,0,0,.89,.35,.09],
    [1,0,0,1.19,.606,.14],[1.085,0,0,1.19,.606,.14],
  ]).position.set(x,y,z);
  block(g,'black',x,y,z+1.095,2.243,1.047,.02);
  // Range circles and a pair of illuminated course fixes. The chart
  // markings share the glass with a bank of guarded keys on each side.
  for (const r of [.175,.32,.454]) ring(g,'ion',x,y,z+1.106,r,.01);
  trim(g,'edge',x,y,z+1.106,1.47,.012,.002,side*end*.435);
  for (const s of sides) {
    trim(g,'hot',x+s*.544,y+s*side*end*.253,z+1.107,.078,.078,.004,Math.PI/4);
    const u = x+s*.953;
    for (let i=-2;i<=2;i++) {
      const v = y+i*.177;
      trim(g,'plate',u,v,z+1.119,.284,.142,.028);
      trim(g,i ? 'edge' : 'hot',u,v,z+1.134,.163,.028,.002);
    }
    // A grab rail is set off the front lip above the knee recess.
    const a = x+s*.782, b = y-end*.671;
    for (const t of sides) block(g,'oxide',a+t*.258,y-end*.616,z+1.029,.061,.14,.099);
    bar(g,'edge',.023,[a-.28,b,z+1.029],[a+.28,b,z+1.029]);
    block(g,'slate',x+s*.389,y-end*.351,z+.574,.723,.021,.414);
    for (let j=-1;j<=1;j++) trim(g,'black',x+s*.389,y-end*.368,z+.574+j*.067,.499,.015,.031);
  }
}

// Both shoulder belts follow the slope of the backrest into the cam lock.
// The handhold behind the stowed tray is reachable from the next row.
function seatHarness(g, x, y, z) {
  for (const s of sides) {
    block(g, 'black', x+s*.132, y+.119, z+.873, .068, .027, .544)
      .rotation.set(-.14,s*.31,0);
    block(g, 'edge', x+s*.184, y+.081, z+1.036, .086, .028, .066)
      .rotation.set(-.14,s*.31,0);
    block(g, 'steel', x+s*.148, y+.06, z+.657, .31, .054, .072);
    block(g, 'black', x+s*.262, y+.534, z+1.176, .062, .18, .061);
  }
  block(g, 'edge', x, y+.047, z+.657, .121, .062, .116);
  block(g, 'oxide', x, y+.009, z+.657, .078, .02, .07);
  block(g, 'edge', x, y+.615, z+1.176, .575, .044, .048);
  block(g, 'black', x, y+.617, z+1.176, .365, .048, .054);
}

function seats(g, x) {
  const z = briefing;
  block(g, 'slate', x, -8.27, z + .025, 13.6, 11.48, .05);
  for (const s of sides) {
    block(g, 'oxide', x + s*6.76, -8.27, z + .06, .08, 11.48, .02);
    block(g, 'cream', x + s*1.28, -5.95, z + .059, .06, 6.84, .018);
    // Acoustic wings shield the two plots from one another. Leave both
    // ends of the seat rows open for boarding and emergency egress.
    const wing = x+s*6.07;
    for (let i=0; i<4; i++) {
      const y = -12.86 + i*1.64;
      block(g, 'slate', wing, y, z+1.87, .19, 1.63, 3.74);
      pad(g, bolster, wing-s*.101, y, z+1.65, .124, 1.518, 2.56);
      block(g, 'steel', wing-s*.118, y, z+.211, .116, 1.577, .153);
      block(g, 'oxide', wing-s*.16, y, z+1.013, .037, 1.523, .076);
    }
    block(g, 'steel', wing, -7.12, z+1.87, .327, .214, 3.74);
    block(g, 'lamp', wing, -7.001, z+1.77, .046, .029, 1.92);
    block(g, 'steel', x + s*5.59, -8.06, z + 3.59, .45, 11.04, .32);
    for (const y of [-4.68, -8.06, -11.44]) {
      block(g, 'lamp', x + s*5.59, y, z + 3.42, .24, 2.68, .04);
    }
    const pair = x + 2.85*s;
    for (const y of [-4.1, -6.05, -8]) {
      block(g, 'steel', pair, y, z + .21, 2.32, .6, .32);
      block(g, 'edge', pair, y, z + .4, 2.52, .79, .11);
      block(g, 'ion', pair - s*1.17, y, z + .3, .048, .4, .055);
      for (const offset of [-.6, .6]) {
        const a = pair + offset;
        // Molded shells narrow at the shoulder. A recessed headrest and
        // radial hinge caps leave clearance for the adjacent folding shelf.
        loft(g,'oxide',[
          [.44,0,.291,.496,.111,.059],[.562,0,.314,.513,.125,.079],
          [1.163,0,.394,.431,.112,.069],[1.326,0,.432,.344,.101,.064],
        ]).position.set(a,y,z);
        pad(g,'black',a,y-.032,z+.51,.936,.726,.153);
        pad(g,bolster,a,y-.101,z+.582,.671,.554,.074);
        pad(g,'black',a,y+.256,z+.934,.732,.183,.731).rotation.x = -.14;
        pad(g,'cream',a,y+.265,z+1.27,.518,.223,.199).rotation.x = -.14;
        for (const sign of sides) {
          block(g,'plate',a+.339*sign,y+.173,z+.912,.102,.204,.623).rotation.x = -.14;
          block(g,'plate',a+.441*sign,y+.014,z+.658,.064,.384,.282);
          loft(g,'black',[[.776,0,0,.061,.284,.035],[.843,0,0,.053,.275,.032]])
            .position.set(a+.441*sign,y-.035,z);
          drum(g,'edge',a+.486*sign,y+.211,z+.597,.078,.077,10).rotation.y = Math.PI/2;
        }
        seatHarness(g,a,y,z);
        block(g,'steel',a,y+.522,z+.946,.598,.052,.367).rotation.x = -.14;
        block(g,'black',a,y+.553,z+.946,.538,.027,.306).rotation.x = -.14;
        block(g,'edge',a,y+.588,z+1.073,.182,.03,.045).rotation.x = -.14;
        block(g,'oxide',a,y+.608,z+1.073,.072,.016,.031).rotation.x = -.14;
        for (const sign of sides) drum(g,'steel',a+.225*sign,y+.531,z+.764,.032,.114,8).rotation.y = Math.PI/2;
      }
    }
  }
}

// Paired pilot and loadmaster trainers. Each pair shares the instrument
// cowling and floor isolation mount, with independent seats and controls.
function simulator(g, x, y) {
  const z = briefing;
  loft(g, 'steel', [[0,0,0,2.22,1.88,.34],[.16,0,0,2.1,1.76,.3]]).position.set(x,y,z);
  loft(g, 'plate', [
    [.16,0,1.41,2.04,.35,.13],[1,0,1.33,2.04,.43,.17],
    [1.24,0,1.21,2.04,.54,.16],[2.38,0,1.48,2.04,.26,.11],
  ]).position.set(x,y,z);
  block(g, 'black', x, y + 1.38, z + 2.41, 4.12, .91, .13);
  block(g, 'oxide', x, y + .91, z + 2.41, 4.12, .06, .14);
  for (const s of sides) {
    const a = x + s*.99;
    block(g, 'black', a, y + .9, z + 1.8, 1.86, .14, 1.03).rotation.x = -.23;
    // The simulator glass carries the pilot and loadmaster instruments.
    // A separate sloped sill keeps the guarded switches below the sight line.
    loft(g, 'steel', [
      [1.088,0,.761,.82,.174,.078],[1.176,0,.761,.829,.193,.075],
      [1.286,0,.761,.809,.152,.062],
    ]).position.set(a,y,z);
    block(g,'black',a,y+.687,z+1.285,1.431,.139,.021).rotation.x = .13;
    block(g,'lamp',a,y+.895,z+2.337,.883,.034,.017);
    for (const t of sides) {
      block(g,'oxide',a+t*.653,y+.665,z+1.308,.082,.076,.044);
      for (let j=0; j<5; j++) {
        const key = a+t*(.091+.103*j);
        trim(g,'edge',key,y+.687,z+1.302,.081,.083,.026);
        stripe(g, j ? 'black' : 'hot',key,y+.702,z+1.317,.052,.017);
      }
      // Rudder pedals tilt back towards the heel cup and lock the boot
      // under a toe band. Tie the stick arm to the seat's isolation mount.
      const pedal = a+t*.179;
      block(g, 'steel', pedal, y+.361, z+.29, .202, .137, .26);
      block(g, 'black', pedal, y+.337, z+.398, .218, .08, .342).rotation.x = -.62;
      block(g, 'oxide', pedal, y+.314, z+.457, .223, .153, .067).rotation.x = -.62;
      block(g, 'edge', a+t*.389, y-.415, z+.448, .267, .331, .169);
      block(g, 'steel', a + t*.48, y - .24, z + .72, .16, .99, .63);
      block(g, 'black', a + t*.48, y - .24, z + 1.04, .18, .99, .1);
      drum(g, 'edge', a + t*.48, y + .13, z + 1.2, .046, .26, 8).rotation.x = -.17;
      block(g, 'oxide', a + t*.48, y + .15, z + 1.34, .12, .12, .07);
      bar(g,'black',.049,[a+t*.48,y+.109,z+1.128],[a+t*.48,y+.15,z+1.331]);
      pad(g,'steel',a+t*.48,y+.102,z+1.058,.141,.187,.074);
      block(g,'hot',a+t*.48,y+.132,z+1.381,.046,.047,.014);
      bar(g,'steel',.049,[a+t*.89,y+.958,z+1.147],[a+t*.89,y+.685,z+1.374]);
      bar(g,'plate',.051,[a+t*.89,y+.685,z+1.374],[a+t*.89,y+.685,z+2.391]);
    }
    drum(g, 'black', a, y - .56, z + .36, .46, .4, 12);
    pad(g, bolster, a, y - .56, z + .64, .89, .98, .22);
    loft(g,'oxide',[
      [.46,0,-.891,.47,.154,.081],[1.21,0,-1.076,.474,.15,.091],
      [1.71,0,-1.19,.393,.148,.078],[2.126,0,-1.29,.302,.126,.068],
    ]).position.set(a,y,z);
    pad(g, 'black', a, y - .97, z + 1.32, .77, .17, 1.47).rotation.x = .23;
    pad(g, 'cream', a, y - 1.078, z + 1.98, .58, .29, .31).rotation.x = .23;
    for (const t of sides) {
      pad(g,bolster,a+t*.341,y-.836,z+1.327,.132,.296,1.064).rotation.x = .23;
      block(g,'edge',a+t*.189,y-.847,z+1.31,.082,.036,1.071).rotation.x = .23;
      block(g,'oxide',a+t*.189,y-.89,z+1.6,.094,.072,.139).rotation.x = .23;
      pad(g,'plate',a+t*.31,y-.97,z+1.981,.119,.398,.337).rotation.x = .23;
      block(g,'slate',a+t*.154,y-.667,z+.826,.289,.086,.102);
    }
    block(g,'edge',a,y-.597,z+.829,.114,.048,.121);
    // A rear boarding grip spans the headrest's two shoulder brackets.
    for (const t of sides) {
      block(g,'steel',a+t*.251,y-1.345,z+1.68,.061,.232,.082);
      block(g,'oxide',a+t*.218,y-1.46,z+1.68,.041,.06,.064);
    }
    bar(g,'black',.026,[a-.261,y-1.46,z+1.68],[a+.261,y-1.46,z+1.68]);
  }
}

// A straight rail or cable between two equipment hardpoints. Keep the metal
// tube and rubber grip concentric when the underlying part is inclined.
const rail = new CylinderGeometry(1, 1, 1, 8);
const axis = new Vector3(0, 1, 0);
function bar(g, finish, radius, start, end) {
  const arm = new Vector3(...end).sub(new Vector3(...start));
  const part = new Mesh(rail, material(finish));
  part.position.set(...start).addScaledVector(arm, .5);
  part.scale.set(radius, arm.length(), radius);
  part.quaternion.setFromUnitVectors(axis, arm.normalize());
  g.add(part);
}

// An idle running computer. Its face leans back from the user. Coordinates
// below are measured along the face and normally out from the glass.
function speedConsole(g, x, y, z) {
  const tilt = .42, c = Math.cos(tilt), s = Math.sin(tilt);
  function face(finish, u, v, depth, width, height, thickness) {
    const plate = trim(g, finish, x+u, y + c*depth - s*v, z + s*depth + c*v,
      width, thickness, height);
    plate.rotation.x = tilt;
  }
  pad(g, 'black', x, y, z, .83, .135, .396).rotation.x = tilt;
  face('plate', 0, 0, .066, .779, .367, .014);
  face('black', 0, .025, .076, .726, .269, .011);
  // Leave the glass clear for the inclined speed and cadence display.
  for (const side of sides) {
    for (let i=0; i<4; i++) {
      const u = side*(.115+i*.065);
      face('black', u, -.143, .078, .056, .035, .022);
      face(i ? 'edge' : 'ion', u, -.143, .091, .032, .009, .005);
      if (!i && side < 0) face('ion', u, -.143, .091, .009, .027, .005);
    }
    face('oxide', side*.387, .012, .07, .014, .193, .012);
  }
  face('oxide', 0, -.144, .086, .103, .053, .04);
  face('hot', 0, -.144, .108, .066, .012, .005);
}

// Two-metre slatted belt over captive rollers, on four vibration isolators.
// A runner clips the wearable bungees to the two recessed rail sockets.
// When vacant the entire running surface and the space above it are clear.
function treadmill(g, x) {
  const y = -5.6, z = gym + .04;
  loft(g, 'steel', [
    [.046,0,0,.496,1.26,.087],[.15,0,0,.552,1.27,.071],
    [.21,0,0,.552,1.27,.071],
  ]).position.set(x,y,z);
  block(g, 'black', x,y+.155,z+.224,.801,2.13,.06);
  // Flush transverse strips over a single continuous belt collider.
  for (let i=0; i<38; i++) stripe(g,tread,x,y-.851+i*.055,z+.257,.763,.046);
  // Radiused motor bonnet and air slots at the toe end.
  loft(g, 'plate', [
    [.215,0,0,.534,.235,.07],[.311,0,-.028,.529,.202,.07],
    [.392,0,-.039,.42,.14,.05],
  ]).position.set(x,y-1.02,z);
  for (let i=-7;i<=7;i++) stripe(g,'black',x+i*.038,y-1.063,z+.395,.019,.156);
  bar(g,'black',.091,[x-.42,y+1.18,z+.167],[x+.42,y+1.18,z+.167]);
  for (const s of sides) {
    const a = x + .495*s;
    for (const b of [-1.09,1.09]) {
      drum(g,'black',a-.056*s,y+b,z+.037,.096,.074,12);
      drum(g,'edge',a-.056*s,y+b,z+.066,.081,.029,12);
    }
    // Nonslip side steps, orange belt edge, anchor locks and axle caps.
    pad(g,'edge',a,y,z+.217,.218,2.53,.072);
    block(g,'black',a,y+.2,z+.256,.128,1.86,.01);
    for (const offset of [-.034,0,.034]) block(g,'steel',a+offset,y+.2,z+.263,.017,1.84,.009);
    block(g,'oxide',a-.095*s,y+.155,z+.258,.02,2.1,.01);
    for (let i=0;i<3;i++) {
      stripe(g,'cream',x+s*.325,y+1.01-i*.067,z+.259,.073,.021,s*.47);
    }
    pad(g,'black',a,y+1.181,z+.188,.223,.208,.171);
    block(g,'oxide',a,y+1.195,z+.268,.207,.101,.02);
    bar(g,'edge',.044,[a,y+1.277,z+.173],[a,y+1.293,z+.173]);
    bar(g,'black',.023,[a,y+1.288,z+.173],[a,y+1.296,z+.173]);
    // Two tether points on either side bracket the runner's stride.
    for (const offset of [-.19,.545]) {
      const u = a+.072*s, v = y+offset;
      block(g,'oxide',u,v,z+.28,.093,.272,.054);
      block(g,'black',u,v,z+.31,.055,.217,.013);
      for (const t of sides) block(g,'edge',u,v+t*.077,z+.33,.021,.025,.055);
      bar(g,'edge',.011,[u,v-.086,z+.35],[u,v+.086,z+.35]);
    }
    // Raked, faceted uprights are tied directly to the drive frame.
    loft(g,'plate',[
      [.19,0,-.807,.091,.186,.032],[.361,0,-.827,.09,.153,.032],
      [1.293,0,-1,.056,.079,.023],[1.367,0,-.978,.05,.064,.022],
    ]).position.set(a,y,z);
    // Triangulated handrails return to a shoe outside the runner's stride.
    // The paired contact strips sit on the thumb side of each grip.
    block(g,'steel',a,y-.481,z+.311,.163,.225,.122);
    bar(g,'steel',.033,[a,y-.481,z+.349],[a,y+.038,z+1.14]);
    bar(g,'oxide',.035,[a,y-.448,z+.399],[a,y-.384,z+.497]);
    bar(g,'oxide',.016,[a+.068*s,y-.786,z+.322],[a+.053*s,y-.972,z+1.273]);
    bar(g,'edge',.024,[a,y-.955,z+1.22],[a,y+.04,z+1.143]);
    bar(g,'black',.03,[a,y-.672,z+1.198],[a,y-.008,z+1.147]);
    bar(g,'oxide',.033,[a,y-.015,z+1.147],[a,y+.058,z+1.141]);
    for (const b of [-.339,-.24]) {
      trim(g,'edge',a,b+y,z+1.173-.077*b,.029,.079,.009).rotation.x = -.077;
    }
    block(g,'black',a,y-.817,z+.899,.109,.041,.282).rotation.x = .258;
    trim(g,'ion',a,y-.795,z+.905,.025,.009,.208).rotation.x = .258;
    bar(g,'steel',.039,[a,y-.99,z+1.311],[x+s*.273,y-1.019,z+1.41]);
    bar(g,'black',.028,[a,y-.7,z+1.2],[x+s*.213,y-.7,z+1.218]);
    bar(g,'edge',.03,[a-s*.074,y-.7,z+1.205],[a-s*.168,y-.7,z+1.211]);
  }
  bar(g,'steel',.053,[x-.449,y-1,z+1.33],[x+.449,y-1,z+1.33]);
  block(g,'slate',x,y-1,z+1.411,.185,.112,.259);
  speedConsole(g,x,y-1,z+1.615);
  // The magnetic stop key's lanyard parks on the pulse bar when unoccupied.
  bar(g,'oxide',.007,[x,y-.841,z+1.521],[x+.073,y-.817,z+1.123]);
  bar(g,'oxide',.007,[x+.073,y-.817,z+1.123],[x+.264,y-.711,z+1.217]);
  block(g,'oxide',x+.264,y-.701,z+1.217,.054,.084,.081);
}

// Twin flywheel cable presses. Independent reels keep the load captive in
// free fall. Each grip returns to a cradle just above the shoulder bolster.
function resistanceBench(g, x) {
  const y = -12.95, z = gym + .04;
  loft(g, 'slate', [
    [0,0,0,1.221,.426,.159],[.22,0,0,1.221,.426,.159],
    [.89,0,0,1.097,.301,.122],[2.558,0,0,1.097,.257,.1],
    [2.69,0,0,.959,.216,.084],
  ]).position.set(x,y,z);
  // A shrouded downlight bridges the two upper sheaves. The exercise
  // computer sits between the drive rails, above the head cushion.
  loft(g,'steel',[
    [2.493,0,.347,1.081,.15,.065],[2.597,0,.347,1.081,.15,.065],
    [2.69,0,.29,.949,.094,.042],
  ]).position.set(x,y,z);
  trim(g,'black',x,y+.49,z+2.538,1.846,.048,.083);
  trim(g,'lamp',x,y+.504,z+2.52,1.75,.033,.018);
  pad(g,'black',x,y+.28,z+1.814,.788,.172,.548);
  block(g,'steel',x,y+.36,z+1.814,.751,.019,.476);
  block(g,'black',x,y+.375,z+1.814,.709,.016,.431);
  for (const s of sides) {
    const a = x + .786*s;
    trim(g,'oxide',x+s*.991,y+.502,z+2.541,.073,.021,.078);
    block(g,'steel',a,y+.304,z+2.42,.221,.206,.221);
    block(g,'steel',a,y+.314,z+1.41,.196,.15,.166);
    // The load rail's ends are captive inside the drive and crosshead.
    bar(g,'edge',.031,[a,y+.325,z+.87],[a,y+.325,z+2.543]);
    block(g,'black',x+s*.527,y+.285,z+1.601,.166,.089,1.049);
    block(g,'steel',x+s*.527,y+.334,z+1.866,.119,.04,.43);
    for (let i=0; i<6; i++) {
      trim(g,i<2?'ion':'black',x+s*.527,y+.356,z+1.701+i*.063,.081,.01,.023);
    }
    // A diagonal shoe takes the load of each reel into the floor plate.
    loft(g,'steel',[
      [0,0,0,.235,.776,.097],[.081,0,0,.235,.776,.097],
      [.45,0,-.345,.103,.414,.04],
    ]).position.set(a,y+.777,z);
    block(g,'oxide',a,y+1.483,z+.083,.271,.048,.059);
    for (const [finish,r,depth] of [['black',.362,.26],['edge',.323,.292],['oxide',.296,.32],['slate',.239,.361],['black',.126,.38]]) {
      drum(g,finish,a,y+.42,z+.562,r,depth,20).rotation.x = Math.PI/2;
    }
    for(let i=0;i<6;i++) {
      const angle = i*Math.PI/3;
      drum(g,'edge',a+.193*Math.cos(angle),y+.606,z+.562+.193*Math.sin(angle),.019,.025,6).rotation.x = Math.PI/2;
    }
    drum(g,'edge',a,y+.618,z+.562,.081,.052,12).rotation.x = Math.PI/2;
    drum(g,'black',a,y+.648,z+.562,.042,.012,6).rotation.x = Math.PI/2;
    bar(g,'oxide',.012,[a,y+.416,z+.854],[a,y+.416,z+2.343]);
    bar(g,'oxide',.012,[a,y+.416,z+2.343],[a,y+.641,z+2.348]);
    block(g,'steel',a,y+.485,z+2.381,.169,.543,.145);
    bar(g,'steel',.035,[a,y+.292,z+1.986],[a,y+.683,z+2.314]);
    drum(g,'oxide',a,y+.784,z+2.304,.152,.129,16).rotation.y = Math.PI/2;
    drum(g,'black',a,y+.784,z+2.304,.087,.142,12).rotation.y = Math.PI/2;
    bar(g,'edge',.008,[a,y+.935,z+2.304],[a,y+.935,z+1.435]);
    drum(g,'steel',a,y+.935,z+1.459,.03,.12,8);
    drum(g,'oxide',a,y+.935,z+1.451,.033,.044,8);
    for (const t of sides) {
      bar(g,'edge',.014,[a,y+.935,z+1.435],[a+.168*t,y+.935,z+1.194]);
      bar(g,'oxide',.028,[a+.136*t,y+.935,z+1.194],[a+.176*t,y+.935,z+1.194]);
    }
    bar(g,'black',.023,[a-.19,y+.935,z+1.194],[a+.19,y+.935,z+1.194]);
    block(g,'steel',a,y+.619,z+1.143,.087,.731,.083);
    block(g,'oxide',a,y+.958,z+1.168,.197,.126,.056);

    // Quick load adjustment and a handhold reachable while strapped in.
    const bx = x+s*.464;
    for (const b of [1.954,2.492]) block(g,'steel',x+s*.415,y+b,z+.506,.154,.066,.078);
    bar(g,'edge',.019,[bx,y+1.944,z+.506],[bx,y+2.502,z+.506]);
    bar(g,'black',.024,[bx,y+2.089,z+.506],[bx,y+2.36,z+.506]);
    block(g,'steel',x+s*.401,y+1.512,z+.565,.128,.368,.127);
    for (let k=0;k<3;k++) {
      trim(g,k===2?'oxide':'black',x+s*.433,y+1.412+.097*k,z+.635,.062,.076,.033);
      stripe(g,k===2?'hot':'cream',x+s*.433,y+1.412+.097*k,z+.653,.038,.009);
    }
  }
  for (const b of [1.06,2.89]) {
    pad(g,'black',x,y+b,z+.099,.851,.359,.198);
    block(g,'steel',x,y+b,z+.308,.231,.258,.399);
  }
  block(g,'edge',x,y+1.985,z+.508,.771,2.452,.081);
  for (const [b,len] of [[1.222,.901],[2.218,1.052],[2.986,.427]]) {
    pad(g,'black',x,y+b,z+.627,.786,len,.164);
    pad(g,bolster,x,y+b,z+.695,.712,len-.058,.073);
  }
  pad(g,'cream',x,y+1.024,z+.762,.488,.372,.128);
  for (const b of [1.777,2.693]) {
    block(g,'oxide',x,y+b,z+.739,.792,.094,.018).material = webbing;
    for (const sign of sides) {
      block(g,'oxide',x+sign*.388,y+b,z+.61,.018,.094,.268).material = webbing;
      stripe(g,'black',x,y+b+sign*.032,z+.75,.772,.006);
      block(g,'steel',x+sign*.392,y+b,z+.539,.038,.132,.079);
      block(g,'edge',x+sign*.105,y+b,z+.75,.039,.111,.023);
    }
    block(g,'black',x,y+b,z+.758,.176,.125,.039);
    drum(g,'edge',x,y+b,z+.782,.056,.025,10);
    block(g,'oxide',x,y+b,z+.801,.083,.028,.017,.32);
  }
  // Heel cups and instep catches sit beyond the knee restraint.
  for (const t of sides) {
    const foot = x+t*.181;
    block(g,'steel',foot,y+3.091,z+.843,.222,.096,.301).rotation.x=-.28;
    trim(g,'black',foot,y+3.143,z+.824,.162,.018,.216).rotation.x=-.28;
    trim(g,'oxide',foot,y+3.17,z+.898,.119,.019,.028).rotation.x=-.28;
    block(g,'black',foot,y+3.037,z+.843,.166,.047,.298).rotation.x=-.28;
    for (const s of sides) block(g,'steel',foot+s*.098,y+3.003,z+.837,.038,.211,.181).rotation.x=-.28;
    block(g,'oxide',foot,y+2.924,z+.863,.213,.026,.092).rotation.x=-.28;
    block(g,'edge',foot,y+2.904,z+.863,.065,.025,.075).rotation.x=-.28;
  }
}

// Adjustable torso harnesses are stowed flat on captive hooks. The straps
// clip to the side runners only while the machine is occupied in free fall.
function harnessRack(g, side) {
  const x = 19.37 * side, z = gym;
  block(g,'steel',x,-5.48,z+1.275,.5,4.12,2.55);
  block(g,'oxide',x-side*.206,-5.48,z+2.536,.321,4.179,.145);
  block(g,'lamp',x-side*.295,-5.48,z+2.449,.086,3.986,.023);
  for (const y of [-6.79,-5.48,-4.17]) {
    block(g,'black',x-.252*side,y,z+1.503,.065,1.205,1.776);
    block(g,'plate',x-.263*side,y,z+.31,.107,1.205,.556);
    block(g,'edge',x-.327*side,y,z+.427,.05,.317,.035);
    bar(g,'edge',.021,[x-.338*side,y-.35,z+2.169],[x-.338*side,y+.35,z+2.169]);
    for (const t of sides) {
      const a = x-.343*side;
      block(g,'steel',a+.035*side,y+.303*t,z+2.168,.113,.069,.089);
      const shoulder = block(g,'oxide',a,y+.198*t,z+1.716,.036,.081,.969);
      shoulder.material = webbing;
      shoulder.rotation.x = t*.105;
      pad(g,bolster,a,y+.175*t,z+1.945,.076,.135,.331).rotation.x = t*.105;
      block(g,'edge',a,y+.224*t,z+1.496,.059,.103,.076);
      block(g,'black',a-.032*side,y+.224*t,z+1.496,.015,.061,.041);
      block(g,'black',a,y+.159*t,z+.999,.036,.08,.51).rotation.x = -t*.413;
      block(g,'oxide',a,y+.082*t,z+.791,.051,.115,.132);
      block(g,'black',a,y+.082*t,z+.793,.055,.068,.084);
      // The two outboard clips park on the waist belt below the adjusters.
      block(g,'oxide',a-.045*side,y+.285*t,z+1.114,.052,.079,.194);
      block(g,'edge',a-.045*side,y+.285*t,z+1.004,.061,.087,.074);
    }
    block(g,'black',x-.358*side,y,z+1.611,.046,.397,.053);
    block(g,'edge',x-.391*side,y,z+1.611,.032,.098,.079);
    pad(g,bolster,x-.38*side,y,z+1.223,.091,.723,.183);
    block(g,'black',x-.415*side,y,z+1.223,.041,.675,.077);
    block(g,'edge',x-.435*side,y,z+1.223,.044,.137,.136);
    block(g,'oxide',x-.464*side,y,z+1.223,.021,.082,.059);
  }
}

// Flush gear lockers behind the strength line. Leave the centre of each
// machine clear for maintenance access to the back of the drive case.
function gearLockers(g, x) {
  const y = -14.233, z = gym;
  block(g,'steel',x,y,z+1.371,1.644,.662,2.742);
  block(g,'oxide',x,y+.332,z+2.552,1.602,.062,.116);
  for (let i=-1; i<=1; i++) {
    const a = x+i*.53;
    for (const h of [.776,1.888]) {
      block(g,'plate',a,y+.35,z+h,.506,.071,1.091);
      for (let j=0;j<4;j++) trim(g,'black',a,y+.388,z+h+.403-j*.043,.382,.019,.021);
      trim(g,'black',a+.141,y+.394,z+h-.049,.097,.018,.19);
      trim(g,'edge',a+.141,y+.411,z+h-.049,.028,.026,.136);
      trim(g,'cream',a-.106,y+.389,z+h+.033,.154,.017,.071);
    }
  }
}

// Rolled mats sit captive between end cheeks. Pull the orange latch from
// the passage to release the retaining bar on either tier.
function matRack(g, side, end) {
  const x = side*2.1, y = end*1.866, z = gym;
  block(g,'slate',x,y,z+.082,1.272,.808,.164);
  block(g,'plate',x,y+end*.356,z+.614,1.242,.09,.9);
  for (const t of sides) block(g,'steel',x+t*.592,y,z+.614,.084,.806,.9);
  for (const h of [.164,.602]) {
    block(g,'edge',x,y,z+h+.024,1.116,.805,.048);
    for (const i of [-1,0,1]) {
      const u = x+i*.356;
      const roll = drum(g,'slate',u,y-end*.014,z+h+.215,.167,.65,12);
      roll.material = i ? tread : mat;
      roll.rotation.x = Math.PI/2;
      drum(g,'black',u,y-end*.34,z+h+.215,.071,.012,10).rotation.x = Math.PI/2;
    }
    block(g,'edge',x,y-end*.37,z+h+.149,1.195,.049,.038);
    block(g,'oxide',x+side*.592,y-end*.403,z+h+.149,.091,.041,.145);
  }
  block(g,'steel',x,y,z+1.089,1.28,.822,.05);
}

// Changing benches stand on the far side of the shutter, outside both
// running lanes. Each seat has a vented gear drawer under its cushion.
function changingBench(g, side) {
  const x = side*2.084, y = -5.16, z = gym;
  block(g,'black',x,y,z+.214,.723,4.12,.428);
  block(g,'steel',x,y,z+.425,.804,4.198,.067);
  for (let i=-2;i<=2;i++) {
    const v = y+i*.829;
    block(g,'plate',x-side*.372,v,z+.229,.054,.803,.31);
    trim(g,'edge',x-side*.418,v,z+.291,.043,.29,.047);
    for (const j of [-1,0,1]) trim(g,'black',x-side*.403,v+j*.178,z+.164,.012,.107,.057);
    pad(g,bolster,x,v,z+.502,.756,.804,.107);
    // Molded back with a handhold above the shoulder pad.
    block(g,'steel',x+side*.426,v,z+.785,.096,.807,.98);
    pad(g,'black',x+side*.354,v,z+.878,.092,.704,.489);
    for (const t of sides) block(g,'oxide',x+side*.362,v+t*.216,z+1.209,.162,.038,.079);
    bar(g,'edge',.022,[x+side*.288,v-.224,z+1.209],[x+side*.288,v+.224,z+1.209]);
  }
}

function drillCourt(g, side) {
  const z = gym, x = 10.4*side, y = 8;
  block(g, 'black', x, y, z + .04, 10.5, 10.5, .08);
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
    const edge = Math.max(Math.abs(i), Math.abs(j)) === 2;
    block(g, 'black', x + i*2.08, y + j*2.08, z + .11, 2.06, 2.06, .08).material = edge ? tread : mat;
  }
  ring(g, 'oxide', x, y, z + .154, 4.39, .16);
  ring(g, 'cream', x, y, z + .154, 3.13, .061);
  ring(g, 'edge', x, y, z + .154, 1.12, .044);
  // Facing start gates and 45-degree stations around the footwork ring.
  // Keep every marking flush so a turn never catches a boot on a ridge.
  for (const s of sides) {
    const team = s > 0 ? 'cream' : 'oxide';
    stripe(g,team,x+s*.63,y,z+.155,.08,.78);
    for (const t of sides) stripe(g,team,x+s*.765,y+t*.35,z+.155,.197,.08);
  }
  for (let i=0; i<32; i++) {
    const angle = i*Math.PI/16, c = Math.cos(angle), s = Math.sin(angle);
    const gate = i%4 === 0;
    stripe(g,gate?'cream':'edge',x+c*3.29,y+s*3.29,z+.155,gate ? .204 : .083,gate ? .076 : .038,angle);
    if (!gate) continue;
    for (const t of sides) {
      stripe(g,'cream',x+c*4.69-s*t*.097,y+s*4.69+c*t*.097,z+.155,.228,.061,angle+t*1.028);
    }
  }
  // Recess the interval clock in the central strike pad header.
  block(g,'steel',x,13.878,z+2.683,1.425,.21,.397);
  block(g,'black',x,13.771,z+2.683,1.281,.03,.355);
  for (const s of sides) block(g,'oxide',x+s*.673,13.768,z+2.683,.042,.022,.221);
  for (let i = -3; i <= 3; i++) {
    const a = x + i*1.57;
    block(g, 'slate', a, 14.25, z + 1.44, 1.54, .59, 2.88);
    pad(g, bolster, a, 13.91, z + 1.26, 1.43, .23, 2.3);
    block(g, 'black', a, 13.849, z + 2.31, 1.448, .18, .149);
    if (i) {
      block(g,'steel',a,13.949,z+2.695,1.412,.215,.312);
      block(g,'black',a,13.818,z+2.669,1.147,.069,.162);
      block(g,'lamp',a,13.778,z+2.634,.988,.017,.022);
    }
    // Soft, chamfered strike faces alternate between rib and head height.
    // The lit segment calls out the next station in the circuit.
    const h = z + [1.31,1.76,1.53][(i+3)%3];
    const target = drum(g,'black',a,13.758,h,.38,.119,24,.325);
    target.material = tread;
    target.rotation.x = Math.PI/2;
    ring(g, 'cream', a, 13.695, h, .294, .022, true);
    ring(g, 'oxide', a, 13.695, h, .165, .043, true);
    for (const s of sides) {
      trim(g,'oxide',a+s*.502,13.747,z+2.31,.389,.029,.094);
      trim(g,'black',a+s*.617,13.791,z+1.242,.031,.026,1.888);
      trim(g,'cream',a+s*.593,13.776,h,.078,.018,.037);
    }
    trim(g, i===side ? 'hot' : 'edge', a, 13.741, z+2.31, .564, .039, .044);
  }
  // Each heavy bag is captive at both ends through a coast or change in thrust.
  const a = 3.97*side;
  block(g, 'steel', a, y, z + 3.59, .33, 10.8, .33);
  for (const b of [4.6, 8, 11.4]) {
    drum(g, 'edge', a, b, z + .06, .26, .12, 12);
    drum(g, 'steel', a, b, z + .133, .147, .054, 12,.087);
    drum(g, 'oxide', a, b, z + .19, .054, .077, 8);
    drum(g, 'black', a, b, z + .31, .04, .41, 8);
    drum(g, 'oxide', a, b, z + .59, .18, .2, 12, .41);
    drum(g, 'black', a, b, z + 1.47, .41, 1.56, 16).material = tread;
    drum(g, 'oxide', a, b, z + 2.35, .41, .2, 12, .18);
    drum(g, 'cream', a, b, z + 1.69, .418, .14, 16, .418, true);
    drum(g, 'edge', a, b, z + 2.92, .036, .96, 8);
    for (const t of sides) {
      bar(g,'steel',.025,[a+t*.27,b,z+2.355],[a+t*.034,b,z+2.708]);
      bar(g,'steel',.025,[a,b+t*.27,z+2.355],[a,b+t*.034,z+2.708]);
      drum(g,'black',a,b,z+1.47+t*.64,.413,.083,16,.413,true);
      block(g,'black',a+t*.406,b,z+2.156,.033,.119,.207).material = webbing;
      block(g,'steel',a+t*.426,b,z+2.167,.013,.073,.053);
      block(g,'steel',a+t*.22,b,z+3.568,.137,.419,.312);
    }
    drum(g,'black',a,b,z+2.758,.072,.202,8);
    drum(g,'oxide',a,b,z+2.824,.079,.057,8);
    block(g, 'oxide', a, b, z + 3.4, .46, .36, .17);
  }
}

export function training(g) {
  for (const side of sides) {
    const x = 10.7*side;
    seats(g, x);
    tacticalDisplay(g, x);
    for (const a of [6.2, 12.6]) for (const y of [5.28, 11.38]) simulator(g, a*side, y);

    for (const end of sides) {
      planningTable(g,side,end);
      matRack(g,side,end);
    }
    changingBench(g,side);
    drillCourt(g, side);
    harnessRack(g,side);
    for (const a of [3.75,8.25,12.75,17.25]) gearLockers(g,a*side);
    for (const a of [6, 10.5, 15]) {
      for (const [y,width,length] of [[-5.6,1.87,3.45],[-11.587,3.03,4.58]]) {
        const end = y + length/2;
        block(g,'black',a*side,y,gym+.02,width,length,.04);
        for (const t of sides) {
          const x = a*side+t*(width/2-.06);
          block(g,'oxide',x,end-.332,gym+.046,.048,.562,.012);
          block(g,'oxide',x-t*.104,end-.058,gym+.046,.258,.048,.012);
          block(g,'steel',x,y-.264,gym+.043,.023,length-.864,.006);
        }
      }
      treadmill(g, a*side);
      resistanceBench(g, a*side);
    }
  }
}

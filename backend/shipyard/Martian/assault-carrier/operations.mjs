import { Group, Vector3 } from 'three';
import { block, drum, loft as clipped, material } from '../battlecruiser-precursor/forms.mjs';

import { capsuleShell, watchPanel } from './capsuleShell.mjs';
import { capsuleConsoles, watchCouch } from './capsuleConsoles.mjs';
import { controlPad, flightRail, glass, graphite } from './consoleControls.mjs';
import { watchFloor } from './watchFloor.mjs';
import { commandPassages } from './commandPassages.mjs';
import layout from './layout.json' with { type: 'json' };

export const flightOrigin = { x: -11.93, y: -3.75, z: layout.bridgeDeck };
const plinth = .082;
// Pilot, navigator and flight director. The Walk camera and physical
// seats share positions measured from the D09 deck, before hull scaling.
const stations = [{ x:-2.48, y:9 }, { x:2.48, y:9 }, { x:0, y:5.25, director:true }];
export const flightSeats = stations.map(({x,y}) => ({
  x:flightOrigin.x+x, y:flightOrigin.y+y, z:plinth, yaw:0,
}));
const avionicsDeck = 165;
const signs = [-1, 1];
const up = new Vector3(0, 0, 1);

// Specify the overall dimensions here, as on the neighboring cabinets.
function loft(g, finish, sections) {
  return clipped(g, finish, sections.map(([z, x, y, w, d, cut]) => [z, x, y, w/2, d/2, cut]));
}

// Dark-adapted watch lighting below, white task lighting on the upper gallery.
const red = material('hot').clone();
red.name = 'CIC night lighting';
red.color.setHex(0xb22414);
red.emissive.setHex(0xff2d16);
red.emissiveIntensity = .72;

// A station is assembled once in local coordinates, with the watchkeeper
// facing +Y. Flatten the copies so individual collision bounds survive.
function place(g, parts, x, y, z, sign) {
  for (const part of parts.children) {
    const copy = part.clone();
    if (sign < 0) copy.rotateOnWorldAxis(up, Math.PI);
    copy.position.set(x + sign * part.position.x, y + sign * part.position.y, z + part.position.z);
    g.add(copy);
  }
}

function vault(g) {
  // Accessible cards below the cooling manifolds, with a clear service aisle.
  drum(g, 'black', 0, 0, .138, 2.338, .276, 12);
  drum(g, 'slate', 0, 0, 3.413, 2.037, 6.231, 12);
  for (const h of [.274, 2.82, 5.633, 6.511]) {
    drum(g, 'steel', 0, 0, h, 2.195, .239, 12);
    drum(g, 'oxide', 0, 0, h + .083, 2.216, .049, 12);
  }
  // A clamped inspection hatch sits just below the forward pressure cap.
  drum(g, 'black', 0, 0, 6.642, 1.873, .036, 12);
  drum(g, 'plate', 0, 0, 6.673, 1.435, .034, 12);
  drum(g, 'oxide', 0, 0, 6.696, .779, .029, 12);
  drum(g, 'slate', 0, 0, 6.713, .609, .021, 12);
  for (let i = 0; i < 12; i++) {
    const a = (i + .5) * Math.PI / 6, dx = Math.sin(a), dy = Math.cos(a);
    block(g, 'edge', dx * 1.619, dy * 1.619, 6.683, .196, .637, .065, -a);
    block(g, 'black', dx * 1.019, dy * 1.019, 6.697, .249, .344, .027, -a);
    // Pair each bay of electronics with a sealed, full-height return plenum.
    if (i % 2) {
      block(g, 'plate', dx * 2, dy * 2, 2.996, .73, .152, 5.13, -a);
      continue;
    }
    block(g, 'black', dx * 2, dy * 2, 1.536, .917, .176, 2.173, -a);
    for (let j = 0; j < 6; j++) {
      const z = .654 + .342 * j;
      block(g, 'plate', dx * 2.094, dy * 2.094, z, .826, .077, .27, -a);
      block(g, 'ion', dx * 2.138 + dy * .273, dy * 2.138 - dx * .273, z, .148, .028, .038, -a);
    }
    block(g, 'steel', dx * 2, dy * 2, 4.201, .699, .192, 2.417, -a);
    block(g, 'edge', dx * 2.12, dy * 2.12, 4.201, .088, .079, 2.382, -a);
  }
}

// The hand controls travel with the seat. Both mount on the forward ends
// of the armrests, leaving the padded length behind each wrist clear.
function handControls(g, trim) {
  const x = .448;
  // Tapered stick boot, raked grip, thumb hat and forefinger trigger.
  drum(g, 'steel', x, .25, 1.022, .061, .012, 12);
  drum(g, 'black', x, .25, 1.043, .055, .032, 12, .029);
  drum(g, 'edge', x, .25, 1.061, .025, .009, 12);
  // Accordion seal below the stick, with a keyed index on the thumb hat.
  for (let i=0; i<3; i++) drum(trim, 'slate', x, .25, 1.034+.008*i, .053-.006*i, .003, 12);
  loft(g, 'black', [
    [1.065, x, .25, .058, .066, .017], [1.082, x, .249, .041, .046, .012],
    [1.155, x, .23, .035, .044, .012], [1.171, x, .224, .053, .055, .014],
  ]);
  loft(g, 'slate', [
    [1.16, x, .225, .045, .052, .012], [1.183, x-.008, .22, .067, .063, .014],
    [1.203, x-.009, .218, .061, .055, .012],
  ]);
  block(g, 'oxide', x, .256, 1.151, .021, .01, .028).rotation.x = .26;
  drum(g, 'edge', x-.019, .21, 1.205, .011, .005, 8);
  drum(g, 'black', x-.019, .21, 1.21, .009, .006, 8, .011);
  block(trim, 'edge', x-.019, .21, 1.213, .003, .014, .001);
  block(g, 'oxide', x+.006, .205, 1.205, .013, .015, .006);
  for (let i=0; i<3; i++) {
    drum(trim, 'slate', x, .244-.004*i, 1.099+.015*i, .022, .004, 10).scale.y = 1.13;
  }

  // Split throttle levers slide in separate gates with engraved detents.
  block(g, 'steel', -x, .232, 1.022, .148, .204, .012);
  for (const side of signs) {
    const u = -x + side*.031;
    block(g, 'black', u, .232, 1.028, .017, .175, .004);
    for (let i=0; i<7; i++) {
      block(g, i===5 ? 'oxide' : 'edge', -x+side*.057, .157+i*.025, 1.029, i%3 ? .009 : .017, .003, .002);
    }
    block(g, 'plate', u, .241, 1.065, .012, .026, .083).rotation.x = -.27;
    loft(g, 'black', [
      [1.098, u, .251, .056, .035, .007], [1.122, u, .251, .058, .051, .008],
      [1.132, u, .251, .054, .043, .007],
    ]);
    block(g, 'oxide', u, .25, 1.133, .045, .006, .004);
    for (const v of [.237,.263]) block(trim, 'steel', u, v, 1.132, .037, .003, .003);
  }
}

function flightDesk(g, trim) {
  // The front lip clears the heel cups and the inboard edge of each
  // keypad follows the armrest. Service covers occupy the deeper wings.
  loft(g, 'steel', [
    [.883, 0, 1.198, 3.23, 1.064, .14], [.953, 0, 1.155, 3.49, 1.095, .14],
    [.976, 0, 1.155, 3.49, 1.095, .14],
  ]);
  loft(g, 'slate', [
    [.975, 0, 1.155, 3.5, 1.101, .142], [1.002, 0, 1.155, 3.469, 1.072, .136],
  ]).material = graphite;
  // Split wrist pads on the front edge. Leave the center index visible.
  for (const side of signs) {
    const u = side*.242;
    loft(g, 'black', [
      [.971, u, .621, .384, .049, .019], [.995, u, .622, .403, .068, .024],
      [1.013, u, .628, .364, .053, .021],
    ]);
  }
  block(g, 'oxide', 0, .646, 1.003, .036, .005, .002);
  loft(g, 'steel', [
    [1, 0, .985, 1.574, .592, .031], [1.029, 0, .985, 1.542, .56, .023],
  ]);
  loft(g, 'black', [
    [1.028, 0, .985, 1.536, .554, .022], [1.04, 0, .985, 1.514, .534, .016],
  ]);
  block(g, 'black', 0, .985, 1.036, 1.476, .496, .012).material = glass;
  for (const s of signs) {
    block(g, 'steel', s*.744, .985, 1.042, .009, .512, .006);
    block(g, 'steel', 0, .985+s*.252, 1.042, 1.479, .008, .006);
    // Place the numeric keys just beyond the grips so the stick and
    // throttle do not obscure them from a seated eye.
    const x = s*.664, y = .529, z = 1.004, tilt = .235;
    loft(g, 'steel', [
      [.867, s*.82, .685, .291, .221, .043], [.913, x, .561, .312, .358, .041],
      [.944, x, .561, .294, .343, .038],
    ]);
    const cradle = loft(g, 'slate', [
      [-.083, 0, 0, .278, .217, .039], [-.025, 0, 0, .348, .31, .026],
      [-.009, 0, 0, .344, .306, .024],
    ]);
    cradle.position.set(x, y, z);
    cradle.rotation.x = tilt;
    controlPad(g, x, y, z, tilt, s);

    const u = s*1.218;
    block(g, 'black', u, .975, 1.003, .728, .523, .004);
    loft(g, 'steel', [
      [1.004, u, .975, .715, .51, .026], [1.013, u, .975, .697, .492, .018],
    ]);
    // Captive catches, a flush pull and a cooling grille. The diagnostic
    // connector has a sliding dust cover and two recessed link lights.
    for (const t of signs) {
      drum(g, 'steel', u+t*.31, .778, 1.015, .009, .005, 8);
      block(g, 'edge', u+t*.31, .778, 1.018, .011, .002, .001);
      block(trim, 'black', u+t*.231, 1.218, 1.014, .102, .024, .007);
      drum(trim, 'edge', u+t*.231, 1.218, 1.017, .006, .106, 8).rotation.y = Math.PI/2;
      block(trim, 'black', u+t*.318, .985, 1.013, .005, .296, .003);
    }
    block(g, 'black', u, .79, 1.014, .155, .041, .004);
    block(g, 'steel', u, .781, 1.018, .146, .012, .008);
    block(g, 'oxide', u-s*.212, .804, 1.014, .071, .007, .002);
    block(trim, 'black', u, .946, 1.014, .354, .124, .005);
    loft(trim, 'steel', [
      [1.016, u+s*.037, .946, .265, .109, .011],
      [1.024, u+s*.037, .946, .251, .095, .009],
    ]);
    for (let i=-1; i<=1; i++) {
      block(trim, 'black', u+s*(.091+i*.014), .946, 1.024, .006, .063, .002);
    }
    for (const t of signs) {
      block(trim, t>0 ? 'ion' : 'plate', u-s*.134, .946+t*.016, 1.017, .023, .009, .002);
    }
    for (let i=0; i<6; i++) {
      block(g, 'black', u, 1.102+i*.016, 1.014, .568, .008, .002);
    }
  }
}

function flightMonitor(g, trim, director) {
  // The face points toward -Y. Taper the casting into the narrow rubber
  // seal. Both panes extend 3 mm past every edge of the live overlays.
  const housing = loft(g, 'steel', [
    [-.225, 0, 0, 3.164, .92, .046], [-.075, 0, 0, 3.31, 1.004, .052],
    [-.016, 0, 0, 3.262, .978, .039],
  ]);
  housing.rotation.x = Math.PI/2;
  housing.position.set(0, 1.38, 1.61);
  const seal = loft(g, 'black', [
    [-.018, 0, 0, 3.25, .966, .037], [-.003, 0, 0, 3.208, .942, .025],
  ]);
  seal.rotation.x = Math.PI/2;
  seal.position.copy(housing.position);
  const screen = block(g, 'black', 0, 1.435, 1.61, 3.136, .11, .886);
  screen.material = glass;
  screen.userData.flightScreen = true;

  // A thin glare shield shades the glass. The sign sits on its own
  // bracket with its face 5 mm behind the Walk station label.
  loft(g, 'slate', [
    [2.092, 0, 1.447, 3.312, .412, .07], [2.126, 0, 1.42, 3.48, .532, .095],
  ]);
  block(g, 'steel', 0, 1.267, 2.256, 2.28, .072, .265);
  block(g, 'black', 0, 1.228, 2.275, 2.243, .016, .235);
  for (const s of signs) {
    block(g, 'steel', s*1.578, 1.381, 1.61, .012, .008, .914);
    block(g, 'steel', 0, 1.381, 1.61+s*.452, 3.144, .008, .01);
    const x = s*1.682;
    // Monitor stanchion, recessed grab rail and insulated sleeve.
    block(g, 'slate', s*1.588, 1.517, 1.552, .189, .213, 1.106);
    block(g, 'oxide', x, 1.454, 1.538, .017, .071, .991);
    for (const z of [1.302,1.774]) {
      block(g, 'plate', x, 1.361, z, .066, .22, .047);
      drum(g, 'edge', x, 1.269, z, .026, .056, 10);
    }
    drum(g, 'steel', x, 1.269, 1.538, .016, .466, 10);
    drum(g, 'black', x, 1.269, 1.538, .021, .304, 10);
    for (const end of signs) {
      drum(trim, 'oxide', x, 1.269, 1.538+end*.155, .024, .011, 10);
      drum(trim, 'steel', x, 1.269, 1.538+end*.168, .025, .016, 10);
    }
    block(g, 'black', s*1.377, 1.24, 2.095, .326, .045, .014);
    block(g, 'lamp', s*1.377, 1.24, 2.087, .236, .009, .004);
    block(g, director ? 'hot' : 'ion', s*1.649, 1.408, 1.96, .018, .007, .006);
  }
}

// D09 places the pilot and navigator ahead of the director.
function flightStation(director = false) {
  const g = watchCouch(false), trim = new Group();
  for (const part of g.children) part.position.z += plinth;
  loft(g, 'slate', [
    [0, 0, .51, 3.82, 2.95, .48], [.084, 0, .51, 3.7, 2.83, .46],
  ]);
  block(g, 'black', 0, 1.56, .52, 3.3, .37, .94);
  for (const s of signs) {
    const x = s*1.21;
    loft(g, 'steel', [
      [.08, x, 1.19, .91, 1.24, .16], [.32, x, 1.19, .79, 1.09, .13],
      [.91, x, 1.15, .98, 1.19, .16],
    ]);
    // A removable filter follows the taper on the front of the plinth.
    block(g, 'black', x, .599, .615, .531, .024, .254).rotation.x = .151;
    for (let i=0; i<6; i++) {
      block(g, 'plate', x, .603-i*.005, .529+i*.034, .462, .018, .012);
    }
    for (const side of signs) {
      block(trim,'steel',x+side*.275,.597,.615,.03,.024,.298).rotateX(.151);
      block(trim,'steel',x,.599-side*.021,.615+side*.138,.563,.024,.024).rotateX(.151);
      block(trim,'edge',x+side*.275,.583,.615,.012,.012,.132).rotateX(.151);
      block(trim,'oxide',x+side*.275,.569,.678,.02,.009,.025).rotateX(.151);
    }
    loft(trim, 'black', [
      [.085, x, 1.19, .95, 1.27, .172], [.138, x, 1.19, .901, 1.21, .157],
    ]);
    block(g, 'oxide', s*.75, .004, .09, .029, 1.47, .014);
    block(g, 'hot', s*.75, -.665, .099, .019, .058, .008);
  }
  // Keep the tiny surface fittings out of the walking collision list.
  handControls(g, trim);
  flightDesk(g, trim);
  flightMonitor(g, trim, director);
  for (const part of trim.children) part.userData.walkSurface = true;
  g.add(...trim.children);
  flightRail(g);
  return g;
}

// Each forward receiver has an isolated pedestal, a finned amplifier and
// a tapered feedthrough to the sensor array beyond the pressure cap.
function receiver(g, x, y) {
  drum(g, 'slate', x, y, .18, 2.04, .36, 12, 1.84);
  drum(g, 'steel', x, y, .61, 1.59, .54, 12, 1.2);
  drum(g, 'black', x, y, 2.21, 1.12, 2.78, 24);
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6, dx = Math.sin(a), dy = Math.cos(a);
    block(g, 'plate', x + dx * 1.31, y + dy * 1.31, 2.2, .15, .54, 2.48, -a);
    drum(g, 'edge', x + dx * 1.72, y + dy * 1.72, .4, .088, .13, 6);
  }
  for (const z of [.96, 3.46]) {
    drum(g, 'steel', x, y, z, 1.63, .21, 24);
    drum(g, 'oxide', x, y, z, 1.65, .076, 24);
  }
  drum(g, 'slate', x, y, 4.02, 1.37, .94, 12);
  drum(g, 'plate', x, y, 5.245, 1.37, 1.51, 12, .64);
  drum(g, 'black', x, y, 6.32, .61, .69, 16);
  for (const z of [4.53, 6.62]) drum(g, 'steel', x, y, z, 1.49, .19, 12);
  drum(g, 'edge', x, y, 6.726, .98, .048, 16, .87);
  drum(g, 'black', x, y, 6.746, .72, .022, 16);
}

// The supply and return pass over the lift aisle and feed both receivers.
function avionics(g) {
  const rack = new Group();
  vault(rack);
  for (const s of signs) {
    for (const x of [4.526, 10.34, 16.126]) place(g, rack, x * s, -7.226, 0, -1);
    place(g, rack, 13.4 * s, 7.226, 0, 1);
    receiver(g, s * 6.04, 7.568);
    for (const line of signs) {
      const finish = line > 0 ? 'oxide' : 'edge';
      const z = 4.02 + line * .219;
      drum(g, finish, s * 10.34, -7.226, z, .141, 11.6, 12).rotation.y = Math.PI / 2;
      drum(g, finish, s * 13.4, -.6, z, .141, 13.252, 12).rotation.x = Math.PI / 2;
      drum(g, finish, s * 9.72, 7.568, z, .141, 7.36, 12).rotation.y = Math.PI / 2;
    }
    for (const y of [-7.226, -3.255, 0, 3.255]) {
      block(g, 'slate', s * 13.4, y, 4.02, .492, .396, .901);
      block(g, 'steel', s * 13.4, y, 5.541, .161, .177, 2.402);
      block(g, 'plate', s * 13.4, y, 6.66, .786, .601, .2);
    }
  }
}

// Four bays of blast plate follow the arch. A door in the inboard wall
// leaves the CIC passage open at ship y = 6.2 m.
const framePitch = 2.7;
const frameY = bay => 3.18 + bay * framePitch;
function flightShield(g, s) {
  for (let i = 0; i < 4; i++) {
    const y = frameY(i + .5), passage = s > 0 && i === 2;
    const x = s * 6.04;
    // Split the bevel from the wall so its collision bounds stay overhead.
    const base = passage ? 2.46 : 0;
    block(g, 'slate', x, y, (base + 4.19)/2, .42, framePitch, 4.19 - base);
    loft(g, 'slate', [
      [4.19, x, y, .42, framePitch, .07],
      [6.48, s * 3.75, y, .42, framePitch, .07],
    ]);
    if (passage) {
      block(g, 'steel', x, y, 2.46, .57, framePitch, .18);
      for (const t of signs) {
        block(g, 'steel', x, y + t * 1.21, 1.19, .57, .28, 2.38);
        block(g, 'oxide', x, y + t * 1.068, 1.19, .41, .045, 2.38);
        block(g, 'ion', x + t * .292, y, 2.46, .025, 1.64, .071);
      }
      continue;
    }
    for (const t of signs) {
      const u = x + t * .246;
      loft(g, 'plate', [
        [.18, u, y, .09, 1.84, .032],
        [.44, u, y, .09, 2.29, .032],
        [3.52, u, y, .09, 2.29, .032],
        [3.79, u, y, .09, 1.84, .032],
      ]);
      block(g, 'oxide', u + t * .05, y, 3.33, .022, 2.28, .121);
      for (const z of [.57, 3.02]) block(g, 'steel', u + t * .064, y, z, .052, 1.88, .072);
    }
    if (i === 1) {
      // A matching local panel stands at the end of each service aisle.
      watchPanel(g,s*5.75,y,1.486,-s*Math.PI/2);
      for (const t of signs) {
        const v = y+t*.698;
        block(g,'slate',s*5.715,v,1.549,.099,.406,1.931);
        block(g,'black',s*5.657,v,1.627,.045,.291,.916);
        for (let n=0;n<6;n++) block(g,'steel',s*5.63,v,1.299+n*.129,.064,.254,.059);
      }
    }
  }
  // Return the side armor behind the common plot.
  loft(g, 'slate', [
    [0, s * 5, frameY(4), 2.14, .62, .1],
    [4.19, s * 5, frameY(4), 2.14, .62, .1],
    [5.81, s * 4.19, frameY(4), .52, .62, .1],
  ]);
}

function bridgeEnds(g) {
  // The port-side approach from the lift opens just behind the navigator.
  // Separate plates either side keep the collision shape open at the door.
  const y = frameY(0);
  for (const [a,b] of [[-6.04,1.51],[3.89,6.04]]) {
    block(g,'slate',(a+b)/2,y,2.095,b-a,.33,4.19);
    block(g,'steel',(a+b)/2,y+.177,1.27,b-a-.09,.043,2.34);
    block(g,'oxide',(a+b)/2,y+.207,1.32,b-a-.09,.025,.08);
  }
  block(g,'slate',2.7,y,3.275,2.38,.33,1.83);
  for (const x of [-4.86,-2.48,-.1,4.87]) {
    watchPanel(g,x,y+.207,1.61,Math.PI);
    block(g,'black',x,y+.207,2.296,1.27,.029,.106);
    block(g,'lamp',x,y+.225,2.296,1.154,.012,.022);
  }
  loft(g,'slate',[
    [4.19,0,y,12.08,.33,.064], [6.48,0,y,7.5,.33,.064],
  ]).userData.canopy = true;
  // The forward chart stops below the crown. Seal the gap above it and
  // bridge the last seam between the two armored shoulders.
  block(g,'slate',0,frameY(4),6.141,8.22,.39,.717).userData.canopy = true;
  block(g,'slate',0,(y+frameY(4))/2,6.535,7.78,11.08,.244).userData.canopy = true;
}

function flightRoom(g) {
  bridgeEnds(g);
  const helm = flightStation();
  for (const {x,y,director} of stations) place(g, director ? flightStation(true) : helm, x, y, 0, 1);

  // A common navigation display inside the pressure hull. The board and
  // header faces sit just behind the live overlays at y = 13.25 m.
  block(g, 'slate', 0, 13.928, 2.913, 8.11, 1.204, 5.826);
  block(g, 'steel', 0, 13.305, 3.65, 7.792, .064, 2.812);
  block(g, 'black', 0, 13.289, 3.65, 7.52, .065, 2.52);
  block(g, 'black', 0, 13.294, 5.36, 4.29, .076, .474);
  for (const s of signs) {
    flightShield(g, s);
    block(g, 'hot', s * 2.989, 13.299, 5.36, 1.415, .088, .077).material = red;
    for (const u of [.971, 2.895]) {
      block(g, 'black', s * u, 13.285, 1.171, 1.842, .109, 1.802);
      block(g, 'plate', s * u, 13.219, 1.171, 1.717, .077, 1.697);
      block(g, 'oxide', s * u, 13.161, 1.761, 1.689, .058, .112);
      for (const h of [.58, 1.47]) block(g, 'edge', s * u, 13.109, h, .45, .116, .065);
    }

    // Cable trays outside the armor, task lighting on the inside.
    for (const x of [4.95, 5.32]) {
      drum(g, 'black', s * x, 8.478, 5.841, .165, 11.865, 12).rotation.x = Math.PI / 2;
    }
    block(g, 'steel', s * 5.136, 8.478, 5.609, .868, 11.865, .204);
    block(g, 'oxide', s * 4.887, 8.478, .04, .119, 11.865, .071);
    for (const y of [5.019, 10.423]) {
      block(g, 'black', s * 4.5, y, 5.465, .239, 3.67, .105).rotation.y = s * Math.PI / 4;
      block(g, 'lamp', s * 4.46, y, 5.425, .068, 3.51, .015).rotation.y = s * Math.PI / 4;
      block(g, 'hot', s * 4.887, y, .08, .026, .356, .016);
    }
  }

  // Three transverse ribs support the crown inside the roof.
  for (const y of [frameY(0), frameY(2), frameY(4)]) {
    block(g, 'steel', 0, y, 6.44, 8.02, .418, .57);
    block(g, 'black', 0, y, 6.134, 7.76, .448, .119);
    for (const s of signs) {
      block(g, 'black', s * 6.04, y, 2.244, .524, .601, 4.488);
      block(g, 'plate', s * 6.04, y, 2.211, .571, .467, 4.422);
      block(g, 'oxide', s * 6.04, y - .318, 2.46, .381, .054, 1.942);
      block(g, 'edge', s * 5.706, y, 1.491, .138, .33, 1.915);
      block(g, 'hot', s * 5.633, y, 1.491, .02, .044, 1.516).material = red;
      block(g, 'steel', s * 4.943, y, 5.279, .643, .477, 3.19).rotation.y = -s * .784;
      const accent = block(g, 'hot', s * 4.943, y - .244, 5.279, .045, .016, 2.18);
      accent.rotation.y = -s * .784;
      accent.material = red;
      block(g, 'steel', s * 2.463, y, 6.051, 2.026, .221, .07);
      block(g, 'lamp', s * 2.463, y, 6.014, 1.918, .063, .011);
    }
  }
}

export function flightControl(g) {
  const flight = new Group();
  flightRoom(flight);
  place(g, flight, flightOrigin.x, flightOrigin.y, flightOrigin.z, 1);

  const passages = new Group();
  commandPassages(passages);
  place(g, passages, 0, 0, flightOrigin.z, 1);
}

export function operations(g) {
  // The raised watch shares the CIC pressure shell with the command table.
  const watch = new Group();
  capsuleShell(watch);
  capsuleConsoles(watch);
  watchFloor(watch);
  place(g, watch, 0, 0, layout.bridgeDeck, 1);

  const forward = new Group();
  avionics(forward);
  place(g, forward, 0, 0, avionicsDeck, 1);
}

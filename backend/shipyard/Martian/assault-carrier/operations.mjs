import { Group, Vector3 } from 'three';
import { block, drum, loft as clipped, material } from '../battlecruiser-precursor/forms.mjs';

import { capsuleShell, watchPanel } from './capsuleShell.mjs';
import { capsuleConsoles, watchCouch } from './capsuleConsoles.mjs';
import { watchFloor } from './watchFloor.mjs';
import layout from './layout.json' with { type: 'json' };

export const flightOrigin = { x: -11.93, y: -3.75, z: layout.bridgeDeck };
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
red.emissiveIntensity = 1.25;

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

// D09 places the pilot and navigator ahead of the director. Each bank wraps
// around the couch so the stick and split throttle stay within reach under thrust.
function flightStation(director = false) {
  // These couches run on the same dampers as those in the watch, but
  // sit on a raised equipment plinth with controls beside the armrests.
  const g = watchCouch();
  for (const part of g.children) part.position.z += .082;
  loft(g, 'slate', [
    [0, 0, .51, 3.82, 2.95, .48], [.084, 0, .51, 3.7, 2.83, .46],
  ]);
  block(g, 'black', 0, 1.56, .52, 3.3, .37, .94);
  for (const s of signs) {
    const x = s * 1.21;
    loft(g, 'steel', [
      [.08, x, 1.19, .91, 1.24, .16], [.32, x, 1.19, .79, 1.09, .13],
      [.91, x, .99, .98, 1.51, .16],
    ]);
    block(g, 'black', x, .435, .547, .66, .098, .5).rotation.x = .595;
    for (let i = 0; i < 4; i++) {
      block(g, 'edge', x, .463 - i * .064, .407 + i * .095, .52, .083, .025);
    }
    block(g, 'oxide', s * .75, .004, .09, .073, 1.47, .014);
    block(g, 'hot', s * .75, -.665, .099, .054, .105, .008);
  }

  // Match the CIC's live glass and secondary horizontal telemetry panel.
  loft(g, 'plate', [
    [.86, 0, 1.158, 3.23, 1.15, .19], [.952, 0, 1.133, 3.58, 1.31, .19],
    [.998, 0, 1.133, 3.49, 1.25, .19],
  ]);
  block(g, 'black', 0, .985, 1.013, 1.57, .615, .04);
  block(g, 'ion', 0, .985, 1.036, 1.47, .49, .012);
  block(g, 'black', 0, 1.62, 1.568, 3.38, .298, 1.161);
  block(g, 'edge', 0, 1.51, 1.61, 3.202, .096, .945);
  const screen = block(g, 'lamp', 0, 1.435, 1.61, 3.1, .11, .86);
  screen.userData.flightScreen = true;
  // Glare hood with a recessed strip for the station name.
  block(g, 'slate', 0, 1.517, 2.237, 3.58, .589, .328);
  block(g, 'black', 0, 1.244, 2.275, 2.26, .046, .25);
  for (const s of signs) {
    const x = s * 1.206;
    block(g, 'oxide', s * 1.694, 1.471, 1.548, .167, .428, 1.157);
    block(g, 'black', s * 1.694, 1.245, 1.516, .09, .056, .746);
    block(g, 'hot', s * 1.438, 1.217, 2.267, .422, .028, .051).material = red;
    // Rows of guarded switches with a rotary encoder above each pair.
    block(g, 'black', x, .942, 1.022, .709, .708, .093).rotation.x = .112;
    for (let i = 0; i < 4; i++) {
      const u = x + (i - 1.5) * .156;
      drum(g, 'edge', u, 1.167, 1.119, .055, .096, 12);
      block(g, i % 2 ? 'ion' : 'hot', u, 1.167, 1.169, .017, .069, .008, s * i * .33);
      for (const j of [0, 1]) {
        block(g, i === 0 ? 'oxide' : 'plate', u, .722 + j * .17, 1.061 + j * .019, .115, .118, .054);
        block(g, i === 0 ? 'hot' : 'edge', u, .715 + j * .17, 1.091 + j * .019, .07, .018, .009);
      }
    }
    // The restraint anchors and arm controls stay inboard of the stick
    // and throttle. Low guards stop a hand sliding into the selector keys.
    block(g, 'steel', s * .68, .091, .703, .28, .577, .277);
    block(g, 'black', s * .68, .133, .855, .302, .63, .077);
    block(g, 'plate', s * .823, .16, .907, .026, .519, .086);
    for (const u of [.905,1.523]) {
      block(g, 'steel', s * u, .942, 1.072, .021, .696, .075).rotation.x = .112;
    }
    // Handholds return into the monitor frame outside the live display.
    for (const h of [1.273,1.774]) {
      block(g,'plate',s*1.694,1.19,h,.107,.167,.079);
    }
    drum(g,'edge',s*1.694,1.143,1.524,.026,.501,10);
    drum(g,'black',s*1.694,1.143,1.524,.031,.325,10);
    block(g,director?'hot':'ion',s*1.694,1.096,1.774,.068,.027,.029);
  }
  // Starboard side stick with a thumb switch, port throttle detents.
  drum(g, 'steel', .68, .291, .936, .12, .093, 12, .065);
  block(g, 'black', .68, .267, 1.066, .086, .103, .221).rotation.x = .264;
  block(g, 'plate', .68, .23, 1.174, .138, .118, .083);
  block(g, 'hot', .652, .166, 1.182, .048, .022, .039);
  for (const x of [-.75, -.61]) {
    block(g, 'plate', x, .124, .9, .057, .526, .02);
    block(g, 'edge', x, .225, .97, .032, .056, .151).rotation.x = -.43;
    block(g, 'oxide', x, .26, 1.058, .122, .114, .079);
    for (const v of [.237,.262,.287]) block(g,'black',x,v,1.098,.097,.013,.009);
  }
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
// leaves the CIC passage open at ship y = 6.2 m. The end toward the
// lift stays open across the full width between the two frame posts.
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

function flightRoom(g) {
  const helm = flightStation();
  for (const s of signs) place(g, helm, s * 2.48, 9, 0, 1);
  place(g, flightStation(true), 0, 5.25, 0, 1);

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
      block(g, 'lamp', s * 4.5, y, 5.465, .28, 3.67, .095).rotation.y = s * Math.PI / 4;
      block(g, 'hot', s * 4.887, y, .08, .068, 1.31, .022);
    }
  }

  // Leave the center open between frames, including in the plan view.
  for (const y of [frameY(0), frameY(2), frameY(4)]) {
    block(g, 'steel', 0, y, 6.44, 8.02, .418, .57);
    block(g, 'black', 0, y, 6.134, 7.76, .448, .119);
    for (const s of signs) {
      block(g, 'black', s * 6.04, y, 2.244, .524, .601, 4.488);
      block(g, 'plate', s * 6.04, y, 2.211, .571, .467, 4.422);
      block(g, 'oxide', s * 6.04, y - .318, 2.46, .381, .054, 1.942);
      block(g, 'edge', s * 5.706, y, 1.491, .138, .33, 1.915);
      block(g, 'hot', s * 5.628, y, 1.491, .041, .186, 1.772).material = red;
      block(g, 'steel', s * 4.943, y, 5.279, .643, .477, 3.19).rotation.y = -s * .784;
      const accent = block(g, 'hot', s * 4.943, y - .253, 5.279, .144, .06, 2.68);
      accent.rotation.y = -s * .784;
      accent.material = red;
      block(g, 'lamp', s * 2.463, y, 6.051, 2.026, .268, .065);
    }
  }
}

export function flightControl(g) {
  const flight = new Group();
  flightRoom(flight);
  place(g, flight, flightOrigin.x, flightOrigin.y, flightOrigin.z, 1);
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

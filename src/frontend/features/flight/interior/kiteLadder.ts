import { CylinderGeometry, TorusGeometry } from 'three';
import { iron, pitch, sides, silver, slate, steel, type Section } from './kiteSection';

// Ten open steps and the lip of the pilot gallery make eleven equal rises.
const foot = -.25, landing = 1.15, run = landing - foot;
const rises = 11;
const along = (h: number) => foot + run * h / pitch;

function tread(decks: Section, y: number, z: number) {
  if (!decks.near) {
    decks.box(steel, 0, y, z - .021, .83, .16, .042);
    return;
  }

  // Folded edges and slotted web. Leave the holes open for light from below.
  for (const s of sides) {
    decks.box(steel, 0, y + s * .069, z - .021, .83, .022, .042);
    decks.box(silver, 0, y + s * .079, z - .006, .827, .006, .009);
    decks.box(iron, s * .401, y - .009, z - .05, .028, .138, .016);
  }
  for (let i = -8; i <= 8; i++) {
    decks.panel(silver, (u, v, t) => [
      i * .05 + (u - .5) * .03 + (v - .5) * .012, y + (v - .5) * .116, z + (t - 1) * .014,
    ]);
  }
}

// The channel flanges are cut level at the foot and plumb against the landing.
function stringer(decks: Section, side: number, z: number) {
  function strip(paint: number, x: number, w: number, lo: number, hi: number) {
    decks.panel(paint, (u, v, t) => {
      const offset = lo + v * (hi - lo);
      // Seat the channel 2 mm below the overlapping gallery trim.
      const h = t * (pitch - .002 - Math.max(0, offset) * pitch / run);
      return [side * x + (u - .5) * w, along(h) + offset, z + h];
    });
  }
  const web = decks.near ? .076 : .094;
  strip(steel, .426, .024, -web, 0);
  strip(steel, .426, .024, 0, web);
  decks.box(slate, side * .43, foot, z + .009, .06, .22, .018);
  if (!decks.near) return;
  strip(silver, .433, .046, -.094, -web);
  strip(silver, .433, .046, web, .094);

  // Captive hex heads in the recess on the outside of each channel.
  for (let i = 1; i < rises; i++) {
    const h = i * pitch / rises - .022;
    const bolt = (paint: number, x: number, radius: number, length: number, segments: number) =>
      decks.add(paint, new CylinderGeometry(radius, radius, length, segments)
        .rotateZ(Math.PI / 2).translate(side * x, along(h), z + h));
    bolt(iron, .44, .018, .004, 10);
    bolt(silver, .445, .012, .006, 6);
  }
}

type BendPoint = [y: number, height: number];

function handrail(decks: Section, x: number, z: number) {
  const angle = Math.atan2(pitch, run), radius = .022;
  const segments = decks.near ? 12 : 6;
  function tube([y, h]: BendPoint, [endY, endH]: BendPoint, r = radius) {
    const dy = endY - y, dh = endH - h;
    decks.add(silver, new CylinderGeometry(r, r, Math.hypot(dy, dh), segments, 1, true)
      .rotateX(Math.atan2(dh, dy)).translate(x, y + dy / 2, z + h + dh / 2));
  }

  // Trim the straight tube to the tangent points of each elbow in the YZ plane.
  function elbow([y, h]: BendPoint, from: number, to: number) {
    const r = .075, trim = r * Math.tan((from - to) / 2);
    const start: BendPoint = [y - trim * Math.cos(from), h - trim * Math.sin(from)];
    const end: BendPoint = [y + trim * Math.cos(to), h + trim * Math.sin(to)];
    decks.add(silver, new TorusGeometry(r, radius, segments, decks.near ? 8 : 3, from - to)
      .rotateZ(-from).rotateY(-Math.PI / 2)
      .translate(x, end[0] + r * Math.sin(to), z + end[1] - r * Math.cos(to)));
    return { start, end };
  }

  // The stand-offs are perpendicular to the stringers. Continue the rail
  // above the gallery so a climber can keep a hand on it while stepping off.
  const reach = .54;
  const grip = (h: number): BendPoint => [along(h) - reach * Math.sin(angle), h + reach * Math.cos(angle)];
  const lower = elbow(grip(.6), angle + Math.PI / 2, angle);
  const high = pitch + 1, post = 1.34;
  const upper = elbow([along(high) - reach / Math.sin(angle), high], angle, 0);
  const back = elbow([post, high], 0, -Math.PI / 2);
  tube([along(.6), .6], lower.start);
  tube(lower.end, upper.start);
  tube(upper.end, back.start);
  tube(back.end, [post, pitch]);
  for (const h of [1.4, 2.2, 3]) tube([along(h), h], grip(h), .016);
  if (decks.near) {
    for (const h of [.6, 1.4, 2.2, 3]) {
      decks.add(slate, new CylinderGeometry(.027, .029, .126, segments)
        .rotateX(angle + Math.PI / 2).translate(x, along(h) - .035, z + h + .015));
    }
    decks.drum(slate, x, post, z + pitch + .022, .03, .044);
    decks.drum(silver, x, post, z + pitch + .051, .026, .014);
  }
}

export function bridgeLadder(decks: Section, z: number) {
  for (const side of sides) {
    stringer(decks, side, z);
    handrail(decks, side * .43, z);
  }
  for (let i = 1; i < rises; i++) {
    const h = i * pitch / rises;
    tread(decks, along(h), z + h);
  }
}

import { CylinderGeometry, DoubleSide, Group, MeshStandardMaterial, PlaneGeometry } from 'three';
import { block, loft } from '../battlecruiser-precursor/forms.mjs';
import layout from './layout.json' with { type: 'json' };

const sides = [-1, 1];
const linen = new MeshStandardMaterial({
  name: 'Recovery linen', color: 0x93b4b4, roughness: .94, side: DoubleSide,
});
const cushion = loft(new Group(), 'cream', [
  [-.5, 0, 0, .41, .46, .09], [.03, 0, 0, .5, .5, .095], [.5, 0, 0, .34, .40, .12],
]).geometry;
const plinth = loft(new Group(), 'slate', [
  [-.5, 0, 0, .5, .5, .07], [.09, 0, 0, .5, .5, .07], [.5, 0, 0, .45, .46, .07],
]).geometry;
const grip = new CylinderGeometry(.5, .5, 1, 8).rotateZ(Math.PI/2);
const bar = new CylinderGeometry(.5, .5, 1, 8, 1, true);

// The folded curtain narrows at the tie and flares at the hem.
const curtain = new PlaneGeometry(1, 1, 16, 2).rotateX(Math.PI/2);
const folds = curtain.attributes.position;
for (let i = 0; i < folds.count; i++) {
  const tie = Math.abs(folds.getZ(i)) < .01;
  const pleat = i % 17 % 2 ? .5 : -.5;
  folds.setXYZ(i, folds.getX(i) * (tie ? .7 : 1), pleat * (tie ? .52 : 1), tie ? -.15 : folds.getZ(i));
}
curtain.computeVertexNormals();

// Keep fittings in ship coordinates until collision sampling. Each rank
// faces the centre aisle. Local u increases from the foot toward the head.
function bed(g, finish, s, y) {
  function fit(paint, u, v, h, w, d, t, shape) {
    const mesh = block(g, 'slate', -6.35+s*(1.88+u), y+v, layout.infirmaryDeck+h, w, d, t);
    mesh.material = paint === linen ? linen : finish(paint);
    if (shape) mesh.geometry = shape;
    return mesh;
  }
  // Details within the solid envelope of the bed or its service panel.
  function trim(...args) {
    fit(...args).userData.walkSurface = true;
  }

  // Floor sockets support the lift and two personal drawers under the bed.
  fit('slate', 0, 0, .11, 2.05, .96, .22, plinth);
  fit('steel', 0, 0, .391, 1.85, .84, .342);
  fit('edge', 0, 0, .63, 1.68, .71, .136);
  fit('enamel', 0, 0, .774, 2.22, 1.12, .152, plinth);
  fit('foam', 0, 0, .93, 2.19, 1.04, .16);
  for (const t of sides) {
    trim('enamel', t*.447, .445, .39, .851, .05, .273);
    trim('slate', t*.447, .475, .409, .32, .018, .079);
    trim('edge', t*.447, .49, .414, .22, .023, .036);
    trim('amber', t*.447+.308, .479, .409, .084, .018, .038);
  }

  // A spare blanket folds behind the knee strap. The push releases sit
  // above the webbing so either attendant can disconnect the patient.
  trim(linen, .765, 0, 1.107, .54, .855, .202, cushion);
  for (const h of [1.046, 1.101]) trim(linen, -.822, 0, h, .436, .97, .09, cushion);
  trim('sea', -.822, -.21, 1.149, .29, .051, .009);
  for (const t of sides) {
    const u = t*.383;
    trim('black', u, 0, 1.019, .097, 1.06, .018);
    trim('steel', u, .161, 1.042, .134, .154, .028);
    trim('edge', u, .161, 1.061, .104, .115, .018);
    trim('amber', u, .161, 1.076, .066, .074, .012);
    for (const v of sides) {
      trim('black', u, v*.525, .93, .097, .011, .164);
      trim('slate', u, v*.54, .82, .135, .04, .086);
      fit('edge', .145+v*.61, t*.542, .986, .05, .036, .305).rotation.y = s*v*.24;
    }
    fit('sea', .145, t*.542, 1.14, 1.33, .047, .059, grip);
    trim('enamel', .207, t*.542, 1.14, .568, .052, .067, grip);
  }
  // The patient can reach the call pad on the inside of the guard.
  trim('steel', .105, .475, 1.131, .211, .111, .055);
  trim('slate', .105, .468, 1.159, .186, .089, .011);
  trim('amber', .063, .468, 1.171, .077, .071, .016);
  trim('enamel', .063, .468, 1.181, .05, .016, .004);
  trim('enamel', .063, .468, 1.181, .016, .05, .006);
  trim('ion', .151, .468, 1.17, .039, .024, .012);

  // Open foot grip and protected berth ID facing the transfer aisle.
  fit('sea', -1.143, 0, .906, .086, .934, .26);
  for (const t of sides) {
    trim('sea', -1.143, t*.4, 1.116, .081, .093, .171);
    trim('amber', -1.143, t*.4, 1.22, .087, .097, .06);
    trim('edge', -1.143, t*.405, .907, .089, .017, .182);
  }
  trim('edge', -1.143, 0, 1.216, .059, .76, .059, bar);
  trim('black', -1.191, 0, .924, .01, .39, .14);
  trim('ion', -1.19, .32, .924, .008, .065, .022);
  trim('slate', -.936, 0, .384, .029, .589, .132);
  trim('edge', -.959, 0, .383, .037, .437, .068);
  trim('amber', -.986, 0, .383, .019, .17, .043);

  // Each patient has a vitals screen, utility sockets and a
  // shielded task light.
  fit('steel', 1.25, 0, 1.267, .136, 1.55, 2.534);
  fit('enamel', 1.154, 0, 1.685, .056, 1.36, 1.211);
  fit('sea', 1.136, 0, 1.317, .041, 1.426, .173);
  trim('slate', 1.11, 0, 1.713, .042, .695, .432);
  trim('black', 1.083, 0, 1.713, .01, .634, .361);
  for (const t of sides) {
    trim('steel', 1.106, t*.503, 1.713, .04, .188, .41);
    trim('black', 1.079, t*.503, 1.772, .014, .13, .202);
    trim(t > 0 ? 'amber' : 'ion', 1.07, t*.503, 1.628, .032, .099, .078);
    for (let j = 0; j < 3; j++) trim('edge', 1.064, t*.503, 1.719+j*.058, .02, .079, .017);
    trim('edge', 1.101, t*.486, 1.322, .031, .178, .089);
    trim('black', 1.079, t*.486, 1.322, .013, .115, .05);
  }
  fit('sea', .952, 0, 2.301, .464, 1.234, .11, plinth);
  trim('black', .89, 0, 2.234, .221, 1.034, .024);
  trim('lamp', .868, 0, 2.213, .12, .918, .019);

  // Ceiling hangers keep the U-shaped rails above the sightline to the
  // recovery sign. The leaves park at the head, clear of the supply wall.
  for (const t of sides) {
    for (const u of [-.9, .89]) fit('steel', u, t*.723, 3.576, .064, .039, .368);
    fit('edge', -.04, t*.723, 3.362, 2.216, .046, .061);
    fit(linen, .876, t*.723, 1.864, .347, .12, 2.94, curtain);
    trim('sea', .876, t*.723, 1.423, .26, .068, .096);
    trim('edge', .876, t*.723, 1.423, .093, .084, .072);
  }
  fit('edge', -1.171, 0, 3.362, .046, 1.492, .061);
}

export function recoveryWard(g, finish) {
  for (const y of [-7, -9.1, -11.2]) {
    for (const s of sides) bed(g, finish, s, y);
  }
}

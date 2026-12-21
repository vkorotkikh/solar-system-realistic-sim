// Fixed fittings in the tower's +Z-forward frame, all measurements in metres.
export function broadsideLights({box, lamp}) {
  const pair = [-1, 1];
  for (const side of pair) {
    // Hooded inspection lights above the raised name. The lower edge of the
    // visor sits outside the plate and clears the tops of the stencil strokes.
    for (const z of [131.5, 147.5, 163.5]) {
      box('shadow', [side * 48.29, 4.96, z], [.35, 1.02, 4.08]);
      box('graphite', [side * 48.52, 5.35, z], [.86, .31, 4.46]);
      box('steel', [side * 48.92, 5.35, z], [.14, .25, 3.65]);
      lamp('port', [side * 48.56, 4.82, z], [.24, .52, 2.19]);
    }

    // Small paired inspection marks on opposite edges of the reactor hatch.
    // Set them back from the hinges and keep the dark centre free of light.
    for (const edge of pair) {
      const y = edge * 11.2, z = 94 + edge * 5;
      box('graphite', [side * 47.47, y, z], [.43, 1.35, 5.46]);
      box('shadow', [side * 47.76, y, z], [.18, .9, 4.86]);
      for (const end of pair) {
        lamp(end < 0 ? 'warm' : 'port', [side * 47.91, y, z + end * 1.08], [.19, .52, 1.52]);
      }
    }

    // The raised dorsal and ventral sockets sit on the umbilical seals.
    // Keep even the lamp hoods below the docking ring (46.90 m).
    const seal = 46.294, hatch = 45.788, socket = 376.75;
    for (const end of pair) {
      for (let i = 0; i < 4; i++) {
        const z = socket + end * (8.25 + 2.64 * i);
        box('shadow', [0, side * (seal + .055), z], [8.94, .16, 1.64]);
        lamp('ice', [0, side * (seal + .185), z], [8.2, .14, .92]);
        box('steel', [0, side * (seal + .2), z + end * .68], [8.72, .24, .18]);
      }
      // The copper runners sit one step down, on the chamfered hatch.
      for (const edge of pair) {
        const x = edge * 6.25, z = socket + end * 12.21;
        box('graphite', [x, side * (hatch + .18), z], [1.12, .47, 11.2]);
        box('copper', [x, side * (hatch + .47), z], [.64, .2, 10.4]);
      }
    }

    // A common recessed seat for the narrow observation slits. The visor
    // stands proud of the glass, with a thin catch of light along the sill.
    function slit(face, y, z, lengths) {
      const span = lengths.reduce((a, b) => a + b) + .65 * (lengths.length - 1);
      const point = (depth, height, centre = z) => [side * (face + depth), y + height, centre];
      box('graphite', point(.08, 0), [.26, 1.78, span + 1.4]);
      box('shadow', point(.23, 0), [.14, 1.12, span + .76]);
      box('graphite', point(.34, .69), [.45, .3, span + 1.08]);
      box('steel', point(.28, -.66), [.27, .15, span + .86]);
      let start = z - span / 2;
      for (const length of lengths) {
        lamp('port', point(.34, 0, start + length / 2), [.14, .53, length]);
        start += length + .65;
      }
    }

    // Alternate long and short apertures on individual trunk service covers.
    slit(14.569, 37.35, 354.3, [4.1, 1.56]);
    slit(14.569, 37.35, 374.5, [3.4]);
    slit(14.569, -36, 364.4, [4.6]);
    slit(14.569, -36, 388.7, [1.52, 3.15]);

    // Waist armour between the recessed channels and the corner longerons.
    slit(31.5, 13.48, 310, [2.2, 6.5]);
    slit(31.5, 13.48, 334.8, [3.6]);
    slit(31.5, -13.48, 322.25, [4.2, 1.6]);

    // The lateral sockets are behind the gun bearings. Put the smaller
    // work lights on the fixed 45° casemate cheeks, |x| + |y| = 51.75.
    for (const up of pair) {
      const turn = 45 * side * up;
      const point = (d, z) => [side * (41.25 + d), up * (10.5 + d), z];
      const z = up > 0 ? 357 : 391;
      box('shadow', point(.045, z), [.23, 1.58, 3.55], turn);
      for (const dz of [-.8, .8]) {
        lamp('port', point(.16, z + dz), [.16, 1, .56], turn);
      }
      const marker = up > 0 ? 393 : 355;
      box('shadow', point(.045, marker), [.23, 1.26, 1.02], turn);
      lamp('warm', point(.16, marker), [.16, .63, .5], turn);
    }
  }
}

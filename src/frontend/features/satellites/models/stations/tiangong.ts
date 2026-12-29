import { assembly, box, cylinder, dish, pointed, sharingMass, sphere, truss } from '../partBuilders';
import type { Assembly, Part, SpacecraftModel } from '../spacecraftModel';
import { arm, panel, panelWing, ring, trackingWing } from './common';

/**
 * The Tiangong space station in its three-module T: the Tianhe core along the
 * flight direction, the Wentian laboratory to starboard and Mengtian to port,
 * a Shenzhou crew craft ahead and a Tianzhou cargo craft behind.
 *
 * Body frame: +X forward, +Y starboard, +Z toward the Earth. The origin is the
 * centre of Tianhe's docking node.
 *
 * Published figures (module lengths, diameters, masses and launch dates, wing
 * lengths and areas, arm lengths, the sizes of the two ferries, the control
 * moment gyros) are from the pages in `TIANGONG_SOURCES`, read 2026-12-26.
 * The length of each section of a module is not published and is
 * representative, as are the widths of the wings, which follow from their
 * published length and area.
 */

export const TIANGONG_SOURCES = [
  'https://en.wikipedia.org/wiki/Tiangong_space_station',
  'https://en.wikipedia.org/wiki/Tianhe_core_module',
  'https://en.wikipedia.org/wiki/Wentian_module',
  'https://en.wikipedia.org/wiki/Mengtian_module',
  'https://en.wikipedia.org/wiki/Shenzhou_(spacecraft)',
  'https://en.wikipedia.org/wiki/Tianzhou_(spacecraft)',
  'https://www.unoosa.org/documents/doc/psa/hsti/CSS_1stAO/CSS_1stAO_Handbook_2018.pdf',
  'https://www.cast.cn/news/7487'
] as const;

/** From the centre of the docking node to the face of each of its ports, m. */
const PORT = 1.6;
/** Radius of the wide sections: 4.2 m across (published). */
const WIDE_R = 2.1;
/** Radius of the node and the narrow sections: 2.8 m across (published). */
const NARROW_R = 1.4;

/** Shenzhou from its docking ring: 9.25 m by 2.8 m, 17 m over its main panels (published). */
function shenzhou(): Part[] {
  return sharingMass([
    ring('Shenzhou docking ring', 0, 0.65, 0.3),
    cylinder('Shenzhou orbital module', 'white-paint', 'x', [1.7, 0, 0], 2.8, 1.125),
    cylinder('Shenzhou descent module', 'blanket-grey', 'x', [4.1, 0, 0], 2.0, 1.0, { endRadiusM: 1.25 }),
    cylinder('Shenzhou service module', 'white-paint', 'x', [6.55, 0, 0], 2.9, 1.25, { endRadiusM: 1.4 }),
    cylinder('Shenzhou engine bay', 'blanket-grey', 'x', [8.5, 0, 0], 1.0, 1.4),
    cylinder('Shenzhou engine', 'dark', 'x', [9.125, 0, 0], 0.25, 0.3, { endRadiusM: 0.45, openEnded: true, hollow: true }),
    panel('Shenzhou solar panel', [6.6, 4.95, 0], 2.0, 7.1),
    panel('Shenzhou solar panel', [6.6, -4.95, 0], 2.0, 7.1)
  ], 8_000);
}

/** Tianzhou from its docking ring: 10.6 m by 3.35 m, 14.9 m over its panels (published). */
function tianzhou(): Part[] {
  return sharingMass([
    ring('Tianzhou docking ring', 0, 0.65, 0.3),
    cylinder('Tianzhou nose', 'white-paint', 'x', [0.7, 0, 0], 0.8, 0.65, { endRadiusM: 1.675 }),
    cylinder('Tianzhou cargo cabin', 'white-paint', 'x', [3.9, 0, 0], 5.6, 1.675),
    cylinder('Tianzhou band', 'blanket-grey', 'x', [3.9, 0, 0], 0.5, 1.69, { densityFactor: 0.2, areaFactor: 0 }),
    cylinder('Tianzhou collar', 'blanket-grey', 'x', [7.0, 0, 0], 0.6, 1.675, { endRadiusM: 1.4 }),
    cylinder('Tianzhou propulsion cabin', 'white-paint', 'x', [8.8, 0, 0], 3.0, 1.4),
    cylinder('Tianzhou engine', 'dark', 'x', [10.45, 0, 0], 0.3, 0.3, { endRadiusM: 0.5, openEnded: true, hollow: true }),
    panel('Tianzhou solar panel', [8.6, 4.4, 0], 2.1, 6.1),
    panel('Tianzhou solar panel', [8.6, -4.4, 0], 2.1, 6.1)
  ], 13_500);
}

/**
 * A laboratory's two great wings on the truss at its tail: each about 27 m
 * long and 138 m² (published), turning about the laboratory's axis and about
 * their own. Written with the laboratory's axis along X; the wings run out
 * along the parent's ±Y at angle zero.
 */
function laboratoryArrays(label: string, xM: number): Assembly {
  const wing = (side: '+y' | '-y'): Assembly => ({
    ...trackingWing(`${label} wing`, [0, side === '+y' ? 0.6 : -0.6, 0], side, sharingMass([
      box(`${label} wing root`, 'bare-metal', [0.5, 0, 0], [1.0, 0.5, 0.3])
    ], 60)),
    children: [assembly(`${label} wing blanket`, [1.0, 0, 0], sharingMass(wingBlanket(label), 620), {
      drive: { kind: 'extend', axis: 'x' }
    })]
  });
  return {
    label: `${label} array drive`,
    originM: [xM, 0, 0],
    // The outer joint turns about the laboratory's own axis, once an orbit.
    drive: { kind: 'sun', axis: 'x', normal: 'z' },
    parts: sharingMass([cylinder(`${label} array drive`, 'bare-metal', 'x', [0, 0, 0], 1.2, 0.7)], 300),
    children: [wing('+y'), wing('-y')]
  };
}

/** The blanket of one large wing: 26 m of cells 5.1 m wide between two edge booms, in ten panels. */
function wingBlanket(label: string): Part[] {
  const panels = 10;
  const gap = 0.07;
  const lengthM = 26;
  const each = (lengthM - gap * (panels - 1)) / panels;
  const parts: Part[] = [];
  for (let i = 0; i < panels; i += 1) parts.push(panel(`${label} wing panel`, [i * (each + gap) + each / 2, 0, 0], each, 5.1));
  parts.push(
    cylinder(`${label} wing boom`, 'bare-metal', 'x', [lengthM / 2, 0, -0.075], lengthM, 0.07),
    box(`${label} wing tip`, 'bare-metal', [lengthM + 0.05, 0, 0], [0.1, 5.2, 0.12])
  );
  return parts;
}

function tianhe(): { parts: Part[]; assemblies: Assembly[] } {
  // From the node back: narrow section, cone, wide section, resource cabin. 16.6 m in all (published).
  const narrowEnd = -PORT - 4.2;
  const coneEnd = narrowEnd - 1.0;
  const wideEnd = coneEnd - 6.2;
  const aftEnd = PORT - 16.6;
  const gyros = Array.from({ length: 6 }, (_, i) => {
    const angle = (Math.PI * 2 * i) / 6 + Math.PI / 6;
    // Six control moment gyros of 1,500 N m s sit outside on the cone (published); over 100 kg each.
    return sphere('control moment gyro', 'bare-metal', [narrowEnd - 0.5, Math.cos(angle) * 1.95, Math.sin(angle) * 1.95], 0.38, { massKg: 110 });
  });
  const parts: Part[] = sharingMass([
    sphere('Tianhe docking node', 'white-paint', [0, 0, 0], NARROW_R),
    cylinder('Tianhe forward port', 'ring', 'x', [PORT - 0.15, 0, 0], 0.3, 0.65),
    cylinder('Tianhe nadir port', 'ring', 'z', [0, 0, PORT - 0.15], 0.3, 0.65),
    cylinder('Tianhe starboard port', 'ring', 'y', [0, PORT - 0.15, 0], 0.3, 0.65),
    cylinder('Tianhe port-side port', 'ring', 'y', [0, -PORT + 0.15, 0], 0.3, 0.65),
    cylinder('Tianhe spacewalk hatch', 'ring', 'z', [0, 0, -PORT + 0.15], 0.3, 0.5),
    cylinder('Tianhe narrow section', 'white-paint', 'x', [(narrowEnd - PORT + 0.4) / 2, 0, 0], PORT - 0.4 - narrowEnd, NARROW_R),
    cylinder('Tianhe band', 'blanket-grey', 'x', [-PORT - 1.0, 0, 0], 0.6, NARROW_R + 0.02, { densityFactor: 0.2, areaFactor: 0 }),
    cylinder('Tianhe cone', 'white-paint', 'x', [(narrowEnd + coneEnd) / 2, 0, 0], 1.0, WIDE_R, { endRadiusM: NARROW_R }),
    cylinder('Tianhe wide section', 'white-paint', 'x', [(coneEnd + wideEnd) / 2, 0, 0], coneEnd - wideEnd, WIDE_R),
    cylinder('Tianhe radiator', 'radiator', 'x', [(coneEnd + wideEnd) / 2, 0, 0], 4.4, WIDE_R + 0.03, { densityFactor: 0.1, areaFactor: 0 }),
    cylinder('Tianhe collar', 'blanket-grey', 'x', [wideEnd - 0.3, 0, 0], 0.6, NARROW_R, { endRadiusM: WIDE_R }),
    cylinder('Tianhe resource cabin', 'white-paint', 'x', [(wideEnd - 0.6 + aftEnd + 0.3) / 2, 0, 0], wideEnd - 0.6 - aftEnd - 0.3, NARROW_R),
    cylinder('Tianhe aft port', 'ring', 'x', [aftEnd + 0.15, 0, 0], 0.3, 0.65),
    ...gyros,
    // Four orbit engines round the aft port, and a relay dish on the wide section.
    ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([y, z]) => (
      cylinder('Tianhe orbit engine', 'dark', 'x', [aftEnd + 0.2, y * 0.95, z * 0.95], 0.4, 0.22, { endRadiusM: 0.12, openEnded: true, hollow: true })
    )),
    cylinder('Tianhe relay antenna boom', 'bare-metal', 'z', [coneEnd - 4.6, 0, -WIDE_R - 0.8], 1.6, 0.06),
    dish('Tianhe relay antenna', 'z', -1, [coneEnd - 4.6, 0, -WIDE_R - 1.7], 0.7)
  ], 22_500 - 2 * 280 - 740);
  const coreWing = [
    ...panelWing('Tianhe wing', 12.6, 5.3, 6, 1.0)
  ];
  const assemblies: Assembly[] = [
    // Tianhe's own wings: 12.6 m long and 67 m² each (published), on the narrow section.
    trackingWing('Tianhe starboard wing', [-PORT - 2.9, NARROW_R - 0.05, 0], '+y', sharingMass(coreWing, 280)),
    trackingWing('Tianhe port wing', [-PORT - 2.9, -NARROW_R + 0.05, 0], '-y', sharingMass(coreWing, 280)),
    // The core's arm: 10.2 m long (published), reaching up and forward from the narrow section.
    { ...arm('Tianhe arm', 5.0, 0.16, 80), originM: [-PORT - 0.6, 0.5, -NARROW_R - 0.2], mount: [{ axis: 'y', deg: 100 }, { axis: 'z', deg: 25 }] }
  ];
  const armAssembly = assemblies[2];
  assemblies[2] = {
    ...armAssembly, parts: sharingMass(armAssembly.parts, 370),
    children: armAssembly.children?.map((child) => ({ ...child, parts: sharingMass(child.parts, 370) }))
  };
  return { parts, assemblies };
}

/** Wentian or Mengtian, written along +X from the node port: 17.9 m by 4.2 m, about 23 t (published). */
function laboratory(name: 'Wentian' | 'Mengtian'): { parts: Part[]; children: Assembly[] } {
  const workEnd = 0.3 + 0.7 + 8.6;
  const midEnd = workEnd + 0.6 + 4.2;
  const trussEnd = 17.9;
  const parts: Part[] = [
    ring(`${name} port`, 0, 0.65, 0.3),
    cylinder(`${name} collar`, 'blanket-grey', 'x', [0.65, 0, 0], 0.7, 0.9, { endRadiusM: WIDE_R }),
    cylinder(`${name} work cabin`, 'white-paint', 'x', [1.0 + 4.3, 0, 0], 8.6, WIDE_R),
    cylinder(`${name} radiator`, 'radiator', 'x', [1.0 + 4.3, 0, 0], 5.6, WIDE_R + 0.03, { densityFactor: 0.1, areaFactor: 0 }),
    cylinder(`${name} shoulder`, 'blanket-grey', 'x', [workEnd + 0.3, 0, 0], 0.6, WIDE_R, { endRadiusM: 1.5 }),
    cylinder(name === 'Wentian' ? 'Wentian airlock cabin' : 'Mengtian cargo cabin', 'white-paint', 'x', [workEnd + 0.6 + 2.1, 0, 0], 4.2, 1.5),
    // The tail is an open frame that carries the array drive.
    truss(`${name} tail truss`, 'x', [(midEnd + trussEnd - 0.6) / 2, 0, 0], trussEnd - 0.6 - midEnd, [1.6, 1.6], 1.1, { memberM: 0.1 })
  ];
  const children: Assembly[] = [laboratoryArrays(name, trussEnd - 0.6 + 0.6)];
  if (name === 'Wentian') {
    parts.push(cylinder('Wentian spacewalk hatch', 'ring', 'z', [workEnd + 2.7, 0, 1.5], 0.3, 0.55));
    // Six more control moment gyros are inside Wentian (published); they are the ones in use.
    const small = arm('Wentian arm', 2.4, 0.1, 70);
    children.push({ ...small, originM: [6.0, 0, -WIDE_R - 0.1], mount: [{ axis: 'y', deg: 60 }],
      parts: sharingMass(small.parts, 60), children: small.children?.map((child) => ({ ...child, parts: sharingMass(child.parts, 60) })) });
  } else {
    parts.push(
      box('Mengtian cargo airlock', 'bare-metal', [workEnd + 2.7, 0, 1.6], [1.4, 1.4, 0.5], { densityFactor: 0.4 }),
      box('Mengtian exposed platform', 'gold-foil', [workEnd + 2.7, 0, -1.9], [3.2, 2.4, 0.8], { densityFactor: 0.2 }),
      box('Mengtian exposed platform', 'gold-foil', [workEnd + 2.7, 1.9, 0], [3.2, 0.8, 2.4], { densityFactor: 0.2 })
    );
  }
  return { parts: sharingMass(parts, 23_000 - 300 - 2 * 680 - (name === 'Wentian' ? 120 : 0)), children };
}

export function tiangong(): SpacecraftModel {
  const core = tianhe();
  const wentian = laboratory('Wentian');
  const mengtian = laboratory('Mengtian');
  return {
    id: 'tiangong',
    name: 'Tiangong space station',
    kind: 'station',
    massKg: 22_500 + 2 * 23_000 + 8_000 + 13_500,
    massBasis: 'three modules of 22.5, 23 and 23 t with one Shenzhou and one Tianzhou docked',
    sources: TIANGONG_SOURCES,
    assumptions: 'Published: Tianhe 16.6 m, Wentian and Mengtian 17.9 m, all 4.2 m across; core wings 12.6 m and '
      + '67 m², laboratory wings about 27 m and 138 m², spanning over 55 m; arms of 10.2 m and 5 m; six control '
      + 'moment gyros outside Tianhe and six inside Wentian; Shenzhou 9.25 m, Tianzhou 10.6 m. Representative: '
      + 'the length of each section of a module, wing widths, and where the antennas, hatches and platforms sit.',
    attitude: 'nadir',
    cd: 2.2,
    cr: 1.3,
    parts: core.parts,
    joints: [],
    assemblies: [
      ...core.assemblies,
      pointed('Wentian', [0, PORT, 0], '+y', wentian.parts, wentian.children),
      pointed('Mengtian', [0, -PORT, 0], '-y', mengtian.parts, mengtian.children),
      pointed('Shenzhou', [PORT, 0, 0], '+x', shenzhou()),
      pointed('Tianzhou', [PORT - 16.6, 0, 0], '-x', tianzhou())
    ]
  };
}

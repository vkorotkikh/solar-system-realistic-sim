import { FABRIC_AREAL_GCM2, WALL_METALS, type Sourced, type WallMetalName } from './materials';

/**
 * What stands between space and what a wall protects, written the way the
 * ballistic limit equations take it: thicknesses and the gap in centimetres,
 * fabric as mass per area.
 */
export interface Plate {
  metal: WallMetalName;
  thicknessCm: number;
}

interface ShieldCommon extends Sourced {
  id: string;
  name: string;
  /** What the description leaves out or stretches. Shown with every result that uses the shield. */
  note?: string;
}

/** One wall and nothing in front of it. */
export interface SingleWall extends ShieldCommon {
  kind: 'single-wall';
  wall: Plate;
}

/** A thin bumper, a gap, and the wall (Whipple 1947). */
export interface WhippleShield extends ShieldCommon {
  kind: 'whipple';
  bumper: Plate;
  rearWall: Plate;
  /** From the outside of the bumper to the inside of the rear wall, cm. */
  standoffCm: number;
}

/** A Whipple shield with ceramic and aramid cloth hung in the gap. */
export interface StuffedWhippleShield extends ShieldCommon {
  kind: 'stuffed-whipple';
  bumper: Plate;
  /** Mass per area of everything hung in the gap, g/cm². */
  stuffingGcm2: number;
  rearWall: Plate;
  standoffCm: number;
}

/**
 * A shield known only by what it stopped in a test: an aluminium sphere of
 * `ratedDiameterCm` at `ratedSpeedKmS`, square on. How the limit changes with
 * speed and angle is borrowed from `shape`, scaled to pass through the rating.
 * That borrowing is an assumption.
 */
export interface RatedShield extends ShieldCommon {
  kind: 'rated';
  ratedDiameterCm: number;
  ratedSpeedKmS: number;
  shape: WhippleShield | StuffedWhippleShield;
}

export type Shield = SingleWall | WhippleShield | StuffedWhippleShield | RatedShield;

/** The wall that holds the air, or the last layer before what is protected. */
export function lastWall(shield: Shield): Plate {
  switch (shield.kind) {
    case 'single-wall': return shield.wall;
    case 'whipple':
    case 'stuffed-whipple': return shield.rearWall;
    case 'rated': return lastWall(shield.shape);
  }
}

/** The first plate a particle meets, when the shield has one in front of its wall. */
export function bumperOf(shield: Shield): Plate | null {
  switch (shield.kind) {
    case 'single-wall': return null;
    case 'whipple':
    case 'stuffed-whipple': return shield.bumper;
    case 'rated': return bumperOf(shield.shape);
  }
}

/** Mass per area of the shield's layers, kg/m². Frames, fasteners and insulation are not counted. */
export function arealDensityKgM2(shield: Shield): number {
  const plate = (p: Plate): number => p.thicknessCm * WALL_METALS[p.metal].densityGcm3 * 10;
  switch (shield.kind) {
    case 'single-wall': return plate(shield.wall);
    case 'whipple': return plate(shield.bumper) + plate(shield.rearWall);
    case 'stuffed-whipple': return plate(shield.bumper) + shield.stuffingGcm2 * 10 + plate(shield.rearWall);
    case 'rated': return arealDensityKgM2(shield.shape);
  }
}

const CL2012 = 'Christiansen and Lear, "MMOD Environment and Hypervelocity Shields", NASA JSC 2012 (NTRS 20120002584), slides 9 and 12';
const PDE2009 = 'Christiansen et al., "Projectile Density Effects on Shield Performance" (NTRS 20090032052)';

/**
 * The shields this model knows by name. The three "stuffed Whipple" layups are
 * published for the US, Japanese and European modules of the International
 * Space Station; the rest say what they rest on.
 */
export const SHIELDS = {
  /**
   * 2 mm aluminium, six layers of Nextel AF62 and six of Kevlar, 4.8 mm
   * aluminium, 11.4 cm from the front of the bumper to the back of the wall.
   * Stops a 1.3 cm aluminium sphere at 7 km/s square on (published).
   */
  'iss-nasa-stuffed': {
    kind: 'stuffed-whipple', id: 'iss-nasa-stuffed', name: 'NASA stuffed Whipple',
    bumper: { metal: 'Al 6061-T6', thicknessCm: 0.2 },
    stuffingGcm2: 6 * FABRIC_AREAL_GCM2['Nextel AF62'] + 6 * FABRIC_AREAL_GCM2['Kevlar 29 style 710'],
    rearWall: { metal: 'Al 2219-T87', thicknessCm: 0.48 },
    standoffCm: 11.4,
    evidence: 'sourced', source: `${CL2012}; alloys from ${PDE2009}; fabric masses from NTRS 20230014548`
  },
  /** 1.3 mm aluminium, three Nextel and four Kevlar, 4.8 mm aluminium, 11.4 cm. */
  'iss-jaxa-stuffed': {
    kind: 'stuffed-whipple', id: 'iss-jaxa-stuffed', name: 'JAXA stuffed Whipple',
    bumper: { metal: 'Al 6061-T6', thicknessCm: 0.13 },
    stuffingGcm2: 3 * FABRIC_AREAL_GCM2['Nextel AF62'] + 4 * FABRIC_AREAL_GCM2['Kevlar 29 style 710'],
    rearWall: { metal: 'Al 2219-T87', thicknessCm: 0.48 },
    standoffCm: 11.4,
    evidence: 'sourced', source: CL2012, note: 'The Kevlar style and the alloys are taken as the NASA shield\'s.'
  },
  /**
   * Columbus: 2.5 mm aluminium, four Nextel and 6 mm of Kevlar in epoxy,
   * 4.8 mm Al 2219-T851, 13 cm, 3.2 g/cm² in all (Thoma, Wicklein and
   * Schneider 2005, Table 1). The stuffing here is what is left of the
   * 3.2 g/cm² after the two plates.
   */
  'iss-esa-stuffed': {
    kind: 'stuffed-whipple', id: 'iss-esa-stuffed', name: 'ESA stuffed Whipple',
    bumper: { metal: 'Al 6061-T6', thicknessCm: 0.25 },
    stuffingGcm2: 3.2 - 0.25 * 2.70 - 0.48 * 2.84,
    rearWall: { metal: 'Al 2219-T851', thicknessCm: 0.48 },
    standoffCm: 13.0,
    evidence: 'sourced', source: 'Thoma, Wicklein and Schneider, 4th European Conference on Space Debris (ESA SP-587), Table 1'
  },
  /**
   * The NASA wall without its stuffing: a test shield from the same paper.
   * Used where a module is said to carry "less capable" shielding and the
   * layup is not published.
   */
  'iss-us-whipple': {
    kind: 'whipple', id: 'iss-us-whipple', name: 'Whipple, 2 mm over 4.8 mm',
    bumper: { metal: 'Al 6061-T6', thicknessCm: 0.2 },
    rearWall: { metal: 'Al 2219-T87', thicknessCm: 0.48 },
    standoffCm: 11.4,
    evidence: 'sourced', source: `${PDE2009}, shield type 1`,
    note: 'A NASA test shield. Which flight zones carry it is not published.'
  },
  /** The Japanese wall without its stuffing. */
  'iss-jaxa-whipple': {
    kind: 'whipple', id: 'iss-jaxa-whipple', name: 'Whipple, 1.3 mm over 4.8 mm',
    bumper: { metal: 'Al 6061-T6', thicknessCm: 0.13 },
    rearWall: { metal: 'Al 2219-T87', thicknessCm: 0.48 },
    standoffCm: 11.4,
    evidence: 'assumed', source: 'JAXA describes a plain Whipple shield away from Kibo\'s front; its thicknesses are taken as the stuffed shield\'s plates'
  },
  /** A light test shield: 1 mm aluminium, 5.1 cm, 2 mm aluminium. A stand-in for visiting craft. */
  'light-whipple': {
    kind: 'whipple', id: 'light-whipple', name: 'Light Whipple, 1 mm over 2 mm',
    bumper: { metal: 'Al 6061-T6', thicknessCm: 0.1 },
    rearWall: { metal: 'Al 6061-T6', thicknessCm: 0.2 },
    standoffCm: 5.1,
    evidence: 'assumed', source: `${PDE2009}, shield type 3, used as a stand-in`,
    note: 'No layup is published for Soyuz, Progress, Dragon or Cygnus. NASA says only that visiting vehicles are less well shielded.'
  },
  /**
   * Zvezda, as one slide gives its zone 6: a 1.0 mm aluminium screen 25 cm
   * out. The wall thickness is the 1.6 mm the same slide gives under the
   * shields added later.
   */
  'russian-screen': {
    kind: 'whipple', id: 'russian-screen', name: 'Russian screen, 1 mm at 25 cm over 1.6 mm',
    bumper: { metal: 'AMg6', thicknessCm: 0.1 },
    rearWall: { metal: 'AMg6', thicknessCm: 0.16 },
    standoffCm: 25,
    evidence: 'summary', source: `${CL2012.replace('slides 9 and 12', 'slide 27')}; the slide's layout leaves which layers belong to which zone uncertain`,
    note: 'One zone of one module, applied to all of it. The honeycomb and conformal shields added in orbit are not modelled.'
  },
  /** The Pirs class of docking compartment: 1 mm bumper, 4 mm shell. The gap is not published. */
  'russian-compartment': {
    kind: 'whipple', id: 'russian-compartment', name: 'Docking compartment, 1 mm over 4 mm',
    bumper: { metal: 'AMg6', thicknessCm: 0.1 },
    rearWall: { metal: 'AMg6', thicknessCm: 0.4 },
    standoffCm: 5,
    evidence: 'summary', source: 'NASA Hypervelocity Impact Technology slides 2023 (NTRS 20230014462) as summarised in backend/shipyard/drover.py; 5 cm gap assumed'
  }
} as const satisfies Record<string, Shield>;

/**
 * Zarya's strengthened zone 11, known by test: its double honeycomb with two
 * steel meshes passed a 0.754 cm aluminium sphere at 6.9 km/s and failed a
 * 0.833 cm one (Ryan and Christiansen, IAC-09.A6.3.11).
 */
export const ZARYA_HONEYCOMB: RatedShield = {
  kind: 'rated', id: 'zarya-honeycomb', name: 'Zarya honeycomb and mesh, by test',
  ratedDiameterCm: 0.75, ratedSpeedKmS: 6.9,
  shape: { ...SHIELDS['russian-screen'], rearWall: { metal: 'AMg6', thicknessCm: 0.14 }, standoffCm: 10 },
  evidence: 'sourced', source: 'Ryan and Christiansen, "Honeycomb vs. Foam", IAC-09.A6.3.11 (NTRS 20090016347)',
  note: 'The strongest zone, applied to the whole module. The change of the limit with speed and angle is borrowed from a plain Whipple shield.'
};

/** Leonardo and the ATV: a lighter stuffed shield rated at a 9 mm sphere at 7 km/s. */
export const LIGHT_STUFFED: RatedShield = {
  kind: 'rated', id: 'light-stuffed', name: 'Light stuffed Whipple, by rating',
  ratedDiameterCm: 0.9, ratedSpeedKmS: 7,
  shape: SHIELDS['iss-nasa-stuffed'],
  evidence: 'sourced', source: 'Seay et al., DuPont and NASA JSC (NTRS 20230014548): "9mm diameter aluminum spherical projectile at 7 km/s"',
  note: 'Its plates and gap are not published; the change with speed and angle is borrowed from the NASA stuffed shield.'
};

import { describe, expect, it } from 'vitest';
import { PRIMARY_MODELS } from './satellitePropagationCore';
import { EARTH_ORBIT_SOURCES, parseOmmCsv, parseOrbitText, parseTleBlock } from './satelliteSystem';

// CelesTrak's other formats carry the fields of a two-line element set under the
// names of the CCSDS Orbit Mean-Elements Message, and are the only ones that can
// hold a catalogue number above 99999:
// https://celestrak.org/NORAD/documentation/gp-data-formats.php
const HEADER = 'OBJECT_NAME,OBJECT_ID,EPOCH,MEAN_MOTION,ECCENTRICITY,INCLINATION,RA_OF_ASC_NODE,ARG_OF_PERICENTER,'
  + 'MEAN_ANOMALY,EPHEMERIS_TYPE,CLASSIFICATION_TYPE,NORAD_CAT_ID,ELEMENT_SET_NO,REV_AT_EPOCH,BSTAR,MEAN_MOTION_DOT,'
  + 'MEAN_MOTION_DDOT';

// The element set that CelesTrak's format pages use as their example, in both forms.
// Day 264.51782528 of 2008 is 20 September, 44,740.104192 s after midnight.
const ISS_TLE = [
  'ISS (ZARYA)',
  '1 25544U 98067A   08264.51782528 -.00002182  00000-0 -11606-4 0  2927',
  '2 25544  51.6416 247.4627 0006703 130.5360 325.0288 15.72125391563537'
].join('\n');
const ISS_ROW = 'ISS (ZARYA),1998-067A,2008-09-20T12:25:40.104192,15.72125391,.0006703,51.6416,247.4627,130.5360,'
  + '325.0288,0,U,25544,292,56353,-.11606E-4,-.2182E-4,0';

const earth = PRIMARY_MODELS.earth;

function row(fields: Record<string, string>): string {
  const base = Object.fromEntries(HEADER.split(',').map((name, index) => [name, ISS_ROW.split(',')[index]]));
  return HEADER.split(',').map((name) => fields[name] ?? base[name]).join(',');
}

describe('CelesTrak element sets as CSV', () => {
  it('gives the same record as the two-line form of the same element set', () => {
    const [fromCsv] = parseOmmCsv(`${HEADER}\n${ISS_ROW}\n`, 'science', earth);
    const [fromTle] = parseTleBlock(ISS_TLE, 'science', earth);
    expect(fromCsv.id).toBe('sat-norad-25544');
    expect(fromCsv.id).toBe(fromTle.id);
    expect(fromCsv.name).toBe('ISS (ZARYA)');
    expect(fromCsv.category).toBe('science');
    expect(fromCsv.frame).toBe('equatorial');
    expect(fromCsv.meanMotionIncludesJ2).toBe(true);
    // The two epochs are the same instant: within 5e-9 day, which is 0.4 ms.
    expect(fromCsv.epochJd).toBeCloseTo(fromTle.epochJd, 8);
    for (const key of ['aKm', 'e', 'iRad', 'raanRad', 'argPeriapsisRad', 'meanAnomalyRad', 'meanMotionRevDay',
      'meanMotionRadSec'] as const) {
      expect(fromCsv[key]).toBeCloseTo(fromTle[key], 12);
    }
    expect(fromCsv.bstarPerEarthRadius).toBeCloseTo(-0.11606e-4, 15);
    expect(fromCsv.bstarPerEarthRadius).toBeCloseTo(fromTle.bstarPerEarthRadius as number, 15);
    // Both forms print half the rate of change of the mean motion.
    expect(fromCsv.meanMotionDotRevDay2).toBeCloseTo(2 * -0.00002182, 15);
    expect(fromCsv.meanMotionDotRevDay2).toBeCloseTo(fromTle.meanMotionDotRevDay2 as number, 15);
  });

  it('reads a catalogue number of six digits, which a two-line set cannot hold', () => {
    const text = `${HEADER}\n${row({ OBJECT_NAME: 'NEWSAT', NORAD_CAT_ID: '270001' })}`;
    expect(parseOmmCsv(text, 'science', earth).map((satellite) => satellite.id)).toEqual(['sat-norad-270001']);
  });

  it('finds columns by name, ignores the ones it does not use, and accepts quoted names and CRLF', () => {
    const header = 'NORAD_CAT_ID,EXTRA,MEAN_MOTION,OBJECT_NAME,EPOCH,ECCENTRICITY,INCLINATION,RA_OF_ASC_NODE,'
      + 'ARG_OF_PERICENTER,MEAN_ANOMALY';
    const text = [
      header,
      '40001,x,1.00270000,"RELAY, EAST ""A""",2026-12-25T00:00:00,.0002,0.05,95.1,85,186',
      '40002,x,2.00560000,,2026-12-25T06:00:00.5,.01,55,10,20,30'
    ].join('\r\n');
    const records = parseOmmCsv(text, 'geo', earth);
    expect(records.map((satellite) => [satellite.id, satellite.name])).toEqual([
      ['sat-norad-40001', 'RELAY, EAST "A"'], ['sat-norad-40002', 'Satellite 2']
    ]);
    expect(records[1].epochJd - records[0].epochJd).toBeCloseTo(0.25 + 0.5 / 86_400, 9);
    expect(records[0].bstarPerEarthRadius).toBeUndefined();
    expect(records[0].meanMotionDotRevDay2).toBeUndefined();
  });

  it('drops a row it cannot use and keeps its neighbours', () => {
    const bad = [
      row({ MEAN_MOTION: '0' }),
      row({ MEAN_MOTION: 'fast' }),
      row({ ECCENTRICITY: '1.0' }),
      row({ ECCENTRICITY: '-0.1' }),
      row({ INCLINATION: '' }),
      row({ EPOCH: '2008-13-20T12:25:40' }),
      row({ EPOCH: '2008-02-30T12:25:40' }),
      row({ EPOCH: '08264.51782528' }),
      row({ NORAD_CAT_ID: '25544U' }),
      row({ NORAD_CAT_ID: '' }),
      'ISS (ZARYA),1998-067A'
    ];
    const text = [HEADER, row({ NORAD_CAT_ID: '1' }), ...bad, row({ NORAD_CAT_ID: '2' })].join('\n');
    expect(parseOmmCsv(text, 'science', earth).map((satellite) => satellite.id)).toEqual(['sat-norad-1', 'sat-norad-2']);
  });

  it('returns nothing for a header alone, a header that lacks a needed column, or a refusal message', () => {
    expect(parseOmmCsv(HEADER, 'science', earth)).toEqual([]);
    expect(parseOmmCsv(`${HEADER.replace('MEAN_ANOMALY,', '')}\n${ISS_ROW}`, 'science', earth)).toEqual([]);
    expect(parseOmmCsv('GP data has not updated since your last successful download', 'science', earth)).toEqual([]);
  });
});

describe('telling the two forms apart', () => {
  it('reads either form from a download', () => {
    expect(parseOrbitText(`${HEADER}\n${ISS_ROW}`, 'science', earth).map((satellite) => satellite.name)).toEqual(['ISS (ZARYA)']);
    expect(parseOrbitText(`\n\n${HEADER}\r\n${ISS_ROW}\r\n`, 'science', earth)).toHaveLength(1);
    expect(parseOrbitText(ISS_TLE, 'science', earth).map((satellite) => satellite.name)).toEqual(['ISS (ZARYA)']);
    expect(parseOrbitText('No GP data found', 'science', earth)).toEqual([]);
    expect(parseOrbitText('', 'science', earth)).toEqual([]);
  });

  it('asks CelesTrak for the form that holds every catalogue number', () => {
    const urls = Object.values(EARTH_ORBIT_SOURCES);
    expect(urls).toHaveLength(7);
    for (const url of urls) {
      expect(url).toMatch(/^https:\/\/celestrak\.org\/NORAD\/elements\/gp\.php\?GROUP=[a-z]+&FORMAT=csv$/);
    }
  });
});

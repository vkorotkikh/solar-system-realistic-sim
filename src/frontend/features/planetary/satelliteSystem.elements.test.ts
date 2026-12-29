import { afterEach, describe, expect, it, vi } from 'vitest';
import { Matrix4, Vector3 } from 'three';
import { OrbitalSatelliteSystem, parseTleBlock } from './satelliteSystem';
import { PRIMARY_MODELS } from './satellitePropagationCore';

const JD = 2461352.5;

type SystemOptions = ConstructorParameters<typeof OrbitalSatelliteSystem>[0];

/** The module's built-in ISS and GOES records: no element-set sources, no network. */
async function fallbackFleet(options: SystemOptions = {}) {
  const system = new OrbitalSatelliteSystem({ primaryId: 'earth', useInstancing: false, tleSources: {}, ...options });
  await system.initialize();
  system.update(JD);
  return system;
}
const markerAt = (system: OrbitalSatelliteSystem, index = 0) => system.meshByIndex[index].position.clone();

// Fixed-width element sets. The checksum is the digit sum, a minus sign counting one, modulo ten.
const withChecksum = (body: string) => body.slice(0, 68)
  + [...body.slice(0, 68)].reduce((sum, char) => sum + (/\d/.test(char) ? Number(char) : char === '-' ? 1 : 0), 0) % 10;
function elementSet(name: string, catalogNumber: number, revsPerDay: number, eccentricity: number): string {
  const id = String(catalogNumber).padStart(5, '0');
  const line1 = withChecksum(`1 ${id}U 98067A   24001.50000000  .00001234  00000-0  36258-4 0  999`);
  const line2 = withChecksum(`2 ${id}  51.6400 120.0000 ${String(Math.round(eccentricity * 1e7)).padStart(7, '0')}`
    + `  80.0000  40.0000 ${revsPerDay.toFixed(8).padStart(11)}12345`);
  return `${name}\n${line1}\n${line2}`;
}

afterEach(() => vi.unstubAllGlobals());

describe('element-set drag terms', () => {
  it('reads the mean motion derivative and B* beside the orbit', () => {
    const [record] = parseTleBlock(elementSet('Probe', 40_001, 15.5, 0.0005), 'stations', PRIMARY_MODELS.earth);
    expect(record.name).toBe('Probe');
    expect(record.meanMotionRevDay).toBe(15.5);
    // The line prints half the derivative; the record holds the whole of it.
    expect(record.meanMotionDotRevDay2).toBeCloseTo(2 * 0.00001234, 12);
    expect(record.bstarPerEarthRadius).toBeCloseTo(0.36258e-4, 12);
  });
});

describe('OrbitalSatelliteSystem element hooks', () => {
  it('reports mean elements that put the marker where it already is', async () => {
    const system = await fallbackFleet();
    const before = markerAt(system);
    const elements = system.meanElementsAt(0, JD);
    expect(elements.epochJd).toBe(JD);
    system.replaceElements(0, elements);
    system.update(JD);
    expect(markerAt(system).distanceTo(before)).toBeLessThan(1e-12);
    system.dispose();
  });

  it('moves the marker and redraws the orbit line when the elements are replaced', async () => {
    const system = await fallbackFleet();
    const elements = system.meanElementsAt(0, JD);
    const line = system.orbitLineById.get(system.satellites[0].id)!;
    const firstVertex = () => new Vector3().fromBufferAttribute(line.geometry.getAttribute('position'), 0).length();
    const [markerBefore, lineBefore] = [markerAt(system).length(), firstVertex()];
    const ratio = (elements.aKm + 1_000) / elements.aKm;

    system.replaceElements(0, { ...elements, aKm: elements.aKm + 1_000 });
    system.update(JD);
    // Same anomaly on a larger orbit of the same shape: the radius scales with the axis.
    expect(markerAt(system).length() / markerBefore).toBeCloseTo(ratio, 9);
    // The line starts at the record's own epoch, a different anomaly than before: equal to within the eccentricity.
    expect(firstVertex() / lineBefore).toBeGreaterThan(ratio * 0.998);
    expect(firstVertex() / lineBefore).toBeLessThan(ratio * 1.002);
    expect(system.satellites[0].meanMotionRevDay).toBeCloseTo(
      86_400 / (2 * Math.PI) * Math.sqrt(PRIMARY_MODELS.earth.muKm3S2 / (elements.aKm + 1_000) ** 3), 9);
    system.dispose();
  });

  it('refuses elements that are not an orbit', async () => {
    const system = await fallbackFleet();
    const elements = system.meanElementsAt(0, JD);
    expect(() => system.replaceElements(99, elements)).toThrow(RangeError);
    expect(() => system.replaceElements(0, { ...elements, aKm: Number.NaN })).toThrow(RangeError);
    expect(() => system.replaceElements(0, { ...elements, aKm: -7_000 })).toThrow(RangeError);
    expect(() => system.replaceElements(0, { ...elements, e: 1 })).toThrow(RangeError);
    system.dispose();
  });

  it('puts the catalogue record back exactly', async () => {
    const system = await fallbackFleet();
    const original = system.satellites[0];
    const before = markerAt(system);
    const elements = system.meanElementsAt(0, JD);
    system.replaceElements(0, { ...elements, aKm: elements.aKm + 500, iRad: elements.iRad + 0.2 });
    system.update(JD);
    expect(markerAt(system).distanceTo(before)).toBeGreaterThan(1e-7);

    system.restoreRecord(0, original);
    system.update(JD);
    expect(system.satellites[0]).toBe(original);
    expect(markerAt(system).distanceTo(before)).toBe(0);
    expect(() => system.restoreRecord(0, system.satellites[1])).toThrow(RangeError);
    system.dispose();
  });

  it('hides a marker behind a stand-in but keeps its orbit line; retiring a record removes both', async () => {
    const system = await fallbackFleet();
    const line = system.orbitLineById.get(system.satellites[0].id)!;
    system.setMarkerHidden(0, true);
    expect(system.meshByIndex[0].visible).toBe(false);
    expect(system.meshByIndex[1].visible).toBe(true);
    expect(system.isMarkerHidden(0)).toBe(true);
    expect(line.visible).toBe(true);

    system.setRetired(0, true);
    expect(system.isRetired(0)).toBe(true);
    expect(line.visible).toBe(false);
    system.setOrbitVisibility(false);
    system.setOrbitVisibility(true);
    expect(line.visible).toBe(false);
    expect(system.orbitLineById.get(system.satellites[1].id)!.visible).toBe(true);

    // The two reasons are independent: lifting one leaves the other in force.
    system.setMarkerHidden(0, false);
    expect(system.isMarkerHidden(0)).toBe(false);
    expect(system.meshByIndex[0].visible).toBe(false);
    expect(line.visible).toBe(false);
    system.setRetired(0, false);
    expect(system.meshByIndex[0].visible).toBe(true);
    expect(line.visible).toBe(true);
    system.dispose();
  });

  it('shrinks a hidden instanced marker to nothing and brings it back', async () => {
    const system = await fallbackFleet({ useInstancing: true });
    const matrix = new Matrix4();
    const scaleOf = (index: number) => {
      system.markerInstancedMesh!.getMatrixAt(index, matrix);
      return matrix.getMaxScaleOnAxis();
    };
    expect(scaleOf(0)).toBeGreaterThan(0);
    system.setMarkerHidden(0, true);
    system.update(JD);
    expect(scaleOf(0)).toBe(0);
    expect(scaleOf(1)).toBeGreaterThan(0);
    system.setMarkerHidden(0, false);
    system.setRetired(1, true);
    system.update(JD);
    expect(scaleOf(0)).toBeGreaterThan(0);
    expect(scaleOf(1)).toBe(0);
    system.dispose();
  });

  it('draws one orbit line beyond the budget for the picked record, and moves it', async () => {
    const system = await fallbackFleet({ maxOrbitLines: 1 });
    const id = (index: number) => system.satellites[index].id;
    expect([...system.orbitLineById.keys()]).toEqual([id(0)]);

    system.highlightOrbit(2);
    expect([...system.orbitLineById.keys()]).toEqual([id(0), id(2)]);
    expect(system.orbitLineById.get(id(2))!.parent).toBe(system.group);

    system.highlightOrbit(1);
    expect([...system.orbitLineById.keys()]).toEqual([id(0), id(1)]);
    system.highlightOrbit(0); // Already within the budget: the extra line goes.
    expect([...system.orbitLineById.keys()]).toEqual([id(0)]);
    system.highlightOrbit(1);
    system.highlightOrbit(-1);
    expect([...system.orbitLineById.keys()]).toEqual([id(0)]);
    system.dispose();
  });

  it('adds a historic record after everything else, out of the picture until it is brought in', async () => {
    const mir = { id: 'sat-norad-16609', name: 'MIR (representative orbit)', category: 'leo', aKm: 6_771.6, e: 0.0004, iDeg: 51.6, frame: 'equatorial' };
    const system = await fallbackFleet({ historicSatellites: [mir] });
    // A historic record is not data that arrived: the sample orbits still load, and keep their places.
    expect(system.satellites.map((satellite) => satellite.name))
      .toEqual(['ISS (fallback)', 'GOES-16 (fallback)', 'GOES-18 (fallback)', 'MIR (representative orbit)']);
    expect(system.dataNote).toMatch(/^sample orbits, not current data/);
    expect([0, 1, 2, 3].map((index) => system.isRetired(index))).toEqual([false, false, false, true]);
    expect(system.meshByIndex[3].visible).toBe(false);
    expect(system.orbitLineById.get(mir.id)!.visible).toBe(false);
    expect(system.meshByIndex[0].visible).toBe(true);

    system.setRetired(3, false);
    system.update(JD);
    expect(system.meshByIndex[3].visible).toBe(true);
    expect(system.orbitLineById.get(mir.id)!.visible).toBe(true);
    expect(system.meanElementsAt(3, JD).aKm).toBe(6_771.6);
    system.dispose();
  });

  it('leaves a historic record out when a loaded record already has its identity', async () => {
    const mir = { id: 'sat-norad-16609', name: 'MIR', category: 'leo', aKm: 6_771.6, iDeg: 51.6, frame: 'equatorial' };
    const system = await fallbackFleet({ catalogSatellites: [mir], historicSatellites: [{ ...mir, name: 'MIR (representative orbit)' }] });
    expect(system.satellites.map((satellite) => satellite.name)).toEqual(['MIR']);
    expect(system.isRetired(0)).toBe(false);
    system.dispose();
  });
});

describe('Earth catalogue groups', () => {
  const feeds: Record<string, string> = {
    '/stations': elementSet('ISS (ZARYA)', 25_544, 15.5, 0.0005),
    '/geo': elementSet('Comsat', 40_002, 1.0027, 0.0002),
    '/gnss': elementSet('Navsat', 40_003, 2.0056, 0.01),
    '/science': [elementSet('Eccentric', 40_004, 2.3, 0.7), elementSet('Sun-synchronous', 40_005, 14.2, 0.001)].join('\n')
  };

  it('draws the other groups whole, coloured by orbit, and survives one failed download', async () => {
    vi.stubGlobal('fetch', async (url: string) => (url in feeds
      ? { ok: true, status: 200, text: async () => feeds[url] }
      : { ok: false, status: 503, text: async () => '' }));
    const system = new OrbitalSatelliteSystem({
      useInstancing: false,
      tleSources: { stations: '/stations', geo: '/geo', gnss: '/gnss', weather: '/weather', science: '/science' }
    });
    await system.initialize();
    expect(system.satellites.map((satellite) => [satellite.name, satellite.category])).toEqual([
      ['ISS (ZARYA)', 'leo'], ['Comsat', 'geo'], ['Navsat', 'meo'], ['Eccentric', 'heo'], ['Sun-synchronous', 'leo']
    ]);
    expect(system.dataNote).toBe('incomplete (No orbit records in the weather download)');
    system.dispose();
  });

  it('keeps a record once when two groups list it', async () => {
    vi.stubGlobal('fetch', async (url: string) => ({
      ok: true, status: 200, text: async () => (url === '/stations' ? feeds['/stations'] : feeds['/geo'])
    }));
    const system = new OrbitalSatelliteSystem({
      useInstancing: false, tleSources: { stations: '/stations', geo: '/geo', weather: '/weather' }
    });
    await system.initialize();
    expect(system.satellites.map((satellite) => [satellite.name, satellite.category])).toEqual([
      ['ISS (ZARYA)', 'leo'], ['Comsat', 'geo']
    ]);
    expect(system.dataNote).toBeNull();
    system.dispose();
  });

  it('reuses a download inside two hours, and says so when only an older one can be had', async () => {
    const items = new Map<string, string>();
    const orbitDataStore = {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => { items.set(key, value); }
    };
    let requests = 0;
    vi.stubGlobal('fetch', async (url: string) => {
      requests += 1;
      return { ok: true, status: 200, text: async () => feeds[url] };
    });
    const options = { useInstancing: false, tleSources: { stations: '/stations', geo: '/geo' }, orbitDataStore };
    const names = (system: OrbitalSatelliteSystem) => system.satellites.map((satellite) => satellite.name);

    const first = new OrbitalSatelliteSystem(options);
    await first.initialize();
    expect(requests).toBe(2);
    const reload = new OrbitalSatelliteSystem(options);
    await reload.initialize();
    expect(requests).toBe(2);
    expect(names(reload)).toEqual(['ISS (ZARYA)', 'Comsat']);
    expect(reload.dataNote).toBeNull();

    // Five hours on CelesTrak has nothing newer and refuses: the kept orbits are drawn, with their age.
    for (const [key, value] of items) {
      items.set(key, JSON.stringify({ ...JSON.parse(value), fetchedAtMs: Date.now() - 5 * 3_600_000 }));
    }
    vi.stubGlobal('fetch', async () => {
      requests += 1;
      return { ok: false, status: 403, text: async () => '' };
    });
    const later = new OrbitalSatelliteSystem(options);
    await later.initialize();
    expect(requests).toBe(4);
    expect(names(later)).toEqual(['ISS (ZARYA)', 'Comsat']);
    expect(later.dataNote).toBe('orbits downloaded 5 h ago, newer ones could not be had');

    // The refusal is remembered: another reload sends nothing.
    const again = new OrbitalSatelliteSystem(options);
    await again.initialize();
    expect(requests).toBe(4);
    expect(names(again)).toEqual(['ISS (ZARYA)', 'Comsat']);
    for (const system of [first, reload, later, again]) system.dispose();
  });
});

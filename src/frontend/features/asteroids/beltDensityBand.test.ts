import { describe, expect, it } from 'vitest';
import { Vector3, type LineBasicMaterial, type RingGeometry } from 'three';
import { generateKuiperBelt } from '../../../sim/kuiperBelt';
import { ASTEROID_BAND_STYLE, BELT_BAND_GRID, KUIPER_BAND_STYLE, beltSurfaceDensity, createBeltDensityBand } from './beltDensityBand';

const { innerAu, outerAu, radial, azimuthal } = BELT_BAND_GRID;
const dr = (outerAu - innerAu) / radial;
const cellAreaAu2 = (r: number) => (2 * Math.PI / azimuthal) * (innerAu + (r + 0.5) * dr) * dr;
const orbit = (aAu: number, e = 0, iDeg = 0, ascendingNodeDeg = 0, argPeriapsisDeg = 0) =>
  ({ aAu, e, iDeg, ascendingNodeDeg, argPeriapsisDeg });

/** Asteroids in the cells selected by `keep(radialIndex, azimuthCentreRad)`. */
function count(cells: Float64Array, keep: (r: number, az: number) => boolean = () => true) {
  let sum = 0;
  for (let r = 0; r < radial; r++) {
    for (let a = 0; a < azimuthal; a++) {
      if (keep(r, ((a + 0.5) / azimuthal) * 2 * Math.PI)) sum += cells[r * azimuthal + a] * cellAreaAu2(r);
    }
  }
  return sum;
}

describe('beltSurfaceDensity', () => {
  it('puts a circular orbit in one radial ring, evenly around it', () => {
    const ringCentreAu = innerAu + 21.5 * dr;
    const cells = beltSurfaceDensity([orbit(ringCentreAu)], 720);
    expect(count(cells)).toBeCloseTo(1, 10);
    expect(count(cells, (r) => r === 21)).toBeCloseTo(1, 10);
    expect(count(cells, (r, az) => r === 21 && az < Math.PI)).toBeCloseTo(0.5, 2);
  });

  it('weights an eccentric orbit by time spent, per the Kepler equation', () => {
    const e = 0.2;
    const cells = beltSurfaceDensity([orbit(2.6, e)], 7200);
    // Perihelion is on +x. x < 0 holds for cos E < e, so M = E - e sin E gives its time share.
    const E0 = Math.acos(e);
    expect(count(cells, (_r, az) => Math.cos(az) < 0)).toBeCloseTo(1 - (E0 - e * Math.sin(E0)) / Math.PI, 2);
  });

  it('rotates the apsides with the node and the argument of periapsis', () => {
    const apheliaDirectionDeg = (nodeDeg: number, periDeg: number) => {
      const cells = beltSurfaceDensity([orbit(2.6, 0.2, 0, nodeDeg, periDeg)], 7200);
      const outermostRings = Math.floor((3.0 - innerAu) / dr);
      let x = 0, y = 0;
      for (let r = outermostRings; r < radial; r++) {
        for (let a = 0; a < azimuthal; a++) {
          const az = ((a + 0.5) / azimuthal) * 2 * Math.PI;
          x += cells[r * azimuthal + a] * cellAreaAu2(r) * Math.cos(az);
          y += cells[r * azimuthal + a] * cellAreaAu2(r) * Math.sin(az);
        }
      }
      return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
    };
    expect(apheliaDirectionDeg(0, 0)).toBeCloseTo(180, 0);
    expect(apheliaDirectionDeg(90, 0)).toBeCloseTo(270, 0);
    expect(apheliaDirectionDeg(0, 90)).toBeCloseTo(270, 0);
    expect(apheliaDirectionDeg(30, 40)).toBeCloseTo(250, 0);
  });

  it('projects inclined orbits onto the ecliptic', () => {
    // A polar orbit whose node line is x seen from above is the line y = 0.
    const cells = beltSurfaceDensity([orbit(2.6, 0, 90)], 7200);
    expect(count(cells, (_r, az) => Math.abs(Math.sin(az)) < 0.02)).toBeCloseTo(count(cells), 5);
  });

  it('ignores orbits outside the band', () => {
    expect(count(beltSurfaceDensity([orbit(30), orbit(0.5)], 96))).toBe(0);
  });
});

describe('createBeltDensityBand', () => {
  const ring = [orbit(2.4), orbit(2.6), orbit(2.8), orbit(3.0)];

  it('fades with density and is empty away from the population', () => {
    const band = createBeltDensityBand(beltSurfaceDensity(ring, 720));
    const color = band.surface.geometry.getAttribute('color');
    const alphaAt = (r: number, a = 0) => color.getW(r * (azimuthal + 1) + a);
    const densest = Array.from({ length: radial + 1 }, (_, r) => alphaAt(r));
    expect(Math.max(...densest)).toBeGreaterThan(0.1);
    expect(alphaAt(0)).toBe(0);
    expect(alphaAt(radial)).toBe(0);
    band.dispose();
  });

  it('traces a closed outline on both edges of the band', () => {
    const band = createBeltDensityBand(beltSurfaceDensity([orbit(2.4), orbit(2.5), orbit(2.6)], 720));
    const [inner, outer] = band.outlines.map(line => line.geometry.getAttribute('position'));
    expect(inner.count).toBe(azimuthal);
    expect(outer.count).toBe(azimuthal);
    expect(Math.hypot(inner.getX(0), inner.getY(0))).toBeLessThan(Math.hypot(outer.getX(0), outer.getY(0)));
    band.dispose();
  });
});

describe.each([ASTEROID_BAND_STYLE, KUIPER_BAND_STYLE])('$name view changes', style => {
  const { innerAu, outerAu } = style.grid;
  const radius = (innerAu + outerAu) / 2;
  const bandForView = () => createBeltDensityBand(beltSurfaceDensity([orbit(radius)], 720, style.grid), style);

  it('hides the surface and both edges in local Pluto and Charon views, even far from the plane', () => {
    const band = bandForView();
    const eye = new Vector3(23, -26, -6);
    for (const range of [0.29, 0.00016, 0.00008, 0.00001]) {
      band.updateView(eye, range);
      expect(band.surface.visible).toBe(false);
      expect(band.outlines.every(line => !line.visible)).toBe(true);
    }
    // A ship's framing distance does not describe the surrounding system.
    band.updateView(new Vector3(0, -60, 120));
    expect(band.surface.visible).toBe(true);
    expect(band.outlines.every(line => line.visible)).toBe(true);
    band.dispose();
  });

  it('measures the gap to both rims on an in-plane flyby', () => {
    const band = bandForView();
    const eye = new Vector3();
    for (const radiusAu of [0, innerAu, radius, outerAu, 2 * outerAu]) {
      band.updateView(eye.set(radiusAu, 0, 0));
      expect(band.surface.visible).toBe(radiusAu < innerAu || radiusAu > outerAu);
    }
    band.dispose();
  });

  it('fades the whole map together on approach from either side without changing the layer switch', () => {
    const band = bandForView();
    band.group.visible = false;
    const eye = new Vector3(0, -radius, 0);
    for (const direction of [-1, 1]) {
      let previous = 0;
      let faded = false;
      for (let i = 0; i <= 20; i++) {
        eye.z = direction * i * (outerAu - innerAu) / 20;
        band.updateView(eye, radius);
        const alpha = band.surface.material.opacity;
        expect(alpha).toBeGreaterThanOrEqual(previous);
        if (i === 0) expect(alpha).toBe(0);
        if (alpha > 0 && alpha < 1) faded = true;
        for (const line of band.outlines) {
          expect(line.visible).toBe(alpha > 0);
          expect((line.material as LineBasicMaterial).opacity).toBeCloseTo(0.4 * alpha);
        }
        previous = alpha;
      }
      expect(faded).toBe(true);
      expect(previous).toBe(1);
      expect(band.group.visible).toBe(false);
    }
    band.dispose();
  });
});

describe('the Kuiper belt band', () => {
  const kuiper = KUIPER_BAND_STYLE.grid;
  const kuiperCells = (orbits: ReturnType<typeof orbit>[]) => beltSurfaceDensity(orbits, 720, kuiper);

  it('bins Kuiper distances on its own grid, which the asteroid grid ignores', () => {
    const cells = kuiperCells([orbit(44)]);
    expect(cells.length).toBe(kuiper.radial * kuiper.azimuthal);
    const kuiperStep = (kuiper.outerAu - kuiper.innerAu) / kuiper.radial;
    let total = 0;
    for (let r = 0; r < kuiper.radial; r++) {
      const areaAu2 = (2 * Math.PI / kuiper.azimuthal) * (kuiper.innerAu + (r + 0.5) * kuiperStep) * kuiperStep;
      for (let a = 0; a < kuiper.azimuthal; a++) total += cells[r * kuiper.azimuthal + a] * areaAu2;
    }
    expect(total).toBeCloseTo(1, 12);
    expect(count(beltSurfaceDensity([orbit(44)], 720))).toBe(0);
  });

  it('draws a band between its own edges, under its own name and colours', () => {
    const band = createBeltDensityBand(kuiperCells([orbit(40), orbit(43), orbit(46)]), KUIPER_BAND_STYLE);
    expect(band.group.name).toBe('kuiper-density-band');
    const { innerRadius, outerRadius } = (band.surface.geometry as RingGeometry).parameters;
    expect([innerRadius, outerRadius]).toEqual([kuiper.innerAu, kuiper.outerAu]);
    for (const line of band.outlines) {
      const position = line.geometry.getAttribute('position');
      const radius = Math.hypot(position.getX(0), position.getY(0));
      expect(radius).toBeGreaterThan(38);
      expect(radius).toBeLessThan(48);
    }
    expect(`#${(band.outlines[0].material as LineBasicMaterial).color.getHexString()}`).toBe(KUIPER_BAND_STYLE.denseColor);
    band.dispose();
  });

  it('draws smooth edges where the README says, for the population the app shows', () => {
    const orbits = generateKuiperBelt(5_000).kbos.map(({ orbit: elements }) => elements);
    const band = createBeltDensityBand(
      beltSurfaceDensity(orbits, KUIPER_BAND_STYLE.samplesPerOrbit, kuiper), KUIPER_BAND_STYLE);
    // The README says the band runs from about 33 to 50 AU.
    const expectedSpanAu = [[32, 34.5], [49, 51]];
    band.outlines.forEach((line, edge) => {
      const position = line.geometry.getAttribute('position');
      const radii = Array.from({ length: position.count }, (_, i) => Math.hypot(position.getX(i), position.getY(i)));
      const largestStep = Math.max(...radii.map((r, i) => Math.abs(r - radii[(i + 1) % radii.length])));
      // Half an AU is about 6 px with the whole belt on screen; the population's noise made 2 AU spikes.
      expect(largestStep).toBeLessThan(0.5);
      expect(Math.min(...radii)).toBeGreaterThan(expectedSpanAu[edge][0]);
      expect(Math.max(...radii)).toBeLessThan(expectedSpanAu[edge][1]);
    });
    band.dispose();
  });
});

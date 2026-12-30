import { describe, expect, it } from 'vitest';
import { AdditiveBlending, Line, LineBasicMaterial, LineSegments, Vector3 } from 'three';
import captured from '../../../../backend/tests/fixtures/solar_frames/synthetic_state_2451552.json';
import {
    computeMagneticField,
    createMagneticFieldLines,
    createMagneticFieldLinesFromPFSS,
    disposeMagneticFieldGroup,
    OBSERVED_FIELD_LINE_STYLE,
    updateMagneticFieldLines
} from './solarMagnetics';

const ENLARGED_SUN_AU = 0.24599820128898311;
const REALISTIC_SUN_AU = 696_340 / 149_597_870.7;

function vertex(line: Line, index: number): Vector3 {
    const position = line.geometry.getAttribute('position');
    return new Vector3(position.getX(index), position.getY(index), position.getZ(index));
}

function consistentAnalyticField(point: Vector3, activity: number): Vector3 {
    const radius = point.length();
    const radial = point.clone().divideScalar(radius);
    const tilt = 0.2 * activity;
    const dipoleAxis = new Vector3(0, Math.sin(tilt), Math.cos(tilt));
    const dipole = radial.clone()
        .multiplyScalar(3 * dipoleAxis.dot(radial))
        .sub(dipoleAxis)
        .multiplyScalar(1 / radius ** 3);

    const cosTheta = radial.z;
    const sinTheta = Math.hypot(radial.x, radial.y);
    const cosPhi = radial.x / sinTheta;
    const sinPhi = radial.y / sinTheta;
    const polar = new Vector3(
        cosTheta * cosPhi,
        cosTheta * sinPhi,
        -sinTheta
    );
    const quadrupoleStrength = 0.5 * activity;
    const octupoleStrength = 0.25 * activity * activity;
    const sinTwoTheta = 2 * sinTheta * cosTheta;
    const radialMultipole =
        0.5 * quadrupoleStrength * (3 * cosTheta * cosTheta - 1) / radius ** 4
        + octupoleStrength * (5 * cosTheta ** 3 - 3 * cosTheta) / radius ** 5;
    const polarMultipole =
        quadrupoleStrength * sinTwoTheta / radius ** 4
        + octupoleStrength * 1.5 * sinTwoTheta * cosTheta / radius ** 5;

    return dipole
        .addScaledVector(radial, radialMultipole)
        .addScaledVector(polar, polarMultipole)
        .normalize();
}

describe('analytic magnetic field frame consistency (B060)', () => {
    it.each([
        [new Vector3(0.9, 0.5, -0.2), 1],
        [new Vector3(-0.8, 1.1, 0.7), 0.5],
        [new Vector3(1.4, -0.3, 0.8), 0.85]
    ])('projects every harmonic in its own basis at %j', (point, activity) => {
        const expected = consistentAnalyticField(point, activity);
        const actual = computeMagneticField(point.x, point.y, point.z, activity);

        expect(actual.distanceTo(expected)).toBeLessThan(1e-12);
    });

    it('preserves the corrected radial polarity at a mixed-harmonic footpoint', () => {
        const point = new Vector3(Math.cos(Math.PI / 6), Math.sin(Math.PI / 6), 0);

        expect(computeMagneticField(point.x, point.y, point.z, 1).dot(point)).toBeLessThan(0);
    });
});

describe('PFSS topology display', () => {
    const arc = [[1, 0, 0], [2, 0, 0]];
    it('skips indeterminate lines and uses explicit state over the legacy flag', () => {
        const group = createMagneticFieldLinesFromPFSS({ lines: [
            { state: 'indeterminate', is_open: false, arc },
            { state: 'open', is_open: false, polarity: 1, arc },
            { state: 'closed', is_open: true, arc }
        ] }, 1, 0);
        expect(group.children.map(line => line.userData.isOpen)).toEqual([true, false]);
    });
    it('preserves legacy boolean payloads without state', () => {
        const group = createMagneticFieldLinesFromPFSS({ lines: [
            { is_open: true, polarity: 1, arc }, { is_open: false, arc }
        ] }, 1, 0);
        expect(group.children.map(line => line.userData.isOpen)).toEqual([true, false]);
    });
});

// Audit finding solar-visuals-03 (2026-11-17 record): inverting the open-line polarity test for backend
// PFSS lines left the whole vitest suite green. A palette cannot be derived, so the colour of each
// polarity is read from the analytic fallback of this same module, whose polarity is defined by
// the backend's own rule (backend/sim/pfss_tracing.py: polarity = +1 where the field at the
// footpoint points outward, B . r > 0, else -1) and computed here from computeMagneticField.
describe('open PFSS line polarity colour (backend payload convention)', () => {
    const colorOf = (line: Line) => (line.material as LineBasicMaterial).color.getHex();
    const ACTIVITY = 0.5;

    function analyticOpenColorByPolarity(): Map<number, number> {
        const colors = new Map<number, Set<number>>();
        for (const child of createMagneticFieldLines(ENLARGED_SUN_AU, ACTIVITY).children as Line[]) {
            if (!child.userData.isOpen) continue;
            const footpoint = vertex(child, 0);
            const radialField = computeMagneticField(footpoint.x, footpoint.y, footpoint.z, ACTIVITY).dot(footpoint);
            if (Math.abs(radialField) < 1e-3) continue; // too close to the sign change for float32 positions to tell
            const polarity = radialField > 0 ? 1 : -1;
            colors.set(polarity, (colors.get(polarity) ?? new Set()).add(colorOf(child)));
        }
        // One colour per polarity, and the two polarities differ.
        expect([...colors.values()].map(set => set.size)).toEqual([1, 1]);
        const [positive, negative] = [colors.get(1)!, colors.get(-1)!].map(set => [...set][0]);
        expect(positive).not.toBe(negative);
        return new Map([[1, positive], [-1, negative]]);
    }

    const fixtureLines = captured.pfss_field_lines.lines;
    const group = createMagneticFieldLinesFromPFSS(captured.pfss_field_lines, ENLARGED_SUN_AU, ACTIVITY);

    it('draws every captured backend line, open ones of both polarities and closed ones', () => {
        expect(group.children).toHaveLength(fixtureLines.length);
        const open = fixtureLines.filter(line => line.state === 'open');
        expect(new Set(open.map(line => line.polarity))).toEqual(new Set([1, -1]));
        expect(fixtureLines.some(line => line.state === 'closed')).toBe(true);
    });

    it('colours an open backend line like the analytic open line of the same outward/inward field', () => {
        const byPolarity = analyticOpenColorByPolarity();
        fixtureLines.forEach((line, index) => {
            if (line.state !== 'open') return;
            expect(colorOf(group.children[index] as Line)).toBe(byPolarity.get(line.polarity));
        });
    });

    it('colours closed backend lines the same whatever their polarity, apart from both open colours', () => {
        const byPolarity = analyticOpenColorByPolarity();
        const closed = new Set(fixtureLines.flatMap((line, index) => line.state === 'closed' ? [colorOf(group.children[index] as Line)] : []));
        expect(closed.size).toBe(1);
        expect(byPolarity.get(1)).not.toBe([...closed][0]);
        expect(byPolarity.get(-1)).not.toBe([...closed][0]);
    });
});

describe('magnetic coronal height mapping (B029)', () => {
    it('compresses only height above an enlarged Sun while preserving procedural directions', () => {
        const enlarged = createMagneticFieldLines(ENLARGED_SUN_AU, 0.5, { numLines: 24 });
        const realistic = createMagneticFieldLines(REALISTIC_SUN_AU, 0.5, { numLines: 24 });

        expect(enlarged.children).toHaveLength(realistic.children.length);
        expect(enlarged.children.length).toBeGreaterThan(0);

        let maxEnlargedRadius = 0;
        let maxRealisticSolarRadii = 0;
        for (let lineIndex = 0; lineIndex < enlarged.children.length; lineIndex += 1) {
            const enlargedLine = enlarged.children[lineIndex] as Line;
            const realisticLine = realistic.children[lineIndex] as Line;
            const enlargedPositions = enlargedLine.geometry.getAttribute('position');
            const realisticPositions = realisticLine.geometry.getAttribute('position');
            expect(enlargedPositions.count).toBe(realisticPositions.count);

            for (let pointIndex = 0; pointIndex < enlargedPositions.count; pointIndex += 1) {
                const enlargedPoint = vertex(enlargedLine, pointIndex);
                const realisticPoint = vertex(realisticLine, pointIndex);
                expect(enlargedPoint.toArray().every(Number.isFinite)).toBe(true);
                expect(realisticPoint.toArray().every(Number.isFinite)).toBe(true);

                const realisticSolarRadii = realisticPoint.length() / REALISTIC_SUN_AU;
                const expectedEnlargedRadius = ENLARGED_SUN_AU
                    * (1 + (realisticSolarRadii - 1) * 0.15);
                expect(enlargedPoint.length()).toBeCloseTo(expectedEnlargedRadius, 6);
                expect(
                    enlargedPoint.clone().normalize().distanceTo(realisticPoint.clone().normalize())
                ).toBeLessThan(2e-6);

                maxEnlargedRadius = Math.max(maxEnlargedRadius, enlargedPoint.length());
                maxRealisticSolarRadii = Math.max(maxRealisticSolarRadii, realisticSolarRadii);
            }

            expect(vertex(enlargedLine, 0).length()).toBeCloseTo(ENLARGED_SUN_AU, 6);
            expect(vertex(realisticLine, 0).length()).toBeCloseTo(REALISTIC_SUN_AU, 8);
        }

        expect(maxRealisticSolarRadii).toBeGreaterThanOrEqual(2.5);
        expect(maxRealisticSolarRadii).toBeLessThan(2.56);
        expect(maxEnlargedRadius).toBeGreaterThan(0.3);
        expect(maxEnlargedRadius).toBeLessThan(0.305);
    });

    it('keeps the wrapper PFSS branch on its existing single radial mapping', () => {
        const physicsState = {
            pfss_field_lines: {
                source: 'test-fixture',
                lines: [{ state: 'open', polarity: 1, arc: [[1, 0, 0], [2.5, 0, 0], [0, 2, 0]] }]
            }
        };
        const enlarged = createMagneticFieldLines(ENLARGED_SUN_AU, 0.5, { physicsState });
        const realistic = createMagneticFieldLines(REALISTIC_SUN_AU, 0.5, { physicsState });
        const enlargedLine = enlarged.children[0] as Line;
        const realisticLine = realistic.children[0] as Line;

        expect(enlarged.userData.isDataDriven).toBe(true);
        expect(vertex(enlargedLine, 0).toArray()).toEqual([
            expect.closeTo(0.24599820128898311, 6), 0, 0
        ]);
        expect(vertex(enlargedLine, 1).toArray()).toEqual([
            expect.closeTo(0.30134779657900435, 6), 0, 0
        ]);
        expect(vertex(enlargedLine, 2).toArray()).toEqual([
            0, expect.closeTo(0.28289793148233056, 6), 0
        ]);
        expect(vertex(realisticLine, 1).length()).toBeCloseTo(2.5 * REALISTIC_SUN_AU, 8);
    });
});

describe('synthetic magnetic filaments', () => {
    // A radial trace at the pole exercises parallel tangents and a repeated sample.
    const arc = [1, 1.25, 1.5, 1.5, 2, 2.5].map(r => [0, 0, r]);
    const payload = { lines: [{ state: 'open', polarity: 1, arc }] };

    it('batches separate, bounded strands around each unmodified PFSS trace', () => {
        const group = createMagneticFieldLinesFromPFSS(payload, REALISTIC_SUN_AU, 0.5);
        expect(group.children).toHaveLength(1);
        const line = group.children[0] as Line;
        expect(line).toBeInstanceOf(LineSegments);
        const { geometry } = line;
        const position = geometry.getAttribute('position');
        const strands = position.count / arc.length;
        expect(strands).toBeGreaterThan(3);
        expect(strands).toBeLessThanOrEqual(9);
        expect(position.array.every(Number.isFinite)).toBe(true);
        arc.forEach((sample, i) => {
            const expected = new Vector3().fromArray(sample).multiplyScalar(REALISTIC_SUN_AU);
            expect(vertex(line, i).distanceTo(expected)).toBeLessThan(1e-9);
        });

        const segments: number[] = [];
        const midpoints = new Set<string>();
        for (let start = 0; start < position.count; start += arc.length) {
            for (let i = start; i < start + arc.length - 1; i++) segments.push(i, i + 1);
            const midpoint = vertex(line, start + 2);
            expect(midpoint.distanceTo(vertex(line, 2))).toBeLessThan(0.1 * REALISTIC_SUN_AU);
            midpoints.add(midpoint.toArray().join(','));
        }
        expect(midpoints.size).toBe(strands);
        // Connecting the end of one strand to the next foot would draw a spurious chord.
        expect(Array.from(geometry.getIndex()!.array)).toEqual(segments);
    });

    it('fades open strands toward the source surface and dims the edges at both display scales', () => {
        for (const radius of [REALISTIC_SUN_AU, ENLARGED_SUN_AU]) {
            const group = createMagneticFieldLinesFromPFSS(payload, radius, 0.5);
            const line = group.children[0] as Line;
            expect(line.material).toMatchObject({ vertexColors: true, transparent: true, depthWrite: false });
            const colors = line.geometry.getAttribute('color');
            expect(colors.itemSize).toBe(4);
            expect(colors.count).toBe(line.geometry.getAttribute('position').count);
            const profile: { offset: number; alpha: number }[] = [];
            for (let start = 0; start < colors.count; start += arc.length) {
                const alpha = arc.map((_, i) => colors.getW(start + i));
                expect(alpha[0]).toBeLessThanOrEqual(1);
                expect(alpha[0]).toBeGreaterThan(alpha[2]);
                expect(alpha[2]).toBeGreaterThan(alpha[4]);
                expect(alpha[4]).toBeGreaterThanOrEqual(0);
                expect(alpha.at(-1)).toBe(0);
                const mid = start + 2;
                expect([colors.getX(mid), colors.getY(mid), colors.getZ(mid)]).toEqual([1, 1, 1]);
                profile.push({ offset: vertex(line, mid).distanceTo(vertex(line, 2)), alpha: alpha[2] });
            }
            profile.sort((a, b) => a.offset - b.offset);
            for (let i = 1; i < profile.length; i++) {
                expect(profile[i].alpha).toBeLessThan(profile[i - 1].alpha);
            }
        }
    });

    it('keeps both feet of a closed loop brighter than its crest', () => {
        const loop = { state: 'closed', arc: [[1, 0, 0], [1.2, 0.9, 0], [0, 1, 0]] };
        const group = createMagneticFieldLinesFromPFSS({ lines: [loop] }, REALISTIC_SUN_AU, 0.5);
        const colors = (group.children[0] as Line).geometry.getAttribute('color');
        expect(colors).toBeDefined();
        expect(colors.getW(1)).toBeGreaterThan(0);
        expect(colors.getW(1)).toBeLessThan(Math.min(colors.getW(0), colors.getW(2)));
    });

    it('rebuilds the same analytic bundles and pulses them without changing the strand buffers', () => {
        const build = () => createMagneticFieldLines(REALISTIC_SUN_AU, 0.5, { numLines: 24 });
        const group = build();
        const line = group.children.find(child => child.userData.isOpen) as Line;
        const copy = build().children.find(child => child.userData.isOpen) as Line;
        expect(line).toBeInstanceOf(LineSegments);
        const index = line.geometry.getIndex()!;
        // Each independent, unbranched strand has one more vertex than segment.
        const strands = line.geometry.getAttribute('position').count - index.count / 2;
        expect(strands).toBeGreaterThan(3);
        expect(strands).toBeLessThanOrEqual(9);
        const material = line.material as LineBasicMaterial;
        const initialOpacity = material.opacity;
        updateMagneticFieldLines(group, 1, 0.5);
        expect(material.opacity).toBeLessThan(initialOpacity);
        expect(material.opacity).toBeGreaterThan(0);
        for (const key of ['position', 'color']) {
            expect(line.geometry.getAttribute(key).array).toEqual(copy.geometry.getAttribute(key).array);
        }
    });
});

// "Today's Sun" stage A1 (C22, N23, N26, N35): the observed layer draws real GONG lines with
// the same builder in its own colours, with no seeded opacity jitter, and shares the disposal.
describe('field-line style for the observed layer', () => {
    const colorOf = (line: Line) => (line.material as LineBasicMaterial).color.getHexString();
    const opacityOf = (line: Line) => (line.material as LineBasicMaterial).opacity;
    const arc = [[1.005, 0, 0], [1.5, 0.2, 0]];
    const payload = { lines: [
        { state: 'closed', polarity: 1, arc }, { state: 'closed', polarity: -1, arc },
        { state: 'open', polarity: 1, arc }, { state: 'open', polarity: 1, arc },
        { state: 'open', polarity: -1, arc }, { state: 'open', polarity: -1, arc },
        { state: 'indeterminate', polarity: 1, arc },
    ] };

    it('leaves the default (synthetic) style exactly as it was', () => {
        const before = createMagneticFieldLinesFromPFSS(payload, 1, 0.4);
        const explicit = createMagneticFieldLinesFromPFSS(payload, 1, 0.4, undefined, undefined);
        expect((before.children as Line[]).map(colorOf)).toEqual(['ffe8d6', 'ffe8d6', '5df0b4', '5df0b4', 'ff6f91', 'ff6f91']);
        expect((explicit.children as Line[]).map(opacityOf)).toEqual((before.children as Line[]).map(opacityOf));
        // The seeded jitter makes two lines of one class differ.
        expect(opacityOf(before.children[2] as Line)).not.toBe(opacityOf(before.children[3] as Line));
    });

    it('draws the observed style in its three colours with one opacity per class', () => {
        const group = createMagneticFieldLinesFromPFSS(payload, 1, 0.4, undefined, OBSERVED_FIELD_LINE_STYLE);
        const lines = group.children as Line[];
        expect(lines.map(colorOf)).toEqual(['ffffff', 'ffffff', 'e69f00', 'e69f00', '56b4e9', '56b4e9']);
        expect(lines.map(opacityOf)).toEqual([0.3, 0.3, 0.6, 0.6, 0.6, 0.6]);
        for (const line of lines) {
            expect(line).not.toBeInstanceOf(LineSegments);
            expect(line.geometry.getAttribute('position').count).toBe(arc.length);
            expect((line.material as LineBasicMaterial).blending).toBe(AdditiveBlending);
            expect((line.material as LineBasicMaterial).depthWrite).toBe(false);
        }
        // No pulse: the updater is never called on this group, and nothing in it asks for one.
        expect(lines.every(line => line.userData.pulseRate === undefined)).toBe(true);
    });

    it('keeps its colours apart from the synthetic set', () => {
        const synthetic = new Set(['ffe8d6', '5df0b4', 'ff6f91']);
        for (const colour of [OBSERVED_FIELD_LINE_STYLE.closed, OBSERVED_FIELD_LINE_STYLE.openOutward, OBSERVED_FIELD_LINE_STYLE.openInward]) {
            expect(synthetic.has(colour.replace('#', '').toLowerCase())).toBe(false);
        }
    });

    it('disposes every geometry and material of a group', () => {
        const group = createMagneticFieldLinesFromPFSS(payload, 1, 0.4, undefined, OBSERVED_FIELD_LINE_STYLE);
        const disposed: string[] = [];
        for (const line of group.children as Line[]) {
            line.geometry.addEventListener('dispose', () => disposed.push('geometry'));
            (line.material as LineBasicMaterial).addEventListener('dispose', () => disposed.push('material'));
        }
        disposeMagneticFieldGroup(group);
        expect(disposed.filter(kind => kind === 'geometry')).toHaveLength(6);
        expect(disposed.filter(kind => kind === 'material')).toHaveLength(6);
        disposeMagneticFieldGroup(null);
    });
});

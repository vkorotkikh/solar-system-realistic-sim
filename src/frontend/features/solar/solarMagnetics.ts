import {
    AdditiveBlending,
    BufferAttribute,
    BufferGeometry,
    CanvasTexture,
    Color,
    Group,
    Line,
    LineBasicMaterial,
    LineSegments,
    type Material,
    type Object3D,
    Vector3
} from 'three';
import { coronalToDisplay } from './solarDisplayScale';
import { applySolarGeometryFrame, type SolarFrameContext } from './solarFrame';

// Potential Field Source Surface (PFSS) visualization generator
// Traces magnetic field lines out to the source surface (2.5 R_sun)

const SOURCE_SURFACE_R = 2.5;

interface SolarMagneticFeatureLike {
    brightness?: unknown;
    emergence?: unknown;
    peak_extent_solar_radii?: unknown;
    kind?: unknown;
    base_dir?: unknown;
    paired_dir?: unknown;
    arc?: unknown[] | null;
}

interface SolarMagneticPhysicsStateLike {
    corona?: {
        features?: SolarMagneticFeatureLike[] | null;
    } | null;
    pfss_field_lines?: any;
}

interface MagneticSeedDirection {
    direction: Vector3;
    score: number;
}

interface MagneticTraceResult {
    points: Vector3[];
    isOpen: boolean;
    polarity: number;
}

function clampUnit(value: unknown): number {
    return Math.max(0, Math.min(1, Number(value) || 0));
}

function seededNoise(seed: number): number {
    const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453123;
    return x - Math.floor(x);
}

function normalizeDirection(sample: unknown): Vector3 | null {
    if (!Array.isArray(sample) || sample.length !== 3) return null;
    const x = Number(sample[0]);
    const y = Number(sample[1]);
    const z = Number(sample[2]);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;
    const len = Math.hypot(x, y, z);
    if (len < 1e-6) return null;
    return new Vector3(x / len, y / len, z / len);
}

function extractFeatureSeedDirections(
    physicsState: SolarMagneticPhysicsStateLike | null | undefined,
    targetCount: number
): MagneticSeedDirection[] {
    const features = Array.isArray(physicsState?.corona?.features) ? physicsState.corona.features : [];
    if (features.length === 0) return [];

    const seeds: MagneticSeedDirection[] = [];
    const seen = new Set<string>();
    const ranked = features
        .map((feature: SolarMagneticFeatureLike) => {
            const brightness = clampUnit(Number(feature?.brightness) || 0);
            const emergence = clampUnit(Number(feature?.emergence) || brightness);
            const extent = clampUnit((Number(feature?.peak_extent_solar_radii) - 1.0) / 3.8);
            const kind = `${feature?.kind ?? 'loop'}`.toLowerCase();
            const kindBoost = kind === 'cme' ? 0.12 : (kind === 'loop' ? 0.06 : 0);
            return {
                feature,
                score: brightness * 0.55 + emergence * 0.25 + extent * 0.20 + kindBoost
            };
        })
        .sort((a, b) => b.score - a.score);

    for (const candidate of ranked) {
        const baseDir = normalizeDirection(candidate.feature?.base_dir) ?? normalizeDirection(candidate.feature?.arc?.[0]);
        const pairedDir = normalizeDirection(candidate.feature?.paired_dir)
            ?? normalizeDirection(candidate.feature?.arc?.[candidate.feature?.arc?.length - 1]);
        for (const dir of [baseDir, pairedDir]) {
            if (!dir) continue;
            const key = `${dir.x.toFixed(2)}:${dir.y.toFixed(2)}:${dir.z.toFixed(2)}`;
            if (seen.has(key)) continue;
            seen.add(key);
            seeds.push({ direction: dir, score: candidate.score });
            if (seeds.length >= targetCount) return seeds;
        }
    }

    return seeds;
}

function sphericalFieldToCartesian(
    theta: number,
    phi: number,
    radial: number,
    polar: number
): Vector3 {
    const sinTheta = Math.sin(theta);
    const cosTheta = Math.cos(theta);
    const cosPhi = Math.cos(phi);
    const sinPhi = Math.sin(phi);
    return new Vector3(
        sinTheta * cosPhi * radial + cosTheta * cosPhi * polar,
        sinTheta * sinPhi * radial + cosTheta * sinPhi * polar,
        cosTheta * radial - sinTheta * polar
    );
}

/**
 * Calculates a simplified, analytical potential magnetic field vector at position (x, y, z)
 * using a mix of dipole and quadrupole terms scaled by solar activity.
 */
export function computeMagneticField(x: number, y: number, z: number, activity: number): Vector3 {
    const r2 = x * x + y * y + z * z;
    const r = Math.sqrt(r2);
    if (r < 0.0001) return new Vector3(0, 1, 0);

    // Phase 7B: Solar dipole tilt (~10-30° at solar max)
    // Rotate input coordinates around X-axis before dipole computation
    const tiltAngle = 0.2 * activity; // ~12° at solar max
    const cosT_tilt = Math.cos(tiltAngle);
    const sinT_tilt = Math.sin(tiltAngle);
    // Tilted coordinates for dipole only
    const xTilt = x;
    const yTilt = y * cosT_tilt - z * sinT_tilt;
    const zTilt = y * sinT_tilt + z * cosT_tilt;

    // Convert tilted coords to spherical for dipole
    const rTilt = Math.sqrt(xTilt * xTilt + yTilt * yTilt + zTilt * zTilt);
    const thetaTilt = Math.acos(zTilt / rTilt);
    const phiTilt = Math.atan2(yTilt, xTilt);

    // Convert original coords to spherical for quadrupole + octupole
    const theta = Math.acos(z / r);
    const phi = Math.atan2(y, x);

    const cosT = Math.cos(thetaTilt);
    const sinT = Math.sin(thetaTilt);

    // Dipole component (using tilted coords)
    const b0_dipole = 1.0;
    const br_dip = 2 * b0_dipole * cosT / (r * r2);
    const bt_dip = b0_dipole * sinT / (r * r2);

    // Quadrupole component (ℓ=2, using original coords)
    const b0_quad = 0.5 * activity;
    const cosT_orig = Math.cos(theta);
    const sinT_orig = Math.sin(theta);
    const cos2T = Math.cos(2 * theta);
    const sin2T = Math.sin(2 * theta);
    const br_quad = 0.5 * b0_quad * (3 * cosT_orig * cosT_orig - 1) / (r2 * r2);
    const bt_quad = b0_quad * sin2T / (r2 * r2);

    // Phase 7C: Octupole component (ℓ=3, activity-dependent complexity)
    // Breaks simple bar-magnet symmetry, adds current-sheet crossings
    const b0_oct = 0.25 * activity * activity; // only significant at high activity
    const cosT3 = cosT_orig * cosT_orig * cosT_orig;
    const br_oct = b0_oct * (5 * cosT3 - 3 * cosT_orig) / (r2 * r2 * r);
    const bt_oct = b0_oct * (1.5 * sin2T * cosT_orig) / (r2 * r2 * r);

    // Project each harmonic in the frame where its spherical components were
    // calculated. The dipole uses tilted axes, so rotate its Cartesian vector
    // back into the scene before adding the untilted higher-order terms.
    const dipoleTilted = sphericalFieldToCartesian(thetaTilt, phiTilt, br_dip, bt_dip);
    const dipole = new Vector3(
        dipoleTilted.x,
        cosT_tilt * dipoleTilted.y + sinT_tilt * dipoleTilted.z,
        -sinT_tilt * dipoleTilted.y + cosT_tilt * dipoleTilted.z
    );
    const multipoles = sphericalFieldToCartesian(
        theta,
        phi,
        br_quad + br_oct,
        bt_quad + bt_oct
    );

    return dipole.add(multipoles).normalize();
}

/**
 * Traces a magnetic field line starting from a footpoint on the surface.
 */
function traceFieldLine(
    startX: number,
    startY: number,
    startZ: number,
    stepSize: number,
    maxSteps: number,
    activity: number
): MagneticTraceResult {
    let pos = new Vector3(startX, startY, startZ);
    const points = [pos.clone()];
    let isOpen = false;
    let polarity = 0;

    // Initial field direction defines polarity at footpoint
    const initialB = computeMagneticField(pos.x, pos.y, pos.z, activity);
    polarity = initialB.dot(pos) > 0 ? 1 : -1;

    // Choose trace direction to go out (against or with field)
    const traceDirSign = polarity;

    for (let i = 0; i < maxSteps; i++) {
        // 4th order Runge-Kutta
        const k1 = computeMagneticField(pos.x, pos.y, pos.z, activity).multiplyScalar(traceDirSign);

        const p2 = pos.clone().addScaledVector(k1, stepSize * 0.5);
        const k2 = computeMagneticField(p2.x, p2.y, p2.z, activity).multiplyScalar(traceDirSign);

        const p3 = pos.clone().addScaledVector(k2, stepSize * 0.5);
        const k3 = computeMagneticField(p3.x, p3.y, p3.z, activity).multiplyScalar(traceDirSign);

        const p4 = pos.clone().addScaledVector(k3, stepSize);
        const k4 = computeMagneticField(p4.x, p4.y, p4.z, activity).multiplyScalar(traceDirSign);

        // RK4 weighted sum: use addScaledVector to avoid in-place mutation of k1-k3
        const stepVec = new Vector3()
            .addScaledVector(k1, 1)
            .addScaledVector(k2, 2)
            .addScaledVector(k3, 2)
            .addScaledVector(k4, 1)
            .multiplyScalar(stepSize / 6);
        pos.add(stepVec);

        const r = pos.length();
        points.push(pos.clone());

        if (r >= SOURCE_SURFACE_R) {
            isOpen = true;
            break;
        } else if (r <= 1.0 && i > 5) { // Returned to surface
            isOpen = false;
            break;
        }
    }

    return { points, isOpen, polarity };
}

/**
 * How a set of PFSS lines is drawn. Without a style the synthetic model's lines get their
 * colours and a seeded opacity jitter. With one, every line of a class has the style's colour and
 * opacity, which suits measured data: the jitter and the pulse are decoration, not data.
 */
export interface MagneticFieldLineStyle {
    closed: string;
    /** Open lines whose footpoint field points outward (polarity +1). */
    openOutward: string;
    /** Open lines whose footpoint field points inward (polarity -1). */
    openInward: string;
    closedOpacity: number;
    openOpacity: number;
}

/** Real NSO/GONG lines (ADR 0009). Provisional until the owner has looked at the captures. */
export const OBSERVED_FIELD_LINE_STYLE: Readonly<MagneticFieldLineStyle> = Object.freeze({
    closed: '#FFFFFF',
    openOutward: '#E69F00',
    openInward: '#56B4E9',
    closedOpacity: 0.30,
    openOpacity: 0.60,
});

/** Free the GPU buffers of every line in a field-line group. */
export function disposeMagneticFieldGroup(group: Object3D | null | undefined): void {
    if (!group) return;
    for (const obj of group.children) {
        const line = obj as Object3D & {
            geometry?: { dispose(): void };
            material?: Material | Material[] | null;
        };
        if (line.geometry && typeof line.geometry.dispose === 'function') {
            line.geometry.dispose();
        }
        if (line.material) {
            if (Array.isArray(line.material)) {
                for (const material of line.material) {
                    if (material && typeof material.dispose === 'function') material.dispose();
                }
            } else if (typeof line.material.dispose === 'function') {
                line.material.dispose();
            }
        }
    }
}

const COMPANION_STRANDS = 6;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

/**
 * Keep the original trace in the first block of vertices. Only synthetic
 * traces get illustrative strands. The observed layer draws its samples alone.
 */
function createTrace(
    points: readonly (Vector3 | number[])[],
    sunRadiusAu: number,
    isOpen: boolean,
    color: Color,
    opacity: number,
    synthetic?: { index: number; score: number }
): Line {
    const count = points.length;
    const vertices = count * (synthetic ? 1 + COMPANION_STRANDS : 1);
    const positions = new BufferAttribute(new Float32Array(vertices * 3), 3);
    // White RGB preserves the polarity palette. Alpha multiplies the existing
    // material pulse and cross-fade without any buffer updates during playback.
    const colors = synthetic ? new BufferAttribute(new Uint8Array(vertices * 4).fill(255), 4, true) : null;
    const phase = synthetic ? seededNoise(synthetic.index * 3.11 + 0.7) * Math.PI * 2 : 0;
    const radial = new Vector3();
    const across = new Vector3();
    const side = new Vector3();
    const offset = new Vector3();

    for (let p = 0; p < count; p++) {
        const point = points[p];
        if (point instanceof Vector3) radial.copy(point);
        else radial.fromArray(point);
        const r = Math.hypot(radial.x, radial.y, radial.z) || 1;
        const radius = coronalToDisplay(r, sunRadiusAu);
        radial.multiplyScalar(radius / r);
        positions.setXYZ(p, radial.x, radial.y, radial.z);
        if (!colors) continue;

        // Carry the same tangent frame along the sphere, including at the
        // poles and repeated samples. Angular spread preserves each sample's
        // mapped altitude in both realistic and enlarged display modes.
        radial.normalize();
        across.addScaledVector(radial, -across.dot(radial));
        if (across.lengthSq() < 1e-10) {
            if (Math.abs(radial.z) < 0.9) across.set(-radial.y, radial.x, 0);
            else across.set(0, -radial.z, radial.y);
        }
        across.normalize();
        side.crossVectors(radial, across);
        const height = clampUnit((r - 1) / (SOURCE_SURFACE_R - 1));
        const fade = isOpen ? 1 - height : 1 - 0.68 * Math.sqrt(height);
        // The default focus can project the physical Sun to a radius of
        // only ~27 px. Fan out to about two pixels either side by 2 R_sun.
        const spread = 0.016 + 0.029 * Math.sqrt(height);
        colors.setW(p, fade);
        for (let strand = 1; strand <= COMPANION_STRANDS; strand++) {
            const edge = strand / COMPANION_STRANDS;
            const angle = phase + strand * GOLDEN_ANGLE + 0.3 * height;
            offset.copy(radial)
                .addScaledVector(across, Math.cos(angle) * spread * edge)
                .addScaledVector(side, Math.sin(angle) * spread * edge)
                .setLength(radius);
            const vertex = strand * count + p;
            positions.setXYZ(vertex, offset.x, offset.y, offset.z);
            colors.setW(vertex, fade * (0.56 - 0.34 * edge) * (1 - 0.6 * height * edge));
        }
    }

    const geometry = new BufferGeometry().setAttribute('position', positions);
    const material = new LineBasicMaterial({
        color, transparent: true, opacity, vertexColors: !!colors, blending: AdditiveBlending, depthWrite: false
    });
    let line: Line;
    if (synthetic && colors) {
        // One indexed draw per trace. Never join a tip to the next strand's foot.
        const indices: number[] = [];
        for (let start = 0; start < vertices; start += count) {
            for (let p = start; p < start + count - 1; p++) indices.push(p, p + 1);
        }
        geometry.setIndex(indices);
        geometry.setAttribute('color', colors);
        line = new LineSegments(geometry, material);
        line.userData.phaseOffset = phase;
        line.userData.pulseRate = isOpen ? 0.55 + synthetic.score * 0.8 : 0.28 + synthetic.score * 0.45;
    } else {
        line = new Line(geometry, material);
    }
    line.userData.baseOpacity = opacity;
    line.userData.isOpen = isOpen;
    return line;
}

export function createMagneticFieldLinesFromPFSS(
    pfssData: any,
    sunRadiusAu: number,
    activity: number,
    frame?: SolarFrameContext,
    style?: Readonly<MagneticFieldLineStyle>
): Group {
    const group = new Group();
    if (frame) applySolarGeometryFrame(group, frame);

    if (!pfssData || !Array.isArray(pfssData.lines)) {
        return group;
    }

    const closedColor = new Color(style?.closed ?? '#ffe8d6');
    const openPosColor = new Color(style?.openOutward ?? '#5df0b4');
    const openNegColor = new Color(style?.openInward ?? '#ff6f91');

    for (let i = 0; i < pfssData.lines.length; i++) {
        const trace = pfssData.lines[i];
        if (!trace || !Array.isArray(trace.arc) || trace.arc.length < 2) continue;
        // Explicit topology takes precedence; unresolved traces have no closed styling.
        if (trace.state !== undefined && trace.state !== 'open' && trace.state !== 'closed') continue;
        const isOpen = trace.state === undefined ? Boolean(trace.is_open) : trace.state === 'open';

        const color = isOpen ? (trace.polarity > 0 ? openPosColor : openNegColor) : closedColor;
        if (style) {
            const opacity = isOpen ? style.openOpacity : style.closedOpacity;
            group.add(createTrace(trace.arc, sunRadiusAu, isOpen, color, opacity));
            continue;
        }
        const jitter = seededNoise(i * 1.37 + activity * 7.1);
        const score = 0.5 + jitter * 0.3;
        const opacity = isOpen
            ? 0.24 + score * 0.24 + jitter * 0.08
            : 0.12 + score * 0.16 + jitter * 0.05;
        group.add(createTrace(trace.arc, sunRadiusAu, isOpen, color, opacity, { index: i, score }));
    }

    group.userData.activity = clampUnit(activity);
    group.userData.isDataDriven = true;
    group.userData.source = pfssData.source;
    group.userData.carringtonRotation = pfssData.carrington_rotation;

    return group;
}

/**
 * Creates the PFSS magnetic field visualization group using analytical calculation as a fallback.
 */
export function createMagneticFieldLines(sunRadiusAu: number, activity = 0.5, {
    numLines = null,
    physicsState = null
}: {
    numLines?: number | null;
    physicsState?: SolarMagneticPhysicsStateLike | null;
} = {}): Group {
    if (physicsState?.pfss_field_lines?.lines) {
        return createMagneticFieldLinesFromPFSS(physicsState.pfss_field_lines, sunRadiusAu, activity);
    }

    sunRadiusAu = Number(sunRadiusAu);
    const group = new Group();
    const maxSteps = 200;
    const stepSize = 0.05;
    const lineTarget = Math.max(
        24,
        Math.min(132, Math.round(Number(numLines) || (36 + clampUnit(activity) * 72)))
    );

    const closedColor = new Color('#ffe8d6');
    const openPosColor = new Color('#5df0b4');
    const openNegColor = new Color('#ff6f91');
    const seededDirections = extractFeatureSeedDirections(physicsState, Math.round(lineTarget * 0.7));

    for (let i = 0; i < lineTarget; i++) {
        let x;
        let y;
        let z;
        const seeded = seededDirections[i] ?? null;
        if (seeded?.direction) {
            x = seeded.direction.x;
            y = seeded.direction.y;
            z = seeded.direction.z;
        } else {
            // Fill remaining lines with a quasi-uniform quiet-Sun distribution.
            const phi = Math.acos(1 - 2 * (i + 0.5) / lineTarget);
            const theta = Math.PI * (1 + Math.sqrt(5)) * i;
            x = Math.sin(phi) * Math.cos(theta);
            y = Math.sin(phi) * Math.sin(theta);
            z = Math.cos(phi);
        }

        const trace = traceFieldLine(x, y, z, stepSize, maxSteps, activity);

        // Discard very short loops
        if (!trace.isOpen && trace.points.length < 15) continue;

        const color = trace.isOpen ? (trace.polarity > 0 ? openPosColor : openNegColor) : closedColor;
        const score = seeded?.score ?? (0.18 + clampUnit(activity) * 0.18);
        const jitter = seededNoise(i * 1.37 + activity * 7.1);
        const opacity = trace.isOpen
            ? 0.24 + score * 0.24 + jitter * 0.08
            : 0.12 + score * 0.16 + jitter * 0.05;
        group.add(createTrace(trace.points, sunRadiusAu, trace.isOpen, color, opacity, { index: i, score }));
    }

    group.userData.activity = clampUnit(activity);
    return group;
}

/**
 * Creates a procedural grayscale magnetogram texture.
 */
export function createMagnetogramTexture(size = 512, activity = 0.5): CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size / 2;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
        const fallbackTexture = new CanvasTexture(canvas);
        fallbackTexture.needsUpdate = true;
        return fallbackTexture;
    }

    // Fill with neutral gray (zero magnetic field)
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Add small salt-and-pepper noise for quiet sun network
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imageData.data;
    for (let i = 0; i < data.length; i += 4) {
        const val = 127 + (Math.random() - 0.5) * 15;
        data[i] = val;
        data[i + 1] = val;
        data[i + 2] = val;
        data[i + 3] = 255;
    }
    ctx.putImageData(imageData, 0, 0);

    // Active regions (bipolar pairs)
    const numRegions = Math.round(1 + activity * 12);

    for (let r = 0; r < numRegions; r++) {
        const lon = Math.random() * canvas.width;
        // Spörer's law (latitudes ~10 to 35 deg)
        const sign = r % 2 === 0 ? 1 : -1;
        const latDeg = sign * (10 + Math.random() * 25);
        const latY = canvas.height * (0.5 - latDeg / 180);

        const sizeFactor = (0.5 + Math.random() * 1.5) * (15 * (size / 512));

        // Positive patch (white)
        const posGrad = ctx.createRadialGradient(lon - sizeFactor * 0.6, latY, 0, lon - sizeFactor * 0.6, latY, sizeFactor);
        posGrad.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
        posGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = posGrad;
        ctx.beginPath();
        ctx.arc(lon - sizeFactor * 0.6, latY, sizeFactor, 0, Math.PI * 2);
        ctx.fill();

        // Negative patch (black)
        const negGrad = ctx.createRadialGradient(lon + sizeFactor * 0.6, latY, 0, lon + sizeFactor * 0.6, latY, sizeFactor);
        negGrad.addColorStop(0, 'rgba(0, 0, 0, 0.9)');
        negGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = negGrad;
        ctx.beginPath();
        ctx.arc(lon + sizeFactor * 0.6, latY, sizeFactor, 0, Math.PI * 2);
        ctx.fill();

        // Wrap around longitude if needed
        if (lon - sizeFactor * 2 < 0 || lon + sizeFactor * 2 > canvas.width) {
            const lonWrap = lon < canvas.width / 2 ? lon + canvas.width : lon - canvas.width;
            const pGrad = ctx.createRadialGradient(lonWrap - sizeFactor * 0.6, latY, 0, lonWrap - sizeFactor * 0.6, latY, sizeFactor);
            pGrad.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
            pGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
            ctx.fillStyle = pGrad;
            ctx.beginPath();
            ctx.arc(lonWrap - sizeFactor * 0.6, latY, sizeFactor, 0, Math.PI * 2);
            ctx.fill();

            const nGrad = ctx.createRadialGradient(lonWrap + sizeFactor * 0.6, latY, 0, lonWrap + sizeFactor * 0.6, latY, sizeFactor);
            nGrad.addColorStop(0, 'rgba(0, 0, 0, 0.9)');
            nGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = nGrad;
            ctx.beginPath();
            ctx.arc(lonWrap + sizeFactor * 0.6, latY, sizeFactor, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    const texture = new CanvasTexture(canvas);
    return texture;
}

/**
 * Updates the field lines animation (breathing effect).
 */
export function updateMagneticFieldLines(
    group: Group | null | undefined,
    timeSec: number,
    activity: number | null = null
): void {
    if (!group || !group.visible) return;
    const activityLevel = clampUnit(
        Number.isFinite(Number(activity))
            ? Number(activity)
            : Number(group.userData?.activity)
    );

    for (const child of group.children) {
        const line = child as Line;
        if (!line.userData) continue;
        const base = line.userData.baseOpacity ?? 0.2;
        const phase = line.userData.phaseOffset ?? 0;
        const pulseRate = line.userData.pulseRate ?? 0.5;

        const pulseFloor = line.userData.isOpen ? 0.52 : 0.62;
        const pulseCeil = line.userData.isOpen
            ? (0.88 + activityLevel * 0.12)
            : (0.82 + activityLevel * 0.08);
        const pulse = pulseFloor + (Math.sin(timeSec * pulseRate + phase) * 0.5 + 0.5) * (pulseCeil - pulseFloor);

        if (line.material instanceof LineBasicMaterial) {
            line.material.opacity = base * pulse;
        }
    }
}

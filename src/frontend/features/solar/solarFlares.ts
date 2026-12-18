import {
    AdditiveBlending,
    Color,
    DoubleSide,
    Group,
    Mesh,
    Quaternion,
    ShaderMaterial,
    SphereGeometry,
    Sprite,
    SpriteMaterial,
    CanvasTexture,
    Vector3
} from 'three';
import { createFlareArcade, setArcadeScale } from './solarFlareArcade';
import type { SolarPhysicsStatePayload } from './solarPhysicsClient';
import { FLARE_SLOTS, coronalToDisplay } from './solarDisplayScale';

const CME_SPEED_KMS_MIN = 20;
const CME_SPEED_KMS_MAX = 3500;
const CME_MAX_EXTENT = 4.8; // Solar radii, matching the synthetic model.

interface DirectionSample {
    x: number;
    y: number;
    z: number;
}

function normalizeDirection(sample: unknown): DirectionSample | null {
    if (!Array.isArray(sample) || sample.length !== 3) return null;
    const [x, y, z] = sample;
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;
    const len = Math.hypot(x, y, z);
    if (!Number.isFinite(len) || len < 1e-6) return null;
    return { x: x / len, y: y / len, z: z / len };
}

function directionToLatLon(direction: DirectionSample | null): { latitudeRad: number; longitudeRad: number } | null {
    if (!direction) return null;
    return {
        latitudeRad: Math.asin(Math.max(-1, Math.min(1, direction.y))),
        longitudeRad: Math.atan2(-direction.z, direction.x)
    };
}

// The ejected front keeps the launch orientation. Its nose reaches the model's
// peak radius while the flanks lag behind and the front expands laterally.
const CME_VERTEX_SHADER = `
uniform float uElapsedSec, uVelocityAuPerSec, uStartRadius, uAge;
varying vec3 vEye, vCenter;
varying vec2 vLocal;
varying float vRim;

void main() {
  vRim = 1.0 - uv.y;
  vLocal = position.xz;
  float opening = 0.08 + 0.92 * smoothstep(0.0, 0.85, uAge);
  vec3 direction = normalize(vec3(position.x * opening, position.y, position.z * opening));
  float flank = 1.0 - vRim * vRim * (0.76 + 0.12 * sin(position.x * 6.0 + position.z * 3.0));
  float radius = uStartRadius + uVelocityAuPerSec * uElapsedSec * flank;
  vEye = (modelViewMatrix * vec4(direction * radius, 1.0)).xyz;
  vCenter = modelViewMatrix[3].xyz;
  gl_Position = projectionMatrix * vec4(vEye, 1.0);
}
`;

const CME_FRAGMENT_SHADER = `
uniform float uAge, uIntensity, uStartRadius;
varying vec3 vEye, vCenter;
varying vec2 vLocal;
varying float vRim;

float hash(vec2 p) {
  vec3 q = fract(p.xyx * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

void main() {
  // Grazing sight lines through the thin front are brightest. Use the geometry
  // after expansion, with both the normal and the sight line in view space.
  vec3 n = normalize(cross(dFdx(vEye), dFdy(vEye)));
  vec3 ray = normalize(vEye);
  float edge = pow(max(0.0, 1.0 - abs(dot(n, ray))), 2.0);
  float impact = length(cross(vCenter, ray)) / uStartRadius;
  float visibility = mix(0.04, 1.0, smoothstep(0.93, 1.07, impact));

  // Feather the rim and break up the front with co-expanding structure.
  vec2 p = vLocal * (12.0 - 2.0 * uAge);
  float density = 0.64 * noise(p) + 0.36 * noise(p * 3.4 + uAge);
  float plume = smoothstep(0.22, 0.85, density) * (1.0 - smoothstep(0.35, 1.0, vRim));
  float light = smoothstep(0.0, 0.12, uAge) * (1.0 - smoothstep(0.2, 1.0, uAge));
  float alpha = (0.09 + 0.71 * edge) * visibility * plume * light * uIntensity;
  gl_FragColor = vec4(vec3(1.0, 0.29, 0.058), alpha);
  #include <colorspace_fragment>
}
`;

const sharedCmeGeometries: Record<number, SphereGeometry> = {};
function getCmeGeometry(angularWidthRad = Math.PI * 2): SphereGeometry {
    const key = Math.round(angularWidthRad * 180 / Math.PI / 10) * 10;
    if (!sharedCmeGeometries[key]) {
        const quantizedWidthRad = key * Math.PI / 180;
        sharedCmeGeometries[key] = new SphereGeometry(1, 56, 28, 0, Math.PI * 2, 0, quantizedWidthRad * 0.5);
    }
    return sharedCmeGeometries[key];
}

let sharedFlareTexture: CanvasTexture | null = null;

function createFallbackFlareCanvasTexture(): CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 4;
    canvas.height = 4;
    return new CanvasTexture(canvas);
}

function getFlareTexture(): CanvasTexture {
    if (!sharedFlareTexture) {
        const canvas = document.createElement('canvas');
        canvas.width = 128;
        canvas.height = 128;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
            sharedFlareTexture = createFallbackFlareCanvasTexture();
            return sharedFlareTexture;
        }
        const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
        grad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
        grad.addColorStop(0.15, 'rgba(255, 240, 200, 0.8)');
        grad.addColorStop(0.4, 'rgba(255, 180, 50, 0.3)');
        grad.addColorStop(0.7, 'rgba(255, 100, 20, 0.1)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 128, 128);
        sharedFlareTexture = new CanvasTexture(canvas);
    }
    return sharedFlareTexture;
}

export interface CreateSolarFlareEventParams {
    featureId?: string | null;
    latitudeRad: number;
    longitudeRad: number;
    sunRadiusAu: number;
    velocityKms?: number;
    intensity?: number;
    angularWidthDeg?: number;
    /** Opposite magnetic polarity in the rotating surface frame, when admitted. */
    pairedDirection?: DirectionSample | null;
    /** How far out the CME grows, in solar radii from the Sun's centre. */
    peakExtentSolarRadii?: number;
}

export interface SolarFlareEventHandle {
    group: Group;
    readonly surfaceSprite: Sprite;
    readonly arcade: ReturnType<typeof createFlareArcade>;
    featureId: string | null;
    readonly longitude: number;
    readonly latitude: number;
    intensity: number;
    velocityKms: number;
    getSurfaceEnvelope(): number;
    update(dtSec: number, displayRadiusAu?: number): void;
    isExpired(): boolean;
    dispose(): void;
}

/**
 * Creates a Solar Flare and CME event.
 */
export function createSolarFlareEvent({
    featureId = null,
    latitudeRad,
    longitudeRad,
    sunRadiusAu,
    velocityKms = 489,
    intensity = 0.5,
    angularWidthDeg = 60,
    pairedDirection,
    peakExtentSolarRadii = 4.74
}: CreateSolarFlareEventParams): SolarFlareEventHandle {
    const group = new Group();

    const normal = new Vector3(
        Math.cos(latitudeRad) * Math.cos(longitudeRad),
        Math.sin(latitudeRad),
        -Math.cos(latitudeRad) * Math.sin(longitudeRad)
    );
    const sink = pairedDirection ? new Vector3().copy(pairedDirection).normalize() : new Vector3();
    if (sink.lengthSq() === 0 || Math.abs(normal.dot(sink)) > 0.99999) {
        // Random flares have no second polarity. Give them a nearby footpoint,
        // including at the poles where a longitude-only offset would collapse.
        const tangent = new Vector3(Math.sin(longitudeRad), 0, Math.cos(longitudeRad));
        tangent.applyAxisAngle(normal, 0.48 * Math.sin(13 * latitudeRad + 7 * longitudeRad));
        sink.copy(normal).addScaledVector(tangent, 0.12).normalize();
    }
    const arcade = createFlareArcade(normal, sink, intensity);

    const flareMaterial = new SpriteMaterial({
        map: getFlareTexture(),
        color: new Color('#ffffff'),
        transparent: true,
        opacity: 0,
        blending: AdditiveBlending,
        depthWrite: false,
        depthTest: true
    });
    const flareSprite = new Sprite(flareMaterial);

    const cmeMaterial = new ShaderMaterial({
        vertexShader: CME_VERTEX_SHADER,
        fragmentShader: CME_FRAGMENT_SHADER,
        uniforms: {
            uElapsedSec: { value: 0 },
            uVelocityAuPerSec: { value: 0 },
            uAge: { value: 0 },
            uStartRadius: { value: sunRadiusAu },
            uIntensity: { value: intensity }
        },
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        side: DoubleSide
    });
    cmeMaterial.forceSinglePass = true;
    const angularWidthRadVal = angularWidthDeg * Math.PI / 180;
    const cmeMesh = new Mesh(getCmeGeometry(angularWidthRadVal), cmeMaterial);
    const up = new Vector3(0, 1, 0);
    cmeMesh.quaternion.setFromUnitVectors(up, normal);
    // The unit cap is displaced in the shader, outside its original bounds.
    cmeMesh.frustumCulled = false;
    group.add(cmeMesh);

    let elapsedSec = 0;
    let _expired = false;
    let disposed = false;

    // The decorative clock maps the modelled reach onto the flash lifetime.
    // velocityKms remains physical metadata, distinct from this display rate.
    const flashDurationSec = 15.0 + intensity * 20.0;
    function setScale(radiusAu: number) {
        sunRadiusAu = radiusAu;
        const peak = coronalToDisplay(Math.max(1, peakExtentSolarRadii), radiusAu);
        cmeMaterial.uniforms.uStartRadius.value = radiusAu;
        cmeMaterial.uniforms.uVelocityAuPerSec.value = (peak - radiusAu) / flashDurationSec;
        flareSprite.scale.setScalar(radiusAu * 0.115 * (0.6 + 0.4 * Math.min(1, intensity)));
        flareSprite.position.copy(normal).multiplyScalar(radiusAu * 1.003);
        setArcadeScale(arcade, radiusAu);
    }
    setScale(sunRadiusAu);
    let envelope = 0;

    return {
        group,
        surfaceSprite: flareSprite,
        arcade,
        featureId,
        // Keep the surface anchor owned by this event, independent of later payloads.
        get longitude() { return longitudeRad; },
        get latitude() { return latitudeRad; },
        intensity,
        velocityKms,

        getSurfaceEnvelope() {
            return envelope;
        },

        update(dtSec: number, displayRadiusAu = sunRadiusAu) {
            if (_expired) return;
            if (displayRadiusAu !== sunRadiusAu) setScale(displayRadiusAu);

            if (!(dtSec > 0 && Number.isFinite(dtSec))) return;
            elapsedSec = Math.min(flashDurationSec, elapsedSec + dtSec);
            const age = elapsedSec / flashDurationSec;
            cmeMaterial.uniforms.uElapsedSec.value = elapsedSec;
            cmeMaterial.uniforms.uAge.value = age;
            arcade.material.uniforms.uAge.value = age;

            // A rapid rise followed by continuous cooling, exactly dark at expiry.
            const cooling = (age - 0.15) / 0.85;
            envelope = age < 0.15
                ? (1 - Math.exp(-4 * age / 0.15)) / (1 - Math.exp(-4))
                : Math.exp(-2.5 * cooling) * (1 - cooling * cooling);
            flareMaterial.opacity = intensity * envelope * 0.6;
            _expired = age >= 1;
        },

        isExpired() {
            return _expired;
        },

        dispose() {
            if (disposed) return;
            disposed = true;
            _expired = true;
            arcade.removeFromParent();
            arcade.geometry.dispose();
            arcade.material.dispose();
            flareSprite.removeFromParent();
            group.removeFromParent();
            flareSprite.material.dispose();
            cmeMesh.material.dispose();
            group.clear();
        }
    };
}

type CoronaFeatureRecord = Record<string, unknown>;

function inRange(value: unknown, min: number, max: number): value is number {
    return typeof value === 'number' && value >= min && value <= max;
}

// Geometry is admitted by the controller. Validate the independent inputs to
// the launch score and shader here, preserving zeroes from the lifetime envelope.
function flareInputs(feature: CoronaFeatureRecord, fallbackBrightness: number) {
    const id = feature.id ?? feature.active_region_id;
    const {
        brightness = fallbackBrightness,
        emergence = brightness,
        peak_extent_solar_radii: peakExtent = 1,
        expansion_speed_kms: speed
    } = feature;
    if (!(typeof id === 'string' && id.trim()) && !Number.isFinite(id)) return null;
    if (!inRange(brightness, 0, 1) || !inRange(emergence, 0, 1)
        || !inRange(peakExtent, 1, CME_MAX_EXTENT)
        || (speed !== undefined && !inRange(speed, 0, CME_SPEED_KMS_MAX))) return null;
    return { id: String(id), brightness, emergence, peakExtent, speed };
}

/**
 * Manager class to handle multiple flare events and auto-spawn them
 */
export class SolarFlareManager {
    readonly sunGroup: Group;
    readonly surfaceGroup: Group;
    events: SolarFlareEventHandle[];
    maxEvents: number;
    timeSinceLastSpawn: number;
    featureCooldowns: Map<string, number>;
    lastPhysicsDrivenSpawnSec: number;
    private firstFrame = true;
    private launchEpochJdTdb: number | null = null;
    private readonly launchedAtEpoch = new Set<string>();

    constructor(sunGroup: Group, surfaceGroup: Group) {
        this.sunGroup = sunGroup;
        this.surfaceGroup = surfaceGroup;
        this.events = [];
        this.maxEvents = FLARE_SLOTS;
        this.timeSinceLastSpawn = 0;
        this.featureCooldowns = new Map();
        this.lastPhysicsDrivenSpawnSec = -Infinity;
    }

    update(dtSec: number, activity: number, sunRadiusAu: number, physicsState: SolarPhysicsStatePayload | null = null, timeSec = 0) {
        if (!(dtSec > 0 && Number.isFinite(dtSec))) dtSec = 0;
        this.timeSinceLastSpawn += dtSec;
        // The controller's first draw has dt=0. Later frozen frames can rescale
        // existing events, but a refreshed snapshot must wait for motion.
        if (physicsState && (this.firstFrame || dtSec > 0)) {
            this.syncFromPhysicsState(physicsState, sunRadiusAu, timeSec, activity);
        }
        this.firstFrame = false;

        // A quiet snapshot or a feature on cooldown is not a request to invent
        // an eruption. Automatic random launches belong to the procedural Sun.
        if (
            this.events.length < this.maxEvents
            && activity > 0.1
            && dtSec > 0
            && !physicsState
            && (timeSec - this.lastPhysicsDrivenSpawnSec > 18 || !Number.isFinite(timeSec))
        ) {
            const spawnChance = (activity * activity) * 0.028 * dtSec;
            if (Math.random() < spawnChance && this.timeSinceLastSpawn > 10.0) {
                this.spawnRandomFlare(activity, sunRadiusAu);
                this.timeSinceLastSpawn = 0;
            }
        }

        for (let i = this.events.length - 1; i >= 0; i--) {
            const event = this.events[i];
            event.update(dtSec, sunRadiusAu);
            if (event.isExpired()) {
                event.dispose();
                this.events.splice(i, 1);
            }
        }
    }

    syncFromPhysicsState(physicsState: SolarPhysicsStatePayload, sunRadiusAu: number, timeSec: number, activity = 0.5) {
        const features = physicsState.corona?.features;
        const epoch = physicsState.epoch_jd_tdb;
        if (!Number.isFinite(epoch) || !Number.isFinite(timeSec)
            || !Array.isArray(features) || !features.length || this.events.length >= this.maxEvents) return 0;
        // The controller converts to fresh surface-local objects every frame.
        // A repeated TDB sample cannot launch the same tube again after expiry.
        if (epoch !== this.launchEpochJdTdb) {
            this.launchEpochJdTdb = epoch;
            this.launchedAtEpoch.clear();
        }
        const candidates = [];
        const threshold = Math.max(0.38, 0.56 - activity * 0.14);
        for (const feature of features) {
            if (typeof feature?.kind !== 'string' || feature.kind.toLowerCase() !== 'cme') continue;
            const inputs = flareInputs(feature, 0);
            if (!inputs || inputs.brightness === 0) continue;
            const { id, brightness, emergence, peakExtent } = inputs;
            const extent = (peakExtent - 1) / (CME_MAX_EXTENT - 1);
            const score = brightness * 0.52 + emergence * 0.28 + extent * 0.20;
            if (score > threshold) candidates.push({ feature, id, score });
        }
        candidates.sort((a, b) => b.score - a.score);

        let spawned = 0;
        for (const candidate of candidates) {
            if (this.events.length >= this.maxEvents) break;
            const { id } = candidate;
            if (this.launchedAtEpoch.has(id)) continue;
            const nextEligible = this.featureCooldowns.get(id) ?? -Infinity;
            if (timeSec < nextEligible || this.events.some(event => event.featureId === id)) continue;
            if (!this.spawnFeatureFlare(candidate.feature, sunRadiusAu, activity, candidate.score)) continue;
            this.launchedAtEpoch.add(id);
            this.featureCooldowns.set(id, timeSec + 16 + (1 - candidate.score) * 42);
            this.lastPhysicsDrivenSpawnSec = timeSec;
            this.timeSinceLastSpawn = 0;
            spawned += 1;
        }

        for (const [id, nextEligible] of this.featureCooldowns.entries()) {
            if (Number(nextEligible) < timeSec - 120) {
                this.featureCooldowns.delete(id);
            }
        }
        return spawned;
    }

    spawnFeatureFlare(feature: CoronaFeatureRecord, sunRadiusAu: number, activity = 0.5, featureScore = 0.6) {
        const inputs = flareInputs(feature, featureScore);
        if (!inputs) return false;
        const direction = normalizeDirection(feature.base_dir === undefined && Array.isArray(feature.arc)
            ? feature.arc[0] : feature.base_dir);
        const latLon = directionToLatLon(direction);
        const pairedDirection = normalizeDirection(feature.paired_dir);
        if (!latLon || (feature.paired_dir !== undefined && !pairedDirection)) return false;

        const { brightness, emergence, peakExtent, speed } = inputs;
        const intensity = Math.max(
            0.22,
            Math.min(1.4, 0.18 + brightness * 0.7 + emergence * 0.32 + activity * 0.12)
        );
        const velocityKms = Math.max(
            CME_SPEED_KMS_MIN,
            Math.min(CME_SPEED_KMS_MAX, speed ?? (250 + featureScore * 1_400))
        );
        const angularWidthDeg = Math.max(
            24,
            Math.min(140, 24 + (peakExtent - 1) * 28 + brightness * 34)
        );

        const flare = createSolarFlareEvent({
            featureId: inputs.id,
            pairedDirection,
            latitudeRad: latLon.latitudeRad,
            longitudeRad: latLon.longitudeRad,
            sunRadiusAu,
            velocityKms,
            intensity,
            angularWidthDeg,
            peakExtentSolarRadii: peakExtent
        });

        this.addEvent(flare);
        return true;
    }

    spawnRandomFlare(activity: number, sunRadiusAu: number) {
        const sign = Math.random() > 0.5 ? 1 : -1;
        const maxLat = 0.05 + activity * 0.55;
        const lat = sign * (Math.random() * (maxLat - 0.08) + 0.08);
        const lon = Math.random() * Math.PI * 2;

        const intensity = 0.3 + Math.random() * 0.7 * activity;
        const velocityKms = CME_SPEED_KMS_MIN + Math.random() * Math.random() * (CME_SPEED_KMS_MAX - CME_SPEED_KMS_MIN);

        const angularWidthDeg = 20 + Math.random() * 100;

        const flare = createSolarFlareEvent({
            latitudeRad: lat,
            longitudeRad: lon,
            sunRadiusAu,
            velocityKms,
            intensity,
            angularWidthDeg
        });

        this.addEvent(flare);
    }

    private addEvent(flare: SolarFlareEventHandle) {
        // Ejecta keep the launch orientation. Both roots and their arcade keep rotating.
        const fixedWorld = this.sunGroup.getWorldQuaternion(new Quaternion());
        const surfaceWorld = this.surfaceGroup.getWorldQuaternion(new Quaternion());
        flare.group.quaternion.copy(fixedWorld.invert().multiply(surfaceWorld));
        this.sunGroup.add(flare.group);
        this.surfaceGroup.add(flare.surfaceSprite, flare.arcade);
        this.events.push(flare);
    }

    /** Both parents and the separate surface shader belong to the same illustration. */
    setIllustrationsVisible(visible: boolean) {
        for (const event of this.events) {
            event.group.visible = visible;
            event.arcade.visible = visible;
            event.surfaceSprite.visible = visible;
        }
    }

    getActiveFlaresParams(): number[] {
        const params = new Array<number>(FLARE_SLOTS * 4).fill(0);
        const ranked = this.events
            .filter(event => event.group.visible)
            .sort((a, b) => {
                const aScore = (a.getSurfaceEnvelope?.() ?? 1) * (Number(a.intensity) || 0);
                const bScore = (b.getSurfaceEnvelope?.() ?? 1) * (Number(b.intensity) || 0);
                return bScore - aScore;
            });
        for (let i = 0; i < Math.min(FLARE_SLOTS, ranked.length); i++) {
            const e = ranked[i];
            const envelope = e.getSurfaceEnvelope?.() ?? 1;
            params[i * 4 + 0] = e.longitude;
            params[i * 4 + 1] = e.latitude;
            params[i * 4 + 2] = e.intensity * envelope;
            params[i * 4 + 3] = envelope;
        }
        return params;
    }

    dispose() {
        for (const e of this.events) {
            e.dispose();
        }
        this.events = [];
    }
}

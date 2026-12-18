// Earth's surface: the visible patches of the cube-face quadtree (terrain/patches.ts), drawn on the
// WGS84 ellipsoid in one instanced call per height texture.
import {
    BufferGeometry,
    DynamicDrawUsage,
    Float32BufferAttribute,
    Frustum,
    Group,
    InstancedBufferGeometry,
    InstancedInterleavedBuffer,
    InterleavedBufferAttribute,
    Matrix4,
    Mesh,
    PlaneGeometry,
    Ray,
    Vector3,
    type Camera,
    type ShaderMaterial,
    type Texture,
    type Object3D
} from 'three';
import { NO_HEIGHTS, type HeightSource, type PatchRead } from './terrain/heightSource';
import { PATCH_CAP, PatchSelection, RECORD, pack } from './terrain/patches';
import { WGS84 } from './terrain/shape';
import { CloudShell } from './cloudShell';
import { createPlanetShaderMaterial } from './planetShaders';

interface ColourSource {
    readonly manifest: { size: number; border: number };
    texture(face: number): Texture | undefined;
}

// With static water maps, every sample is either intact solid, zero, or a blend of the
// two (inland proxy). Culling on proxy bounds alone could lose Antarctic ice.
const referenceBounds: HeightSource['bounds'] = function(this: HeightSource, face, level, x, y, out) {
    this.solidBounds!(face, level, x, y, out);
    out[0] = Math.min(0, out[0]);
    out[1] = Math.max(0, out[1]);
};

const PATCH_SEGMENTS = 64;
/** The contiguous index range before the downward skirt, for picking visible ground. */
export const PATCH_GROUND_INDICES = PATCH_SEGMENTS * PATCH_SEGMENTS * 6;

/** The shared patch: 64 x 64 quads in its own xy from -0.5 to 0.5, with a skirt ring (aSkirt 1) that the shader hangs down. */
function createPatchGeometry(): BufferGeometry {
    const segments = PATCH_SEGMENTS;
    const stride = segments + 1;
    const plane = new PlaneGeometry(1, 1, segments, segments);
    const position = plane.getAttribute('position');
    const positions = Array.from(position.array);
    const indices = Array.from(plane.getIndex()!.array);
    const boundary: number[] = [];
    // Counterclockwise boundary in face-local XY, without duplicated corners.
    for (let x = 0; x <= segments; x++) boundary.push(segments * stride + x);
    for (let y = segments - 1; y >= 0; y--) boundary.push(y * stride + segments);
    for (let x = segments - 1; x >= 0; x--) boundary.push(x);
    for (let y = 1; y < segments; y++) boundary.push(y * stride);
    const skirt = new Float32Array(position.count + boundary.length);
    skirt.fill(1, position.count);
    boundary.forEach((vertex, i) => {
        positions.push(position.getX(vertex), position.getY(vertex), position.getZ(vertex));
        const next = (i + 1) % boundary.length;
        indices.push(vertex, position.count + i, boundary[next]);
        indices.push(boundary[next], position.count + i, position.count + next);
    });
    plane.dispose();
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('aSkirt', new Float32BufferAttribute(skirt, 1));
    geometry.setIndex(indices);
    return geometry;
}

export interface PlanetSurfaceMaps {
    albedo: Texture;
    /** East/north slopes for relief shading on a smooth globe (encoding in planetShaders.ts). */
    normal?: Texture;
    /** 1 where water, for the sun glint. */
    water?: Texture;
    /** Cloud cover, drawn on a shell just above the ground. */
    clouds?: Texture;
}

/** One instanced draw: the patches that read one height texture. */
interface Draw {
    mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>; records: Float32Array; buffer: InstancedInterleavedBuffer;
    range: { start: number; count: number };
}

export class PlanetQuadtree {
    group: Group;
    material: ShaderMaterial;
    /** Earth's cloud layer, once its map has loaded. */
    clouds?: CloudShell;
    readonly cameraLocalPosition = new Vector3();
    /** This frame's patches. */
    readonly selection = new PatchSelection();
    /** Frames in which the patch cap stopped a split. */
    capFrames = 0;
    private source: HeightSource = NO_HEIGHTS;
    private colour?: ColourSource;
    private readonly patch = createPatchGeometry();
    private draws: Draw[] = [];
    private records: Float32Array[] = [];
    private counts = new Int32Array(1);
    private readonly read: PatchRead = { texture: 0, layer: 0, scaleU: 0, scaleV: 0, offsetU: 0, offsetV: 0, level: 0, fade: 1 };
    private readonly camera3 = new Float64Array(3);
    private readonly modelView = new Matrix4();
    private readonly viewProjection = new Matrix4();
    private readonly frustum = new Frustum();
    private readonly viewCheck = new Matrix4();
    private viewPacked = false;
    private disposed = false;

    /** All body coordinates stay in km. Only the group converts into the simulator's AU. */
    constructor(
        public planetId: string,
        public baseRadius: number,
        public camera: Camera,
        _visualId: string = planetId
    ) {
        this.group = new Group();
        this.setRadius(baseRadius);
        this.group.userData.bodyId = planetId;
        this.material = createPlanetShaderMaterial();

        // The pick proxy is the ellipsoid itself, not the drawn triangles: identity and hit distance
        // do not depend on which patches are drawn.
        const inverse = new Matrix4();
        const ray = new Ray();
        const hit = new Vector3();
        this.group.raycast = (raycaster, intersections) => {
            if (this.disposed) return;
            for (let object: Object3D | null = this.group; object; object = object.parent) {
                if (!object.visible) return;
            }
            this.group.updateWorldMatrix(true, false);
            ray.copy(raycaster.ray).applyMatrix4(inverse.copy(this.group.matrixWorld).invert());
            const a = WGS84.equatorialKm, b = WGS84.polarKm, o = ray.origin, d = ray.direction;
            // |o + t d| = 1 in the space where the ellipsoid is the unit sphere.
            const ox = o.x / a, oy = o.y / b, oz = o.z / a, dx = d.x / a, dy = d.y / b, dz = d.z / a;
            const qa = dx * dx + dy * dy + dz * dz, qb = ox * dx + oy * dy + oz * dz, qc = ox * ox + oy * oy + oz * oz - 1;
            const disc = qb * qb - qa * qc;
            if (disc < 0) return;
            const near = (-qb - Math.sqrt(disc)) / qa, far = (-qb + Math.sqrt(disc)) / qa;
            const t = near >= 0 ? near : far;
            if (t < 0) return;
            hit.copy(d).multiplyScalar(t).add(o).applyMatrix4(this.group.matrixWorld);
            const distance = raycaster.ray.origin.distanceTo(hit);
            if (distance < raycaster.near || distance > raycaster.far) return;
            intersections.push({ distance, point: hit.clone(), object: this.group });
        };

        this.setHeightSource(NO_HEIGHTS);
    }

    setRadius(radiusAu: number) {
        if (!(radiusAu > 0) || !Number.isFinite(radiusAu)) throw new RangeError('Planet radius must be finite and positive');
        this.baseRadius = radiusAu;
        this.group.scale.setScalar(radiusAu / 6371);
    }

    get heightSource(): HeightSource { return this.source; }

    /** The terrain session owns textures. A swap only rebuilds the per-texture draws. */
    setHeightSource(source: HeightSource) {
        if (this.disposed) return;
        this.viewPacked = false;
        this.source = source;
        const { material } = this;
        material.uniforms.uColourReady.value = 0;
        material.uniforms.uColourMap.value = null;
        material.uniforms.uTileFlags.value = material.uniforms.uCoarseFlags.value = null;
        if (source.textures.length) material.defines.TERRAIN_HEIGHTS = 1;
        else {
            delete material.defines.TERRAIN_HEIGHTS;
            material.uniforms.uHeights.value = material.uniforms.uCoarseHeights.value = null;
        }
        if (source.coarse?.some(Boolean)) material.defines.TERRAIN_COARSE = 1;
        else delete material.defines.TERRAIN_COARSE;
        material.uniforms.uHeightDecode.value.set(source.decode[0], source.decode[1]);
        if (source.coarseMap) material.uniforms.uCoarseMap.value.fromArray(source.coarseMap);
        material.needsUpdate = true;
        for (const draw of this.draws) { draw.mesh.removeFromParent(); draw.mesh.geometry.dispose(); }
        this.draws = Array.from({ length: Math.max(1, source.textures.length) }, (_, texture) => this.createDraw(texture));
        this.records = this.draws.map((draw) => draw.records);
        this.counts = new Int32Array(this.draws.length);
    }

    /** Publish both north-first maps together. Metadata retries can retain the same pair. */
    bindHeightMaps(data?: { heights: Texture; inland: Texture }) {
        if (this.disposed) return;
        const { uniforms, defines } = this.material;
        if (uniforms.uEarthHeights.value === (data?.heights ?? null)
            && uniforms.uInlandWater.value === (data?.inland ?? null)) return;
        this.viewPacked = false;
        uniforms.uEarthHeights.value = data?.heights ?? null;
        uniforms.uInlandWater.value = data?.inland ?? null;
        if (data) defines.PLANET_EARTH_HEIGHTS = 1;
        else delete defines.PLANET_EARTH_HEIGHTS;
        this.material.needsUpdate = true;
    }

    private createDraw(index: number): Draw {
        const source = this.source, heights: Texture | undefined = source.textures[index], coarse = source.coarse?.[index];
        const records = new Float32Array(PATCH_CAP * RECORD);
        const buffer = new InstancedInterleavedBuffer(records, RECORD, 1).setUsage(DynamicDrawUsage);
        const geometry = new InstancedBufferGeometry();
        geometry.setIndex(this.patch.getIndex());
        geometry.setAttribute('position', this.patch.getAttribute('position'));
        geometry.setAttribute('aSkirt', this.patch.getAttribute('aSkirt'));
        ['aPatch', 'aCentre', 'aTileRect', 'aTile', 'aAncestor'].forEach((name, i) => geometry.setAttribute(name, new InterleavedBufferAttribute(buffer, 4, 4 * i)));
        geometry.instanceCount = 0;
        const mesh = new Mesh(geometry, this.material);
        mesh.frustumCulled = false; // the selection culls each patch
        mesh.raycast = () => {}; // the group answers picks against the ellipsoid
        mesh.userData.bodyId = this.planetId;
        if (heights) mesh.onBeforeRender = () => {
            // One material for every draw: bind this draw's textures even when three reuses the program.
            const uniforms = this.material.uniforms;
            uniforms.uHeights.value = heights;
            uniforms.uCoarseHeights.value = coarse ?? heights;
            uniforms.uUseCoarse.value = coarse ? 1 : 0;
            const flags = source.flags?.[index], coarseFlags = source.coarseFlags?.[index];
            uniforms.uTileFlags.value = flags ?? heights;
            uniforms.uCoarseFlags.value = coarseFlags ?? heights;
            uniforms.uHasTileFlags.value = flags ? 1 : 0;
            uniforms.uHasCoarseFlags.value = coarseFlags ? 1 : 0;
            uniforms.uSeaLevels.value.fromArray(source.levels?.(index) ?? [0, 0]);
            const face = source.drawFaces?.[index];
            const colour = face === undefined ? undefined : this.colour?.texture(face);
            uniforms.uColourMap.value = colour ?? null;
            uniforms.uColourReady.value = colour ? 1 : 0;
            uniforms.uCoarseLevels.value.fromArray(source.coarseLevels?.(index) ?? [0, 0]);
            this.material.uniformsNeedUpdate = true;
        };
        this.group.add(mesh);
        return { mesh, records, buffer, range: { start: 0, count: 0 } };
    }

    /** An input event can arrive between an orbit change and the next draw. Screen picks
     * are only valid against the body-to-view transform used to pack the patch centres. */
    matchesView(): boolean {
        if (this.disposed || !this.viewPacked) return false;
        this.group.updateWorldMatrix(true, false);
        this.camera.updateWorldMatrix(true, false);
        return this.viewCheck.multiplyMatrices(this.camera.matrixWorldInverse, this.group.matrixWorld).equals(this.modelView)
            && this.viewCheck.multiplyMatrices(this.camera.projectionMatrix, this.modelView).equals(this.viewProjection);
    }

    update() {
        if (this.disposed) return;
        this.viewPacked = false;
        this.group.updateWorldMatrix(true, false);
        this.camera.updateWorldMatrix(true, false);
        this.camera.getWorldPosition(this.cameraLocalPosition);
        this.group.worldToLocal(this.cameraLocalPosition);
        this.material.uniforms.uCameraPositionLocal.value.copy(this.cameraLocalPosition);
        this.cameraLocalPosition.toArray(this.camera3);
        // Body frame to view, in doubles: patch centres go through it before anything is rounded.
        this.modelView.multiplyMatrices(this.camera.matrixWorldInverse, this.group.matrixWorld);
        this.frustum.setFromProjectionMatrix(this.viewProjection.multiplyMatrices(this.camera.projectionMatrix, this.modelView));
        const bounds = this.material.defines.PLANET_EARTH_HEIGHTS && this.source.solidBounds
            ? referenceBounds : this.source.bounds;
        this.selection.select(this.camera3, this.frustum, this.source, 1, 1, bounds);
        if (this.selection.capHit) this.capFrames++;
        this.source.selected?.(this.selection, this.camera3);
        pack(this.selection, this.source, this.modelView.elements, this.records, this.counts, this.read);
        for (let i = 0; i < this.draws.length; i++) {
            const { mesh, buffer, range } = this.draws[i];
            mesh.visible = this.counts[i] > 0;
            mesh.geometry.instanceCount = this.counts[i];
            // Upload only the records in use, through one reused range (nothing allocated per frame).
            range.count = this.counts[i] * RECORD;
            buffer.updateRanges.length = 0;
            buffer.updateRanges.push(range);
            buffer.needsUpdate = true;
        }
        this.viewPacked = true;
    }

    /**
     * Replace the plain surface with measured imagery. Applies only the layers passed, so they can
     * arrive one at a time; colour comes first.
     */
    setSurfaceMaps({ albedo, normal, water, clouds }: Partial<PlanetSurfaceMaps>) {
        if (this.disposed) return;
        const uniforms = this.material.uniforms;
        if (albedo) {
            uniforms.uAlbedoMap.value = albedo;
            uniforms.uAlbedoReady.value = 1;
        }
        if (normal) {
            uniforms.uNormalMap.value = normal;
            uniforms.uNormalReady.value = 1;
        }
        if (water) {
            uniforms.uWaterMap.value = water;
            uniforms.uWaterReady.value = 1;
        }
        if (clouds && clouds !== this.clouds?.mesh.material.uniforms.uCloudMap.value) {
            this.clouds?.dispose();
            this.clouds = new CloudShell(clouds);
            this.clouds.setLightDirection(uniforms.uLightDirection.value);
            this.clouds.mesh.userData.bodyId = this.planetId;
            this.group.add(this.clouds.mesh);
        }
    }

    /** Bind a compressed colour face to each corresponding terrain draw. */
    setColourSource(source?: ColourSource) {
        if (this.disposed) return;
        this.colour = source;
        this.material.uniforms.uColourReady.value = 0;
        this.material.uniforms.uColourMap.value = null;
        if (!source) return;
        const { size, border } = source.manifest;
        this.material.uniforms.uColourMapTransform.value.set((size - 2 * border) / size, border / size);
    }

    setLightDirection(dir: Vector3) {
        this.material.uniforms.uLightDirection.value.copy(dir).normalize();
        this.clouds?.setLightDirection(dir);
    }

    dispose() {
        if (this.disposed) return;
        this.disposed = true;
        for (const draw of this.draws) draw.mesh.geometry.dispose();
        this.draws = [];
        this.records = [];
        this.source = NO_HEIGHTS;
        this.colour = undefined;
        this.patch.dispose();
        this.clouds?.dispose();
        this.clouds = undefined;
        this.group.clear();
        this.material.dispose();
    }
}

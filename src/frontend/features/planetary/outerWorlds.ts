import {
  CanvasTexture, Mesh, MeshStandardMaterial, RepeatWrapping, SphereGeometry, Vector3,
  type Object3D, type Texture,
} from 'three';
import type { CatalogBody } from '../../../sim/catalog';
import { generatePlanetTexture } from '../../../textures';
import { createOuterRings } from './outerRings';

export const OUTER_MAPS = {
  jupiter: 'jupiter_clouds_svs_6000.jpg',
  saturn: 'saturn_clouds_sss_2048.jpg',
  uranus: 'uranus_clouds_sss_2048.jpg',
  neptune: 'neptune_clouds_sss_2048.jpg',
  pluto: 'pluto_albedo_vtad_4096.png',
} as const;

// The visible-light Uranus map is almost featureless at planet scale. Model
// the polar haze and narrow bands seen by Hubble as illustrative cloud colour
// in the rotating planet frame. This is a fixed season, not a weather forecast.
// https://science.nasa.gov/missions/hubble/hubble-reveals-dynamic-atmospheres-of-uranus-neptune/
function uranusClouds(material: MeshStandardMaterial) {
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', /* glsl */`
      #include <map_fragment>
      #ifdef USE_MAP
        float lon = vMapUv.x * 6.2831853;
        float lat = (vMapUv.y - 0.5) * 3.1415927;
        float drift = cos(lat) * (0.002 * sin(6.0 * lon + 11.0 * lat) + 0.001 * sin(17.0 * lon));
        float zone = lat + drift;
        float haze = smoothstep(0.62, 1.12, zone);
        float clouds = 0.05 * sin(21.0 * zone) + 0.022 * sin(65.0 * zone + sin(8.0 * zone));
        float collar = 1.0 - smoothstep(0.006, 0.032, abs(zone - 0.68));
        vec3 base = diffuseColor.rgb * vec3(0.84, 1.10, 1.50);
        base *= 1.0 + clouds * cos(lat) + 0.17 * collar;
        diffuseColor.rgb = mix(base, vec3(0.88, 0.96, 1.0), 0.45 * haze);
      #endif
    `);
  };
}

/** The host owns each material and its original shared sphere. Only own the new layers here. */
export function createOuterWorlds(
  bodies: ReadonlyMap<string, CatalogBody>, meshes: ReadonlyMap<string, Object3D>,
  loader: { loadAsync(url: string): Promise<Texture> }, configure: (texture: Texture) => void,
) {
  const layers: { dispose(): void }[] = [];
  let disposed = false;
  async function install(id: string, file: string) {
    const body = bodies.get(id);
    const mesh = meshes.get(id);
    if (!body?.radiusKm || !(mesh instanceof Mesh) || !(mesh.material instanceof MeshStandardMaterial)) return;
    const material = mesh.material;
    // Keep mean radius on the scene node so scale changes never squash the rings.
    const equator = (body.equatorialRadiusKm ?? body.radiusKm) / body.radiusKm;
    const axes = new Vector3(equator, (body.polarRadiusKm ?? body.radiusKm) / body.radiusKm, equator);
    const globe = new SphereGeometry(1, 192, 96).scale(axes.x, axes.y, axes.z);
    mesh.geometry = globe;
    layers.push(globe);
    if (id === 'uranus') uranusClouds(material);
    if (id === 'saturn' || id === 'uranus') {
      const rings = createOuterRings(id, body.radiusKm, () => meshes.get('sun'), material, axes);
      mesh.add(rings.mesh);
      layers.push(rings);
    }

    let map: Texture;
    try {
      map = await loader.loadAsync(import.meta.env.BASE_URL + 'textures/surfaces/' + file);
    } catch (error) {
      if (disposed) return;
      console.warn('[outer-worlds] Using an illustrative surface for ' + id, error);
      const fallback = generatePlanetTexture(id);
      if (!fallback) return;
      map = new CanvasTexture(fallback);
    }
    if (disposed) { map.dispose(); return; }
    layers.push(map);
    configure(map);
    map.wrapS = RepeatWrapping;
    map.needsUpdate = true;
    material.color.set(0xffffff);
    material.map = map;
    material.needsUpdate = true;
  }
  const ready = Promise.all(Object.entries(OUTER_MAPS).map(([id, file]) => install(id, file)));
  return {
    ready,
    dispose() {
      disposed = true;
      for (const layer of layers) layer.dispose();
      layers.length = 0;
    },
  };
}

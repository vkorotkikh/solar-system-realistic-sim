import { BufferAttribute, BufferGeometry, Group, LineDashedMaterial, LineSegments, Vector3 } from 'three';
import { EARTH_RADIUS_KM } from './field';
import type { lunarTransect } from './lunarTransect';

type Profile = NonNullable<ReturnType<typeof lunarTransect>>;

/** A snapshot ruler in Earth radii. The change of color marks the magnetopause. */
export function createLunarGuide() {
  const group = new Group();
  group.name = 'Earth–Moon surface ruler';
  const positions = new BufferAttribute(new Float32Array(12), 3);
  const distances = new BufferAttribute(new Float32Array(4), 1);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', positions);
  geometry.setAttribute('lineDistance', distances);
  const colors = new BufferAttribute(new Float32Array([
    0.19, 0.85, 1, 0.19, 0.85, 1, 0.84, 0.85, 0.91, 0.84, 0.85, 0.91
  ]), 3);
  geometry.setAttribute('color', colors);
  const material = new LineDashedMaterial({
    vertexColors: true, dashSize: 0.54, gapSize: 0.46,
    transparent: true, opacity: 0.83, depthWrite: false,
  });
  const line = new LineSegments(geometry, material);
  line.frustumCulled = false;
  group.add(line);
  const direction = new Vector3();

  function update(moon: Vector3, profile: Profile, fieldOn: boolean) {
    direction.copy(moon).normalize();
    const edge = fieldOn ? profile.insideKm / EARTH_RADIUS_KM : 0;
    const gap = profile.distanceKm / EARTH_RADIUS_KM;
    for (let i = 0; i < 4; i++) {
      const distance = i === 0 ? 0 : i === 3 ? gap : edge;
      distances.setX(i, distance);
      const r = 1 + distance;
      positions.setXYZ(i, r * direction.x, r * direction.y, r * direction.z);
    }
    distances.needsUpdate = positions.needsUpdate = true;
  }
  return { group, update, dispose() { geometry.dispose(); material.dispose(); } };
}

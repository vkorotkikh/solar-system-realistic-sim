import {
  BufferGeometry, DoubleSide, Float32BufferAttribute, type Group, LineBasicMaterial, LineSegments,
  Mesh, MeshBasicMaterial, Uint8BufferAttribute, Uint32BufferAttribute, Vector3,
} from 'three';
import type { Line2 } from 'three/addons/lines/Line2.js';
import { AU_M } from '../../../constants';
import type { CoursePoint } from './courseTypes';

/** Join each forecast sample to the surface of the body at the centre of Orbit. */
export function createMapClearance(group: Group, localRadii: number) {
  const paint = { transparent: true, depthWrite: false, toneMapped: false };
  const band = new Mesh(new BufferGeometry(), new MeshBasicMaterial({
    ...paint, color: 0x75e5f3, vertexColors: true, side: DoubleSide, opacity: .2,
  }));
  band.name = 'Predicted clearance';
  band.material.forceSinglePass = true;
  const ticks = new LineSegments(new BufferGeometry(), new LineBasicMaterial({
    ...paint, color: 0xb3f8ff, opacity: .55,
  }));
  ticks.name = 'Altitude intervals';
  band.frustumCulled = ticks.frustumCulled = false;
  group.add(band, ticks);

  // The fill and its two-minute altitude lines share pairs of local vertices.
  function reserve(count: number) {
    const current = band.geometry.getAttribute('position');
    if (current && current.count >= 2 * count) return;
    if (current) {
      band.geometry.dispose();
      ticks.geometry.dispose();
    }
    const points = new Float32BufferAttribute(6 * count, 3);
    const tint = new Uint8BufferAttribute(8 * count, 4, true);
    const faces = [];
    for (let i = 0; i < 2 * count; i += 2) {
      tint.setXYZW(i, 1, 1, 1, 1);
      tint.setXYZW(i + 1, 1, 1, 1, .2);
      if (i) faces.push(i - 2, i - 1, i, i, i - 1, i + 1);
    }
    band.geometry.setAttribute('position', points).setAttribute('color', tint).setIndex(faces);
    ticks.geometry.setAttribute('position', points).setIndex(new Uint32BufferAttribute(2 * count, 1));
  }

  const top = new Vector3(), foot = new Vector3(), previous = new Vector3();
  return (line: Line2, path: CoursePoint[], anchor: Vector3, radius: number) => {
    band.visible = ticks.visible = false;
    if (!(radius > 0 && anchor.length() <= localRadii * radius)) return;
    const ends = line.geometry.getAttribute('instanceEnd');
    reserve(ends.count + 1);
    const points = band.geometry.getAttribute('position');
    const marks = ticks.geometry.index!;
    let n = 0;
    for (let i = 0; i < path.length; i++) {
      // Use the plotted offsets, even if the warning references another body.
      if (i) top.fromBufferAttribute(ends, i - 1);
      else top.set(0, 0, 0);
      foot.copy(top).multiplyScalar(AU_M).add(anchor);
      const range = foot.length();
      if (!(range > 0 && range <= localRadii * radius)) return;
      foot.setLength(Math.min(range, radius)).sub(anchor).divideScalar(AU_M);
      points.setXYZ(2 * i, top.x, top.y, top.z);
      points.setXYZ(2 * i + 1, foot.x, foot.y, foot.z);
      // Radial descents and station keeping should show a single altitude line.
      if (path[i].time % 120 || (n && foot.distanceTo(previous) < .05 * radius / AU_M)) continue;
      marks.setX(n++, 2 * i);
      marks.setX(n++, 2 * i + 1);
      previous.copy(foot);
    }
    points.needsUpdate = marks.needsUpdate = true;
    band.geometry.setDrawRange(0, (path.length - 1) * 6);
    ticks.geometry.setDrawRange(0, n);
    band.visible = ticks.visible = true;
  };
}

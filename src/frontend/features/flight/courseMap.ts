import { BufferGeometry, Float32BufferAttribute, Group, Line, LineBasicMaterial, LineDashedMaterial, Vector3 } from 'three';
import { AU_M } from '../../../constants';
import type { CourseForecast, CoursePoint } from './courseTypes';
import type { NavBody } from './guidance';
import type { MarsFlight } from './marsFlight';

export function createCourseMap(root: Group) {
  const group = new Group();
  group.name = 'Course forecast';
  group.visible = false;
  root.add(group);
  const baseline = new Line(new BufferGeometry(), new LineBasicMaterial({ toneMapped: false }));
  const alternate = new Line(new BufferGeometry(), new LineDashedMaterial({ color: 0x94ff96, toneMapped: false }));
  baseline.name = 'Predicted course';
  alternate.name = 'Suggested course';
  baseline.frustumCulled = alternate.frustumCulled = false;
  group.add(baseline, alternate);

  const anchor = new Vector3(), local = new Vector3(), previous = new Vector3();
  let last: CourseForecast | undefined;

  function plot(line: typeof baseline, path: CoursePoint[], report: CourseForecast, body?: NavBody) {
    const { geometry, material } = line;
    const dashed = material instanceof LineDashedMaterial;
    if ((geometry.getAttribute('position')?.count ?? 0) < path.length) {
      // A shortened impact path can be followed by a full-length forecast.
      if (geometry.hasAttribute('position')) geometry.dispose();
      const size = Math.max(128, path.length);
      geometry.setAttribute('position', new Float32BufferAttribute(size * 3, 3));
      if (dashed) geometry.setAttribute('lineDistance', new Float32BufferAttribute(size, 1));
    }
    const positions = geometry.getAttribute('position');
    const distances = geometry.getAttribute('lineDistance');
    let length = 0;
    for (let i = 0; i < path.length; i++) {
      const point = path[i];
      // Like Orbit's wake, subtract the motion of the map centre only.
      // A warning about another body must not switch the map's frame.
      const centre = body?.name === report.reference.name ? point.referenceCentre : point.mapCentre;
      if (body && centre) {
        local.subVectors(point.position, centre).sub(anchor);
      } else {
        local.subVectors(point.position, report.path[0].position);
        if (body) local.addScaledVector(body.velocity, -point.time);
      }
      local.divideScalar(AU_M);
      positions.setXYZ(i, local.x, local.y, local.z);
      if (dashed) {
        if (i) length += previous.distanceTo(local);
        distances.setX(i, length);
        previous.copy(local);
      }
    }
    geometry.setDrawRange(0, path.length);
    positions.needsUpdate = true;
    if (dashed) {
      distances.needsUpdate = true;
      material.dashSize = Math.max(length, 1 / AU_M) / 24;
      material.gapSize = material.dashSize * .6;
    }
  }

  return {
    update(f: MarsFlight, report: CourseForecast | null) {
      group.visible = !!report && report.path.length > 1 && !f.impact;
      if (!report || !group.visible) return;
      const body = f.pilot?.target;
      if (report !== last) {
        last = report;
        // Keep float32 vertices local to the first fix, even at several AU.
        anchor.copy(report.path[0].position);
        if (body) anchor.sub(report.path[0].mapCentre ?? (body.name === report.reference.name ? report.reference.centre : body.centre));
        baseline.material.color.setHex(report.hazard ? 0xff7869 : 0x69f3e2);
        plot(baseline, report.path, report, body);
        const path = report.hazard && report.alternative?.path;
        alternate.visible = !!path && path.length > 1;
        if (path && alternate.visible) plot(alternate, path, report, body);
      }
      group.position.copy(anchor);
      if (body) group.position.add(body.centre);
      group.position.divideScalar(AU_M);
    },
  };
}

import { Group, Vector3 } from 'three';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { AU_M } from '../../../constants';
import { createMapClearance } from './courseMapClearance';
import type { CourseForecast, CoursePoint } from './courseTypes';
import type { NavBody } from './guidance';
import type { MarsFlight } from './marsFlight';

export const COURSE_MAP_LOCAL_RADII = 6;

export function createCourseMap(root: Group) {
  const group = new Group();
  group.name = 'Course forecast';
  group.visible = false;
  root.add(group);
  // WebGL's ordinary line width is usually fixed to a single device pixel.
  const baseline = new Line2(undefined, new LineMaterial({ linewidth: 2.5, toneMapped: false }));
  const alternate = new Line2(undefined, new LineMaterial({
    color: 0x94ff96, linewidth: 4, dashed: true, toneMapped: false,
  }));
  baseline.name = 'Predicted course';
  alternate.name = 'Suggested course';
  baseline.frustumCulled = alternate.frustumCulled = false;
  group.add(baseline, alternate);
  const clearance = createMapClearance(group, COURSE_MAP_LOCAL_RADII);

  const anchor = new Vector3(), local = new Vector3(), previous = new Vector3();
  let last: CourseForecast | undefined;

  function plot(line: typeof baseline, path: CoursePoint[], report: CourseForecast, body?: NavBody) {
    const { geometry, material } = line;
    if ((geometry.getAttribute('instanceStart')?.count ?? 0) < path.length - 1) {
      if (geometry.hasAttribute('instanceStart')) geometry.dispose();
      geometry.setPositions(new Float32Array(Math.max(128, path.length) * 3));
      if (material.dashed) line.computeLineDistances();
    }
    const starts = geometry.getAttribute('instanceStart');
    const ends = geometry.getAttribute('instanceEnd');
    const d0 = geometry.getAttribute('instanceDistanceStart');
    const d1 = geometry.getAttribute('instanceDistanceEnd');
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
      if (i > 0) {
        starts.setXYZ(i - 1, previous.x, previous.y, previous.z);
        ends.setXYZ(i - 1, local.x, local.y, local.z);
        if (material.dashed) {
          d0.setX(i - 1, length);
          length += previous.distanceTo(local);
          d1.setX(i - 1, length);
        }
      }
      previous.copy(local);
    }
    // Each pair of instance attributes shares one interleaved buffer.
    geometry.instanceCount = path.length - 1;
    starts.needsUpdate = true;
    if (material.dashed) {
      d0.needsUpdate = true;
      material.dashSize = Math.max(length, 1 / AU_M) / 12;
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
        baseline.material.color.setHex(report.hazard ? 0xff7869 : report.mode === 'route' ? 0x94ff96 : 0x69f3e2);
        plot(baseline, report.path, report, body);
        clearance(baseline, report.path, anchor, body?.radius ?? f.marsRadius);
        const path = report.alternative?.path;
        alternate.visible = !!path && path.length > 1;
        if (path && alternate.visible) plot(alternate, path, report, body);
      }
      group.position.copy(anchor);
      if (body) group.position.add(body.centre);
      group.position.divideScalar(AU_M);
    },
  };
}

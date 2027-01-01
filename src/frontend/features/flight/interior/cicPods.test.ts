import { Box3, InstancedMesh, Matrix4, Raycaster, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { pods } from './cicPods';
import { crossingHalfWidth } from './cicWalks';
import { commandLevels, commandOffset } from './commandLayout';
import { Crew } from './crew';
import { createDeck } from './deck';

describe('D15 Gunnery and GNC', () => {
  const { root, ceiling, obstacles } = createDeck(15);
  ceiling.visible = true;
  root.updateMatrixWorld();
  const point = (x: number, y: number, z = 1.65) => new Vector3(x + commandOffset, y, z);
  const hit = (start: Vector3, direction: Vector3) => new Raycaster(start, direction).intersectObject(root)[0].point;
  const forward = new Vector3(1, 0, 0), down = new Vector3(0, 0, -1);
  const zero = new Vector3(), thrust = new Vector3(0, 0, -9.81);
  const burn = () => thrust;

  it.each([
    ...pods.map(pod => ({ ...pod, deck: 14 as const, floor: 3.5 })),
    { name: 'CIC', deck: 15, front: 11.9, back: 21.8, y: 0, floor: 0 },
  ] as const)('keeps D$deck supports and grating clear of the $name roof', ({ deck, name, front, back, y, floor }) => {
    const level = root.getObjectByName(commandLevels[deck].room)!;
    // Include the raised vents and shoulder trim outside the thin skin.
    const trim = .055;
    const roof = new Box3(point(front - trim, y - 4.6 - trim, floor - .2), point(back, y + 4.6 + trim, floor - .2));
    const transform = new Matrix4(), part = new Box3();
    let lowest = Infinity;
    level.traverse(mesh => {
      if (!(mesh instanceof InstancedMesh)) return;
      mesh.geometry.computeBoundingBox();
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, transform);
        part.copy(mesh.geometry.boundingBox!).applyMatrix4(transform.premultiply(mesh.matrixWorld));
        if (part.max.x <= roof.min.x || part.min.x >= roof.max.x || part.max.y <= roof.min.y || part.min.y >= roof.max.y) continue;
        lowest = Math.min(lowest, part.min.z);
      }
    });
    expect(lowest).toBeGreaterThan(roof.max.z);
    // The Intelligence gallery crosses Gunnery only.
    if (name === 'GNC') expect(lowest).toBe(Infinity);
    else expect(lowest).toBeLessThan(floor);
  });

  it.each(pods)('walks from the $name hatch start to the plot and back', ({ name, front, back, y }) => {
    const start = point(front - crossingHalfWidth, y);
    expect(start.x).toBeCloseTo(name === 'GUNNERY' ? 2.5 : .1);
    expect(back - front).toBeCloseTo(9.9);
    expect(hit(start, down).z).toBeCloseTo(0, 1);
    const plot = hit(start, forward);
    expect(plot.x).toBeCloseTo(point(back - .36, y).x, 1);
    const crew = new Crew(obstacles);
    crew.position.copy(start);
    crew.step(5, forward, burn);
    expect(crew.position.x).toBeCloseTo(plot.x - .25, 1);
    crew.step(crew.position.distanceTo(start) / 2.5, new Vector3(-1, 0, 0), burn);
    crew.step(.5, zero, burn);
    expect(crew.position.distanceTo(start)).toBeLessThan(.05);
  });

  it.each(pods)('keeps $name in place and braces it to the enlarged hall wall', ({ name, front, back, y }) => {
    const centre = (front + back) / 2, side = name === 'GUNNERY' ? -1 : 1;
    expect(centre + commandOffset).toBeCloseTo(name === 'GUNNERY' ? 8.4 : 6);
    expect(y).toBeCloseTo(side * 5.95);
    // Probe each top chord beside the room, at midspan and just inside the liner.
    for (const x of [centre - 3.3, centre + 3.3]) {
      for (const distance of [10.65, 12.7, 14.74]) {
        expect(hit(point(x, distance * side, 2.55), down).z).toBeCloseTo(2.39);
      }
    }
  });

  it.each([16.95, 19.35, 31.15])('carries the grating and guard to the wall at crossing X=%s', x => {
    // The Gunnery spur ends at the centre bridge on its other side.
    for (const side of x === 19.35 ? [-1] : [-1, 1]) {
      const outward = new Vector3(0, side, 0);
      expect(hit(point(x, side * 14.3), down).z).toBeCloseTo(0, 1);
      const toe = hit(point(x, side * 10, .052), outward);
      const rail = hit(point(x, side * 10, 1.035), outward);
      expect(side * toe.y).toBeCloseTo(14.65);
      expect(side * rail.y).toBeCloseTo(14.68);
    }
  });

  it('guards both edges of the gap between the near crossing and the Gunnery spur', () => {
    const [gunnery, gnc] = pods;
    const mid = (gnc.front + gunnery.front) / 2 - crossingHalfWidth;
    expect(hit(point(mid, gunnery.y), down).z).toBeLessThan(-3);
    for (const side of [-1, 1]) {
      const crossing = side < 0 ? gunnery : gnc;
      const start = point(crossing.front - crossingHalfWidth, gunnery.y);
      const towardGap = new Vector3(side, 0, 0);
      const rail = hit(start.clone().setZ(1.035), towardGap);
      expect(side * (rail.x - start.x)).toBeCloseTo(.88, 1);
      const crew = new Crew(obstacles);
      crew.position.copy(start);
      crew.step(1, towardGap, burn);
      expect(side * (crew.position.x - start.x)).toBeCloseTo(.6);
    }
  });

  it.each(pods)('leaves both $name jambs clear of the crossing guards', ({ front, y }) => {
    for (const side of [-1, 1]) {
      const toward = new Vector3(0, side, 0);
      for (const x of [front, front + .02]) {
        const start = point(x, y, 1.035);
        expect(hit(start, toward).distanceTo(start)).toBeCloseTo(1);
        const crew = new Crew(obstacles);
        crew.position.copy(point(x, y));
        crew.step(1, toward, () => zero);
        expect(side * (crew.position.y - y)).toBeCloseTo(.75);
      }
    }
  });

  it.each(pods)('fits three workstations and a service aisle along each side of $name', ({ front, back, y }) => {
    const centre = (front + back) / 2;
    for (const side of [-1, 1]) {
      const offset = (d: number) => y + side * d;
      for (const x of [centre - 2.55, centre, centre + 2.55]) {
        expect(hit(point(x, offset(1.35)), down).z).toBeGreaterThan(.4);
        expect(hit(point(x, offset(2.05)), down).z).toBeGreaterThan(.8);
      }
      const crew = new Crew(obstacles);
      crew.position.copy(point(front + .75, offset(3.22)));
      crew.step(3.32, forward, burn);
      crew.step(.5, zero, burn);
      expect(crew.position.distanceTo(point(back - .85, offset(3.22)))).toBeLessThan(.05);
    }
  });
});

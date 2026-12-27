import { Mesh, Raycaster, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { commandOffset } from './commandLayout';
import { Crew } from './crew';
import { createDeck } from './deck';

describe('Hyperion D16 CIC armour', () => {
  const deck = createDeck(16);
  deck.ceiling.visible = true;
  deck.root.updateMatrixWorld();
  const meshes: Mesh[] = [];
  deck.root.traverseVisible(o => { if (o instanceof Mesh) meshes.push(o); });
  const eye = (x: number, y: number) => new Vector3(x + commandOffset, y, 1.65);
  const hit = (start: Vector3, direction: Vector3) => new Raycaster(start, direction).intersectObjects(meshes, false)[0];

  // Probe from both landings and both long walks. The crew's centre stops
  // a body radius short of the outside plate, including in free fall.
  it.each([
    { face: 'front', from: eye(10.7, 2.8), toward: new Vector3(1, 0, 0), distance: 11.5 - 10.7 },
    { face: 'rear', from: eye(22.75, -2.8), toward: new Vector3(-1, 0, 0), distance: 22.75 - 22.2 },
    { face: '+Y', from: eye(15, 5.75), toward: new Vector3(0, -1, 0), distance: 5.75 - 4.84 },
    { face: '−Y', from: eye(15, -5.75), toward: new Vector3(0, 1, 0), distance: 5.75 - 4.84 },
  ])('matches the visible $face wall to crew contact', ({ from, toward, distance }) => {
    expect(hit(from, toward).distance).toBeCloseTo(distance, 3);
    for (const gravity of [0, -9.81]) {
      const crew = new Crew(deck.obstacles);
      crew.position.copy(from);
      crew.step(1, toward, () => new Vector3(0, 0, gravity));
      expect(crew.position.distanceTo(from)).toBeCloseTo(distance - .25, 3);
    }
  });

  it.each([-1, 1])('backs all four plates and their seams on side %s', side => {
    const inward = new Vector3(0, -side, 0);
    for (let i = 1; i < 8; i++) {
      const from = eye(11.9 + i * 9.9 / 8, side * 5.75).setZ(1.17);
      const surface = hit(from, inward).point;
      expect(surface.y * side).toBeCloseTo(i % 2 ? 4.84 : 4.69, 3);
    }
  });

  it.each([11.47, 22.23])('extends the open pressure jamb and lintel to the outer plate at %s m', x => {
    const centre = eye(x, 0);
    expect(hit(centre, new Vector3(0, 0, 1)).distance).toBeCloseTo(2.34 - 1.65);
    for (const s of [-1, 1]) {
      const motion = new Vector3(0, s, 0);
      expect(hit(centre, motion).distance).toBeCloseTo(1);
      const crew = new Crew(deck.obstacles);
      crew.position.copy(centre);
      crew.step(1, motion, () => new Vector3());
      expect(s * crew.position.y).toBeCloseTo(.75);
    }
  });
});

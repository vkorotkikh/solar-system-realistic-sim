import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Raycaster, Vector3 } from 'three';
import { addInterior } from './interior.mjs';

const ship = new Group();
addInterior(ship);
ship.updateMatrixWorld(true);
const lock = ship.getObjectByName('Trainer access lock');
const trainer = ship.getObjectByName('Mosquito boarding trainer');
const shell = ship.getObjectByName('Pressure decks and lift');
const boxes = lock.children.map(part => new Box3().setFromObject(part,true));

test('D07 lock touches the pressure shell and gangway and clears the supply line and frame', () => {
  const bounds = new Box3().setFromObject(lock,true);
  for (const other of ship.children) {
    if (other===lock) continue;
    const joint = other===trainer || other===shell;
    other.traverse(part => {
      if (!part.isMesh) return;
      const box = new Box3().setFromObject(part,true).expandByScalar(joint ? -.001 : .02);
      if (bounds.intersectsBox(box)) assert.ok(!boxes.some(b=>b.intersectsBox(box)),other.name);
    });
  }
  const [wall] = new Raycaster(new Vector3(21,-13.19,142),new Vector3(-1,0,0)).intersectObject(shell);
  const bay = new Box3().setFromObject(trainer,true);
  assert.ok(Math.abs(bounds.min.x-wall.point.x)<.001);
  assert.ok(boxes.some(b=>Math.abs(b.min.x-bay.max.x)<.001 && Math.abs(b.max.z-141)<.001));
});

test('a 1.8 m wide suit path turns from the closed D07 hatch onto the level gangway', () => {
  for (const [x0,x1,y0,y1] of [
    [20.36,24.1,-14.09,-12.29],
    [22.3,24.1,-21,-12.29],
    [21.63,24.1,-21,-19.2],
  ]) {
    const path = new Box3(new Vector3(x0,y0,141.01),new Vector3(x1,y1,143.3));
    assert.ok(!boxes.some(b=>b.intersectsBox(path)),'obstructed turn at '+[x0,y0]);
  }
  const hit = (x,y,z,dir) => new Raycaster(new Vector3(x,y,z),new Vector3(...dir))
    .intersectObjects([lock,trainer])[0].point;
  for (const [x,y] of [[20.5,-13.19],[23.2,-13.19],[23.2,-16],[23.2,-20.1],[21.64,-20.1],[21.62,-20.1]]) {
    assert.ok(Math.abs(hit(x,y,142,[0,0,-1]).z-141)<.001);
    assert.ok(hit(x,y,142,[0,0,1]).z>=143.35);
  }
  for (const d of [-.9,0,.9]) {
    const door = hit(23.2,-13.19+d,142,[-1,0,0]);
    assert.ok(door.x>=20 && door.x<=20.35);
    const plate = hit(23.2,-20.1+d,142,[-1,0,0]);
    assert.ok(Math.abs(plate.x-3.3)<.001);
    const back = hit(21,-20.1+d,142,[1,0,0]);
    assert.ok(Math.abs(back.x-24.63)<.001);
  }
});

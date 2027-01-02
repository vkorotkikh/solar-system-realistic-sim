import { BoxGeometry, BufferAttribute, DynamicDrawUsage, Group, Mesh, PlaneGeometry, type BufferGeometry } from 'three';
import { expect, it } from 'vitest';
import { indexCarrierGeometry } from './indexCarrierGeometry';

function batch(...parts: BufferGeometry[]) {
  const decks = new Group();
  for (const geometry of parts) decks.add(new Mesh(geometry));
  return decks;
}

function bytes(geometry: BufferGeometry) {
  return Object.values(geometry.attributes).reduce((n,a) => n+a.array.byteLength,geometry.index?.array.byteLength ?? 0);
}

it('compacts shared deck batches without changing triangle order, hard edges or UV seams', () => {
  const panel = new PlaneGeometry(4,3,16,16).toNonIndexed();
  const shell = new BoxGeometry(4,3,2,4,4,4).toNonIndexed();
  shell.deleteAttribute('uv');
  // Distinct corners at the same position, and two very close positions.
  const {normal,uv,position} = panel.attributes;
  normal.setX(3,-0);
  uv.setX(5,uv.getX(2)+1e-6);
  position.setX(9,position.getX(7)+1e-6);
  const decks = batch(panel,shell,panel);
  const original = [panel.clone(),shell.clone()];
  indexCarrierGeometry(decks);
  expect((decks.children[2] as Mesh).geometry).toBe(panel);
  for (const [i,geometry] of [panel,shell].entries()) {
    expect(geometry.index?.array).toBeInstanceOf(Uint16Array);
    expect(bytes(geometry)).toBeLessThan(bytes(original[i])*.6);
    const restored = geometry.toNonIndexed();
    for (const [key,attr] of Object.entries(original[i].attributes)) {
      expect(restored.attributes[key].array).toEqual(attr.array);
    }
  }
  const index = panel.index;
  indexCarrierGeometry(decks);
  expect(panel.index).toBe(index);
});

it('keeps a 32-bit index when the last vertex would be a 16-bit primitive restart', () => {
  const large = new PlaneGeometry(4,4,255,255).toNonIndexed();
  indexCarrierGeometry(batch(large));
  expect(large.attributes.position.count).toBe(65536);
  expect(large.index?.array).toBeInstanceOf(Uint32Array);
  expect(large.index?.array.at(-2)).toBe(65535);
});

it('leaves dynamic, custom, small and unprofitable buffers untouched', () => {
  const dynamic = new PlaneGeometry(4,4,20,20).toNonIndexed();
  const custom = dynamic.clone(), unique = dynamic.clone();
  const small = new BoxGeometry().toNonIndexed();
  (dynamic.attributes.position as BufferAttribute).setUsage(DynamicDrawUsage);
  const count = unique.attributes.position.count;
  custom.setAttribute('color',new BufferAttribute(new Float32Array(count*3),3));
  for (let i=0; i<count; i++) unique.attributes.position.setX(i,i);
  const parts = [dynamic,custom,small,unique];
  const before = parts.map(g => g.attributes.position);
  indexCarrierGeometry(batch(...parts));
  for (const [i,geometry] of parts.entries()) {
    expect(geometry.index).toBeNull();
    expect(geometry.attributes.position).toBe(before[i]);
  }
});

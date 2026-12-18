import { expect, it } from 'vitest';
import { earthProfile } from './profile';

it('keeps full solar terrain available independently of the focused workspace', () => {
  expect(earthProfile('?earthWorkspace=off')).toEqual({
    globe: true, terrain: true, lighting: true, workspace: false, tiles: true,
  });
  expect(earthProfile('?earthTerrain=off&earthTiles=on')).toMatchObject({ terrain: false, tiles: false });
  expect(earthProfile('?earthTiles=off')).toMatchObject({ terrain: true, tiles: false });
});

it('allows independent lighting fallback and a complete legacy rollback', () => {
  expect(earthProfile('?earthLighting=off')).toMatchObject({ terrain: true, lighting: false });
  expect(Object.values(earthProfile('?earthModel=legacy&earthTerrain=on'))).toEqual(Array(5).fill(false));
  expect(earthProfile('?terrainDir=/untrusted&pack=https://example.org')).toEqual(earthProfile(''));
});

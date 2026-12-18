/**
 * Diagnostic overrides can only turn features off. In particular a URL cannot configure
 * a data directory or opt a machine without a staged pack into allocating its textures.
 */
export function earthProfile(search: string) {
  const params = new URLSearchParams(search);
  const globe = params.get('earthModel') !== 'legacy';
  const terrain = globe && params.get('earthTerrain') !== 'off';
  return Object.freeze({
    globe,
    terrain,
    lighting: globe && params.get('earthLighting') !== 'off',
    workspace: globe && params.get('earthWorkspace') !== 'off',
    tiles: terrain && params.get('earthTiles') !== 'off',
  });
}

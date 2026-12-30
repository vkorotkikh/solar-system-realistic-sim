import { Vector4 } from 'three';

// Compiling shaders alone leaves texture uploads, binding and driver work for
// the first blast or round. Draw the hidden effects once with the real lights,
// shadow samplers and framebuffer. The next normal draw clears this viewport.
const groups = new Set([
  'Breach discharge', 'Torn hull', 'Breach damage', 'Carbine muzzle flash',
  'Range pyrotechnics', 'Bullet craters', 'Gate craters', 'Missile rounds', 'Rifle reticle',
]);

export function warmup(renderer,scene,camera) {
  const viewport = renderer.getViewport(new Vector4());
  const restore = [];
  function set(object,key,value) {
    const previous = object[key];
    if (previous===value) return;
    restore.push(()=>{ object[key] = previous; });
    object[key] = value;
  }
  // Isolate this pass from the rest of the deck, including shadow casters.
  const layer = 1<<31;
  function prepare(node) {
    set(node,'visible',true);
    if (!node.material) return;
    set(node.layers,'mask',layer);
    set(node,'frustumCulled',false);
    if (node.isInstancedMesh) set(node,'count',1);
    if (node.geometry?.isInstancedBufferGeometry) set(node.geometry,'instanceCount',1);
  }
  try {
    scene.traverse(node=>{
      if (node.isLight && node.layers.test(camera.layers)) set(node.layers,'mask',layer);
      if (!groups.has(node.name)) return;
      node.traverseAncestors(parent=>set(parent,'visible',true));
      node.traverse(prepare);
    });
    set(camera.layers,'mask',layer);
    renderer.setViewport(0,0,4,4);
    renderer.render(scene,camera);
  } finally {
    for (const reset of restore) reset();
    renderer.setViewport(viewport);
  }
}

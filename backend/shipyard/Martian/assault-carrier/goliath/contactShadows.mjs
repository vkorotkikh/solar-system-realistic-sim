// Soft contact under the UNN boots and a fallen torso. The directional
// light still casts the silhouette. These short shadows work in shade too.
import * as T from 'three';

function footprint() {
  const size = 32, pixels = new Uint8Array(size*size*4);
  for (let i=0;i<size*size;i++) {
    const x = 2*(i%size+.5)/size-1, y = 2*(Math.floor(i/size)+.5)/size-1;
    const r2 = x*x+y*y;
    pixels[i*4+3] = 174*Math.max(0,1-r2)**3;
  }
  const map = new T.DataTexture(pixels,size,size);
  map.magFilter = map.minFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export function contactShadows(parent,capacity) {
  const material = new T.MeshBasicMaterial({
    map:footprint(),transparent:true,depthWrite:false,toneMapped:false,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
  });
  const marks = new T.InstancedMesh(new T.PlaneGeometry(),material,capacity*3);
  marks.name = 'UNN contact shadows';
  marks.frustumCulled = false;
  marks.instanceMatrix.setUsage(T.DynamicDrawUsage);
  marks.count = 0;
  parent.add(marks);

  const joints = new WeakMap();
  const position = new T.Vector3(), matrix = new T.Matrix4(), scale = new T.Vector3();
  function contact(joint,width,depth,clearance) {
    joint.getWorldPosition(position);
    const weight = 1-T.MathUtils.smoothstep(position.z,clearance,clearance+.24);
    if (!(weight>0) || !Number.isFinite(position.x+position.y) || marks.count>=marks.instanceMatrix.count) return;
    const m = joint.matrixWorld.elements;
    matrix.makeRotationZ(Math.atan2(m[1],m[0]));
    matrix.scale(scale.set(width*weight,depth*weight,1));
    matrix.setPosition(position.x,position.y,.006);
    marks.setMatrixAt(marks.count++,matrix);
  }
  function update(units) {
    marks.count = 0;
    for (const {root} of units) {
      if (!root.visible) continue;
      if (!joints.has(root)) {
        joints.set(root,{feet:root.getObjectsByProperty('name','foot'),torso:root.getObjectByName('trunk')});
      }
      const {feet,torso} = joints.get(root);
      for (const foot of feet) contact(foot,.83,.56,.1);
      if (torso) contact(torso,1.3,1.25,.25);
    }
    marks.instanceMatrix.needsUpdate = true;
  }
  function dispose() {
    marks.removeFromParent();
    marks.dispose();
    marks.geometry.dispose();
    material.map.dispose();
    material.dispose();
  }
  return {update,dispose};
}

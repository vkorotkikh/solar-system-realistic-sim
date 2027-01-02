import { BoxGeometry, Color, DynamicDrawUsage, InstancedMesh, MathUtils, MeshStandardMaterial, Object3D, Vector3 } from 'three';
import { restraints, securedBelts } from './jumpSeats.mjs';

// Wind each web through its own guide, following the same curved path over
// the armour that the four stationary harnesses use. Keep a short tail
// with a metal tongue at the reel once the rest of the belt is stowed.
export function releaseBelts(parent,texture,seats) {
  if (!seats.length) return ()=>{};
  const {belt,finish} = restraints(parent,texture,'Releasing restraints');
  const strips = [];
  for (const {s,y,release} of seats) for (const d of [-1,1]) {
    securedBelts((...args)=>{
      strips.push({...belt(...args),s,d,release,waist:args[4]});
    },s,y,d);
  }
  const web = finish(), {position,uv} = web.geometry.attributes;
  const rest = position.array.slice(), stitch = uv.array.slice();
  position.setUsage(DynamicDrawUsage);
  uv.setUsage(DynamicDrawUsage);
  const clips = new InstancedMesh(new BoxGeometry(),new MeshStandardMaterial({
    metalness:.55,roughness:.39,
  }),strips.length*2);
  clips.name='Restraint clasps';
  clips.instanceMatrix.setUsage(DynamicDrawUsage);
  parent.add(clips);
  const model = new Object3D(), tint = new Color(), end = new Vector3(), edge = new Vector3();
  function clip(i,color,s,w,d,h,depth) {
    model.position.copy(end);
    model.position.x -= s*depth;
    model.scale.set(w,d,h);
    model.updateMatrix();
    clips.setMatrixAt(i,model.matrix);
    clips.setColorAt(i,tint.setHex(color));
  }
  const start = Math.min(...seats.map(seat=>seat.release));
  const stop = Math.max(...seats.map(seat=>seat.release))+.34;
  let last = -1;
  function retract(time) {
    const t = MathUtils.clamp(time,start,stop);
    if (last===t) return;
    last = t;
    strips.forEach(({start,steps,release,s,d,waist},i)=>{
      const pull = MathUtils.smoothstep(t-release,0,waist ? .26 : .34);
      const remaining = steps-(steps-2)*pull;
      const lift = Math.sin(Math.PI*pull);
      for (let j=0;j<=steps;j++) {
        // Four vertices per cross section, including the chamfered edges.
        const u = remaining*j/steps, lo = Math.min(steps-1,Math.floor(u));
        const gap = lift*j/steps;
        for (let k=0;k<4;k++) {
          const a = start+4*j+k, b = start+4*lo+k;
          const p = 3*b;
          position.setXYZ(a,
            MathUtils.lerp(rest[p],rest[p+12],u-lo)-s*.052*gap,
            MathUtils.lerp(rest[p+1],rest[p+13],u-lo)+d*.062*gap,
            MathUtils.lerp(rest[p+2],rest[p+14],u-lo)+.053*gap);
          uv.setY(a,stitch[2*a+1]*remaining/steps);
        }
      }
      const at = start+4*steps;
      end.fromBufferAttribute(position,at).lerp(edge.fromBufferAttribute(position,at+3),.5);
      const latch = waist && d===s;
      model.rotation.x = d*.35*lift;
      clip(2*i,0x9aa9aa,s,.035,.088,latch ? .114 : .051,.009);
      clip(2*i+1,latch ? 0xe64d24 : 0x20262a,s,.016,.061,.024,.031);
    });
    position.needsUpdate = uv.needsUpdate = true;
    web.geometry.computeVertexNormals();
    clips.instanceMatrix.needsUpdate = true;
    // The tongues travel outboard past their initial culling bounds.
    web.geometry.boundingSphere = clips.boundingSphere = null;
  }
  retract(0);
  return retract;
}

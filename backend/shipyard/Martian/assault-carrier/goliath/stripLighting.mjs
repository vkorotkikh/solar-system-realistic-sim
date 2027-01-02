// Bake the ceiling strips into one projected light so the spill reaches
// moving marines, the top of a crate and the operator’s raised rifle.
// The directional light still owns the only shadow pass on either map.
import { Color, DataTexture, LinearFilter, SpotLight } from 'three';

function tint(earth,deck,x,y) {
  if (earth) return y>-16 ? 0xffdfb3 : y<-34 ? 0x99d6ff : 0xe0eeff;
  if (deck===1) return Math.abs(x)>12 ? 0xffc581 : 0xd2e7ff;
  if (deck===2) return Math.abs(x)>6 ? 0x91ffe0 : 0xfff3dc;
  return 0x8abfff;
}

export function stripLighting(plan,fixtures) {
  if (!fixtures?.length) return;
  const earth = plan.kind==='earth';
  const {minY,maxY,minX,maxX} = plan.bounds;
  const cy = (maxY+minY)/2;
  const radius = Math.ceil(Math.hypot(maxX-minX,maxY-minY)*.55);
  const size = 4*radius;
  const data = new Uint8ClampedArray(size*size*4);
  const color = new Color();
  // Two samples per metre. Soft shoulders overlap across the service trays.
  for (const [x,y] of fixtures) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const u = size/2+2*x-.5, v = size/2+2*(y-cy)-.5;
    color.setHex(tint(earth,plan.deck,x,y));
    for (let j=Math.max(0,Math.ceil(v-8));j<size && j<=v+8;j++) {
      for (let i=Math.max(0,Math.ceil(u-6));i<size && i<=u+6;i++) {
        const du = (i-u)/6, dv = (j-v)/8;
        const falloff = 1-du*du-dv*dv;
        if (falloff<=0) continue;
        const flux = 210*falloff**3;
        const k = (j*size+i)*4;
        data[k] += flux*color.r;
        data[k+1] += flux*color.g;
        data[k+2] += flux*color.b;
        data[k+3] = 255;
      }
    }
  }
  // High, nearly parallel projection keeps the footprints registered in
  // world metres. Falloff is in the map, independent of projector distance.
  const altitude = 320;
  const light = new SpotLight(0xffffff,earth ? 1.5 : 2.15,0,Math.atan(radius/altitude),.03,0);
  light.position.set(0,cy,altitude);
  light.target.position.set(0,cy,0);
  light.name = 'Ceiling strip spill';
  light.map = new DataTexture(new Uint8Array(data.buffer),size,size);
  light.map.magFilter = light.map.minFilter = LinearFilter;
  light.map.needsUpdate = true;
  return light;
}

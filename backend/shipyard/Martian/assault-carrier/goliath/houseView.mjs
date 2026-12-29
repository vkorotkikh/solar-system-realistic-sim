import { Box3, Ray, Vector3 } from 'three';
import { traceHouse } from './houseHits.mjs';
import { blocked } from './houseTrace.mjs';

export const hall = new Box3(new Vector3(-12,-38,0),new Vector3(12,12,10));
// Leave room for the corners of the near plane when brushing a jamb.
const clearance = .12;
const cameraBounds = hall.clone().expandByScalar(-clearance);

export function confined(eye,cameraPosition) {
  return !cameraBounds.containsPoint(cameraPosition) || blocked(eye,cameraPosition,clearance);
}

// In chase view the pointer picks a surface. The drill traces again from
// the eye so a camera looking around a corner cannot fire through cover.
const ray = new Ray();
export function alignShot(eye,cameraPosition,direction,targets) {
  if (eye.equals(cameraPosition)) return {origin:eye,direction};
  const point = ray.set(cameraPosition,direction).intersectBox(hall,new Vector3());
  if (point) {
    traceHouse(cameraPosition,direction,targets,point);
    if (!point.equals(eye)) direction = point.sub(eye).normalize();
  }
  return {origin:eye,direction};
}

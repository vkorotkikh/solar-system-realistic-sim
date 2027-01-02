import { Box3, Ray, Vector3 } from 'three';
import { createHitTest, traceHouse } from './houseHits.mjs';
import { blocked, createCover, validDirection } from './houseTrace.mjs';

function createView(hall,blocked,traceHouse) {
  // Leave room for the corners of the near plane when brushing a jamb.
  const clearance = .12;
  const cameraBounds = hall.clone().expandByScalar(-clearance);

  function confined(eye,cameraPosition) {
    return !cameraBounds.containsPoint(cameraPosition) || blocked(eye,cameraPosition,clearance);
  }

  // In chase view the pointer picks a surface. The drill traces again from
  // the eye so a camera looking around a corner cannot fire through cover.
  const ray = new Ray();
  function alignShot(eye,cameraPosition,direction,targets) {
    if (eye.equals(cameraPosition) || !validDirection(direction)) return {origin:eye,direction};
    const point = ray.set(cameraPosition,direction).intersectBox(hall,new Vector3());
    if (point) {
      traceHouse(cameraPosition,direction,targets,point);
      if (!point.equals(eye)) direction = point.sub(eye).normalize();
    }
    return {origin:eye,direction};
  }
  return {confined,alignShot};
}

export function createField(plan) {
  const {minX,minY,maxX,maxY,ceiling} = plan.bounds;
  const hall = new Box3(new Vector3(minX,minY,0),new Vector3(maxX,maxY,ceiling));
  const {blocked,traceCover} = createCover(plan);
  const traceHouse = createHitTest(traceCover);
  return {plan,hall,blocked,traceCover,traceHouse,...createView(hall,blocked,traceHouse)};
}

export const hall = new Box3(new Vector3(-12,-38,0),new Vector3(12,12,10));
export const {confined,alignShot} = createView(hall,blocked,traceHouse);

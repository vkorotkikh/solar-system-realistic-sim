import { panels } from './houseLayout.mjs';

const boxes = panels.map(({x,y,hx,hy,height}) => ({
  minX:x-hx, maxX:x+hx, minY:y-hy, maxY:y+hy, height,
}));

// Clip a finite segment against each panel's three slabs. Work in fractions
// so sight checks can stop at the first obstruction without normalizing a ray.
function coverFraction({x,y,z},dx,dy,dz,padding,any) {
  if (!dx && !dy && !dz) return 1;
  const ix = 1/dx, iy = 1/dy, iz = 1/dz;
  let nearest = 1;
  for (const box of boxes) {
    let enter = 0, exit = nearest;
    const x0 = box.minX-padding-x, x1 = box.maxX+padding-x;
    if (dx) {
      enter = Math.max(enter,(dx>0 ? x0 : x1)*ix);
      exit = Math.min(exit,(dx>0 ? x1 : x0)*ix);
      if (enter>exit) continue;
    } else if (x0>0 || x1<0) continue;

    const y0 = box.minY-padding-y, y1 = box.maxY+padding-y;
    if (dy) {
      enter = Math.max(enter,(dy>0 ? y0 : y1)*iy);
      exit = Math.min(exit,(dy>0 ? y1 : y0)*iy);
      if (enter>exit) continue;
    } else if (y0>0 || y1<0) continue;

    const z0 = -padding-z, z1 = box.height+padding-z;
    if (dz) {
      enter = Math.max(enter,(dz>0 ? z0 : z1)*iz);
      exit = Math.min(exit,(dz>0 ? z1 : z0)*iz);
      if (enter>exit) continue;
    } else if (z0>0 || z1<0) continue;

    // Ignore roundoff at either endpoint. A blast on a wall can reach
    // the exposed side, while a ray into the wall stops immediately.
    if (exit<=1e-10 || enter>=1-1e-10) continue;
    if (any || enter===0) return enter;
    nearest = enter;
  }
  return nearest;
}

export function blocked(a,b,padding=0) {
  return coverFraction(a,b.x-a.x,b.y-a.y,b.z-a.z,padding,true)<1;
}

// Direction is a unit vector. Preserve the caller's endpoint on a miss.
export function traceCover(origin,direction,end,padding=0) {
  const length = Math.hypot(end.x-origin.x,end.y-origin.y,end.z-origin.z);
  const dx = direction.x*length, dy = direction.y*length, dz = direction.z*length;
  const t = coverFraction(origin,dx,dy,dz,padding,false);
  if (t===1) return false;
  end.x = origin.x+dx*t;
  end.y = origin.y+dy*t;
  end.z = origin.z+dz*t;
  return true;
}

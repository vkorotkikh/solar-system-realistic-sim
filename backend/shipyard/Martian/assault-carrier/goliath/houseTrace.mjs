import { panels } from './houseLayout.mjs';

export function validDirection({x,y,z}) {
  const lengthSq = x*x+y*y+z*z;
  return lengthSq>0 && Number.isFinite(lengthSq);
}

// Clip a finite segment against each panel's three slabs. Work in fractions
// so sight checks can stop at the first obstruction without normalizing a ray.
function coverFraction(boxes,{x,y,z},dx,dy,dz,padding,any) {
  if (!dx && !dy && !dz) return 1;
  const ix = 1/dx, iy = 1/dy, iz = 1/dz;
  let nearest = 1;
  for (const box of boxes) {
    if (box.panel?.open) continue;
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

    const z0 = box.minZ-padding-z, z1 = box.maxZ+padding-z;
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

export function createCover({panels,kind,bounds,gate,tracePanels=[]}) {
  // Panel extents are static, but opening a gate must affect the very next ray.
  // The ramp and cabin have walkable surfaces above the plaza. Their
  // decks and overheads stop rays without closing the route through them.
  const boxes = panels.concat(tracePanels).map(panel => {
    const {x,y,hx,hy,height} = panel;
    return {panel,minX:x-hx,maxX:x+hx,minY:y-hy,maxY:y+hy,minZ:panel.minZ ?? 0,maxZ:height};
  });
  if (kind==='earth' && gate) {
    // The upper floors over the lobby remain solid above the open doorway.
    const {minX,maxX,minY,ceiling} = bounds;
    boxes.push({minX,maxX,minY,maxY:gate.y+gate.hy,minZ:gate.height,maxZ:ceiling});
  }

  function blocked(a,b,padding=0) {
    return coverFraction(boxes,a,b.x-a.x,b.y-a.y,b.z-a.z,padding,true)<1;
  }

  // Direction is a unit vector. Preserve the caller's endpoint on a miss.
  function traceCover(origin,direction,end,padding=0) {
    if (!validDirection(direction)) return false;
    const length = Math.hypot(end.x-origin.x,end.y-origin.y,end.z-origin.z);
    const dx = direction.x*length, dy = direction.y*length, dz = direction.z*length;
    const t = coverFraction(boxes,origin,dx,dy,dz,padding,false);
    if (t===1) return false;
    end.x = origin.x+dx*t;
    end.y = origin.y+dy*t;
    end.z = origin.z+dz*t;
    return true;
  }
  return {blocked,traceCover};
}

export const {blocked,traceCover} = createCover({panels});

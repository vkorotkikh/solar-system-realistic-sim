import { dorsalRoom, hasDorsal } from './dorsalLayout.mjs';
import layout from './layout.json' with { type: 'json' };

// A single room can be entered twice. Keep the gap between the two arms
// on a diagonal shot, but never charge twice for their shared centre.
export function union(shapes) {
  function clips(origin,direction) {
    const cuts = shapes.flatMap(shape => shape.clips
      ? shape.clips(origin,direction) : shape.clip(origin,direction) ?? []);
    const spans = [];
    for (const cut of cuts.sort((a,b) => a.near-b.near)) {
      const last = spans.at(-1);
      if (!last || cut.near > last.far + 1e-7) {
        spans.push({ ...cut });
      } else if (cut.far > last.far) {
        last.far = cut.far;
        last.exitNormal = cut.exitNormal;
      }
    }
    return spans;
  }

  // Only the exterior trace needs the first entry and final exit together.
  function clip(origin,direction) {
    const spans = clips(origin,direction);
    if (!spans.length) return null;
    const {near,entryNormal} = spans[0], {far,exitNormal} = spans.at(-1);
    return { near, far, entryNormal, exitNormal };
  }

  function closest(point) {
    let nearest, best = Infinity;
    for (const shape of shapes) {
      const candidate = shape.closest(point);
      const distance = candidate.distanceToSquared(point);
      if (distance < best) { nearest = candidate; best = distance; }
    }
    return nearest;
  }
  return { clip, clips, closest };
}

// The pressure room and both station limits are already in hull metres.
export function aftDamage(aft,bow,prism) {
  const {armX,armY,spanX,spanY} = layout.aftRoom;
  const arm = (x,y) => prism([[-x,-y],[x,-y],[x,y],[-x,y]],aft,bow);
  return union([arm(spanX,armY),arm(armX,spanY)]);
}

// Only the narrow passage connects the cabin to the wider dorsal store.
// Match the inner wall faces and the floor pitch of the adjoining deck.
export function annexShape({z,stationM,height},prism) {
  if (!hasDorsal(z)) return null;
  const {hatch,wallY,shoulder,half,end} = dorsalRoom;
  const room = (x,a,b) => prism([[-x,a],[x,a],[x,b],[-x,b]],stationM,stationM+height);
  return union([room(hatch,wallY,shoulder),room(half,shoulder,end)]);
}

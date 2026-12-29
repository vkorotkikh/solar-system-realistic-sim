import { Vector3 } from 'three';
import { panels } from './houseLayout.mjs';

function expand(panels,radius) {
  return panels.filter(panel => !panel.open)
    .map(({x,y,hx,hy}) => ({x,y,hx:hx+radius,hy:hy+radius}));
}

function inside(point,{minX,maxX,minY,maxY}) {
  return Number.isFinite(point?.x) && Number.isFinite(point.y) &&
    point.x>=minX && point.x<=maxX && point.y>=minY && point.y<=maxY;
}

// Test a swept footprint against every panel, including low cover. A separating
// axis is either a wall normal (X/Y) or perpendicular to the movement.
function clearSegment(walls,bounds,a,b=a) {
  if (!inside(a,bounds) || !inside(b,bounds)) return false;
  const dx = b.x-a.x, dy = b.y-a.y;
  const mx = a.x+dx*.5, my = a.y+dy*.5;
  const ax = Math.abs(dx), ay = Math.abs(dy);
  for (const wall of walls) {
    const x = wall.x-mx, y = wall.y-my;
    if (Math.abs(x)>wall.hx+ax*.5 || Math.abs(y)>wall.hy+ay*.5) continue;
    if (Math.abs(x*dy-y*dx)<=wall.hx*ay+wall.hy*ax) return false;
  }
  return true;
}

function distance(a,b) {
  return Math.hypot(a.x-b.x,a.y-b.y);
}

// Link visible corners once per floor plan change, leaving a little
// clearance at turns for the squad's steering and separation movements.
function corners(walls,walkable) {
  const nodes = [];
  for (const wall of walls) {
    for (const sx of [-1,1]) for (const sy of [-1,1]) {
      const x = wall.x+sx*(wall.hx+.12);
      const y = wall.y+sy*(wall.hy+.12);
      if (walkable({x,y})) nodes.push({x,y,edges:[]});
    }
  }
  for (let i=0; i<nodes.length; i++) {
    for (let j=0; j<i; j++) {
      if (!walkable(nodes[i],nodes[j])) continue;
      const length = distance(nodes[i],nodes[j]);
      nodes[i].edges.push({id:j,length});
      nodes[j].edges.push({id:i,length});
    }
  }
  return nodes;
}

function buildRouter(walls,walkable) {
  const nodes = corners(walls,walkable);
  const cost = new Float64Array(nodes.length);
  const rank = new Float64Array(nodes.length);
  const next = new Int32Array(nodes.length);

  // A* from the goal so following the links yields the route in walk order.
  return function route(from,to) {
    if (!walkable(from) || !walkable(to)) return [];
    const z = from.z ?? 1.38;
    if (!Number.isFinite(z)) return [];
    const end = new Vector3(to.x,to.y,z);
    if (walkable(from,to)) return [end];

    for (let i=0; i<nodes.length; i++) {
      cost[i] = walkable(nodes[i],to) ? distance(nodes[i],to) : Infinity;
      rank[i] = cost[i]+distance(nodes[i],from);
      next[i] = -1;
    }
    for (;;) {
      let best = Infinity, id = -1;
      for (let i=0; i<nodes.length; i++) {
        if (rank[i]<best) {
          id = i;
          best = rank[i];
        }
      }
      if (id<0) return [];
      const node = nodes[id];
      if (walkable(from,node)) {
        const path = [];
        for (let i=id; i>=0; i=next[i]) path.push(new Vector3(nodes[i].x,nodes[i].y,z));
        path.push(end);
        return path;
      }
      rank[id] = Infinity;
      for (const {id:i,length} of node.edges) {
        const shorter = cost[id]+length;
        if (shorter>=cost[i]) continue;
        cost[i] = shorter;
        rank[i] = shorter+distance(nodes[i],from);
        next[i] = id;
      }
    }
  };
}

// Keep the original drone footprint and centre limits for the training house.
const houseWalls = expand(panels,.42);
const houseBounds = {minX:-11,maxX:11,minY:-37,maxY:11};
export function walkable(a,b) {
  return clearSegment(houseWalls,houseBounds,a,b);
}

export function createRouter() {
  return buildRouter(houseWalls,walkable);
}

export function createRoutes(plan) {
  const radius = .475; // Leave room for the Goliath suit along mission paths.
  const {minX,maxX,minY,maxY} = plan.bounds;
  const bounds = {minX:minX+radius,maxX:maxX-radius,minY:minY+radius,maxY:maxY-radius};
  let walls, findPath;
  function walkable(a,b) {
    return clearSegment(walls,bounds,a,b);
  }
  // Squad and planner keep these functions across a breach. Refresh both
  // the footprint checks and the visibility graph behind the same references.
  function refresh() {
    walls = expand(plan.panels,radius);
    findPath = buildRouter(walls,walkable);
  }
  refresh();
  return {walkable,route:(from,to) => findPath(from,to),refresh};
}

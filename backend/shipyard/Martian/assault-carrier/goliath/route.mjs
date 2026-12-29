import { Vector3 } from 'three';
import { panels } from './houseLayout.mjs';

const radius = .42;
const walls = panels.map(({x,y,hx,hy}) => ({x,y,hx:hx+radius,hy:hy+radius}));

function inside({x,y}) {
  return x>=-11 && x<=11 && y>=-37 && y<=11;
}

// Test a swept drone against every panel, including low cover. A separating
// axis is either a wall normal (X/Y) or perpendicular to the movement.
export function walkable(a,b=a) {
  if (!inside(a) || !inside(b)) return false;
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

// The floor plan is static. Link visible corners once, leaving a little
// clearance at turns for the squad's steering and separation movements.
function corners() {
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

export function createRouter() {
  const nodes = corners();
  const cost = new Float64Array(nodes.length);
  const rank = new Float64Array(nodes.length);
  const next = new Int32Array(nodes.length);

  // A* from the goal so following the links yields the route in walk order.
  return function route(from,to) {
    if (!walkable(from) || !walkable(to)) return [];
    const z = from.z ?? 1.38;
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

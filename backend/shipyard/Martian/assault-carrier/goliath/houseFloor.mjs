import { panels } from './houseLayout.mjs';

// The deck is the only landing surface. Keep panel footprints solid even
// during a boost so the suit cannot drop into a wall on the way down.
export const houseObstacles = [
  ...panels,
  {x:-12,y:-13,hx:1,hy:25,angle:0},
  {x:12,y:-13,hx:1,hy:25,angle:0},
  {x:0,y:12,hx:13,hy:1,angle:0},
  {x:0,y:-38,hx:13,hy:1,angle:0},
];

// Put Crew's backup radial limit outside the far corners of the hall.
export const houseBounds = {ceiling:9.6,radius:45};

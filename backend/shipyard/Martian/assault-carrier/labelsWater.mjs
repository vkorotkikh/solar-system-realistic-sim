import { banks, length, potable, radius, tankOffsetX, tankOffsetY } from './freshwaterLayout.mjs';
import { inspectionCuts, litres } from './inspections.mjs';

const overview = [];
const water = { 'section/water':overview };
for (const [i,{deck,name,side,stationM,x,y}] of banks.entries()) {
  const key = 'water'+(i+1), route = 'section/'+key;
  const flank = side<0 ? 'port' : 'starboard';
  const inner = x-side*tankOffsetX, outer = x+side*tankOffsetX;
  const top = y+tankOffsetY, bottom = y-tankOffsetY;

  // Sight the jacket between the center band and the forward cradle.
  overview.push([
    inspectionCuts[key][1], outer, top+radius, stationM+1.5,
    `The ${flank} bank at ${stationM} m from the stern holds about ${litres(1)} L. Inspect its valves and manifold.`, route,
  ]);

  // Aim just outboard on the gauge hub and inboard on the manifold.
  // Their leaders then approach from opposite sides at every bank.
  water[route] = [
    [`${deck} · ${name}`, inner, top, stationM-.995,
      `Four cylinders on the ${flank} side of ${deck} hold about ${litres(1)} L of drinking water.`],
    ['Tank cradle', x, y+2.8, stationM-.15, 'The frame secures four cylinders under the shoulder armor, beside the air ducts.'],
    ['Steel bands', outer+side*.16, top+radius, stationM-.06, `Three steel bands secure each ${length} m barrel to the cradle.`],
    ['Cylinder valves', x+side*.98, y, stationM-.0355, 'Each valve isolates one pair of cylinders from the manifold.'],
    ['Pressure gauge', x+side*.04, y, stationM-.009, 'The central dial shows pressure in the shared manifold.'],
    ['Tank baffle', outer, bottom-.94, stationM-.75, 'The turquoise ring inside each tank limits sloshing during maneuvers.'],
    ['Water manifold', x-side*.65, y, stationM-.316, 'This pipe links both pairs of cylinders to a common outlet below the gauge.'],
    ['Bank shutoff', side*13.4, potable.y+.48, stationM-.023,
      `The motorized valve isolates this bank from the ${flank} drinking water main.`],
  ];
}
export default water;

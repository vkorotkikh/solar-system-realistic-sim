import { Box3, Mesh, Vector3 } from 'three';
import { makeDecks } from '../../../../../backend/shipyard/Martian/assault-carrier/model.mjs';
import { carrierDecks } from '../../../../../backend/shipyard/Martian/assault-carrier/deckTour.mjs';
import { Crew, type Obstacle } from './crew';

export { carrierDecks };
export type CarrierDeck = typeof carrierDecks[number];
export const slab = .24;

export function boardingDeck(number: number) {
  return carrierDecks[number - 1] ?? carrierDecks[1];
}

// Walkable heights are relative to a floor. The actual meshes use +Z from
// the stern. Capture their bounds once, before the shipyard batches by paint.
export function carrierInterior() {
  const obstacles = new Map<CarrierDeck, Obstacle[]>();
  for (const deck of carrierDecks) {
    // Keep the lift shaft closed to pedestrians, even between car stops.
    obstacles.set(deck, [{ x:0, y:0, hx:2, hy:2, angle:0 }]);
  }
  const screens: Vector3[] = [];
  const root = makeDecks(decks => {
    const box = new Box3();
    decks.traverse(part => {
      if (!(part instanceof Mesh)) return;
      // The lock cylinders are cut obliquely against the outer wall.
      // Transform the vertices to avoid projecting their bounds into the room.
      box.setFromObject(part, true);
      const { min, max } = box;
      if (min.x >= 19.99 || max.x <= -19.99 || min.y >= 14.89 || max.y <= -14.89) return;
      if (part.position.z > 158 && part.material.name === 'Interior · lamp' && part.scale.z === .86) screens.push(part.position.clone());
      // Keep the local axes of sloping bulkheads for wall slides.
      const angle = part.geometry.type === 'BoxGeometry' ? part.rotation.z : 0;
      for (const [deck, solids] of obstacles) {
        // Ignore floor stripes, step-height platforms and the ceiling slab.
        if (max.z <= deck.z + .2 || min.z >= deck.z + deck.height - slab - .001) continue;
        solids.push({
          x:(min.x + max.x)/2, y:(min.y + max.y)/2,
          hx:(angle ? part.scale.x : max.x - min.x)/2, hy:(angle ? part.scale.y : max.y - min.y)/2,
          angle, minZ:min.z - deck.z,
        });
      }
    });
  });

  function enter(deck: CarrierDeck) {
    // The modeled bulkheads bound the deck, including both bevels.
    const crew = new Crew(obstacles.get(deck)!, 0, { radius: Infinity, ceiling: deck.height - slab });
    let x = 2.7, y = 0, yaw = .36, pitch = -.12;
    switch (deck.name) {
      case 'Bridge': x = 4; y = 1.35; yaw = 1.26; pitch = .02; break;
      case 'Troop decks': x = 4.48; y = 2.29; yaw = .84; pitch = -.25; break;
      case 'Crew quarters': x = 4.44; y = 6.4; yaw = -.89; break;
      case 'R&R lounge': x = 7.05; y = -5.9; yaw = -1.27; pitch = -.16; break;
      case 'Chow hall': x = 7.3; y = -2.35; yaw = -1.32; pitch = -.2; break;
      case 'Infirmary': x = 5; y = -5.6; yaw = -.8; pitch = -.14; break;
      case 'Life support': x = 2.8; y = 4.5; yaw = .62; pitch = -.08; break;
      case 'Briefing': x = 10.7; y = -7.6; yaw = -1.57; break;
      case 'Training': x = 8.25; y = -3.35; yaw = -1.13; pitch = -.17; break;
      case 'Stores': x = 3; y = -7.8; yaw = -.25; pitch = -.1; break;
      case 'Engineering': x = 4.2; y = 3.1; yaw = .79; pitch = -.08; break;
    }
    crew.position.set(x,y,1.65);
    return { crew, yaw, pitch };
  }
  return { root, screens, enter, obstacles };
}

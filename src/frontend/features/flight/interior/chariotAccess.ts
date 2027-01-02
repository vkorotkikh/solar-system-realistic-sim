import type { Group } from 'three';
import { flightLanding, marineCell } from '../../../../../backend/shipyard/Martian/assault-carrier/dropshipHull.mjs';
import { cabinLayout } from '../../../../../backend/shipyard/Martian/assault-carrier/embarkedCabin.mjs';
import { ladderMotion } from '../../../../../backend/shipyard/Martian/assault-carrier/goliath/flightAccess.mjs';
import { ladderHands } from '../../../../../backend/shipyard/Martian/assault-carrier/goliath/ladderHands.mjs';
import type { Crew } from './crew';

function changeDeck(crew:Crew, upper:boolean) {
  crew.landing = upper ? flightLanding : undefined;
}

// The shared climb moves the eyes and gloves through the open hatch.
// On either landing, normal Crew motion resumes against that deck's walls.
export function chariotAccess(cabin:Group, moveHatch:(amount:number) => void) {
  const motion = () => ladderMotion(moveHatch,cabinLayout.sternY,0,-1,changeDeck);
  let climb = motion();
  let hands: ReturnType<typeof ladderHands> | undefined;
  let occupant: Crew | undefined;

  return {
    get moving() { return climb.moving; },
    get upper() { return climb.upper; },
    get label() { return climb.label; },
    action(crew:Crew) {
      return crew === occupant ? climb.action(crew.position) : null;
    },
    begin(crew:Crew,yaw:number,pitch:number) {
      return crew === occupant && climb.begin(crew,yaw,pitch);
    },
    step(crew:Crew,dt:number,steady:boolean) {
      if (crew !== occupant) return null;
      const frame = climb.step(crew,dt,steady);
      if (!frame) return null;
      crew.position.z = frame.floor + crew.eyeHeight;
      hands?.update(crew.suit ? frame.progress : 0,crew.position);
      return frame;
    },
    // The arms borrow the worn suit's buffers. Detach them before the
    // cabin is disposed so its cleanup cannot dispose the armor twice.
    attachHands(armor:Group) {
      hands?.dispose();
      hands = ladderHands(armor);
      hands.root.position.set(0,cabinLayout.sternY,-marineCell.floor);
      hands.root.rotation.z = Math.PI;
      cabin.add(hands.root);
    },
    reset(next?:Crew) {
      occupant = next;
      climb = motion();
      moveHatch(0);
      if (hands) hands.root.visible = false;
    },
    dispose() {
      hands?.dispose();
    },
  };
}

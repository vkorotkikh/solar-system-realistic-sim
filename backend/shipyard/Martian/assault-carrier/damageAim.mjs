import layout from './layout.json' with { type: 'json' };
import { carrierDecks } from './deckTour.mjs';
import { marineHall, marineHallDecks } from './marineHallLayout.mjs';
import { powerRoutes } from './powerFeeds.mjs';
import { hullScale } from './scale.mjs';
import { angle, flankPoint, keel, railgunSeat } from './section.mjs';
import { crownHeight } from './spine.mjs';

// Keep the aim in hull metres even after exterior pieces have broken away.
function target(name, binding, focus, direction) {
  const origin = focus.map((value, i) => value - 80 * direction[i]);
  return { name, ...binding, origin, direction, focus };
}

const metres = point => point.map(value => value * hullScale);
const { t, depth, z } = railgunSeat;
// The ramp sits 2.2 drawing units below the keel. The boat length is
// already in metres and its stern faces away from the berth.
const stern = (keel.y - 2.2) * hullScale - layout.dropshipLengthM;
const switching = carrierDecks.find(deck => deck.id === 'D23');
const embarkation = carrierDecks.find(deck => deck.z === marineHallDecks[1]);
const diagonal = layout.reactors.majorRadius / Math.SQRT2;

// Interpolate the actual cable centreline. Even a small change in its
// routing can move a narrow feed entirely off a fixed firing line.
function feed(name, compartmentId, segment, t, direction) {
  const { points } = powerRoutes.find(route => route.id === compartmentId);
  const focus = points.at(segment).map((a,i) => a + (points.at(segment+1)[i] - a) * t);
  return target(name, {compartmentId}, focus, direction);
}

export const componentPresets = [
  // Cross the trunnion and stern plating clear of the pedestal and bay.
  target('Railgun', {partId:'railgunS'},
    metres([...flankPoint(1, t + 5.61, depth + 5.3), z + .86]), [.2, -1, -.57]),
  target('Dropship', {partId:'dropship1'},
    [2.5, stern, layout.dropshipStations[0] * hullScale + .1], [1, .85, .2]),
  // Starboard service hatch and the disc inside the C on the dorsal spine.
  target('Armor plate', {partId:'armor-5-3-5'},
    metres([...flankPoint(1, 15.7, .5), 113.5]), [-Math.cos(angle), -Math.sin(angle), .35]),
  target('Superstructure', {partId:'spine-1-2-6'},
    metres([0, crownHeight, 121.5]), [-.5, -1, .35]),
  // Cross each ring between the nacelles, clear of the four feed ports.
  ...layout.reactors.stations.map((station,i) => target('Reactor '+(i+1),
    {compartmentId:'reactor'+(i+1)}, metres([diagonal, diagonal, station]), [-1,-1,0])),
  // Pass above the aft face of T01 after crossing the drive terminal.
  feed('R1 · Drive 1 feed', 'reactor1-drive1', 1, .1, [.1,.5,1]),
  feed('R2 · Stbd gun feed', 'reactor2-railgunS', -3, .5, [.5,-1,.08]),
  // Focus inside the port arm so the flight camera clears the outer plate
  // and its 12 m near plane still shows the breach.
  target(switching.name, {compartmentId:switching.id},
    [-17, -2.4, switching.stationM + switching.height/2], [1,0,0]),
  // Traverse the staging floor clear of the main deck and docked Chariot.
  target('Marine hall', {compartmentId:embarkation.id},
    [-15, (marineHall.innerY+marineHall.outerY)/2, embarkation.stationM+1.5], [1,0,0]),
];

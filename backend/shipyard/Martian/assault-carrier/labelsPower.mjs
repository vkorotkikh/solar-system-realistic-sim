import layout from './layout.json' with { type:'json' };
import { hullScale } from './scale.mjs';
import { powerRoutes, powerTaps } from './powerFeeds.mjs';
import { reserveBanks } from './reservePower.mjs';

const { stations:[aft,fore], majorRadius, powerW } = layout.reactors;
const ring = (title, x, y, z, note, ...link) => [title, x*hullScale, y*hullScale, z*hullScale, note, ...link];

// Power paths already use metres from the stern. The cutaway can follow a
// branch to the exact socket even when the model changes its routing.
const paths = new Map([...powerRoutes,...powerTaps].map(({id,points}) => [id,points]));
const feed = (title, id, index, note, ...link) => [title, ...paths.get(id).at(index), note, ...link];
const pack = layout.deckOffsetM + reserveBanks.find(bank => bank.deck==='D20').z;

export default {
  reactor: [
    ring('Reactor 1', .682, majorRadius-.095, aft-.655, `The aft ring produces up to ${powerW/1e15} PW. The blue arc shows the plasma inside its vacuum vessel.`),
    ring('Reactor 2', .663, -majorRadius-.093, fore-.636, `The forward ring adds another ${powerW/1e15} PW. Either ring can supply all four drives at reduced power.`),
    ring('Field coils', 3.944, .842, aft+1.95, 'Sixteen separate coils wrap around the vacuum vessel of each reactor.'),
    ring('Support shoes', 4.730, 5.152, aft+.355, 'Four diagonal feet secure each ring to the thrust frame liner.'),
    ring('Shield plate', .241, 2.480, (aft+fore)/2-.135, 'The shield between the reactors leaves a clear bore through the center.'),
    ring('Power outlets', .388, 6.676, fore-.373, 'Four outlets on each ring feed the drives. Smaller lines branch off to the railguns and ship systems.', 'section/power'),
    ring('Reactor shell', 0, -7.6, aft-3, 'The shell surrounds both rings. Openings at each reactor let the power lines reach the thrust frame.'),
  ],
  'section/power': [
    feed('Port drive', 'reactor1-drive3', -1, 'The orange line connects reactor 1 to the port drive. Each drive has its own feed from this ring.', 'section/buffers'),
    feed('Starboard drive', 'reactor2-drive1', -1, 'Blue lines from reactor 2 supply a second winding pack in each of the four drive cases.', 'section/buffers'),
    feed('Dorsal drive', 'reactor2-drive2', -1, 'This blue lead carries power from the forward ring to the drive above the thrust frame.', 'section/buffers'),
    feed('Keel drive', 'reactor1-drive4', -1, 'This orange line reaches the lower drive. The second feed connects farther forward on the same drive.', 'section/buffers'),
    feed('Port railgun', 'reactor1-railgunP', -1, 'Two lines reach the port bearing, one from each reactor.', 'shoulders'),
    feed('Starboard railgun', 'reactor2-railgunS', -1, 'The two feeds run up the shoulder and terminate on opposite sides of the gun bearing.', 'railgun'),
    feed('Port supply', 'reactor1-shipP', 2, 'The port service line leaves the top of the aft reactor and runs forward to engineering.', 'reactor'),
    feed('Starboard supply', 'reactor2-shipS', 3, 'The forward reactor supplies the starboard line under the dorsal armor.'),
    feed('Dorsal taps', 'shipP-dorsalP', -1, 'Each branch reaches a covered cable run beneath the spine magazines.', 'section/cables'),
    feed('D23 transfer', 'shipS-D23S', -1, 'A branch from each supply reaches the transfer breakers on D23.', 'plan/D23'),
    feed('D20 switchgear', 'reactor1-shipP', -1, 'The two supplies terminate above engineering. Separate cables lead to the breakers in the port and starboard inverter bays.', 'plan/D20'),
  ],
  'section/reserve': [
    ['Battery drawers', -16.10, 19.03, pack+.86, 'Six battery drawers back up the D20 pump controls. Separate packs serve D13 boarding locks, D08 life support and D01 avionics.'],
    ['Power conditioner', -18.85, 18.50, pack+.8, 'A finned converter regulates the output from the six drawers.'],
    ['Disconnect', -18.85, 16.86, pack+1.02, 'The guarded orange switch isolates this pack from the local circuit.'],
    ['Local feed', -15.78, 15.01, pack+.25, 'The short leads enter the pressure wall beside the engineering controls.', 'plan/D20'],
    ['Charging tap', -21.99, 11.35, pack+.19, 'The paired charging leads connect to the upper cable tray on the port flank.', 'section/flanks'],
    ['Hull mounts', -18.95, 21.24, pack+.6, 'Two braced supports hold the cabinet beneath the shoulder armor.'],
  ],
};

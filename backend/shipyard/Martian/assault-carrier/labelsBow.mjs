import { mainReloadStations } from './launchPlant.mjs';
import { hullScale } from './scale.mjs';
import layout from './layout.json' with { type:'json' };

const { main, light } = layout.launchers;
const rack = mainReloadStations[1];
const bank = main.pitch;
const bow = (title, x, y, z, note) => [title, x*hullScale, y*hullScale, z*hullScale, note];

export default {
  'section/ammo': [
    bow('Light feed', -2*light.pitch, light.y, 160.4, 'The spine hoist feeds a crosswise shuttle that supplies five lanes with two light reloads each.'),
    bow('Loading rams', bank-main.offset, main.y+main.offset, rack, 'Four telescoping rams per bank push rounds from the hoist into separate tubes.'),
    bow('Inspection aisle', 2*bank+1.8, 3.4, rack, 'A splinter liner shields the inspection aisle above each rack.'),
    bow('Reload rack', -2*bank, -1.5, rack, 'Each of three racks has five bays, each 6.36 m wide and 8.35 m long.'),
    bow('Main reloads', -bank+main.offset, 0, rack, 'Two shelves hold four rounds per bay for a total of 60 main reloads.'),
    bow('Hoist feed', main.offset, -3, rack, 'The racks feed paired cradles in the open well between the second and third racks.'),
    bow('Service cabinets', 17.32, -2.93, rack, 'The cabinets run along both outer walls of the magazine.'),
    bow('Service trench', -bank-.98, -8.75, rack, 'Paired pipes run through the armored trench beneath each hoist.'),
    bow('Isolation valves', bank+.98, -7.64, rack, 'The orange handles mark shutoff valves on the two service lines.'),
  ],
  'section/tubes': [
    bow('Light round', -light.pitch, light.y, 178.48, 'Each light round measures 3.45 m long and 0.74 m across.'),
    bow('Light launchers', 2*light.pitch, light.y, 178.48, 'Each of the five upper launchers holds one light round.'),
    bow('Main bank', -2*bank, main.y, 174.42, 'Four launch tubes share one octagonal bow cover in each of five banks.'),
    bow('Main round', main.offset, main.y-main.offset, 178.48, 'Each main round measures 6.63 m long and 1.46 m across.'),
    bow('Tube sleeve', bank+main.offset+.7, main.y+main.offset, 178.48, 'Each of the 20 main rounds sits inside its own steel sleeve.'),
    bow('Magazine deck', bank, 5.67, 178.48, 'This deck separates the launchers from the reload racks and opens over the hoist wells.'),
  ],
  'section/stores': [
    bow('Cargo cases', -10.45, -12.7, 158.72, 'Four tiers of 12 strapped cases hold supplies below the magazines.'),
    bow('Cargo straps', 6.3+1.13, -17.3, 158.73, 'Two orange bands secure each case to its rail.'),
    bow('Picking aisle', -10.45, -15, 156.15, 'The aisle between the two rows opens onto the central transfer trunk.'),
    bow('Service hatch', 16.5, -15, 157.29, 'A lit hatch sits at the outer end of each aisle.'),
    bow('Transfer trunk', 0, -15, 158.8, 'This central opening runs forward to the workshop and inspection drone cradles.'),
    bow('Hoist rails', -3.85, -18.55, 158.8, 'A traveling cargo hoist rides the paired rails along the bottom of the trunk.'),
  ],
  'section/repairs': [
    bow('Hull patches', -8.8, -13.3, 148.72, 'Twelve skids on two tiers each carry four stacked patch plates.'),
    bow('Retaining straps', 13.3-1.1, -13.3, 148.72, 'Two orange straps secure each stack to its skid.'),
    bow('Center aisle', 0, -15.2, 149, 'The white lights mark the passage between the port and starboard racks.'),
    bow('Telescoping shores', -13.3+1.1, -17, 148.9, 'The 24 telescoping braces sit in pairs opposite the hull patches.'),
    bow('Shore plates', 8.8+1.1, -17, 148.9, 'The square pads are the ends of the braces used to support damaged structure.'),
    bow('Picking aisle', 6.5, -15.3, 146.26, 'This gap gives access to both the patch skids and the shores.'),
  ],
};

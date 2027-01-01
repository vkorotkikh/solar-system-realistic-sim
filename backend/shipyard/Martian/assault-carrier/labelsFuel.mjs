import layout from './layout.json' with { type: 'json' };
import { dorsalRun } from './dorsalPlant.mjs';
import { hullScale } from './scale.mjs';

// Match the drawing coordinates used by tankage and nacelleTanks.
const hull = (title, x, y, z, note, ...link) => [title, x*hullScale, y*hullScale, z*hullScale, note, ...link];
const [[x,y]] = layout.tankAxes;
const { tankRadiusM:radius, tankAftM:aft, tankLengthM:length } = layout;
const baffle = aft+length/4;

export default {
  'section/tanks': [
    hull('Dorsal cables', -dorsalRun.x, dorsalRun.y+dorsalRun.height/2, 70, 'Two covered runs follow the hull liner to the spine magazines.', 'section/cables'),
    hull('Main CO₂ tanks', x+1.8, y, aft, 'Four blue tanks hold six sevenths of the propellant for the drives and steering jets.', 'section/buffers'),
    hull('Tank cradles', x+2.465, y+5.95, baffle+.31, 'Five hoops around each tank transfer its load to the hull through paired struts.'),
    hull('Pump lines', -x-radius-1.1, y+1, baffle+.195, 'The two lines beside each tank carry pump discharge and vapor relief.'),
    hull('Deuterium', 20, 3.6, 61.64, 'Four insulated vessels with orange bands hold fuel for the two fusion reactors.', 'reactor'),
    ['D25 Recovery', 3.5, -8.9, 92.016, 'Crews wash equipment here on the aftmost of five service decks between the main tanks.', 'plan/D25'],
    hull('CO₂ standpipe', -x+.49, -y-.603, baffle, 'A short pipe across the tank lid connects the central standpipe to its pump on D20.', 'plan/D20'),
    hull('Tank baffles', x, -y-radius*.84, baffle, 'Three rings inside each tank limit the movement of liquid CO₂.'),
    ['Keel lines', 24.087, -22.556, 89.99, 'Supply and return lines connect four pairs of cooling banks along the keel.', 'section/cooling'],
  ],
  'section/buffers': [
    hull('CO₂ buffers', 1.4, 18.5, 16, 'The four blue tanks inside the drives hold one seventh of the ship’s CO₂ propellant.', 'section/tanks'),
    hull('Drive windings', -22.86, 1.81, 24, 'Eight winding packs surround each buffer with gaps for coolant and a return line.'),
    hull('Tank jacket', 18.5, 3.4, 24, 'The armored jacket separates the pressure vessel from the drive windings.'),
    hull('Reactor 1', -layout.reactors.majorRadius, 0, layout.reactors.stations[0]+1.09, 'The aft reactor and its forward twin each supply all four drives.', 'reactor'),
    hull('Thrust frame', -10.23, -.10, 21.5, 'Four arms join the drive cases to the frame around the reactors.'),
    hull('Return line', 23.1, 0, 23.81, 'An insulated pipe runs from the pump back to the forward manifold.'),
    hull('Buffer feed', 0, -18.5, 23.84, 'Each buffer feeds a pump just behind the nozzle throat shield.'),
  ],
};

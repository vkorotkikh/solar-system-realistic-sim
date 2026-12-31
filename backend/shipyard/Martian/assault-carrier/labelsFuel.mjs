import { hullScale } from './scale.mjs';

// Match the exterior drawing coordinates used by tankage, nacelleTanks and createReactor.
const hull = (title, x, y, z, note) => [title, x*hullScale, y*hullScale, z*hullScale, note];

export default {
  'section/tanks': [
    hull('Dorsal cables', -1.78, 24.86, 70, 'Two protected cable runs flank the access passage inside the spine.'),
    hull('Main CO₂ tanks', 11, 9, 60, 'Four blue tanks hold six sevenths of the propellant for the drives and steering jets.'),
    hull('Pump lines', -15.95, 8.5, 65, 'Each pair carries pump discharge and vapor relief alongside a main tank.'),
    hull('Deuterium', 20, 3.6, 61.64, 'The four small insulated vessels with orange bands hold fuel for the fusion reactor.'),
    hull('Power trunk', 0, 0, 69.5, 'The orange cylinder carries power forward from the thrust frame to D20 engineering.'),
    hull('Trunk braces', -12, 0, 69, 'Steel ribs brace the power trunk between the upper and lower tanks.'),
    hull('CO₂ standpipe', -8.51, -8.61, 63.93, 'A pump on D20 draws propellant through the pipe at the center of each tank.'),
    hull('Tank baffles', 9, -13.2, 66, 'Three rings inside each tank limit the movement of liquid CO₂.'),
    ['Keel cooling', 12.2, -22.26, 92.95, 'A central aisle separates two banks of heat exchangers below the tanks.'],
  ],
  'section/buffers': [
    hull('CO₂ buffers', 1.4, 18.5, 16, 'The four blue tanks inside the drives hold one seventh of the ship’s CO₂ propellant.'),
    hull('Drive windings', -22.86, 1.81, 24, 'Eight winding packs surround each buffer with gaps for coolant and a return line.'),
    hull('Tank jacket', 18.5, 3.4, 24, 'The armored jacket separates the pressure vessel from the drive windings.'),
    hull('Fusion reactor', -3.5, 0, 24.1, 'The central rings belong to the single reactor that powers all four drives.'),
    hull('Thrust frame', -10.3, 0, 23, 'Four arms join the drive cases to the frame around the reactor.'),
    hull('Return line', 23.1, 0, 24, 'An insulated pipe runs from the pump back to the forward manifold.'),
    hull('Buffer feed', 0, -18.5, 24, 'Each buffer feeds a pump just behind the nozzle throat shield.'),
  ],
  reactor: [
    hull('Thrust frame', 0, 9, 17, 'The central frame houses the reactor between the four drive cases.'),
    hull('End plates', 0, 0, 14.75, 'Stepped plates close both ends of the reactor vessel.'),
    hull('Reactor rings', 0, 3.5, 27.1, 'Seven rings surround one continuous fusion core.'),
    hull('Fusion core', 0, 0, 30, 'The bright central column marks the core of the ship’s single 165 PW reactor.'),
    hull('Ring supports', 0, -6.3, 35.8, 'Paired blocks hold each ring against the cylindrical outer shell.'),
    hull('Reactor shell', 0, 7.6, 42, 'The dark outer cylinder encloses the core and all seven rings.'),
    hull('Power trunk', 0, 0, 54, 'This separate cylinder carries power forward between the main CO₂ tanks.'),
  ],
};

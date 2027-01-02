import layout from './layout.json' with { type: 'json' };

const briefing = layout.deckOffsetM + layout.briefingDeck;
const lounge = layout.deckOffsetM + layout.loungeDeck;
const mess = layout.deckOffsetM + layout.messDeck;
const infirmary = layout.deckOffsetM + layout.infirmaryDeck;

export default {
  'plan/D02': [
    ['Flight simulators', -12.6, 12.76, briefing + 2.47, 'Eight simulators each seat a pilot and a loadmaster side by side.'],
    ['Paired controls', 7.67, 5.43, briefing + 1.37, 'Each seat has its own display, control sticks and rudder pedals.'],
    ['Planning tables', 2.76, 2.12, briefing + 1.107, 'Crews compare approach routes on four charts between the simulators and briefing rooms.'],
    ['Briefing seats', -12.95, -5.79, briefing + 1.36, 'Each briefing room seats twelve in three rows with shoulder harnesses.'],
    ['Tactical display', -10.7, -14.21, briefing + 3.62, 'Squad status panels flank the approach tracks on the central screen.'],
    ['Acoustic panels', 16.77, -9.58, briefing + 3.74, 'Padded walls separate the two briefings and leave the rear aisles open.'],
    ['Plotting table', 10.7, -10.88, briefing + 1.13, 'The waist-high plot shows range rings and a course line.'],
  ],
  'plan/D05': [
    ['Call booths', -10.69, 12.8, lounge + 2.78, 'Six private booths have acoustic lining, cameras and message lights.'],
    ['Library shelves', 8.8, 14.17, lounge + 2.68, 'Retaining bars keep the manuals on their shelves during free fall.'],
    ['Reading tables', 14.8, 5, lounge + 1.47, 'Each of the six reading tables has a lamp between two sofas.'],
    ['Reader docks', -1.96, -2.034, lounge + 1.684, 'Each rack charges six e-readers across the passage from a pair of reading chairs.'],
    ['Table tennis', -13.9, -5.2, lounge + .92, 'Two practice tables have nets and wall racks with sliding score beads.'],
    ['Magnetic chess', -7.55, -11.1, lounge + .76, 'Magnetic pieces stay on the four boards during free fall.'],
    ['Cinema ceiling', 14.6, -7.42, lounge + 3.73, 'Three strips of acoustic lining cover the 27 cinema seats.'],
    ['Cinema screen', 10, -14.34, lounge + 3.74, 'Two herb drums flank the panoramic screen.'],
  ],
  'plan/D06': [
    ['Tray return', -9.8, 14.12, mess + 2.43, 'Covered slots take used trays across the hall from the serving lines.'],
    ['Clean trays', 1.864, 1.889, mess + 1.296, 'Four stations at the crossing hold clean trays and wrapped cutlery.'],
    ['Air and water', 1.88, 11.95, mess + 2.94, 'Slim cabinets hold drinking water, oxygen bottles and CO₂ filters.'],
    ['Mess tables', 9.8, 7.49, mess + .81, 'Thirty tables seat eight each for a total of 240 places.'],
    ['Serving line', -9.4, -10.76, mess + 3.73, 'Each counter has tray stacks at both ends and warmers in the middle.'],
    ['Drinks station', -17.78, -13.96, mess + 2.34, 'Three dispensers stand at the outer end of each galley.'],
    ['Galley ovens', 6.4, -13.9, mess + 3.34, 'Stacked ovens flank shelves of ration tins behind each serving line.'],
    ['Herb drums', 14.4, -12.86, mess + 2.76, 'Herbs grow in a ring around a light at each end of the kitchen wall.'],
  ],
  'plan/D07': [
    ['ICU beds', -11.6, 11.99, infirmary + 1.01, 'Each of the 30 beds for sailors and Marines has a monitor, ventilator and infusion pumps.'],
    ['Air and water', -2.43, 11.95, infirmary + 2.945, 'Two cabinets beside the ICU hold water, oxygen bottles and CO₂ filters.'],
    ['Isolation bays', 6.6, 6.98, infirmary + 3.74, 'Four of the ICU beds have separate air filters, two on each side of the ship.'],
    ['Stretcher lane', -9.6, 8.12, infirmary + 3.72, 'The long overhead rail follows the stretcher route between rows of beds.'],
    ['Rescue stretchers', -2.47, 4.85, infirmary + 1.905, 'Two open racks hold three stretchers each at the entrance to the ICU.'],
    ['Waiting rooms', 6.6, 2.79, infirmary + 1.519, 'Four separate rooms each have four restrained seats for patients who arrive on foot.'],
    ['Triage', -5.73, -3.66, infirmary + 3.75, 'Two intake rooms face the inner waiting rooms. Each has its own monitor and terminal.'],
    ['Pathology lab', 15.66, -3.44, infirmary + 3.75, 'Each outboard bench has two analyzers above a specimen drawer.'],
    ['Sterile supply', 0, -7.23, infirmary + 3.745, 'A recessed doorway between recovery and imaging opens to the sterilizers and instrument stores.'],
    ['Long-term care', -4.47, -9.1, infirmary + 1.01, 'Six recovery beds to port have privacy curtains and bedside storage for longer stays.'],
    ['Imaging scanner', 6.35, -10.98, infirmary + 3.35, 'Rails guide a padded patient table through the scanner ring to starboard.'],
    ['Trauma surgery', -13.87, -8.98, infirmary + 3.07, 'Each of the two operating rooms has a scrub sink by the doors and an articulated lamp over the table.'],
    ['Anesthesia station', 15.22, -10.33, infirmary + 3.745, 'Two gas bottles sit below twin monitors beside the operating table.'],
  ],
};

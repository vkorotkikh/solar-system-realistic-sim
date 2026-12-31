import { Vector3 } from 'three';
import { bay } from './boardingBay.mjs';
import { carrierDecks } from './deckTour.mjs';
import { aftDoor, landingRamp, rampDoor } from './dropshipHull.mjs';
import { mainReloadStations } from './launchPlant.mjs';
import { avionicsPanels } from './operations.mjs';
import { hullScale } from './scale.mjs';
import layout from './layout.json' with { type:'json' };

const station = (index, height) => {
  const deck = carrierDecks[index-1];
  return deck.stationM + (height ?? deck.height/2);
};
const tankCenter = layout.tankAftM + layout.tankLengthM/2;
const { receiver } = avionicsPanels;
// Keep each row in stern-to-bow order. Prep is beside the middle berth.
const sections = {
  section: [
    [
      ['Main drives',9.2*hullScale,layout.nozzles[1][1]*hullScale,'propulsion'],
      ['CO₂ propellant',tankCenter*hullScale,8*hullScale,'section/tanks','#83d3ff'],
      ['Bridge / CIC',station(9),8,'plan/D09'],
      ['Air filtration',station(8,1.57),9.85,'section/filters','#77e8b4'],
      ['Avionics',station(1,receiver.z),receiver.y+.8,'plan/D01'],
      ['Magazines',mainReloadStations[1]*hullScale,0,'section/ammo','#ffc88e'],
    ], [
      ['Fusion reactor',30*hullScale,0,'reactor'],
      ['Engineering',station(20),-8,'plan/D20'],
      ['Chariot bay',layout.dropshipStations[1]*hullScale,-39,'boat'],
      ['Marine prep',station(13),-5,'section/prep'],
      ['Marine quarters',station(11),-11,'plan/D11'],
      ['Trainer bay',layout.deckOffsetM+bay.station+2*bay.pitch,bay.offsetY,'trainer/hull'],
    ],
  ],
  boat: [
    [
      ['Pressure hatch',4.24,.16],['Flight deck',7.49,1.55],['Armor clamps',13.67,-.36],['Airlock',(aftDoor+rampDoor)/2,-1.27],
    ], [
      ['Ladder',3.94,-1.5],['Folding seats',8.38,-1.85],
      ['Forward ramp',landingRamp.z+landingRamp.run/2,landingRamp.y-landingRamp.drop/2],
    ],
  ],
};

export function sectionLabels(container) {
  const point = new Vector3();
  let mode, labels;
  function select(name) {
    if (name === mode) return;
    mode = name;
    container.replaceChildren();
    labels = [];
    if (!mode) return;
    sections[mode].forEach((row,side) => row.forEach(([title,z,y,link,color],i) => {
      const node = document.createElement(link ? 'a' : 'span');
      if (link) node.href = '#' + link;
      node.textContent = title;
      const leader = document.createElement('i');
      if (color) {
        node.style.setProperty('--key',color);
        leader.style.setProperty('--key',color);
      }
      container.append(node,leader);
      labels.push({node,leader,y,z,side,fraction:(i+.5)/row.length});
    }));
  }
  function update(camera,canvas) {
    if (!mode) return;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    // Hide the key on oblique views and close-ups to keep equipment visible.
    container.hidden = w < 650 || h < 335 || h > w || camera.zoom > 1.14 ||
      camera.getWorldDirection(point).x < .997;
    if (container.hidden) return;
    const margin = Math.max(42,Math.min(64,h*.093));
    // Keep the trainer and quarters leaders apart on ultrawide screens.
    const span = mode === 'section' ? Math.min(w,3*h) : w;
    for (const {node,leader,y,z,side,fraction} of labels) {
      point.set(0,y,z).project(camera);
      const x = w/2 + span*(fraction-.5), top = side ? h-margin : margin;
      const dx = w*(1+point.x)/2-x, dy = h*(1-point.y)/2-top;
      node.hidden = leader.hidden = Math.abs(point.x) > 1 || Math.abs(point.y) > 1 || Math.abs(dy)<24;
      node.style.left = leader.style.left = x+'px';
      node.style.top = leader.style.top = top+'px';
      leader.style.width = Math.hypot(dx,dy)+'px';
      leader.style.transform = 'rotate('+Math.atan2(dy,dx)+'rad)';
    }
  }
  return {select,update};
}

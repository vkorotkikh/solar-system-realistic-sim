import { Vector3 } from 'three';
import { bay } from './boardingBay.mjs';
import { carrierDecks, flankLifts } from './deckTour.mjs';
import { hullScale } from './scale.mjs';
import layout from './layout.json' with { type:'json' };
import air from './labelsAir.mjs';
import bow from './labelsBow.mjs';
import command from './labelsCommand.mjs';
import common from './labelsCommon.mjs';
import engineering from './labelsEngineering.mjs';
import fuel from './labelsFuel.mjs';
import marines from './labelsMarines.mjs';
import quarters from './labelsQuarters.mjs';
import spine from './labelsSpine.mjs';
import trainer from './labelsTrainer.mjs';
import water from './labelsWater.mjs';
import { banks } from './freshwater.mjs';
import { avionicsPanels } from './operations.mjs';

// Each landmark uses metres in the model's frame. The last two fields
// explain the item and optionally link to a closer inspection.
const tankCenter = (layout.tankAftM + layout.tankLengthM/2)*hullScale;
const center = index => {
  const deck = carrierDecks[index-1];
  return deck.stationM + deck.height/2;
};
const pit = layout.deckOffsetM + bay.station;
const berth = index => layout.dropshipStations[index]*hullScale;
const overview = [
  ['Main drives',0,layout.nozzles[1][1]*hullScale,12,'Four drives surround the central thrust frame.','propulsion'],
  ['CO₂ propellant',0,10,tankCenter,'Four main tanks feed the drives. Four smaller tanks sit inside the nacelles.','section/tanks'],
  ['Cable gallery',0,31,136,'The long rails aft of the magazines carry cables along the dorsal truss.','section/cables'],
  ['Fresh water',0,26.85,banks[3].stationM,'Four separate banks hold drinking water on alternating sides of the cable gallery.','section/water'],
  ['Bridge / CIC',0,8,center(9),'The armored command capsule sits amidships at 158 m.','plan/D09'],
  ['Air filtration',0,10,center(8),'D08 processes air and water. Twelve other decks carry local scrubbers and reserves.','section/filters'],
  ['Spine magazines',0,30,188,'Two shielded racks hold 48 light reloads above the pressure hull.','section/spine'],
  ['Avionics',0,avionicsPanels.receiver.y+.8,carrierDecks[0].stationM+avionicsPanels.receiver.z,'D01 houses signal receivers, tracking computers and diagnostics for the CIC.','plan/D01'],
  ['Launch cells',0,12,236,'Five large covers protect four tubes apiece. Five smaller covers serve single tubes.','section/tubes'],
  ['Fusion reactor',0,0,30*hullScale,'One modeled reactor sits between the four drive cases.','reactor'],
  ['Power trunk',0,0,tankCenter,'The central conduit between the blue tanks carries power forward to D20.','section/tanks'],
  ['Engineering',0,-8,center(20),'Drive controls and catwalks overlook the pumps at the tank heads.','plan/D20'],
  ['Chariot bay',0,-39,berth(1),'All three landers dock with their forward ramps against the ship.','boat'],
  ['Marine prep',0,-6,center(13),'The side rooms and pressure sleeve connect D13 to Chariot 02.','section/prep'],
  ['Trainer bay',0,bay.offsetY,pit+2*bay.pitch,'The mock ship stands on three levels over a service pit at D08.','trainer/hull'],
  ['Repair depot',0,-17.62,195,'Hull patches and telescoping shores occupy the space forward of the trainer.','section/repairs'],
  ['Magazines',0,0,215,'The reload racks sit below the main launch tubes.','section/ammo'],
];
const systems = [
  ['Nacelle buffers',0,24,32,'Each drive has a small CO₂ buffer inside its housing.','section/buffers'],
  ['Dorsal truss',0,33,109,'Cross braces support the roof above the cable runs.','section/cables'],
  ['Air risers',0,18,141,'Ducts behind the deck grilles supply fresh air and carry return air.','section/air'],
  ['Fresh water',0,26.85,banks[3].stationM,'The drinking water mains draw from four separate banks of teal cylinders.','section/water'],
  ['Lift shaft',0,0,center(11),'The central crew shaft runs the length of the deck stack. A port crew lift and starboard freight lift run beside the pressure hull.','section/flanks'],
  ['Deck slabs',0,7,carrierDecks[6].stationM-.12,'The 0.24 m floor slab lies below each walking surface. Most floors are 4 m apart.','plan/D07'],
  ['Light reloads',0,30,188,'The aft magazine holds 30 rounds and the forward magazine holds 18.','section/spine'],
  ['Transfer hoist',0,26,203.5,'The vertical guide joins the spine magazine to the light launcher feed.','section/spine'],
  ['Keel cooling',0,-22,99.5,'The banks below the tanks contain heat exchangers and circulation pumps.','section/cooling'],
  ['Stores',0,-8,center(19),'The crane lanes serve pallet stacks, cold stores and the machine shop.','plan/D19'],
  ...[0,1,2].map(i=>['Chariot 0'+(i+1)+' tube',0,-22,berth(i),
    'The pressure sleeve joins '+['D17','D13','D09'][i]+' to the ramp through two ready rooms.',i===1 ? 'section/ready' : 'section/ready'+(i+1)]),
  ['Service pit',0,bay.offsetY,pit+2,'This is the space under the boarding pod and its gangway.','trainer/hull'],
  ['Forward stores',0,-16.83,208.5,'Hoists serve the reload workshop and 48 reserve cases.','section/stores'],
  ['Reload racks',0,0,232.54,'Sixty main rounds are staged beside the five handling lanes.','section/ammo'],
];

export const landmarks = { ...air, ...bow, ...command, ...common, ...engineering, ...fuel,
  ...marines, ...quarters, ...spine, ...trainer, ...water, section:overview, systems };
landmarks['section/water'] = banks.map(({side,stationM},i) => [
  'W0'+(i+1)+' · '+(side<0?'Port':'Starboard'),side*9.2,31.12,stationM,
  'Freshwater reserve at '+stationM+' m from the stern. Four cylinders connect to a shared manifold.','section/water'+(i+1),
]);
landmarks['section/water'].push(['Cable gallery',0,33.2,151,
  'The covered corridor between the banks carries two protected cable runs.','section/cables']);
for (const i of [0,2]) {
  landmarks['section/ready'+(i+1)] = spine['section/ready'].map(([name,x,y,z,detail])=>[
    name.replace('D13', i ? 'D09':'D17'),x,y,z+berth(i)-berth(1),
    detail.replace('Chariot 02','Chariot 0'+(i+1)),
  ]);
}
landmarks['section/cables'] = [
  ['W01 · Port',-9.2,31.1,125,'Four freshwater cylinders form the aft port reserve.','section/water1'],
  ['W02 · Starboard',9.2,31.1,135,'Four freshwater cylinders form the aft starboard reserve.','section/water2'],
  ['Dorsal truss',-6,30,136,'The diagonal members brace the long roof against the lower spine.'],
  ['Upper cable run',-2,33.2,136,'The upper bank carries one route along the spine.'],
  ['Access passage',0,30.5,136,'The center aisle stays clear for maintenance between the cable runs.'],
  ['Lower cable run',2,28,136,'The lower run is separated from the upper bank by two liners.'],
  ['Cable covers',3.84,26.42,136,'The orange strips protect the runs along the lower beams.'],
];
landmarks.boat.find(row=>row[0]==='Mission stowage').push('kit');
landmarks.decks = carrierDecks.map(({id,name,stationM,height,note},i) => [
  id+' '+name,0,i%2 ? -6 : 6,stationM+height/2,note,'plan/'+id,
]);
landmarks.stack = [overview.find(item=>item[0]==='CO₂ propellant'),
  overview.find(item=>item[0]==='Power trunk'), ...landmarks.decks];
for (const {id,stationM} of carrierDecks) {
  if (id==='D09') continue; // This preset is framed on the command table.
  landmarks['plan/'+id].push(
    ['Crew lift',0,0,stationM+1.5,'The central lift opens onto both sides of the main passage.'],
    ...flankLifts.map(({name,side,width})=>[name+' lift',side*22,0,stationM+1.5,
      (side<0?'The second crew lift':'The cargo lift')+' serves all 20 decks through '+width+' m doors.'])
  );
}

export function sectionLabels(container, assembly, toolbar) {
  const point = new Vector3();
  const toggle = toolbar.querySelector('#showLabels');
  const layer = toolbar.querySelector('#layer');
  const key = toolbar.querySelector('#landmark');
  const note = document.querySelector('#note');
  let mode, labels = [], current, description;
  function explain(item) {
    current?.node.classList.remove('focused');
    current = item;
    current?.node.classList.add('focused');
    if (item) note.textContent = item.title+' · '+item.detail;
    else if (description) note.textContent = description;
  }
  function select(name) {
    mode = name;
    labels = [];
    current = null;
    container.replaceChildren();
    key.replaceChildren();
    layer.hidden = mode !== 'section';
    const data = landmarks[mode === 'section' ? layer.value : mode];
    toggle.hidden = !data;
    key.hidden = true;
    if (!data) return;
    description = note.textContent;
    for (const [title,x,y,z,detail,link] of data) {
      const node = document.createElement(link ? 'a' : 'button');
      if (link) node.href = '#'+link;
      node.textContent = title;
      node.title = detail;
      const leader = document.createElement('i');
      const item = {node,leader,title,detail,anchor:new Vector3(x,y,z)};
      // A view change can put a new label under a stationary pointer.
      // Wait for deliberate movement before replacing the view description.
      node.onpointermove = node.onfocus = () => { if (current !== item) explain(item); };
      node.onpointerleave = () => { if (current === item && document.activeElement !== node) explain(null); };
      node.onblur = () => { if (current === item) explain(null); };
      if (!link) node.onclick = () => explain(item);
      container.append(leader,node);
      key.add(new Option(title, labels.length));
      labels.push(item);
    }
  }
  function update(camera,canvas) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    container.hidden = toggle.ariaPressed !== 'true' || !labels.length;
    if (container.hidden) { key.hidden = true; return; }
    const profile = mode==='section' || mode==='boat' || mode==='stack' || mode==='section/water';
    const topBottom = profile && w>=h;
    const deckIndex = mode==='stack' || (mode==='section' && layer.value==='decks');
    const compact = topBottom ? w < (deckIndex ? 680 : labels.length*59) || h<300 : w<720 || h<labels.length*19+90;
    key.hidden = !compact;
    const visible = [];
    for (const item of labels) {
      // Use the deck number in dense rows. The full name stays in the key and description.
      const short = deckIndex && topBottom && !compact && /^D\d\d /.test(item.title);
      const text = short ? item.title.slice(0,3) : item.title;
      if (item.node.textContent!==text) item.node.textContent=text;
      point.copy(item.anchor).applyQuaternion(assembly.quaternion).project(camera);
      item.px = w*(1+point.x)/2;
      item.py = h*(1-point.y)/2;
      const hidden = (compact && item !== labels[key.selectedIndex]) ||
        Math.abs(point.x)>1 || Math.abs(point.y)>1 || Math.abs(point.z)>1;
      item.node.hidden = item.leader.hidden = hidden;
      if (!hidden) visible.push(item);
    }
    const along = topBottom?'px':'py', cross = topBottom?'py':'px';
    visible.sort((a,b)=>a[cross]-b[cross]);
    const middle = Math.ceil(visible.length/2);
    for (const [side,row] of [visible.slice(0,middle),visible.slice(middle)].entries()) {
      row.sort((a,b)=>a[along]-b[along]);
      for (const [i,item] of row.entries()) {
        const {node,leader,px,py} = item;
        const t = (i+.5)/row.length;
        const margin = node.offsetWidth/2+10;
        const x = item.x = compact ? w/2 : topBottom ? Math.max(margin,Math.min(w-margin,w*t)) : side ? w-margin : margin;
        const y = item.y = compact ? h-25 : topBottom ? side ? h-37 : 68 : 49+(h-80)*t;
        node.style.left = leader.style.left = x+'px';
        node.style.top = leader.style.top = y+'px';
        leader.style.width = Math.hypot(px-x,py-y)+'px';
        leader.style.transform = 'rotate('+Math.atan2(py-y,px-x)+'rad)';
      }
    }
  }
  function drawLabels(ctx) {
    if (container.hidden) return;
    for (const {node,x,y,px,py} of labels) {
      if (node.hidden) continue;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(px,py);
      ctx.strokeStyle = '#bed7eca8';ctx.stroke();
      ctx.beginPath();ctx.arc(px,py,3,0,Math.PI*2);ctx.fillStyle='#ff986c';ctx.fill();
    }
    for (const {node,x,y} of labels) {
      if (node.hidden) continue;
      const w = node.offsetWidth, h = node.offsetHeight;
      ctx.fillStyle='#0b1620';ctx.fillRect(x-w/2,y-h/2,w,h);
      ctx.font=getComputedStyle(node).font;
      ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillStyle='#e0f0ff';ctx.fillText(node.textContent,x,y);
    }
  }
  return { select, update, drawLabels, bind(draw) {
    toggle.onclick = () => {
      toggle.ariaPressed = String(toggle.ariaPressed!=='true');
      explain(null); draw();
    };
    layer.onchange = () => { explain(null); select(mode); draw(); };
    key.onchange = () => { explain(labels[key.selectedIndex]); draw(); };
  }};
}

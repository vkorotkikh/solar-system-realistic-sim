import { Vector3 } from 'three';
import { bay } from './boardingBay.mjs';
import { carrierDecks, flankLifts } from './deckTour.mjs';
import { dorsalRoom, hasDorsal } from './dorsalLayout.mjs';
import { dorsalRun } from './dorsalPlant.mjs';
import { powerTaps } from './powerFeeds.mjs';
import { reserveBanks } from './reservePower.mjs';
import { hullScale } from './scale.mjs';
import layout from './layout.json' with { type:'json' };
import aft from './labelsAft.mjs';
import air from './labelsAir.mjs';
import bow from './labelsBow.mjs';
import command from './labelsCommand.mjs';
import common from './labelsCommon.mjs';
import engineering from './labelsEngineering.mjs';
import fuel from './labelsFuel.mjs';
import marines from './labelsMarines.mjs';
import power from './labelsPower.mjs';
import quarters from './labelsQuarters.mjs';
import spine from './labelsSpine.mjs';
import trainer from './labelsTrainer.mjs';
import water from './labelsWater.mjs';
import { banks } from './freshwater.mjs';
import { avionicsPanels } from './operations.mjs';

// Each landmark uses metres in the model's frame. The last two fields
// explain the item and optionally link to a closer inspection.
// Sight the starboard vessel aft of D25, where no pressure room hides it.
const [tankX,tankY] = layout.tankAxes[0];
const propellant = ['CO₂ propellant',(tankX-layout.tankRadiusM)*hullScale,tankY*hullScale,
  (layout.tankAftM+4)*hullScale,'Four hull-mounted tanks feed the drives. Four decks sit between the tanks and D21 sits between the feeds.','section/tanks'];
const cableX = dorsalRun.x*hullScale;
const cableY = dorsalRun.y*hullScale;
const cableTop = (dorsalRun.y+dorsalRun.height/2)*hullScale;
const shipTap = powerTaps.find(({target}) => target==='dorsalS').points[0];
const backup = reserveBanks.find(({deck}) => deck==='D13');
const center = index => {
  const deck = carrierDecks[index-1];
  return deck.stationM + deck.height/2;
};
const pit = layout.deckOffsetM + bay.station;
const berth = index => layout.dropshipStations[index]*hullScale;
const overview = [
  ['Main drives',0,layout.nozzles[1][1]*hullScale,12,'Four drives surround the central thrust frame.','propulsion'],
  propellant,
  ['Cable runs',cableX-dorsalRun.width*hullScale/2,cableY,130,'Two narrow covered runs follow the dorsal hull liner to the light magazines.','section/cables'],
  ['Fresh water',16.08,20.6,banks[2].stationM+1,'Separate drinking water banks serve engineering, Marines, command and crew quarters.','section/water'],
  ['Bridge / CIC',0,8,center(9),'The armored command capsule sits at 158 m. D09 also houses communications, damage control and local reserves for D08–D10.','plan/D09'],
  ['Air filtration',0,10,center(8),'D08 processes air and water. D09 holds local reserves and D22 stores spare filters.','section/filters'],
  ['Spine magazines',0,30,188,'Two shielded racks hold 48 light reloads above the pressure hull.','section/spine'],
  ['Avionics',0,avionicsPanels.receiver.y+.8,carrierDecks[0].stationM+avionicsPanels.receiver.z,'D01 houses signal receivers, tracking computers and diagnostics for the CIC.','plan/D01'],
  ['Launch cells',0,12,236,'Five large covers protect four tubes apiece. Five smaller covers serve single tubes.','section/tubes'],
  ['Fusion reactors',0,layout.reactors.majorRadius*hullScale,layout.reactors.stations[0]*hullScale,'Two independent fusion rings sit between the four drive cases. Each supplies half the ship’s rated power.','reactor'],
  ['Power feeds',...shipTap,'Each reactor feeds all four drives and both railguns. Separate ship feeds reach the dorsal cables and the switchgear on D23 and D20.','section/power'],
  ['Emergency power',15.25,16.33,backup.z+layout.deckOffsetM,'Battery packs serve engineering on D20, boarding on D13, life support on D08 and avionics on D01.','section/reserve'],
  ['Engineering',0,-8,center(20),'Drive controls and catwalks overlook the pumps at the tank heads.','plan/D20'],
  ['Chariot bay',0,-39,berth(1),'Three active landers dock with their forward ramps against the ship. A fourth is stowed ahead of the berths.','boat'],
  ['Marine prep',0,-6,center(13),'Force Recon prepares in the D13 hall and boards Chariot 02 on the same level.','section/prep'],
  ['Trainer bay',0,bay.offsetY,pit+2*bay.pitch,'The mock ship stands on three levels over a service pit at D08.','trainer/hull'],
  ['Repair depot',0,-17.62,195,'Hull patches and telescoping shores occupy the space forward of the trainer.','section/repairs'],
  ['Magazines',0,0,215,'The reload racks sit below the main launch tubes.','section/ammo'],
];
const systems = [
  ['Nacelle buffers',0,24,32,'Each drive has a small CO₂ buffer inside its housing.','section/buffers'],
  ['Dorsal truss',5.03,31.87,103.35,'Diagonal braces support the roof above the cable runs.','section/cables'],
  ['Dorsal stores',1.98,29.2,carrierDecks[18].stationM+2.4,'Four passages on D14, D15, D18 and D19 lead into the spine. Each room holds 18 cases and a cable bench.','plan/D19'],
  ['Air risers',0,18,148,'Ducts behind the deck grilles supply fresh air and carry return air.','section/air'],
  ['Fresh water',16.08,20.6,banks[2].stationM+1,'The drinking water mains draw from four separate banks of teal cylinders.','section/water'],
  ['Freight lift',19.588,.75,center(11),'The starboard freight lift and the port crew lift serve all '+carrierDecks.length+' decks.','section/flanks'],
  ['Deck slabs',0,7,carrierDecks[6].stationM-.12,'Each floor rests on a 0.24 m slab. Extra lift seals at D07 separate the crew services and command pressure zones.','plan/D07'],
  ['Infirmary',4.53,-10.98,carrierDecks[6].stationM+1.78,'D07 has 30 ICU beds, six long-term recovery beds and two operating rooms. The aft aid station is on D19.','plan/D07'],
  ['Light reloads',0,30,188,'The aft magazine holds 30 rounds and the forward magazine holds 18.','section/spine'],
  ['Transfer hoist',0,26,203.5,'The vertical guide joins the spine magazine to the light launcher feed.','section/spine'],
  ['Hull girders',26.6855,-25.2545,147,'Girders follow both flanks and the keel. Cross ties connect them to the pressure hull saddles and outer stringers.','section/flanks'],
  ['Keel cooling',0,-22,93,'Four pairs of cooling banks serve the keel. Each pump circulates coolant through three plate heat exchangers.','section/cooling'],
  ['Aft decks',3.5,8.9,center(23),'Five decks share the space between the tanks and their pipes. D23 holds the breakers for switching between reactor feeds.','plan/D23'],
  ['Repair stores',3.1,-8.9,center(21),'D21 holds hull patches and shoring jacks below the D20 pumps. The freight lift connects the stores to the workshop.','plan/D21'],
  ['Stores',11.34,-8,carrierDecks[18].stationM+3.1,'Cranes serve the pallet stacks on D19. The aid station and cold lockers sit opposite the machine shop.','plan/D19'],
  ...[0,1,2].map(i=>['Chariot 0'+(i+1)+' hall',0,-20,carrierDecks[16-4*i].stationM-.12,
    'Walk from '+['D17','D13','D09'][i]+' across the hall and straight into the cabin.',i===1 ? 'section/ready' : 'section/ready'+(i+1)]),
  ['Reserve Chariot',...layout.reserveChariotM,'A fourth lander rides in a closed fairing forward of the active berths. A shipyard crew must remove it.','section/spare'],
  ['Service pit',0,bay.offsetY,pit+2,'This is the space under the boarding pod and its gangway.','trainer/hull'],
  ['Forward stores',0,-16.83,208.5,'Hoists serve the reload workshop and 48 reserve cases.','section/stores'],
  ['Reload racks',0,0,232.54,'Sixty main rounds are staged beside the five handling lanes.','section/ammo'],
];

export const landmarks = { ...aft, ...air, ...bow, ...command, ...common, ...engineering, ...fuel,
  ...marines, ...power, ...quarters, ...spine, ...trainer, ...water, section:overview, systems };
landmarks['section/cables'] = [
  ['Dorsal truss',-5.03,31.87,135.15,'Diagonal members brace the roof against the lower spine.'],
  ['D15 stores',2.58,29.23,136,'Two racks beside the workbench hold sealed cases. A passage leads to the D15 watch quarters.','plan/D15'],
  ['Cable bench',0,31.7,135.068,'The bench faces the dorsal wall between the two storage racks.','plan/D15'],
  ['Port cable run',-cableX,cableTop,135.9,'The port ship feed supplies this covered tray from the aft reactor.','section/power'],
  ['Starboard cable run',cableX,cableTop,135.9,'The forward reactor supplies the starboard run. Short branches on both sides feed each light magazine.','section/spine'],
];
landmarks['section/spare'] = [
  ['Stowed PDC',.701,-35.551,185.477,'The point-defense cannon retracts into its well in the roof.','skiff-mount'],
  ['Suit clamps',-1.992,-40.111,185.332,'Four clamps for Goliath suits stay empty while the craft is in storage.'],
  ['Reserve cabin',2.479,-40.726,178.642,'Twelve seats line the Marine cabin below the flight deck.','boat'],
  ['Skid cradle',5.342,-44.054,177.894,'Four chocks secure the retracted landing skids to the cradle.'],
  ['Yard plug',-9.75,-43.655,181.726,'Yard crews remove two rows of bolts. A crane lowers the plug, cradle and lander together.'],
];
landmarks.boat.find(row=>row[0]==='Mission stowage').push('kit');
landmarks.decks = carrierDecks.map(({id,name,stationM,height,note},i) => [
  id+' '+name,0,i%2 ? -6 : 6,stationM+height/2,note,'plan/'+id,
]);
landmarks.stack = [propellant, ...landmarks.decks];
for (const {id,z,stationM} of carrierDecks) {
  const lifts = flankLifts.map(({name,side,width}) => {
    // Mark the open roof frame of each parked car. At the other stops
    // the ventral crossmember is visible just below the sill.
    const crew = side < 0;
    if (id === (crew ? 'D03' : 'D19')) {
      return [name+' lift',side*21.8,width/2+.26,stationM+3.04,
        crew ? 'The crew car has handrails on both sides and blue arrows pointing to the exit.'
             : 'Two rows of rollers carry pallets between the freight car and the transfer table.'];
    }
    const role = crew ? 'The port crew lift' : 'The starboard freight lift';
    return [name+' lift',side*21.97,-(width/2+.735),stationM-.01,
      role+' serves all '+carrierDecks.length+' decks through '+width+' m doors.'];
  });
  landmarks['plan/'+id] = [...landmarks['plan/'+id], ...lifts];
  if (id === 'D03') landmarks['section/crew'] = [...landmarks['section/crew'], ...lifts];
  if (hasDorsal(z)) landmarks['plan/'+id].push(
    ['Spine passage',0,(dorsalRoom.wallY+dorsalRoom.shoulder)/2,stationM,'This passage leads from the main deck into a pressure room between the two cable runs.'],
    ['Dorsal stores',2.58,29.24,stationM+2.9325,'Two racks each hold nine sealed cases in three tiers.','section/cables'],
    ['Cable bench',0,31.35,stationM+1.068,'A cable drum feeds the crimping press. Test sockets face the operator.']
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
    const route = mode?.startsWith('section/board');
    const topBottom = (profile || route) && w>=h;
    const deckIndex = mode==='stack' || (mode==='section' && layer.value==='decks');
    const compact = h<300 || (route && w<680) || (topBottom ? w < (deckIndex ? 680 : labels.length*59) : w<810 || h<labels.length*19+90);
    key.hidden = !compact;
    const visible = [];
    for (const item of labels) {
      // Use the deck number in dense rows. The full name stays in the key and description.
      const short = deckIndex && topBottom && !compact;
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
    // Route landmarks follow the same centerline. Alternate the leaders
    // above and below it to leave the route itself clear.
    if (route && topBottom) {
      visible.sort((a,b) => a.px-b.px);
      const bottom = visible.filter((_,i) => i%2);
      const top = visible.filter((_,i) => !(i%2));
      visible.splice(0,visible.length,...top,...bottom);
    } else visible.sort((a,b)=>a[cross]-b[cross]);
    const middle = Math.ceil(visible.length/2);
    for (const [side,row] of [visible.slice(0,middle),visible.slice(middle)].entries()) {
      if (!row.length) continue;
      row.sort((a,b)=>a[along]-b[along]);
      // Distribute the remaining space between the actual button widths.
      // Equal slots can overlap when two long service names are adjacent.
      const widths = row.map(({node})=>node.offsetWidth);
      const gap = (w-20-widths.reduce((sum,width)=>sum+width,0))/row.length;
      let left = 10+gap/2;
      for (const [i,item] of row.entries()) {
        const {node,leader,px,py} = item;
        const t = (i+.5)/row.length;
        const margin = widths[i]/2+10;
        // Leave the fitting visible when the leader ends at the bottom edge.
        const center = py < h-44 ? w/2 : px > w/2 ? margin : w-margin;
        const x = item.x = compact ? center : topBottom ? left+widths[i]/2 : side ? w-margin : margin;
        left += widths[i]+gap;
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

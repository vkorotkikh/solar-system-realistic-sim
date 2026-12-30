// Planning values are design allocations from docs/designs/mars-precursor.
// Keep catalogued loads independent of the illustrative geometry.
import { lander } from './lander.mjs';
import { orbiter } from './orbiter.mjs';
import { cargo } from './cargo.mjs';
import { tug } from './tugs.mjs';
import { survey, micro } from './survey.mjs';
import { biped } from './biped.mjs';
import { flyer } from './flyer.mjs';
import { hauler } from './hauler.mjs';
import { excavator, roller } from './earthworks.mjs';
import { station } from './stations.mjs';
import { array, beacon } from './array.mjs';
import { depot, pad, room } from './buildings.mjs';

export const catalogue = [
  {
    id:'arcadia', category:'Surface', title:'Arcadia Planitia', code:'Site 01', role:'First deployment',
    summary:'The first transport lands on surveyed ground. Two teams install the relay and direct Earth antennas with their own solar power. The humanoids and flyers join after the first successful contacts.',
    stats:{Region:'AP-1 candidate',Latitude:'39.8° N',Longitude:'202.1° E','Elevation':'−3,900 m','T1 manifest':'26 robots'},
    // Positions in metres. The field view is a representative working shift.
    layout:[
      ['lander',0,0,0,0],['survey',-4.28,0,4.63,.92],['biped',3.08,0,5.24,-.22],
      ['hauler',4.86,0,4.18,-.58],['micro',-.52,0,5.4,.76],['flyer',-4.76,4.84,2.15,.55],
      ['primary',-7.92,0,3.2,.78],['backup',7.85,0,4.95,-.72],
      ['solar',-9.65,0,2.25,0],['solar',9.9,0,4,0],
    ],
    pins:['lander','survey','biped','flyer','backup'],
    // Assembly checkpoints, not interpolated flight or unloading dynamics.
    phases:[
      {role:'First deployment',action:'Show touchdown'},
      {role:'Touchdown',action:'Open lander',only:['lander'],pins:['lander']},
      {role:'Unloading',action:'Set up stations',only:['lander','hauler','micro','survey'],pins:['lander','hauler','micro','survey']},
    ],
    aim:[0,2.32,1.3], eye:[6.6,5.07,21.75],
  },
  {
    id:'works', category:'Surface', title:'Construction site', code:'Site 02', role:'Field trials',
    summary:'The earthmoving team compacts a small section of the field. A workshop protects robots between shifts. An unoccupied prefab room tests later construction. The trial square cannot support a landing.',
    stats:{'Test surface':'3 × 3 m','Foundation':'2.16 t of fill','Cover':'6 × 8 m depot','Occupancy':'0 people'},
    layout:[
      ['depot',-4.55,0,-3.45,.22],['room',3.4,0,-3.7,-.4],['pad',.15,0,2.25,.26],
      ['excavator',-3.05,0,3.58,.72],['roller',3.64,0,2.56,-.68],
      ['beacon',2.9,0,5.2,0],['biped',-5.88,0,1.64,.44],['micro',-4.02,0,-1,.2],
      ['solar',8.5,0,1.6,0],
    ],
    pins:['depot','room','pad','excavator','roller'],
    aim:[0,1.25,0], eye:[7.8,5.6,17.2],
  },
  {
    id:'lander', category:'Spacecraft', title:'T1 lander', code:'T1', role:'First transport',
    summary:'Twin equipment trays and independent ramps put communications and power on the ground first. Each side carries a technician, two haulers, four micro rovers and six aerial scouts.',
    stats:{'Mission':'One-way descent','Core diameter':'4 m','Packed cargo':'2,000 kg','Fixed systems':'460 kg estimate','Solar wings':'2 × 10 m²'},
    make: (folded,unloaded)=>lander(!folded,unloaded), actions:['Stow hardware','Deploy hardware'], angle:[.43,.29,1],
  },
  {
    id:'orbiter', category:'Spacecraft', title:'Survey orbiter', code:'O1', role:'Mapping & relay',
    summary:'Two spacecraft map candidate sites in stereo and pass surface telemetry back to Earth. A telescope looks down on the terrain while the high-gain dish points away from Mars.',
    stats:{'Fleet':'2 orbiters','Wet mass':'2,400 kg each','Target altitude':'350 km','Inclination':'93°'}, make:()=>orbiter(), angle:[.43,.54,1],
  },
  ...[false,true].map(utility=>({
    id:utility?'utility':'carrier', category:'Spacecraft', title:utility?'Utility ship':'Drone carrier', code:utility?'U-01':'D-01', role:'Chemical freight',
    summary:(utility?'Lands power, paving stores and foundation kits before the drone carrier.':'Delivers the first heavy robotic work team with a complete set of startup equipment.')+' An uncrewed methane and oxygen ship loads propellant in Earth orbit. Each arrival uses its own site.',
    stats:{'Working load':utility?'76.32 t':'75.22 t','Cargo target':'100 t','Robots':'36','Diameter':'9 m','Return flight':'None planned'},
    make: closed=>cargo(utility,!closed), actions:['Close cargo bay','Open cargo bay'], angle:[.45,.18,1],
  })),
  ...[false,true].map(electric=>({
    id:electric?'electric':'thermal', category:'Spacecraft', title:electric?'Electric pusher':'Thermal pusher', code:electric?'NEP':'NTR', role:'Later concept',
    summary:(electric?'Reactor electricity feeds xenon thrusters for slow freight transfers.':'A Drover-style thrust frame carries a detachable freight module in front of insulated hydrogen tanks.')+' This reusable vehicle stays in space. The 40 t allowance includes the rack and any Mars descent vehicle.',
    stats:{'Destination':'High Mars orbit','Orbital load':'40 t','Propellant':electric?'93.9 t xenon':'159.5 t hydrogen','Departure mass':electric?'208.9 t':'274.5 t','Service':'Later phase'},
    make:()=>tug(electric), angle:[-.48,.4,1],
  })),
  {
    id:'survey', category:'Robots', title:'Survey rover', code:'R1', role:'Ground reconnaissance',
    summary:'The advance rover ties orbital maps to landmarks on the ground. It probes the surface, checks wheel slip and records the horizon at both candidate landing areas.',
    stats:{'Class':'1 t survey rover','Drive':'Six wheels','Delivery':'Before T1'}, make:()=>survey(),
  },
  {
    id:'flyer', category:'Robots', title:'Aerial scout', code:'A1', role:'Short-range imaging',
    summary:'Coaxial rotors lift a camera beyond ridges and into inaccessible terrain. The flight team stays grounded during landing and radio deployment. Rotor motion is slowed for inspection.',
    stats:{'Rotor diameter':'1.25 m','Packed allocation':'20 kg','T1 inventory':'12 units'}, make:()=>flyer(), actions:['Spin rotors','Stop rotors'],angle:[.48,.45,1],
  },
  {
    id:'biped', category:'Robots', title:'Biped technician', code:'B1', role:'Field maintenance',
    summary:'Two hands let this technician hold a disconnected harness while reseating a plug, or steady a scout while replacing a camera. The first power and radio deployment can proceed without either biped.',
    stats:{'Height':'1.80 m','With cradle':'150 kg','T1 inventory':'2 units','Trial lift limit':'2 kg'},make:()=>biped(), angle:[.46,.13,1],
  },
  {
    id:'micro',category:'Robots',title:'Micro rover',code:'R2',role:'Route survey',
    summary:'A wheel-height stereo survey checks the path from the ramp to each radio site before the haulers roll down.',
    stats:{'Packed allocation':'20 kg','T1 inventory':'8 units','Drive':'Four wheels'},make:()=>micro(),
  },
  {
    id:'hauler',category:'Robots',title:'Service hauler',code:'H1',role:'Equipment deployment',
    summary:'The hauler tows a wheeled solar cassette, drives anchors and mates covered connectors. The skid carries its own weight. The deck is reserved for tools and light parts.',
    stats:{'Packed allocation':'100 kg','Deck limit':'50 kg','Solar sled':'125 kg','T1 inventory':'4 units'},
    make:empty=>hauler(!empty), actions:['Unhitch sled','Attach sled'],angle:[1.15,.57,.72],
  },
  ...[false,true].map(isRoller=>({
    id:isRoller?'roller':'excavator',category:'Robots',title:isRoller?'Grading roller':'Drum excavator',code:isRoller?'G1':'E1',role:'Earthworks',
    summary:isRoller?'An adjustable blade spreads each 50 mm layer before the roller compacts it. Survey markers let the team measure settlement between passes.':'Opposed bucket drums balance digging forces in low gravity. Three machines haul fill for each working team.',
    stats:{'Packed allocation':'600 kg','Per heavy ship':isRoller?'1 unit':'3 units','Typical shift':'4 hours'},make:()=>isRoller?roller():excavator(),angle:[1.07,.57,.85],
  })),
  ...[false,true].map(backup=>({
    id:backup?'backup':'primary',category:'Equipment',title:backup?'Earth terminal':'Relay station',code:backup?'T1-B':'T1-P',role:backup?'Backup X-band link':'Primary UHF link',
    summary:backup?'A tracking dish returns short emergency messages directly to Earth when the relay path fails. Separate batteries and controls protect against a shared failure.':'The primary terminal stores scout data between orbiter passes. Four anchored feet hold the mast steady while the insulated compartment keeps electronics warm.',
    stats:{'Station and skid':'170 kg','Protection':'Insulated hut','Power':'40 m² solar','Target return':backup?'9.6 kB / contact':'15.36 MB / sol'},
    make:()=>station(backup),
  })),
  {
    id:'solar',category:'Equipment',title:'Solar blankets',code:'PV',role:'Power generation',
    summary:'Two separate cassettes deploy pinned blankets. Bring each circuit online independently, heat a battery from sunlight and verify the next night’s reserve before starting other loads.',
    stats:{'Area':'2 × 20 m²','Battery capacity':'10 kWh','Usable when warm':'7 kWh','Packed mass':'250 kg'},make:()=>array(),angle:[1,.78,.53],
  },
  {
    id:'beacon',category:'Equipment',title:'Ranging beacon',code:'NAV',role:'Local navigation',
    summary:'A folding tripod provides a fixed ranging point. Cross-check the local work area against rover imagery before extending traffic routes.',
    stats:{'System':'Local ranging','Masts per heavy ship':'4','Network':'Independent work zones'},make:()=>beacon(),
  },
  {
    id:'depot',category:'Equipment',title:'Service depot',code:'S1',role:'Robot protection',
    summary:'An unpressurized shelter keeps dust off parked machines. The repair stall remains clear for recovery operations. Only critical spares need continuous heat.',
    stats:{'Footprint':'6 × 8 m','Sheltered parking':'5 machines','Repair stalls':'1','Kit allowance':'1.2 t'},make:()=>depot(),
  },
  {
    id:'room',category:'Equipment',title:'Expandable room',code:'C1',role:'Habitat trial',
    summary:'An unoccupied pressure shell rests on a winched foundation. Monitor for leaks over 30 sols and repeat after winter before starting any crew design.',
    stats:{'Volume':'12 m³','Packed kit':'2 t','Trial pressure':'60 kPa','Occupants':'None'},make:()=>room(),
  },
  {
    id:'pad',category:'Equipment',title:'Paving trial',code:'P1',role:'Surface qualification',
    summary:'Fit interlocking panels over three compacted layers of regolith. Inspect the joints and replace a central panel before considering a larger pad. No vehicle lands on this sample.',
    stats:{'Area':'9 m²','Panels':'36','Base fill':'2.16 t','Kit allocation':'1 t'},make:()=>pad(),angle:[.66,1.2,1],
  },
];

export const byId = new Map(catalogue.map(part=>[part.id,part]));

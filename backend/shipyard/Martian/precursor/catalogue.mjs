// Planning values are design allocations from docs/designs/mars-precursor.
// Keep catalogued loads independent of the illustrative geometry.
import { inventory, robots, cargoKg } from './manifest.mjs';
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
    summary:'Two orbiters map the sites. Two separately delivered R1 rovers check the ground before T1 arrives. T1 brings the first station kits. All 26 T1 robots use a local radio. T1-P relays data through either orbiter. T1-B can send short emergency messages directly to Earth. Robots store their data when neither route is available.',
    stats:{Region:'AP-1 candidate',Latitude:'39.8° N',Longitude:'202.1° E','Elevation':'−3,900 m','T1 manifest':robots+' robots','Campaign':'268 surface robots'},
    // Positions in metres. The field view is a representative working shift.
    layout:[
      ['lander',0,0,0,0],['survey',-4.38,0,4.56,.92],['survey',4.82,0,2.36,-.64,true],
      ['biped',2.62,0,5.1,.2],['biped',3.61,0,5.25,-.54,true],
      ['hauler',5.13,0,5.34,-.58],['hauler',-3.2,0,2.96,.9],
      ['micro',-.72,0,5.12,-.76],['micro',1.24,0,5.42,.7],
      ['flyer',-4.76,4.84,2.15,.55],['flyer',6.17,0,4.16,-.86],
      ['primary',-7.92,0,3.2,.78],['backup',7.85,0,4.95,-.72],
      ['solar',-9.65,0,2.25,0],['solar',9.9,0,4,0],
    ],
    pins:['lander','survey','biped','flyer','backup'],
    // Assembly checkpoints, not interpolated flight or unloading dynamics.
    phases:[
      {role:'First deployment',action:'Show touchdown'},
      {role:'Touchdown',action:'Open lander',only:['lander'],pins:['lander']},
      {role:'Unloading',action:'Set up stations',only:['lander','hauler','micro'],pins:['lander','hauler','micro']},
    ],
    aim:[0,2.32,1.3], eye:[5.8,5.68,23.5],
  },
  {
    id:'works', category:'Surface', title:'Construction site', code:'Site 02', role:'Field trials',
    summary:'The earthmoving team compacts a small section of the field. A workshop protects robots between shifts. An unoccupied prefab room tests later construction. The trial square cannot support a landing.',
    actions:['Seal depot','Open depot'],
    stats:{'Test surface':'3 × 3 m','Foundation':'2.16 t of fill','Cover':'6 × 8 m depot','Occupancy':'0 people'},
    layout:[
      ['depot',-4.55,0,-3.45,.22],['room',3.4,0,-3.7,-.4],['pad',.15,0,2.25,.26],
      ['excavator',-3.05,0,3.58,.72],['roller',3.64,0,2.56,-.68],
      ['beacon',2.9,0,5.2,0],['biped',-5.88,0,1.64,.44],['micro',-4.02,.032,-1,.2],
      ['solar',8.5,0,1.6,0],
    ],
    pins:['depot','room','pad','excavator','roller'],
    aim:[0,1.25,0], eye:[7.8,5.6,17.2],
  },
  {
    id:'lander', category:'Spacecraft', title:'T1 lander', code:'T1', role:'First transport',
    summary:'Twin equipment trays and independent ramps put communications and power on the ground first. Each tray carries two technicians, two haulers, five micro rovers and four aerial scouts. The robots reach Earth through either station. Each station has independent power.',
    stats:{'Mission':'One-way descent','Core diameter':'4 m','Packed cargo':cargoKg.toLocaleString('en-US')+' kg','Spare allowance':(2500-cargoKg)+' kg','Fixed systems':'460 kg estimate','Solar wings':'2 × 10 m²'},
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
    summary:'R1-A and R1-B arrive separately ahead of T1. Each can send maps via an orbiter and exchange short messages directly with Earth during scheduled contacts. If wheel current rises while a rover stops advancing, halt it, flag the suspect soil and send the other rover around that area.',
    stats:{'Fleet':'2 × 1 t rovers','Drive':'Six wheels','Delivery':'Before T1','Mapping data':'UHF to either O1 orbiter','Direct to Earth':'Steerable X-band antenna','Command backup':'Low-gain X-band receiver'}, make:second=>survey(second),actions:['Inspect R1-B','Inspect R1-A'],
  },
  {
    id:'flyer', category:'Robots', title:'Aerial scout', code:'A1', role:'Short-range imaging',
    summary:'Coaxial rotors lift a camera beyond ridges and into inaccessible terrain. The flight team stays grounded during landing and radio deployment. Rotor motion is slowed for inspection.',
    stats:{'Rotor diameter':'1.25 m','Packed allocation':'20 kg','T1 inventory':inventory.flyer+' units','Earth link':'Local radio via T1-P or T1-B'}, make:()=>flyer(), actions:['Spin rotors','Stop rotors'],angle:[.48,.45,1],
  },
  {
    id:'biped', category:'Robots', title:'Biped technician', code:'B1', role:'Field maintenance',
    summary:'Two technicians share a carry fixture, with a second pair in reserve. Test coordinated lifts separately. A geology pick chips brittle rock or braces against debris. The hauler handles harder material.',
    stats:{'Height':'1.80 m','With cradle':'150 kg','T1 inventory':inventory.biped+' units','Trial lift limit':'2 kg','Earth link':'Local radio via T1-P or T1-B'},make:tool=>biped(tool), actions:['Equip rock pick','Stow rock pick'], angle:[.53,.1,1],
  },
  {
    id:'micro',category:'Robots',title:'Micro rover',code:'R2',role:'Route survey',
    summary:'A wheel-height stereo survey checks the path from the ramp to each radio site before the haulers roll down.',
    stats:{'Packed allocation':'20 kg','T1 inventory':inventory.micro+' units','Drive':'Four wheels','Earth link':'Local radio via T1-P or T1-B'},make:()=>micro(),
  },
  {
    id:'hauler',category:'Robots',title:'Service hauler',code:'H1',role:'Equipment deployment',
    summary:'The hauler tows a wheeled solar cassette, drives anchors and mates covered connectors. The skid carries its own weight. Once unhitched, its guarded rock tool reaches the surface for spot chipping.',
    stats:{'Packed allocation':'100 kg','Deck limit':'50 kg','Solar sled':'125 kg','T1 inventory':inventory.hauler+' units','Earth link':'Local radio via T1-P or T1-B'},
    make:state=>hauler(!state,state===2), actions:['Unhitch sled','Deploy rock tool','Stow and hitch'],angle:[1.15,.57,.72],
  },
  ...[false,true].map(isRoller=>({
    id:isRoller?'roller':'excavator',category:'Robots',title:isRoller?'Grading roller':'Drum excavator',code:isRoller?'G1':'E1',role:'Earthworks',
    summary:isRoller?'An adjustable blade spreads each 50 mm layer before the roller compacts it. Survey markers let the team measure settlement between passes.':'Opposed bucket drums balance digging forces in low gravity. Three machines haul fill for each working team.',
    stats:{'Packed allocation':'600 kg','Per heavy ship':isRoller?'1 unit':'3 units','Typical shift':'4 hours','Earth link':'Local radio via work site gateway'},make:()=>isRoller?roller():excavator(),angle:[1.07,.57,.85],
  })),
  ...[false,true].map(backup=>({
    id:backup?'backup':'primary',category:'Equipment',title:backup?'Earth terminal':'Relay station',code:backup?'T1-B':'T1-P',role:backup?'Backup X-band link':'Primary UHF link',
    summary:backup?'A tracking dish returns short emergency messages directly to Earth when the relay path fails. Separate batteries and controls protect against a shared failure.':'The primary terminal stores scout data between orbiter passes. Four anchored feet hold the mast steady while the insulated compartment keeps electronics warm.',
    stats:{'Station and skid':'170 kg','Protection':'Insulated hut','Power':'40 m² solar','Target return':backup?'9.6 kB / contact':'15.36 MB / sol'},
    make:()=>station(backup),
  })),
  {
    id:'solar',category:'Equipment',title:'Solar blankets',code:'PV',role:'Power generation',
    summary:'The two blankets sit on anchored folding trestles, tilted 8° with the centerline 62 cm above grade. Supports must fit the original kit allowance. Bring each circuit online independently, heat a battery from sunlight and verify the next night’s reserve before starting other loads.',
    stats:{'Area':'2 × 20 m²','Battery capacity':'10 kWh','Usable when warm':'7 kWh','Packed mass':'250 kg'},make:()=>array(),angle:[1,.78,.53],
  },
  {
    id:'beacon',category:'Equipment',title:'Ranging beacon',code:'NAV',role:'Local navigation',
    summary:'A folding tripod provides a fixed ranging point. Cross-check the local work area against rover imagery before extending traffic routes.',
    stats:{'System':'Local ranging','Masts per heavy ship':'4','Network':'Independent work zones'},make:()=>beacon(),
  },
  {
    id:'depot',category:'Equipment',title:'Service depot',code:'S1',role:'Robot protection',
    summary:'Close both end curtains, compress the edge seals and engage the latches to limit windblown dust. The depot stays unpressurized. The repair stall remains clear for recovery operations. Only critical spares need continuous heat.',
    stats:{'Footprint':'6 × 8 m','Sheltered parking':'5 machines','Repair stalls':'1','Kit allowance':'1.2 t'},make:closed=>depot(closed),actions:['Seal for storm','Open depot'],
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
  // Survey camera positions in the same terrain as both work sites.
  ...[
    ['plain','Open plain',[9,1.5,14],[7,.94,0],'From mast height, a shallow depression separates the working area from the far rim. Dust softens the distant rock layers.'],
    ['scatter','Boulder field',[-15.5,.85,-5.77],[-16.511,.1,-8.77],'Partly buried rocks cast short shadows across a patch of fine sand outside the landing area.'],
    ['ridge','Distant rim',[30,3,0],[44,2.25,0],'Look across the level ground to the eroded slopes on the far side of the plain.'],
    ['gravel','Gravel apron',[22.75,.92,11.25],[24.3,.14,8.878],'Dark fragments interrupt a layer of dusty tan soil at the edge of the field.'],
    ['ripples','Wind ripples',[13.7,.82,17.4],[14.64,.13,15.12],'Shallow streaks and rippled sand run between exposed shelves of rock.'],
    ['wheel','Wheel height',[-5,.43,13.8],[-4.29,.06,12.63],'A low view brings the smallest stones into relief. The pebbles are static throughout the deployment.'],
  ].map(([id,title,eye,aim,summary],i)=>({
    id,title,eye,aim,summary,category:'Terrain',role:'Arcadia Planitia',code:'View 0'+(i+1),
    stats:{Lighting:'Daylight','Eye height':eye[1]+' m',Location:'AP-1 concept'},
    terrain:true,layout:[],pins:[],
  })),
];

export const byId = new Map(catalogue.map(part=>[part.id,part]));

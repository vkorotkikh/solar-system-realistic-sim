import * as T from 'three';
import { batch } from '../battlecruiser-precursor/model.mjs';
import { batchSkiff } from './skiffPDC.mjs';
import { bindSkiffPDC } from './skiffMotion.mjs';
import { boardingRamp } from './embarkedCabin.mjs';
import { lander } from './bay.mjs';
import { dropshipInterior } from './dropshipInterior.mjs';
import { chariotFinishes } from './goliath/chariotFinish.mjs';
import { bakeLandingCrew } from './landingCrew.mjs';
import { landingStage, hoverHeight } from './landing.mjs';
import layout from './layout.json' with { type:'json' };

export const boatView = {
  title:'Chariot · Cabin cutaway', dir:[-1,0,0], at:[0,1.52,11.6], w:27.6, h:17.65,
  note:`Modeled load · ${layout.dropshipLengthM} m · ${layout.dropshipWidthM} m beam · ${layout.dropshipCrew} pilots abreast · ${layout.dropshipSeats} folding seats · ${layout.dropshipClamps} Goliath clamps`,
};
export const airframeView = {
  title:'Chariot · Airframe', dir:[-1,.37,.48], at:[0,1.3,11], w:33, h:20,
  note:'The roof PDC retracts. A remote 40 mm grenade launcher sits across the ramp from the forward gun.',
};
export const skiffPlanView = {
  title:'Chariot · Top view', dir:[0,1,.000001], at:[0,0,11], w:layout.dropshipWidthM+2.4, h:24.4,
  note:'Stern at top, ramp at bottom. The short 40 mm grenade launcher is on the starboard bow.',
};
export const mountView = {
  title:'Chariot · Retractable PDC', dir:[-1,.68,.82], at:[0,5.15,15.7], w:10.6, h:8.5,
  note:'The 3.02 m wide PDC rides a 3.41 m lift. The two covers open before the head rises.',
};
export const cabinView = {
  title:'Chariot · Marine cabin', dir:[.0003,.0009,-.04], at:[.05,hoverHeight-1.08,4.61],
  note:'A 3.62 m aisle narrows to 2.94 m at the airlock. Choose Climb to cockpit to enter the Earth mission at the aft ladder.',
};
export const kitView = {
  title:'Chariot · Mission lockers', dir:[0,0,.04], at:[0,hoverHeight-1.275,7.56],
  note:'Six sealed cases flank the cockpit ladder. Each of the twelve Marine seats has a strapped kit pack underneath.',
};
export const squadView = {
  title:'Chariot · Goliath Mk II', dir:[1.88,-.21,9.33], at:[.12,-2.27,21.5],
  note:'The first three Marines are on the ramp. The fourth covers the exit from inside the airlock.',
};
export const landingView = {
  title:'Chariot · Final approach', dir:[-16,-3.65,30], at:[0,1.85,12],
  note:'Four lift jets hold the craft just above the surface as the first Marines clear the ramp.',
};

// A deployment vignette and its inspection section share the same ramp,
// outer armor and landing gear. The closed cabin also fits the docked craft.
function cabin(open,loaded=true) {
  const group = new T.Group();
  group.name = 'Chariot · Crew and Marine cabin';
  dropshipInterior(group,open,loaded);
  if (open) {
    // Keep the clamped suits separate so their racks can stand empty
    // once all four Marines have moved onto the ramp and into the lock.
    const racks = new T.Group();
    racks.name = 'Stowed suits';
    for (const suit of group.getObjectsByProperty('name','Goliath')) racks.attach(suit);
    const paint = chariotFinishes();
    paint.bakeCabin(group);
    paint.bake(racks,false);
    group.add(racks);
  } else batch(group);
  return group;
}

export function dockedCabins(dropships, finish) {
  // The carrier cutaway already shows all twelve suits on D13.
  // A cutaway replaces the sealed flight hull so its batched ramp
  // cannot block the doorway. Damage mode keeps the original hull.
  let module;
  if (finish) {
    module = lander();
    boardingRamp(module);
    batchSkiff(module);
    module.traverse(finish);
    const interior = new T.Group();
    dropshipInterior(interior,true,false,undefined,{stowed:true});
    batch(interior);
    module.add(interior);
  } else {
    module = cabin(false,false);
  }
  const group = new T.Group();
  for (const drop of dropships) {
    const inside = module.clone();
    inside.name = drop.name + ' · Cabin';
    inside.position.copy(drop.position);
    inside.quaternion.copy(drop.quaternion);
    inside.scale.copy(drop.scale);
    group.add(inside);
  }
  group.scale.copy(dropships[0].parent.scale);
  return group;
}

export function chariotViews(finish) {
  const root = new T.Group();
  const craft = new T.Group();
  root.add(craft);
  // The airframe and plan show the sealed skiff. Landing and section
  // expose the airlock with gear down and the ramp on its stops.
  const flight = lander(), landed = lander(true);
  for (const hull of [flight,landed]) {
    hull.name = 'Chariot · Airframe';
    batchSkiff(hull);
    craft.add(hull);
  }
  const moveFlight = bindSkiffPDC(flight), moveLanded = bindSkiffPDC(landed);
  function movePDC(progress) {
    (flight.visible ? moveFlight : moveLanded)(progress);
  }
  const open = cabin(true);
  let site, crew;
  const ambient = new T.HemisphereLight();
  function sun(color,power,x,y,z) {
    const light = new T.DirectionalLight(color,power);
    light.target.position.z = 10;
    light.position.set(x,y,z+10);
    root.add(light, light.target);
    return light;
  }
  root.add(ambient);
  const key = sun(0xfff2de,3.9,-23,67,97);
  key.castShadow = true;
  key.shadow.mapSize.set(2048,2048);
  Object.assign(key.shadow.camera, {left:-17,right:17,top:17,bottom:-17,near:65,far:170});
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.radius = 4;
  key.shadow.normalBias = .025;
  key.shadow.bias = -.0001;
  const rim = sun(0xc1d9ff,2,97,54,-64);
  const fill = sun(0xffbd85,.6,0,-80,10);
  const cabinLights = new T.Group();
  for (const [x,y,z,color,power] of [[-2.07,-.59,7,0xff1611,11],[2.07,-.59,7,0xff1611,11],
    [0,-.54,11,0x6390ea,8],[0,-1,16,0xffefcf,22]]) {
    const lamp = new T.PointLight(color,power,6);
    lamp.position.set(x,y+hoverHeight,z);
    cabinLights.add(lamp);
  }
  root.add(cabinLights);
  function show(landing, inside, section) {
    landed.visible = landing || section;
    flight.visible = !landed.visible;
    cabinLights.visible = inside;
    open.getObjectByName('Stowed suits').visible = !landing || inside;
    if (landing && !site) {
      site = landingStage();
      root.add(site);
      crew = bakeLandingCrew();
      landed.add(crew);
      crew.traverse(finish);
    }
    if (site) {
      site.visible = landing;
      crew.visible = landing && !inside;
    }
    craft.position.y = landing ? hoverHeight : 0;
    ambient.color.set(landing ? 0xfff6ec : 0xdeecff);
    ambient.groundColor.set(landing ? 0xc89f7d : 0xb6c7dd);
    ambient.intensity = landing ? 1.4 : 1.7;
    key.position.set(...(landing ? [-23,67,107] : [-90,60,35]));
    rim.intensity = landing ? 2 : 1.2;
    fill.intensity = landing ? .6 : 1;
    if (inside) {
      ambient.color.setHex(0xc8d9ff);
      ambient.intensity = .53;
      fill.intensity = rim.intensity = .1;
    }
  }
  craft.traverse(finish);
  // The cabin already has close-up materials shared with Earth.
  landed.add(open);
  // The section plane bisects the roof PDC and the forward ramp.
  landed.traverse(mesh => {
    if (!mesh.isMesh || mesh.parent === open) return;
    mesh.material = mesh.material.clone();
    mesh.material.side = T.DoubleSide;
    mesh.material.shadowSide = T.FrontSide;
  });
  return { root, craft, show, movePDC };
}

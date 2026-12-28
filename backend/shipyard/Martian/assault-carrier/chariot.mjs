import * as T from 'three';
import { batch } from '../battlecruiser-precursor/model.mjs';
import { lander } from './bay.mjs';
import { dropshipInterior } from './dropshipInterior.mjs';
import { landingCrew } from './landingCrew.mjs';
import { landingStage, hoverHeight } from './landing.mjs';
import layout from './layout.json' with { type:'json' };

export const boatView = {
  title:'Chariot · Cabin cutaway', dir:[-1,0,0], at:[0,0,10], w:23, h:13.2,
  note:`Modeled load · ${layout.dropshipLengthM} m · ${layout.dropshipCrew} crew · ${layout.dropshipSeats} folding seats · ${layout.dropshipClamps} Goliath clamps`,
};
export const landingView = {
  title:'Chariot · Final approach', dir:[-11,-.33,26], at:[0,-.45,11],
  note:'Four lift jets hold the craft just above the surface as the first Marines clear the ramp.',
};

// A deployment vignette and its inspection section share the same ramp,
// outer armor and landing gear. The closed cabin also fits the docked craft.
function cabin(open,loaded=true) {
  const group = new T.Group();
  group.name = 'Chariot · Crew and Marine cabin';
  dropshipInterior(group,open,loaded);
  batch(group);
  return group;
}

export function dockedCabins(dropships) {
  // The carrier cutaway already shows all twelve suits on D13.
  const module = cabin(false,false);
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
  const craft = lander(true);
  craft.name = 'Chariot · Airframe';
  batch(craft,20,24);
  const closed = cabin(false);
  craft.add(closed);
  root.add(craft);
  let site, crew, open;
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
  function show(landing) {
    if (landing && !site) {
      site = landingStage();
      root.add(site);
      open = cabin(true);
      crew = landingCrew();
      crew.name = 'Disembarking Marines';
      batch(crew);
      craft.add(open,crew);
      crew.traverse(finish);
      open.traverse(finish);
    }
    if (site) site.visible = open.visible = crew.visible = landing;
    craft.position.y = landing ? hoverHeight : 0;
    closed.visible = !landing;
    ambient.color.set(landing ? 0xfff6ec : 0xdeecff);
    ambient.groundColor.set(landing ? 0xc89f7d : 0xb6c7dd);
    ambient.intensity = landing ? 1.4 : 1.7;
    key.position.set(...(landing ? [-23,67,107] : [-90,60,35]));
    rim.intensity = landing ? 2 : 1.2;
    fill.intensity = landing ? .6 : 1;
  }
  craft.traverse(finish);
  // The section plane bisects both gun mounts and the forward ramp.
  for (const mesh of craft.children) {
    if (!mesh.isMesh) continue;
    mesh.material = mesh.material.clone();
    mesh.material.side = T.DoubleSide;
    mesh.material.shadowSide = T.FrontSide;
  }
  return { root, craft, show };
}

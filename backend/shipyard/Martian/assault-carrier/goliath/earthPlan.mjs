import { aftDoor, landingRamp, marineCell, rampDoor, touchdownY } from '../dropshipHull.mjs';
import layout from '../layout.json' with { type:'json' };

// The model's +Z points down the approach and its +Y becomes world +Z.
export const toeY = 20;
export const hingeY = toeY+landingRamp.run;
export const sternY = hingeY+landingRamp.z;
const cabinEnd = sternY-marineCell.aft;
const deck = landingRamp.y-touchdownY;
const rampHalfWidth = 1.96; // Clear of the extension runners.

export function skiffFloor(x,y) {
  if (!Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x)>rampHalfWidth || y>cabinEnd) return 0;
  if (y>=hingeY) return deck;
  if (y>=toeY) return deck-landingRamp.drop*(hingeY-y)/landingRamp.run;
  // Roll over the last 13 cm step in one boot length.
  return (deck-landingRamp.drop)*Math.max(0,1-(toeY-y)/.25);
}

function chariot(panel,ceiling) {
  const beam = layout.dropshipWidthM/2;
  const nose = sternY-layout.dropshipLengthM+.14;
  for (const side of [-1,1]) {
    // The boarding aisle is wide enough for two suits, narrowing only at
    // the two pressure door jambs. The lift bays taper towards each end.
    function bank(inner,outer,front,back,height=6.49) {
      panel('skiff',side*(inner+outer)/2,(front+back)/2,(outer-inner)/2,(back-front)/2,height);
    }
    bank(1.81,beam,hingeY,cabinEnd);
    bank(2.25,beam-3,nose,hingeY);
    bank(beam-3,beam-.8,nose+1.25,hingeY);
    bank(beam-3,beam,cabinEnd,sternY-1.5);
    for (const z of [rampDoor,aftDoor]) {
      const y = sternY-z;
      bank(1.47,1.81,y-.19,y+.19,deck+2.42);
    }
    for (let i=0;i<4;i++) {
      const step = landingRamp.run/4, y = toeY+i*step;
      bank(rampHalfWidth,2.25,y,y+step,skiffFloor(0,y+step/2)+.14);
    }
  }
  panel('skiff',0,(cabinEnd+sternY)/2,beam-3,(sternY-cabinEnd)/2,7.65);

  // Keep the deck, overhead and ramp solid to sightlines and rounds
  // without putting a walking obstacle in the middle of the aisle.
  const roof = {x:0,y:(hingeY+cabinEnd)/2,hx:1.81,hy:(cabinEnd-hingeY)/2,minZ:deck+2.42,height:ceiling};
  const ramp = {x:0,y:hingeY,hx:2.25,hy:.08,height:ceiling,open:true};
  const tracePanels = [roof,ramp,{x:0,y:roof.y,hx:roof.hx,hy:roof.hy,height:deck}];
  const step = landingRamp.run/12;
  for (let i=0;i<12;i++) {
    const y = toeY+(i+.5)*step;
    tracePanels.push({x:0,y,hx:rampHalfWidth,hy:step/2,height:skiffFloor(0,y)});
  }
  return {roof,ramp,tracePanels};
}

// Metres, Z up. The approach faces -Y, with +X on the operator's left.
export function earthPlan() {
  const bounds = {minX:-20,maxX:20,minY:-48,maxY:48,ceiling:12};
  const panels = [];
  function panel(kind,x,y,hx,hy,height=5.6) {
    const solid = {kind,x,y,hx,hy,height,angle:0};
    panels.push(solid);
    return solid;
  }

  // The whole 4.2 m central approach stays clear. Stagger the two blast
  // screens so the plaza sentry is visible but the flank patrols are hidden.
  panel('armor',-4.5,15,2.4,.26,2.25);
  panel('armor',4.65,12.5,2.45,.26,2.25);
  const halfGate = 2.1, wallX = (bounds.maxX+halfGate)/2;
  for (const side of [-1,1]) {
    panel('planter',side*11.5,13.75,1.1,2.2,.75);
    panel('planter',side*11.5,4.5,1.1,2.2,.75);
    panel('barrier',side*16,8.8,1.9,.38,1.2);
    panel('barrier',side*4.75,4,2.45,.38,1.57);
    panel('wall',side*wallX,0,wallX-halfGate,.26);
  }
  const gate = panel('gate',0,0,halfGate,.26);
  gate.open = false;

  // Security lobby. The reception wall splits the route into twin portals,
  // each with a choice of the central hall or a loop through dispatch.
  panel('console',0,-9,3.6,.72,1.24);
  panel('wall',0,-15.5,7.5,.18);
  for (const side of [-1,1]) {
    panel('armor',side*6.5,-5.5,.32,2.15,2.45);
    panel('console',side*14.5,-5.7,2.7,.62,1.06);
    panel('armor',side*13,-11.25,2.4,.26,1.62);
    panel('wall',side*15.5,-15.5,4.5,.18);

    // Offices have an open cross aisle at both ends of the desk banks.
    panel('wall',side*8.75,-25.25,.18,4.75);
    panel('console',side*14.25,-21.5,2.55,.72,1.12);
    panel('console',side*14.25,-28,2.55,.72,1.12);
    panel('armor',side*16.25,-24.75,1.5,.19,1.65);
    panel('wall',side*7.5,-34.5,4.9,.18);
    panel('wall',side*17.8,-34.5,2.2,.18);
  }
  panel('wall',1.25,-22.25,4.1,.18);
  panel('armor',-3,-28.25,2.25,.28,2.3);
  panel('console',3.75,-29.25,2.4,.65,1.17);

  // Rear command room. Side entries lead around the operations table.
  panel('console',0,-41,3.6,1.5,1.16);
  panel('armor',-8.5,-39.5,.3,2.35,2.35);
  panel('console',-14.5,-43,2.5,.7,1.12);
  panel('armor',11,-40,3.1,.27,1.65);
  panel('console',11,-44,3.1,.7,1.12);

  const skiff = chariot(panel,bounds.ceiling);
  for (const side of [-1,1]) {
    panel('barrier',side*14,27,2.1,.38,1.2);
    panel('planter',side*16.6,39,1.1,2.2,.75);
  }

  return {
    kind:'earth', deck:1, title:'UNN Directorate',
    bounds, ...skiff,
    insertion:{x:-.65,y:hingeY+8},
    wing:{x:.02,y:hingeY+5.25},
    defenseLimitY:toeY-.4,
    spawn:{x:0,y:19},
    starts:[
      {x:1.25,y:9}, {x:-8.25,y:7.75}, {x:8.5,y:1.9},
      {x:-1.5,y:-10.9}, {x:9.5,y:-7.5},
      {x:-12.5,y:-23}, {x:11,y:-26}, {x:2,y:-44.25},
    ],
    panels,gate,exit:null,
  };
}

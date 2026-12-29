// Metres, Z up. The approach faces -Y, with +X on the operator's left.
export function earthPlan() {
  const bounds = {minX:-20,maxX:20,minY:-48,maxY:22,ceiling:12};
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

  return {
    kind:'earth', deck:1, title:'UNN Directorate',
    bounds,
    spawn:{x:0,y:19},
    starts:[
      {x:1.25,y:9}, {x:-8.25,y:7.75}, {x:8.5,y:1.9},
      {x:-1.5,y:-10.9}, {x:9.5,y:-7.5},
      {x:-12.5,y:-23}, {x:11,y:-26}, {x:2,y:-44.25},
    ],
    panels,gate,exit:null,
  };
}

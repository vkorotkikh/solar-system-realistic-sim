// Metres, Z up. The breach and both arrivals look down -Y.
const ceiling = 5.6;
function panel(kind,x,y,hx,hy,height=ceiling) {
  return {x,y,hx,hy,height,angle:0,kind};
}
function across(y,minX,maxX) {
  return panel('wall',(minX+maxX)/2,y,(maxX-minX)/2,.2);
}
function along(x,minY,maxY) {
  return panel('wall',x,(minY+maxY)/2,.2,(maxY-minY)/2);
}

function receiving() {
  // The blast through the target hull is the only way out of the pod.
  // The collar sits against the hull at 7 m. A closed lock blocks the full
  // throat up to the armored leaves on the troop compartment side.
  const collar = {x:0,y:7,hx:1.6,hy:.2,height:ceiling,clearance:2.50};
  const gate = {...panel('gate',0,7.5,collar.hx,.7),collar,open:false};
  const corridor = {halfWidth:3.2,minY:-9.2,maxY:gate.y-gate.hy,ceiling:3.45};
  const cabin = {halfWidth:1.19,minY:8.54,maxY:13.66,ceiling:2.76};
  const {halfWidth,minY,maxY} = corridor;
  const panels = [gate,panel('pod',0,cabin.maxY+.17,halfWidth,.17)];
  // Fill the space outboard of the collar and cabin lining all the way
  // to the hull. Both freight doors open onto the far crossway.
  function sides(kind,inner,outer,front,aft) {
    for (const side of [-1,1]) {
      panels.push(panel(kind,side*(inner+outer)/2,(front+aft)/2,(outer-inner)/2,(aft-front)/2));
    }
  }
  sides('wall',halfWidth,17,minY,14);
  sides('pod',gate.hx,halfWidth,maxY,cabin.minY);
  // The two racks leave a clear central lane even with eight boot bars down.
  sides('pod',cabin.halfWidth,halfWidth,cabin.minY,cabin.maxY);
  // The suit and shots share these overheads. Opening the gate removes
  // the leaves but keeps the low tunnel between the pod and corridor.
  function deckhead(hx,front,aft,minZ) {
    return {...panel('deckhead',0,(front+aft)/2,hx,(aft-front)/2),minZ};
  }
  const tracePanels = [
    deckhead(gate.hx,maxY,cabin.minY,collar.clearance),
    deckhead(halfWidth,minY,maxY,corridor.ceiling),
    deckhead(cabin.halfWidth,cabin.minY,cabin.maxY,cabin.ceiling),
  ];
  panels.push(
    // The first pallet shields a crouching boarder. Leave a clear
    // dismount on both sides of the breach and stagger the firing posts.
    panel('crate',1,2.3,2.2,.8,1.65),
    panel('armor',-1.95,-1.1,1.25,.5,2.7),
    panel('barrier',2.1,-6.5,1.1,.3,1.55),

    // Two loading doors lead into long pallet aisles. Stagger the next
    // set of doors so the far lift cannot be covered from the pod.
    across(-14,-17,-8), across(-14,-3.5,3.5), across(-14,8,17),
    panel('crate',-11,-21,2.4,3.8,3.6),
    panel('crate',-2,-18.25,2.1,1.6,1.65),
    panel('crate',2.5,-24,1.5,2.3,3.6),
    panel('crate',10,-21,1.6,3.8,2.7),
    across(-29,-17,-13), across(-29,-9,-2.5), across(-29,2.5,17),
    panel('barrier',-3.5,-34,2.5,.35,1.55),
    panel('crate',-11,-38,2.4,2,2.8),
    panel('console',6,-34,2.1,.65,1.3),
    panel('crate',12,-39,2,2,1.45),
  );
  return {
    title:'Receiving & Freight', panels, gate, corridor, tracePanels, wing:{x:.63,y:9.42},
    defenseLimitY:maxY-.6, // The watch can hold the threshold without entering the pod.
    starts:[
      {x:-.55,y:-3.15},{x:1.8,y:-5.5},{x:-2.1,y:-6.4},{x:0,y:-7.9},
      {x:4,y:-20},{x:-3.5,y:-24},{x:3,y:-36},
    ],
  };
}

function habitation() {
  // Alternating screens interrupt the main passage. Both side rooms have
  // three entrances so a team can flank through the beds and rejoin it.
  const panels = [
    panel('barrier',-1,4,2.4,.3,1.65),
    panel('armor',2.75,-5,2.55,.35,3.1),
    panel('console',-3.3,-10,2,.65,1.35),
    panel('armor',-2.75,-16,2.55,.35,3.1),
    across(-22,-17,-10), across(-22,-5.5,5.5), across(-22,10,17),
    // Treatment station and mess beyond the cross passage.
    along(-5.5,-28,-22.2),
    panel('console',-11.5,-30,2.5,.75,1.3),
    panel('armor',-8.5,-35,3,.35,2.7),
    panel('console',.5,-28,2.5,.8,1.3),
    panel('barrier',1,-33,2.5,.35,1.6),
    along(6,-36,-29),
    panel('console',11.5,-28,2,.85,1.1),
    panel('console',11.5,-34,2,.85,1.1),
    panel('crate',12,-40,1.8,1.3,1.6),
  ];
  for (const side of [-1,1]) {
    panels.push(along(side*5.5,-5,2),along(side*5.5,-17,-9));
    for (const y of [0,-5,-10,-15]) {
      panels.push(panel('console',side*10,y,1.25,.675,1.05));
    }
    panels.push(panel('armor',side*11,6,3,.4,3.1));
    panels.push(panel('crate',side*12,10.5,1.75,1.2,1.65));
  }
  return {
    title:'Habitation & Medical', panels, gate:null,
    starts:[{x:-1,y:-4},{x:12,y:-12.5},{x:-8,y:-12},{x:3,y:-19},{x:-9,y:-32},{x:10,y:-37}],
  };
}

function command() {
  // A central plot ringed by operator stations and four armoured risers.
  // Two outboard passages bypass the floor and meet behind the video wall.
  const panels = [
    panel('barrier',0,4,2.5,.35,1.65),
    panel('console',0,-16,3.5,2.6,1.15),
    across(-29,-7,7),
    panel('console',0,-25,3,.8,1.35),
    panel('armor',-3,-35,2.5,.45,2.8),
    panel('console',4,-38,2.2,.75,1.35),
  ];
  for (const side of [-1,1]) {
    panels.push(
      across(1,side*8-4.5,side*8+4.5),
      along(side*12.3,-9,.8),
      panel('console',side*8,6,2,.7,1.25),
      panel('console',side*5.5,-4,1.8,.8,1.25),
      panel('armor',side*7.5,-9,1,1),
      panel('console',side*8.5,-16,.8,2.5,1.4),
      panel('armor',side*7.5,-23,1,1),
      along(side*12.3,-32,-20),
      panel('console',side*11,-37,1.8,.75,1.35),
    );
  }
  return {
    title:'Combat Information Center', panels, gate:null,
    starts:[{x:0,y:-6},{x:-9,y:-12},{x:10.5,y:-20.5},{x:9,y:-26.5},{x:-9.5,y:-30},{x:1,y:-34.5}],
  };
}

export function shipPlan(deck=1) {
  if (deck!==2 && deck!==3) deck = 1;
  const layout = deck===1 ? receiving() : deck===2 ? habitation() : command();
  const exit = deck===3 ? null : {x:0,y:-41};
  for (const side of [-1,1]) {
    if (deck!==1) layout.panels.push(along(side*3.4,8,14));
    if (exit) layout.panels.push(along(side*3.4,-44,-38));
  }
  return {
    kind:'ship', deck, ...layout, spawn:{x:0,y:deck===1 ? 12.64 : 11}, exit,
    bounds:{minX:-17,maxX:17,minY:-44,maxY:14,ceiling},
  };
}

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
  const gate = {...panel('gate',0,7,1.6,.2),open:false};
  const panels = [
    // Include the folded seats, pressure bottles and moving clamp travel
    // within the lining so a leaning visor stays clear of the fittings.
    panel('pod',-2.52,10.4,.38,3.6), panel('pod',-1.87,7.22,.27,.42), gate,
    panel('pod',1.87,7.22,.27,.42), panel('pod',2.52,10.4,.38,3.6),
    panel('pod',0,13.83,2.14,.17),

    // Receiving apron. A pallet shields a crouching boarder.
    panel('crate',.7,2.5,2,.8,1.65),
    panel('crate',-11,8,2.6,3.5,3.6),
    panel('crate',11,8,2.6,3.5,2.7),
    panel('crate',-6,-.5,1.2,2.6,2.8),
    panel('crate',7,-1.5,1.4,3,3.6),
    panel('console',-13,-5,1.5,.6,1.35),
    panel('crate',12,-8,2.2,2,1.6),
    panel('barrier',-3,-8,2.1,.3,1.55),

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
  ];
  return {
    title:'Receiving & Freight', panels, gate, wing:{x:.67,y:8.55},
    starts:[{x:.4,y:-8},{x:-10,y:-3},{x:4,y:-20},{x:-3.5,y:-24},{x:3,y:-36}],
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
    kind:'ship', deck, ...layout, spawn:{x:0,y:11}, exit,
    bounds:{minX:-17,maxX:17,minY:-44,maxY:14,ceiling},
  };
}

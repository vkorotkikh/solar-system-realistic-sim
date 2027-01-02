import { bay } from '../boardingBay.mjs';
import { podThroat } from './shipPlan.mjs';

// A separate, full-scale course. Share the pod clearances with Ship and the
// room footprints with the cutaway. The lift returns to the same XY on every
// floor. The fourth storey is the undercroft, outside the firing lanes.
const ceiling = 3.65;
const lift = {x:0,y:-15.7};
function panel(kind,x,y,hx,hy,height=ceiling) {
  return {kind,x,y,hx,hy,height,angle:0};
}

function entry(panels) {
  const {gate,cabin} = podThroat();
  gate.height = gate.collar.height = ceiling;
  const airlock = {...panel('pod',0,13.83,1.19,.16),open:true};
  panels.push(gate,airlock);
  const {halfWidth,front,maxY} = bay;
  // The landing and the pod share a flush sill. Both have guard rails
  // backed by collision, so the squad cannot enter the service pit.
  for (const s of [-1,1]) {
    for (const [width,a,b] of [[gate.hx,front,cabin.minY],[cabin.halfWidth,cabin.minY,maxY]]) {
      panels.push(panel('pod',s*(halfWidth+width)/2,(a+b)/2,(halfWidth-width)/2,(b-a)/2));
    }
  }
  const overhead = (width,a,b,minZ)=>({...panel('deckhead',0,(a+b)/2,width,(b-a)/2),minZ});
  return {
    gate, airlock, wing:{x:.63,y:9.42}, insertion:{x:0,y:23.6},
    corridor:{halfWidth,minY:1.3,maxY:front,ceiling}, defenseLimitY:front-.6,
    tracePanels:[overhead(gate.hx,front,cabin.minY,gate.collar.clearance),
      overhead(cabin.halfWidth,cabin.minY,14,cabin.ceiling)],
  };
}

export function trainerPlan(deck=1) {
  if (deck!==2 && deck!==3) deck=1;
  const {halfWidth:w,minY,front} = bay;
  const maxY = deck===1 ? bay.maxY : front;
  const panels = [];
  const wall = (x,y,hx,hy) => panels.push(panel('wall',x,y,hx,hy));
  const screen = (x,y,hx,hy,height=1.6) => panels.push(panel('barrier',x,y,hx,hy,height));
  const desk = (x,y,hx,hy) => panels.push(panel('console',x,y,hx,hy,1.15));
  for (const sign of [-1,1]) {
    wall(sign*2.42,lift.y,.08,2.3);
    wall(sign*1.99,-13.48,.35,.08);
  }
  // Every compartment has two ways past the main obstruction and a
  // cross-lane before the next one. Keep lift doors free on all decks.
  let posts;
  if (deck===1) {
    screen(0,3.62,1.14,.26,1.48);
    wall(0,1.1,2.53,.18);
    wall(0,-2.2,.17,1.97);
    desk(-4.2,-3.15,.75,1.4);
    screen(3.9,-2.1,1.05,.32);
    wall(-2.7,-6,2.3,.18);
    screen(2.74,-7.52,1.32,.37);
    desk(-2.08,-9.27,1.37,.53);
    screen(1.46,-11.5,1.35,.29);
    posts = [[-3.38,2.45],[3.53,2.7],[-2.8,-4.8],[2.2,-5.3],[-3.7,-11.9]];
  } else if (deck===2) {
    desk(-1.3,-10.15,1.35,.56);
    wall(2.98,-7.85,2.02,.18);
    for (const s of [-1,1]) {
      desk(s*4.3,-4.75,.63,1.8);
      desk(s*4.3,3.5,.63,1.8);
    }
    screen(-1.55,-4.5,.34,1.55);
    wall(-2.84,-1.4,2.16,.18);
    screen(2.78,.03,1.46,.33);
    desk(.02,3.85,1.37,.7);
    posts = [[-3.9,-7.7],[1.73,-5.17],[-2.14,1.05],[2.36,4.67]];
  } else {
    screen(.1,-10.33,1.56,.26,1.7);
    wall(-3.32,-8.4,1.68,.18);
    wall(3.32,-8.4,1.68,.18);
    // A staggered inner bulkhead shields the command table from the lift.
    wall(0,-4.72,2.02,.16);
    for (const s of [-1,1]) {
      desk(3.94*s,-1.77,.73,1.49);
      screen(2.29*s,2.54,.32,1.12);
    }
    desk(0,-.71,1.51,1.2);
    desk(0,5.33,2.26,.49);
    posts = [[-.85,-6.19],[2.75,-6.1],[-1.11,3.25],[3.61,4.81],[.83,1.22]];
  }
  return {
    kind:'ship', trainer:true, deck, panels,
    title:['Hull watch','Sickbay','Command'][deck-1],
    spawn:{x:0,y:deck===1 ? 12.64 : -14.7}, exit:deck<3 ? {...lift} : null,
    starts:posts.map(([x,y])=>({x,y})),
    bounds:{minX:-w,maxX:w,minY,maxY,ceiling},
    ...(deck===1 ? entry(panels) : {}),
  };
}

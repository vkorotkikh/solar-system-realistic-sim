import { block, drum, loft } from '../battlecruiser-precursor/forms.mjs';
import { banks, potable } from './freshwaterLayout.mjs';
import { dorsalOpenings } from './dorsalLayout.mjs';
import { supportPaint } from './lifeSupport.mjs';
import layout from './layout.json' with { type: 'json' };

export const localLevels = [...layout.crewDecks, layout.messDeck, layout.infirmaryDeck,
  ...layout.troopDecks, ...layout.watchDecks];
export { potable };
const aft = 86.2, pitch = 10.68, bays = 8;

// Take the two D08 pump discharges through the pressure wall into
// separate potable mains outboard of the low air returns.
function potableMains(g) {
  const { x, y, height, radius } = potable;
  const wall = 14.56;
  for (const side of [-1,1]) {
    const u = x*side;
    const taps = banks.filter(b => b.side===side).map(b => b.stationM-layout.deckOffsetM);
    const levels = [...taps,...localLevels.map(z => z+height)];
    const start = Math.min(...levels), end = Math.max(...levels);
    drum(g,'steel',u,y,(start+end)/2,radius,end-start,10).material = supportPaint('water');
    // Only the starboard main has a branch into the D09 standby plant.
    const branches = [layout.lifeSupportDeck,...localLevels];
    if (side > 0) branches.push(layout.bridgeDeck);
    for (const floor of branches) {
      const z = floor+height;
      const branch = drum(g,'steel',u,(y+wall)/2,z,radius,y-wall,10);
      branch.rotation.x = Math.PI/2;
      branch.material = supportPaint('water');
      drum(g,'edge',u,y,z,.11,.24,10);
      drum(g,'steel',u,14.935,z,.142,.09,10).rotation.x = Math.PI/2;
    }
  }
}

// Individual branches run outboard in the gap between the pressure
// wall and the air ducts. Each shutoff sits inboard of its tank frame.
export function freshwaterFeed(g) {
  const { y, radius } = potable;
  for (const {side,stationM,x} of banks) {
    const z = stationM-layout.deckOffsetM;
    function barrel(finish,u,r,length) {
      const part = drum(g,'steel',u,y,z,r,length,12);
      part.rotation.y = Math.PI/2;
      part.material = supportPaint(finish);
    }
    const main = side*potable.x;
    barrel('water',(main+x)/2,radius,Math.abs(x-main));
    drum(g,'steel',main,y,z,.128,.276,12);
    drum(g,'steel',x,y,z,.12,.234,12);
    for (const u of [main+side*.28,x-side*.29]) barrel('edge',u,.113,.092);

    // The motor and position flag face the bow, behind the inspection cut.
    const valve = side*13.4;
    barrel('steel',valve,.153,.438);
    for (const dx of [-.228,.228]) barrel('edge',valve+dx,.179,.082);
    drum(g,'edge',valve,y+.215,z-.074,.086,.253,12).rotation.x = Math.PI/2;
    block(g,'slate',valve,y+.48,z-.26,.343,.349,.392);
    block(g,'oxide',valve+side*.191,y+.458,z-.26,.051,.27,.284);
    block(g,'black',valve,y+.48,z-.053,.242,.216,.036);
    block(g,'ion',valve,y+.48,z-.031,.176,.047,.016);
  }
}

// Motor, damper vanes and a retaining hoop are visible through the
// transverse inspection cut. Leave the sleeve and hoop open at both ends.
function damper(g,x,z) {
  drum(g,'steel',x,18.35,z,1.26,.24,16);
  drum(g,'edge',x,18.35,z+.16,1.28,.22,16,1.28,true);
  for (let j=0; j<10; j++) {
    const a = Math.PI*j/5;
    block(g,'plate',x+.77*Math.cos(a),18.35+.77*Math.sin(a),z+.18,.91,.19,.11,a+.18);
  }
  drum(g,'black',x,18.35,z+.23,.44,.22,12);
  drum(g,'edge',x,18.35,z+.33,.32,.14,12);
}

// Deck coordinates in metres. Two isolated air paths on each side of
// the pressure hull. The outer tiles float above the inner splinter deck.
export function airDistribution(g) {
  potableMains(g);
  // Cut only the center strip of the partition and liners where the two
  // pairs of pressure sleeves pass between the supply ducts.
  function panel(finish,x,y,z,width,depth,length) {
    const left = x-width/2, right = x+width/2;
    const start = z-length/2, end = z+length/2;
    const tile = (a,b,low,high) => {
      if (b>a && high>low) block(g,finish,(a+b)/2,y,(low+high)/2,b-a,depth,high-low);
    };
    let cursor = start;
    for (const { halfWidth, aft, fore } of dorsalOpenings) {
      if (fore<=start || aft>=end || right<=-halfWidth || left>=halfWidth) continue;
      const low = Math.max(start,aft), high = Math.min(end,fore);
      tile(left,right,cursor,low);
      tile(left,-halfWidth,low,high);
      tile(halfWidth,right,low,high);
      cursor = high;
    }
    tile(left,right,cursor,end);
  }
  for (let i = 0; i <= bays; i++) {
    const bulkhead = aft + i * pitch;
    panel('steel',0,18.37,bulkhead,29.6,3.88,.14);
    if (i === bays) break;
    const z = bulkhead + pitch / 2;
    panel('slate',0,20.41,z,29.6,.2,pitch);
    for (const side of [-1,1]) {
      for (const row of [0,1]) {
        const x = side*(3.7+row*7.4);
        panel('plate',x,20.91,z,7.34,.24,pitch-.08);
        for (const end of [-1,1]) panel('black',x,20.65,z+end*4.72,6.4,.28,.15);
      }
      // Inboard supply and outboard return. Show a damper and separate
      // heat exchanger per branch, with space for pulling the cassettes.
      for (const [x,finish] of [[4.6,'ion'],[10.8,'hot']]) {
        const u = side*x;
        drum(g,'black',u,18.35,z,1.35,pitch-.14,16,1.35,true);
        damper(g,u,z+1.58);
        for (const d of [-4.2,-1.4,1.4,4.2]) {
          drum(g,'edge',u,18.35,z+d,1.45,.18,16,1.45,true);
        }
        loft(g,'steel',[-1.34,-1,1,1.34].map(d => {
          const r = Math.abs(d)>1 ? 1.43 : 1.72;
          return [z+d,u,18.35,r,r,.51];
        }));
        for (let j=-3; j<=3; j++) block(g,'plate',u,18.35,z+.28*j,3.56,2.36,.14);
        block(g,finish,u-side*1.8,18.35,z,.05,.13,1.74);
        drum(g,'oxide',u-side*2.05,19.6,z,.13,pitch-.14,8);
      }
      for (const [x,finish] of [[4.6,'edge'],[6.2,'slate']]) {
        block(g,finish,side*x,16.64,z,1.24,1,1.37);
      }
      block(g,'slate',side*8.8,17.06,z,4.1,.76,1.37);
    }
  }
}

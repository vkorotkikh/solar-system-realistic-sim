import { CylinderGeometry, Group, TorusGeometry } from 'three';
import { block, loft } from '../battlecruiser-precursor/forms.mjs';
import layout from './layout.json' with { type: 'json' };

const sides = [-1,1], deck = layout.infirmaryDeck;
const face = loft(new Group(), 'steel', [
  [-.5,0,0,.5,.5,.075], [.29,0,0,.5,.5,.075], [.5,0,0,.479,.479,.075],
]).geometry.rotateX(-Math.PI/2);
const disc = new CylinderGeometry(1,1,1,24);
const rim = new TorusGeometry(.569,.047,6,32).rotateX(Math.PI/2);
const wheel = new TorusGeometry(.224,.022,6,24).rotateX(Math.PI/2);

// The partitions meet the inside faces of the existing duct risers.
// Recess the split doors so a stretcher can turn outside the entrance.
function enclosure(box, trim) {
  box('slate',0,-14.12,1.88,5.66,.16,3.76);
  box('steel',0,-7.23,3.18,3.44,.2,1.16);
  trim('slate',0,-7.11,3.04,2.83,.04,.47,face);
  trim('lamp',0,-7.118,2.681,1.96,.032,.058);
  trim('black',0,-7.117,3.468,2.87,.031,.232);
  for (const z of [3.405,3.468,3.531]) trim('edge',0,-7.09,z,2.77,.04,.026);
  box('edge',0,-7.23,.011,2,.212,.022);
  box('sea',0,-7.23,.026,2,.097,.008);

  for (const s of sides) {
    box('plate',s*2.75,-10.31,1.88,.16,7.46,3.76);
    box('steel',s*2.195,-6.955,1.88,.95,.75,3.76);
    // Pass-through supply hatches flank the entrance. The return face
    // carries a continuous rub strip on the scanner and recovery sides.
    const x = s*2.195;
    trim('enamel',x,-6.55,1.437,.831,.066,2.638,face);
    trim('sea',x,-6.503,1.58,.724,.043,.808,face);
    trim('enamel',x,-6.478,1.58,.48,.01,.151);
    trim('enamel',x,-6.477,1.58,.151,.012,.48);
    trim('steel',x,-6.488,1.042,.584,.075,.058);
    for (const h of [.323,.395,.467]) trim('slate',x,-6.514,h,.546,.012,.039);
    trim('steel',x,-7.347,1.407,.821,.035,1.239);
    trim('enamel',x,-7.377,1.407,.743,.026,1.152);
    trim('sea',x,-7.394,1.738,.694,.009,.127);
    trim('edge',x,-7.411,1.148,.563,.046,.063);
    trim('enamel',s*2.845,-9.37,1.49,.038,5.238,2.746);
    trim('sea',s*2.872,-9.37,1.113,.022,5.238,.203);
    trim('edge',s*2.876,-9.37,.232,.047,5.238,.131);

    // Each pair of leaves nests in its own pocket, leaving a 2 m opening.
    box('steel',s*1.36,-7.28,1.3,.72,.1,2.6);
    box('enamel',s*1.38,-7.18,1.3,.626,.1,2.6);
    trim('amber',s*1.034,-7.216,1.3,.05,.036,2.6);
    trim('black',s*1.38,-7.111,1.737,.511,.041,.711,face);
    trim('foam',s*1.38,-7.084,1.737,.452,.022,.652,face);
    trim('sea',s*1.38,-7.109,1.122,.612,.046,.217);
    trim('edge',s*1.38,-7.109,.238,.612,.046,.247);
    trim('ion',s*1.38,-7.121,2.345,.455,.023,.039);
    trim('sea',s*1.36,-7.34,1.122,.691,.023,.217);
  }
}

// Two independent chambers. Each pressure door closes on a raised gasket.
// The hub, three spokes and rim sit forward of the retaining dogs.
function sterilizers(box, trim) {
  // Carry the chamber housing back to the service wall behind the drums.
  box('slate',0,-13.12,1.55,5.34,1.84,3.1);
  box('steel',0,-12.094,2.83,5.28,.212,.506);
  trim('slate',0,-11.974,2.83,2.69,.028,.39,face);
  // A flush drain spans both loading positions, clear of the side benches.
  box('edge',0,-11.44,.008,3.13,.19,.016);
  trim('black',0,-11.44,.017,3.08,.143,.003);
  for (let i=-17;i<=17;i++) trim('steel',i*.087,-11.44,.021,.047,.146,.006);
  for (const s of sides) {
    const x = s*.89;
    box('enamel',s*1.321,-12.117,1.332,2.61,.166,2.447,face);
    box('steel',x,-11.994,1.406,.766,.088,.766,disc);
    box('black',x,-11.931,1.406,.676,.048,.676,disc);
    box('edge',x,-11.871,1.406,.584,.086,.584,disc);
    trim('steel',x,-11.833,1.406,1,1,1,rim);
    trim('plate',x,-11.816,1.406,.488,.038,.488,disc);
    box('steel',x,-11.718,1.406,.119,.169,.119,disc);
    box('oxide',x,-11.649,1.406,1,1,1,wheel);
    for (let i=0;i<3;i++) {
      const a = i*2*Math.PI/3;
      trim('oxide',x+.124*Math.cos(a),-11.649,1.406+.124*Math.sin(a),.207,.036,.032).rotation.y = -a;
    }
    trim('edge',x,-11.622,1.406,.072,.032,.072,disc);
    for (let i=0;i<8;i++) {
      const a = (i+.5)*Math.PI/4;
      const u = x+.648*Math.cos(a), h = 1.406+.648*Math.sin(a);
      trim('steel',u,-11.881,h,.182,.148,.092).rotation.y = -a;
      trim('edge',u,-11.801,h,.029,.017,.029,disc);
    }

    // Pressure dial and cycle indicator beside the chamber.
    const u = s*2.149;
    trim('sea',u,-11.992,1.398,.704,.101,1.71,face);
    trim('black',u,-11.91,1.825,.223,.071,.223,disc);
    trim('enamel',u,-11.868,1.825,.184,.015,.184,disc);
    for (let i=-3;i<=3;i++) {
      const a = i*.647;
      trim(i===3?'oxide':'steel',u+.152*Math.sin(a),-11.857,1.825+.152*Math.cos(a),
        .009,.01,.036).rotation.y = a;
    }
    trim('oxide',u-s*.041,-11.851,1.874,.016,.011,.155).rotation.y = -s*.688;
    trim('black',u,-11.924,1.236,.545,.041,.481,face);
    for (let i=0;i<4;i++) {
      const w = .21+.065*((i+(s>0?2:0))%4);
      trim(i===0?'ion':'edge',u-.204+w/2,-11.899,1.362-i*.082,w,.012,.032);
    }
    for (const t of sides) trim(t===s?'ion':'amber',u+t*.149,-11.921,.82,.099,.047,.099,disc);
    for (let i=0;i<4;i++) trim('steel',x,-12.029,.277+i*.071,1.18,.021,.034);
    trim('lamp',s*1.996,-11.978,2.837,.873,.031,.054);

    // Cooling grilles on the cabinet tops remain visible in plan.
    trim('steel',s*1.32,-12.873,3.113,2.49,1.169,.027);
    trim('black',s*1.32,-12.873,3.132,2.221,.911,.014);
    for (let i=-4;i<=4;i++) trim('edge',s*1.32,-12.873+i*.094,3.151,2.128,.044,.026);
  }
}

// Port packing bench and starboard stock. Tray latches and case handles
// stay on the aisle side so the crew can pick a kit without moving others.
function instruments(box, trim) {
  box('steel',-2.232,-9.57,.5,.876,4.22,1);
  box('edge',-2.202,-9.57,1.043,.936,4.22,.086);
  box('enamel',-2.631,-9.57,1.809,.078,4.22,1.446);
  box('steel',-2.41,-9.57,2.524,.52,4.22,.112);
  trim('lamp',-2.26,-9.57,2.453,.132,3.946,.035);
  box('slate',2.594,-9.57,1.342,.152,4.22,2.684);
  for (const t of sides) box('steel',2.127,-9.57+t*2.064,1.342,.782,.092,2.684);
  for (const h of [.108,.738,1.368,1.998,2.628]) box('edge',2.127,-9.57,h,.782,4.036,.086);

  for (const t of [-1,0,1]) {
    const y = -9.57+t*1.335;
    for (const h of [.245,.528,.811]) {
      trim('enamel',-1.776,y,h,.041,1.279,.247);
      trim('steel',-1.732,y,h+.038,.067,.728,.046);
      trim('sea',-1.747,y+.508,h,.023,.131,.129);
    }
    box('sea',-2.486,y,1.97,.212,1.254,.823);
    trim('enamel',-2.367,y,1.97,.031,1.185,.739);
    trim('edge',-2.318,y-.469,1.901,.073,.049,.318);
    // A rimmed tray and wrapped instrument packets on the worktop.
    box('slate',-2.15,y,1.111,.663,1.081,.05);
    for (const s of sides) {
      box('edge',-2.15+s*.316,y,1.167,.031,1.081,.062);
      box('edge',-2.15,y+s*.525,1.167,.601,.031,.062);
      box('enamel',-2.15,y+s*.231,1.214,.486,.404,.156);
      trim('sea',-2.15,y+s*.231,1.296,.115,.41,.011);
    }

    for (const [i,h] of [.151,.781,1.411,2.041].entries()) {
      box(i===0?'steel':'enamel',2.146,y,h+.211,.712,1.243,.422);
      trim('sea',2.146,y,h+.46,.735,1.252,.076);
      trim('slate',1.773,y,h+.232,.051,.516,.156);
      trim('edge',1.73,y,h+.261,.044,.399,.047);
      for (const s of sides) {
        trim('steel',1.783,y+s*.478,h+.364,.066,.105,.246);
        trim(i===t+1?'amber':'edge',1.739,y+s*.478,h+.343,.036,.066,.098);
      }
    }
  }
}

export function sterileSupply(g, finish) {
  function box(name,x,y,z,w,d,h,geometry) {
    const part = block(g,'slate',x,y,deck+z,w,d,h);
    if (geometry) part.geometry = geometry;
    part.material = finish(name);
    return part;
  }
  function trim(...args) {
    const part = box(...args);
    part.userData.walkSurface = true;
    return part;
  }
  enclosure(box,trim);
  sterilizers(box,trim);
  instruments(box,trim);
}

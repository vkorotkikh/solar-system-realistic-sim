import { BufferGeometry, Float32BufferAttribute, Group, Mesh } from 'three';
import { block, drum, loft, material } from '../battlecruiser-precursor/forms.mjs';

export const towerAngle = 70 * Math.PI / 180;
const towerHeight = 4.83;
const towerFront = y => 18.14 + (towerHeight-y)/Math.tan(towerAngle);
const sides = [-1,1];

// The ramp end of the turnaround is asymmetric. Read from outside,
// the searchlight is to the right and four capped ports are to the left.
function instruments(tower) {
  const face = new Group();
  face.position.set(0,1.55,towerFront(1.55));
  face.rotation.x = towerAngle - Math.PI/2;
  tower.add(face);

  // Armored reveals around the lower equipment recess.
  for (const s of sides) {
    block(face,'steel',s*1.67,.997,.075,.18,1.99,.19);
    block(face,'plate',s*1.67,.997,.18,.1,1.98,.035);
  }
  block(face,'steel',0,2.08,.074,3.52,.168,.188);
  block(face,'plate',0,2.08,.18,3.45,.103,.035);
  block(face,'black',0,1.972,.034,3.14,.048,.09);

  const lamp = new Group();
  lamp.name = 'Tower searchlight';
  // Keep the beam parallel to the deck despite the rake of the fairing.
  lamp.position.set(1.52,2.5,towerFront(2.5));
  tower.add(lamp);
  block(lamp,'steel',0,-.43,.25,.416,.86,.36);
  for (const s of sides) {
    block(lamp,'black',s*.38,-.136,.31,.095,.53,.36);
    drum(lamp,'plate',s*.447,0,.31,.159,.07,12).rotateY(Math.PI/2);
  }
  drum(lamp,'black',0,0,.15,.324,.546,20,.396);
  drum(lamp,'steel',0,0,.45,.395,.127,20,.366);
  drum(lamp,'edge',0,0,.524,.344,.036,20);
  drum(lamp,'black',0,0,.547,.308,.025,20);
  drum(lamp,'lamp',0,0,.57,.246,.039,20,.206).name = 'Searchlight lens';

  const bank = new Group();
  bank.name = 'Forward dispenser';
  bank.position.set(-.855,.837,.06);
  face.add(bank);
  block(bank,'steel',0,0,0,1.11,1.19,.214);
  for (const s of sides) for (const t of sides) {
    const x = s*.262, y = t*.27;
    drum(bank,'black',x,y,.347,.252,.486,12,.22);
    drum(bank,'steel',x,y,.596,.23,.136,12);
    drum(bank,'edge',x,y,.678,.18,.055,12,.154);
    drum(bank,'plate',x,y,.71,.128,.036,12);
  }

  // Independent armored camera boxes above the recess.
  for (const s of sides) {
    const x = s*1.006, w = s<0 ? .47 : .691;
    loft(face,'steel',[[0,x,2.801,w,.384,.063],[.352,x,2.801,w-.024,.328,.062]]);
    block(face,'black',x,2.79,.36,2*w-.178,.458,.048);
    if (s<0) {
      block(face,'plate',x,2.79,.414,.556,.358,.082);
      block(face,'ion',x,2.79,.458,.366,.107,.012);
    } else {
      for (const t of sides) {
        drum(face,'slate',x+t*.313,2.79,.419,.214,.177,10);
        drum(face,'black',x+t*.313,2.79,.535,.159,.058,10);
        drum(face,t<0?'ion':'edge',x+t*.313,2.79,.568,.095,.017,10);
      }
    }
  }
}

function cheek(tower,s) {
  const panel = new Group();
  panel.position.set(s*2.99,3.19,15.8);
  panel.rotation.z = s*Math.atan2(.86,towerHeight-1.55);
  tower.add(panel);

  // A recessed access panel and paired outboard optics above it.
  block(panel,'black',s*.003,-.152,.072,.069,1.295,1.857);
  block(panel,'plate',s*.045,-.152,.072,.062,1.176,1.727);
  for (const t of sides) {
    block(panel,'slate',s*.086,-.152+t*.402,.072,.038,.072,1.425);
    block(panel,'steel',s*.09,-.152,.072+t*.721,.043,.261,.163);
  }
  const eye = new Group();
  eye.position.set(0,1.047,.074);
  eye.rotation.y = s*Math.PI/2;
  panel.add(eye);
  loft(eye,'steel',[[-.035,0,0,.683,.407,.15],[.246,0,0,.575,.339,.144]]);
  block(eye,'black',0,0,.243,.931,.432,.073);
  for (const t of sides) {
    drum(eye,'slate',t*.232,0,.335,.208,.132,12);
    drum(eye,'black',t*.232,0,.409,.156,.064,12);
    drum(eye,t<0?'ion':'edge',t*.232,0,.449,.074,.024,12);
  }

  // Covered conduits rise along the rear cheek, below the sweep of the lid.
  block(panel,'black',s*.018,0,-1.366,.045,3.305,.042);
  const cable = new Group();
  cable.position.set(0,.827,-1.612);
  cable.rotation.x = -.45;
  panel.add(cable);
  for (const y of [-.093,.093]) drum(cable,'steel',s*.044,y,0,.09,1.725,8);
  block(cable,'plate',s*.112,0,0,.105,.415,1.206);
  for (const z of [-.53,.53]) block(cable,'slate',s*.121,0,z,.144,.478,.094);

  // The paired banks point outboard and upward behind the tower.
  const bank = new Group();
  bank.name = s<0 ? 'Port dispenser' : 'Starboard dispenser';
  bank.position.set(s*2.991,2.438,13.297);
  bank.rotation.set(-.519,s*Math.PI/2,0,'YXZ');
  tower.add(bank);
  block(bank,'slate',0,0,.19,1.44,.97,.573);
  for (const x of [-.45,0,.45]) for (const y of [-.225,.225]) {
    drum(bank,'steel',x,y,.658,.21,.42,10);
    drum(bank,'black',x,y,.873,.213,.095,10);
    drum(bank,'plate',x,y,.944,.172,.083,10,.145);
  }
}

export function sensorHouse(g) {
  const tower = new Group();
  tower.name = 'Forward sensor housing';
  g.add(tower);
  // Wind the flat rings counterclockwise from above. The four rectangular
  // edges of the well meet four long armor faces and four clipped corners.
  const ring = (y,w,c) => {
    const fore = towerFront(y), aft = 12.3;
    return [
      [-w+c,y,fore],[w-c,y,fore],[w,y,fore-c],[w,y,aft+c],
      [w-c,y,aft],[-w+c,y,aft],[-w,y,aft+c],[-w,y,fore-c],
    ];
  };
  const base = ring(1.55,3.42,.87), roof = ring(towerHeight,2.56,.73);
  const well = y => [[-1.86,y,17.95],[1.86,y,17.95],[1.86,y,13],[-1.86,y,13]];
  const rim = well(towerHeight), floor = well(2.14);
  const points = [];
  const quad = (a,b,c,d) => points.push(...a,...b,...c,...a,...c,...d);
  for (let i=0;i<8;i++) {
    const j = (i+1)%8;
    quad(base[i],base[j],roof[j],roof[i]);
    if (i>0 && i<7) points.push(...base[0],...base[j],...base[i]);
  }
  for (let i=0;i<4;i++) {
    const j = (i+1)%4;
    quad(roof[2*i],roof[2*i+1],rim[j],rim[i]);
    points.push(...roof[2*i+1],...roof[2*j],...rim[j]);
    quad(rim[i],rim[j],floor[j],floor[i]);
  }
  quad(...floor);
  const skin = new BufferGeometry();
  skin.setAttribute('position',new Float32BufferAttribute(points,3));
  skin.computeVertexNormals();
  const housing = new Mesh(skin,material('slate'));
  housing.name = 'Raked tower face';
  tower.add(housing);
  instruments(tower);
  for (const s of sides) cheek(tower,s);
}

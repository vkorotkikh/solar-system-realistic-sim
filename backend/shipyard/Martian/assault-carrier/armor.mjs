import { Group, Vector3 } from 'three';
import { block, drum } from '../battlecruiser-precursor/forms.mjs';
import { batch } from '../battlecruiser-precursor/model.mjs';
import { createGoliath } from './goliath/rig.mjs';

const sides = [-1, 1];
const up = new Vector3(0,0,1);
let template;

// Freeze the articulated suit at rest once. All transport clamps and the
// deployment scene share these buffers, with one draw per finish.
function rackSuit() {
  if (!template) {
    template = createGoliath({ detail:'rack' }).root;
    batch(template);
  }
  return template;
}

function placeSuit(g,suit,x,y,z,yaw,rack) {
  for (const piece of suit.children) {
    const copy = piece.clone();
    copy.position.set(x,y,z);
    copy.rotation.z = yaw;
    if (rack) copy.userData.goliath = rack;
    g.add(copy);
  }
}

// Centre at ankle height in X/Y, feet on z, looking toward local -Y.
export function poweredSuit(g,x,y,z,yaw=0) {
  placeSuit(g,rackSuit(),x,y,z,yaw);
}

function serviceRack() {
  const g = new Group();
  // A pair of captive tracks locks the magnetic boots to the rack. Separate
  // stop blocks arrest the heels when the chassis is pulled onto the sled.
  block(g,'slate',0,0,.06,1.44,1.34,.12);
  block(g,'steel',0,.073,.148,1.16,1.047,.056);
  for (const s of sides) {
    // The toe box flares out from the ankle, centering the tread at 20 cm.
    const track = s*.2;
    block(g,'black',track,-.116,.189,.278,.635,.026);
    block(g,'edge',track,.245,.248,.26,.066,.143);
    for (const f of sides) {
      block(g,'edge',track+f*.127,-.116,.211,.022,.586,.07);
    }
    block(g,'oxide',track,-.419,.227,.278,.078,.063);
    block(g,'ion',track,-.461,.226,.123,.012,.023);
    for (let i=0; i<4; i++) block(g,'oxide',s*(.184+i*.124),-.565,.13,.059,.14,.018,-.42);
  }
  // Rear support, backpack umbilical couplers, and articulated waist clamps.
  block(g,'black',0,.727,1.463,1.58,.254,2.68);
  block(g,'slate',0,.57,1.459,1.266,.121,2.428);
  block(g,'steel',0,.496,1.61,.69,.071,1.98);
  for (const s of sides) {
    block(g,'edge',s*.214,.435,1.716,.087,.21,1.012);
    block(g,'oxide',s*.183,.355,1.8,.109,.123,.291);
    block(g,'steel',s*.545,.387,1.271,.101,.431,2.11);
    block(g,'black',s*.54,.122,1.404,.084,.207,.454);
    block(g,'oxide',s*.516,.028,1.41,.077,.359,.174);
    block(g,'steel',s*.481,-.084,1.411,.084,.139,.087);
    drum(g,'edge',s*.56,.043,1.416,.061,.078,10).rotation.y = Math.PI/2;
    // Service buses and inner task lighting behind the operator.
    drum(g,'oxide',s*.395,.448,1.56,.029,1.749,8);
    for (const h of [.672,2.452]) block(g,'steel',s*.395,.492,h,.091,.192,.093);
    block(g,'black',s*.678,.193,1.438,.147,.413,2.646);
    block(g,'plate',s*.675,-.014,1.446,.115,.044,2.358);
    for (const z of [.82,2.147]) {
      block(g,'lamp',s*.678,-.044,z,.037,.018,.628);
      block(g,'steel',s*.678,-.066,z-.341,.105,.073,.052);
    }
    // Retracting overhead clamp with opposed pins above the back pack.
    block(g,'steel',s*.397,.063,2.572,.137,.804,.082);
    drum(g,'black',s*.397,.044,2.393,.067,.312,10);
    drum(g,'edge',s*.397,.044,2.275,.047,.287,10);
    block(g,'oxide',s*.397,.044,2.125,.123,.204,.089);
    block(g,'slate',s*.397,.044,2.073,.091,.173,.036);
  }
  // Local power and pressure readouts on the right of each rack. Recessed
  // keypad and a row of replaceable interface sockets opposite the console.
  block(g,'black',.658,-.126,1.486,.299,.198,.536);
  block(g,'steel',.658,-.232,1.489,.272,.034,.488);
  block(g,'black',.658,-.258,1.563,.237,.023,.249);
  for (let i=0; i<4; i++) {
    const w = [.181,.122,.148,.059][i];
    block(g,i===3?'hot':'ion',.559+w/2,-.274,1.63-i*.051,w,.011,.017);
    block(g,i===0?'oxide':'edge',.583+i*.049,-.259,1.355,.032,.023,.052);
    drum(g,'steel',-.675,-.081,1.214+i*.157,.046,.086,10).rotation.x = Math.PI/2;
    drum(g,i===3?'hot':'black',-.675,-.125,1.214+i*.157,.028,.017,10).rotation.x = Math.PI/2;
  }
  // The shipboard decals sit in front of this housing at y = −.54.
  block(g,'steel',0,.148,2.91,1.64,1.277,.306);
  block(g,'black',0,-.511,2.92,1.469,.054,.238);
  block(g,'lamp',0,-.343,2.744,1.109,.107,.036);
  block(g,'slate',0,.274,3.214,1.559,.934,.293);
  for (let i=0; i<5; i++) block(g,'black',0,-.211,3.106+.048*i,1.268,.046,.021);
  return g;
}

export function armorBay(g) {
  const z = 114, aisle = 5.95, rack = serviceRack();
  // Cabin finishes project UVs onto the buffers. Keep them local to this
  // compartment but share them across the twelve individually wearable suits.
  const suit = rackSuit().clone();
  for (const piece of suit.children) piece.geometry = piece.geometry.clone();
  for (const s of sides) {
    const y = aisle+s*1.77, yaw = s>0 ? 0 : Math.PI;
    block(g,'slate',9.98,y+s*1.227,z+1.818,11.07,.718,3.636);
    block(g,'oxide',9.98,y+s*.88,z+3.462,11.07,.204,.156);
    block(g,'steel',9.98,y+s*.69,z+3.478,10.86,.156,.141);
    block(g,'oxide',9.98,y-s*.844,z+.026,11.06,.077,.041);
    for (let i=0; i<6; i++) {
      const x = 5.55+1.77*i;
      const origin = new Vector3(x,y,z);
      for (const piece of rack.children) {
        const copy = piece.clone();
        copy.rotateOnWorldAxis(up,yaw);
        copy.position.applyAxisAngle(up,yaw).add(origin);
        g.add(copy);
      }
      placeSuit(g,suit,x,y,z+.202,yaw,(s > 0 ? 1 : 7)+i);
    }
  }
}

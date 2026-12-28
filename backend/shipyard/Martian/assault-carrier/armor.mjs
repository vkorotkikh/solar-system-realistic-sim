import { Group, MeshStandardMaterial, Vector3 } from 'three';
import { block, drum, loft } from '../battlecruiser-precursor/forms.mjs';
import { batch } from '../battlecruiser-precursor/model.mjs';

const sides = [-1, 1];
const up = new Vector3(0,0,1);
const ceramic = new MeshStandardMaterial({
  name:'Goliath ceramic', color:0x404755, roughness:.55, metalness:.34,
});
const glass = new MeshStandardMaterial({
  name:'Goliath visor', color:0x13374b, emissive:0x062432, roughness:.15, metalness:.65,
});

// Build one articulated shell in its standing posture. The same suit fits
// the service forks here and the transport clamps in the landing craft.
function suit() {
  const g = new Group();
  // Rings measured from the sole. A ring has a height, two half-extents,
  // a chamfer and optional centre offsets along and across the body.
  function shell(finish,x,...rings) {
    const mesh = loft(g,finish === ceramic || finish === glass ? 'slate' : finish,
      rings.map(([z,w,h,c,y=0,dx=0]) => [z,x+dx,y,w,h,c]));
    if (typeof finish !== 'string') mesh.material = finish;
  }
  function hinge(x,y,z,r,width) {
    drum(g,'black',x,y,z,r,width,12).rotation.y = Math.PI/2;
    drum(g,'steel',x,y,z,r*.7,width+.02,12).rotation.y = Math.PI/2;
  }

  // Back unit, hip yoke, articulated abdomen and flared breastplate.
  shell('slate',0,[1.19,.137,.082,.031,.224],[1.33,.201,.11,.036,.23],
    [1.85,.209,.11,.058,.23],[1.94,.15,.074,.03,.23]);
  shell('black',0,[.963,.129,.113,.058],[1.06,.232,.157,.044],
    [1.16,.219,.15,.061],[1.32,.168,.133,.055],[1.57,.21,.136,.051]);
  for (let i=0; i<4; i++) {
    const z = 1.18+i*.074, w = .169+i*.014;
    shell('steel',0,[z,w,.137,.042,-.017],[z+.052,w+.009,.151,.047,-.025]);
  }
  shell(ceramic,0,[1.38,.143,.157,.059,-.016],[1.473,.219,.191,.083,-.012],
    [1.704,.306,.216,.086,-.013],[1.825,.267,.171,.064,.006],[1.891,.18,.146,.059]);
  shell('plate',0,[1.468,.099,.032,.022,-.19],[1.612,.229,.06,.047,-.186],
    [1.714,.254,.056,.041,-.196],[1.795,.202,.039,.017,-.161]);
  block(g,'black',0,-.252,1.658,.084,.025,.126);
  block(g,'oxide',0,-.267,1.66,.061,.011,.093);
  block(g,'edge',0,-.273,1.66,.022,.006,.056);
  // Flush latches below the breastplate and the waist locking mechanism.
  for (const x of [-.031,0,.031]) block(g,'black',x,-.231,1.518,.014,.015,.04).rotation.x=.168;
  block(g,'slate',0,-.179,1.148,.176,.031,.098);
  block(g,'edge',0,-.198,1.148,.119,.014,.051);
  block(g,'black',0,-.207,1.148,.089,.012,.031);

  // Collar lock, wraparound optical glass, jaw guard and brow lamps.
  drum(g,'black',0,0,1.888,.194,.084,16,.17);
  drum(g,'edge',0,0,1.912,.18,.018,16);
  shell('slate',0,[1.901,.104,.122,.048,-.029],[1.959,.139,.15,.068,-.035],
    [2.097,.147,.146,.05,-.027],[2.184,.128,.13,.062],[2.231,.091,.091,.048]);
  shell(glass,0,[1.965,.079,.059,.046,-.119],[2.016,.126,.103,.072,-.112],
    [2.123,.133,.117,.071,-.112],[2.157,.113,.082,.064,-.105]);
  shell('steel',0,[1.909,.074,.05,.027,-.12],[1.964,.104,.055,.036,-.151],
    [1.992,.087,.038,.024,-.176]);
  shell(ceramic,0,[2.116,.155,.173,.066,-.044],[2.167,.159,.176,.068,-.042],
    [2.227,.12,.129,.068,-.015],[2.24,.068,.096,.041,-.009]);
  block(g,'black',0,-.219,2.147,.108,.014,.033);
  block(g,'ion',0,-.227,2.147,.076,.008,.012);
  hinge(0,-.022,2.033,.066,.298);
  block(g,'black',0,-.207,1.956,.087,.022,.037);
  for (let i=-1; i<=1; i++) block(g,'steel',i*.026,-.219,1.956,.008,.006,.03);
  // Bright upper rim of the optical seal, recessed ear caps and cheek filters.
  block(g,'steel',0,-.227,2.11,.128,.008,.009);

  for (const s of sides) {
    block(g,'black',s*.108,-.191,1.964,.023,.027,.045,-s*.46);
    block(g,'edge',s*.097,-.191,2.111,.094,.009,.008,s*.8);
    drum(g,'oxide',s*.16,-.022,2.033,.021,.009,10).rotation.y = Math.PI/2;
    drum(g,'black',s*.095,-.183,1.981,.024,.036,8).rotation.x = Math.PI/2;
    block(g,'ion',s*.145,-.249,1.705,.081,.009,.013);
    block(g,'steel',s*.148,-.23,1.753,.09,.063,.024).rotation.x = .72;
    block(g,'oxide',s*.148,-.243,1.758,.046,.063,.014).rotation.x = .72;
    block(g,'black',s*.127,-.223,1.573,.096,.032,.059).rotation.x = .23;
    for (let i=-1; i<=1; i++) block(g,'steel',s*.127+i*.023,-.242,1.574,.011,.014,.041).rotation.x = .23;
    drum(g,'steel',s*.174,.277,1.565,.062,.49,10);
    drum(g,'oxide',s*.174,.277,1.703,.067,.039,10);

    // Suspended shoulder shells, flex cuffs and close-fitting gauntlets.
    const arm = s*.35;
    shell('black',arm,[1.323,.073,.083,.049,.01],[1.486,.083,.094,.045,.023],
      [1.689,.09,.109,.04,.022,-s*.039]);
    shell('steel',arm,[1.521,.088,.129,.06],[1.682,.122,.177,.052],
      [1.808,.108,.149,.065,.009,-s*.031],[1.863,.074,.089,.053,.014,-s*.059]);
    shell(ceramic,arm,[1.571,.119,.168,.063],[1.69,.13,.189,.067],
      [1.806,.115,.159,.061,.01,-s*.035],[1.865,.079,.101,.063,.01,-s*.061]);
    block(g,'oxide',s*.361,-.18,1.669,.085,.022,.075);
    block(g,'cream',s*.36,-.193,1.67,.068,.012,.014);
    block(g,'steel',arm,-.086,1.465,.116,.053,.133);
    block(g,'black',arm,-.118,1.46,.057,.013,.082);
    block(g,'edge',arm,-.128,1.46,.024,.013,.066);
    hinge(arm,0,1.317,.101,.19);
    shell(ceramic,arm,[1.017,.067,.084,.042,-.103],[1.095,.089,.105,.048,-.086],
      [1.23,.105,.116,.041,-.037],[1.284,.084,.117,.042,-.021]);
    block(g,'plate',arm,-.184,1.147,.093,.036,.19).rotation.x = -.31;
    block(g,'black',arm,-.205,1.147,.064,.017,.147).rotation.x = -.31;
    if (s===1) {
      block(g,'ion',arm,-.215,1.163,.042,.011,.078).rotation.x = -.31;
      block(g,'hot',arm,-.232,1.102,.036,.01,.012);
    } else {
      block(g,'steel',arm,-.227,1.132,.052,.038,.201).rotation.x = -.31;
      for (const d of [-1,1]) drum(g,'black',arm+.014*d,-.266,1.028,.009,.071,8).rotation.x = -.31;
    }
    drum(g,'black',arm,-.102,1.005,.066,.083,10);
    shell('slate',arm,[.868,.063,.042,.027,-.121],[.918,.079,.062,.029,-.114],
      [.979,.067,.053,.027,-.103]);
    for (let i=0; i<4; i++) {
      const x = arm+(i-1.5)*.033;
      block(g,'steel',x,-.165,.89,.029,.039,.067);
      block(g,'black',x,-.149,.843,.03,.048,.046).rotation.x = -.47;
    }
    block(g,'steel',s*.281,-.143,.919,.036,.051,.082).rotation.y = -.44*s;

    // Protection follows a slightly spread stance. Gaps expose the joint
    // swivels at the groin, knees and ankles between the ceramic plates.
    const leg = s*.156;
    block(g,'plate',s*.177,-.094,1.107,.11,.158,.127,-s*.24);
    block(g,'oxide',s*.177,-.178,1.12,.073,.016,.024);
    shell('black',leg,[.129,.066,.071,.037,.006,s*.026],[.55,.08,.081,.036],
      [1.08,.096,.113,.04,0,-s*.028]);
    shell(ceramic,leg,[.633,.082,.099,.043],[.704,.101,.13,.047],
      [.93,.113,.14,.054,.019,-s*.022],[1.021,.092,.12,.054,.019,-s*.044]);
    shell('plate',leg,[.713,.054,.039,.014,-.114],[.914,.075,.051,.024,-.101,-s*.02],
      [.973,.059,.031,.017,-.09,-s*.024]);
    for (let i=0; i<3; i++) block(g,i ? 'black' : 'oxide',leg-s*.013,-.151,.89-i*.024,.089,.012,.012);
    hinge(leg,-.015,.573,.109,.202);
    shell('steel',leg,[.464,.065,.067,.032,-.091],[.558,.102,.081,.047,-.111],
      [.666,.081,.054,.036,-.109]);
    block(g,'black',leg,-.187,.562,.09,.025,.036);
    shell(ceramic,leg,[.17,.091,.101,.042,0,s*.026],[.275,.104,.12,.045,.025,s*.019],
      [.417,.112,.13,.049,.024,s*.009],[.514,.078,.097,.048,.008]);
    shell('plate',leg,[.204,.054,.027,.012,-.094,s*.019],[.44,.07,.046,.023,-.104]);
    block(g,'oxide',leg+s*.008,-.14,.372,.097,.02,.031);
    block(g,'steel',leg+s*.093,-.054,.326,.033,.083,.195);
    for (let i=0; i<3; i++) block(g,'black',leg+s*.012,-.135,.326-i*.021,.077,.025,.01);
    const foot = leg+s*.026;
    shell('black',foot,[0,.112,.19,.041,-.054],[.058,.119,.2,.049,-.057]);
    shell('steel',foot,[.058,.115,.194,.053,-.057],[.132,.11,.17,.042,-.051],
      [.203,.097,.105,.039,.005]);
    block(g,'plate',foot,-.201,.122,.152,.084,.052).rotation.x = .26;
    for (const a of [-1,0,1]) block(g,'black',foot+a*.043,-.248,.077,.023,.018,.048);
  }
  batch(g);
  return g;
}

let template;

// Centre at ankle height in X/Y, feet on z, looking toward local -Y.
// Keep the templates independent of both the dropship and deck batching.
export function poweredSuit(g,x,y,z,yaw=0) {
  template ??= suit();
  for (const piece of template.children) {
    const copy = piece.clone();
    copy.position.set(x,y,z);
    copy.rotation.z = yaw;
    g.add(copy);
  }
}

function serviceRack() {
  const g = new Group();
  // A pair of captive tracks locks the magnetic boots to the rack. Separate
  // stop blocks arrest the heels when the chassis is pulled onto the sled.
  block(g,'slate',0,0,.06,1.44,1.34,.12);
  block(g,'steel',0,.073,.148,1.16,1.047,.056);
  for (const s of sides) {
    block(g,'black',s*.182,-.116,.189,.289,.635,.026);
    block(g,'edge',s*.182,.187,.248,.26,.066,.143);
    for (const f of sides) {
      block(g,'edge',s*.182+f*.132,-.116,.211,.022,.586,.07);
    }
    block(g,'oxide',s*.182,-.419,.227,.302,.078,.063);
    block(g,'ion',s*.182,-.461,.226,.123,.012,.023);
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
      poweredSuit(g,x,y,z+.202,yaw);
    }
  }
}

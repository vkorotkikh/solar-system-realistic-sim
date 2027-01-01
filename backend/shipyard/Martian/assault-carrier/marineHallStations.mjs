import { block, drum } from '../battlecruiser-precursor/forms.mjs';

const sides = [-1,1];

// D17. Practice moving a casualty on the same floor tracks that carry
// strapped pallets to the lander. The litter folds into two locking rails.
function loadDrill(g,x,y,floor) {
  for (const t of sides) {
    const u = x+t*.57;
    block(g,'black',u,y,floor+.209,.15,2.53,.146);
    block(g,'edge',u,y,floor+.297,.107,2.48,.041);
    for (const s of sides) {
      block(g,'plate',u,y+s*.773,floor+.374,.24,.412,.152);
      block(g,'oxide',u,y+s*1.13,floor+.386,.173,.14,.223);
    }
  }
  if (x>0) {
    block(g,'steel',x,y,floor+.471,1.72,2.17,.17);
    for (const s of sides) {
      const v = y+s*.514;
      block(g,'slate',x,v,floor+.93,1.58,.97,.75);
      block(g,'plate',x,v,floor+1.302,1.64,.998,.117);
      block(g,'cream',x+.17,v,floor+1.371,.424,.28,.022);
      for (const t of sides) {
        block(g,'oxide',x+t*.546,v,floor+.96,.142,1.019,.855);
        block(g,'edge',x+t*.546,v+.517,floor+.99,.184,.045,.135);
      }
    }
    // The ring of the travelling tackle stays above the sling bridle.
    block(g,'steel',x,y,floor+3.3,1.27,1.22,.52);
    block(g,'oxide',x,y,floor+2.953,.85,.68,.245);
    drum(g,'edge',x,y,floor+2.55,.066,.602,8);
    block(g,'black',x,y,floor+2.238,.52,.453,.21);
    for (const t of sides) {
      block(g,'oxide',x+t*.29,y,floor+1.824,.086,.093,1.03).rotation.y = -t*.55;
    }
  } else {
    // Handgrips at both ends, two body straps and a restrained head pad.
    for (const t of sides) {
      const u = x+t*.432;
      for (const s of sides) {
        block(g,'edge',u,y+s*.62,floor+.617,.073,.086,.57).rotation.x = s*.57;
        block(g,'oxide',u,y+s*1.103,floor+.886,.117,.342,.082);
      }
      drum(g,'edge',u,y,floor+.886,.039,2.48,8).rotation.x = Math.PI/2;
    }
    block(g,'steel',x,y,floor+.869,.883,1.936,.124);
    block(g,'cream',x,y,floor+.997,.767,1.905,.137);
    block(g,'slate',x,y-.746,floor+1.107,.652,.355,.118);
    for (const v of [y-.366,y+.55]) {
      block(g,'black',x,v,floor+1.037,.933,.118,.109);
      block(g,'edge',x,v,floor+1.101,.146,.129,.039);
    }
    for (const w of [.144,.437]) block(g,'oxide',x,y+.08,floor+1.073,w,.581-w,.013);
    block(g,'steel',x,-24.783,floor+1.927,1.842,.354,1.177);
    for (const t of sides) {
      block(g,'cream',x+t*.427,-24.56,floor+1.91,.803,.206,.816);
      for (const w of [.2,.58]) block(g,'oxide',x+t*.427,-24.439,floor+1.91,w,.041,.78-w);
    }
  }
}

// D13. The armored boots locate on the rails while two hinged arms lift
// a power pack clear of the Marine's back. Pads stay open for approach.
function armorService(g,x,y,floor) {
  block(g,'black',x,y-.918,floor+1.393,1.858,.383,2.511);
  block(g,'plate',x,y-.674,floor+1.361,1.445,.177,2.181);
  block(g,'slate',x,y-.492,floor+1.414,.462,.231,1.484);
  for (const s of sides) {
    block(g,'steel',x+s*.25,y+.23,floor+.227,.412,1.189,.183);
    block(g,'black',x+s*.25,y+.23,floor+.319,.316,1.067,.057);
    block(g,'oxide',x+s*.25,y+.759,floor+.372,.407,.097,.149);
    block(g,'edge',x+s*.333,y-.531,floor+1.48,.094,.159,1.592);
    for (const h of [.935,1.898]) {
      drum(g,'oxide',x+s*.333,y-.397,floor+h,.115,.133,8).rotation.x = Math.PI/2;
    }
    // Counter-rotating links pivot around transverse steel pins.
    const u = x+s*.803;
    block(g,'steel',u,y-.697,floor+1.371,.28,.451,2.476);
    for (const [v,h] of [[-.49,2.23],[.477,1.71],[.157,.966]]) {
      drum(g,'slate',u,y+v,floor+h,.189,.29,10).rotation.y = Math.PI/2;
      drum(g,'edge',u+s*.157,y+v,floor+h,.102,.069,8).rotation.y = Math.PI/2;
    }
    for (const [v,h,length,rake] of [[-.006,1.97,1.098,1.077],[.317,1.338,.81,-.407]]) {
      block(g,'oxide',u,y+v,floor+h,.226,.25,length).rotation.x = rake;
      block(g,'steel',u+s*.121,y+v,floor+h,.056,.114,length-.199).rotation.x = rake;
    }
    block(g,'edge',x+s*.651,y+.157,floor+.966,.256,.134,.144);
    block(g,'black',x+s*.522,y+.157,floor+.966,.114,.419,.235);
    block(g,'steel',u,y+.087,floor+.26,.228,1.597,.219);
    block(g,'lamp',u,y+.67,floor+.376,.094,.336,.024);
  }
  block(g,'plate',x,y-.397,floor+2.498,1.923,1.133,.245);
  block(g,'lamp',x,y+.107,floor+2.359,1.593,.079,.044);
  const panel = x+Math.sign(x)*1.029;
  block(g,'steel',panel,y+.502,floor+.732,.089,.135,1.212);
  block(g,'black',panel,y+.525,floor+1.363,.319,.21,.562);
  for (const [j,w] of [.147,.211,.114,.183].entries()) {
    block(g,j===3?'hot':'ion',panel-.105+w/2,y+.639,floor+1.513-j*.087,w,.025,.039);
  }
}

// D09. Four belay lines hang from the high deckhead beside the trainer.
// Divided wall panels expose the changing footholds below the sign band.
function rappel(g,x,y,floor) {
  block(g,'slate',x,-24.809,floor+4.769,2.741,.35,2.968);
  block(g,'plate',x,-24.762,floor+1.398,2.741,.449,2.507);
  for (const s of sides) {
    const u = x+s*1.063;
    block(g,'steel',u,y-.46,floor+6.153,.154,2.087,.263);
    block(g,'edge',u,y-.086,floor+6.364,.108,.263,.392);
    block(g,'oxide',u,-24.589,floor+4.742,.132,.156,2.776);
    block(g,'steel',u,-24.476,floor+1.445,.132,.159,2.367);
  }
  const reel = y+.267;
  drum(g,'steel',x,reel,floor+6.067,.139,2.238,10).rotation.y = Math.PI/2;
  drum(g,'oxide',x,reel,floor+6.067,.316,.477,12).rotation.y = Math.PI/2;
  for (const t of sides) {
    drum(g,'slate',x+t*.247,reel,floor+6.067,.379,.064,12).rotation.y = Math.PI/2;
    drum(g,'cream',x+t*.164,reel+.133,floor+3.369,.027,5.392,6);
    drum(g,'black',x+t*.164,reel+.133,floor+.916,.06,.508,8);
    block(g,'oxide',x+t*.164,reel+.133,floor+.458,.146,.167,.442);
    block(g,'edge',x+t*.164,reel+.133,floor+.238,.298,.271,.223);
  }
  for (let i=0;i<10;i++) {
    const high = i>=4;
    const u = x+(i%2 ? .438 : -.438), v = high ? -24.478 : -24.364;
    const h = floor+(high ? 3.527+(i-4)*.479 : .521+i*.55);
    block(g,'slate',u,v-.079,h,.579,.256,.176).rotation.y = .138*(i%3-1);
    block(g,i%2?'cream':'oxide',u,v+.061,h,.409,.163,.106).rotation.y = .138*(i%3-1);
  }
  // The segmented landing mat stops before the transverse aisle.
  for (const t of sides) block(g,'plate',x+t*.516,y+.349,floor+.164,1.019,1.817,.055);
}

export function hallStations(g,s,floor,index) {
  const exercise = [loadDrill,armorService,rappel][index];
  for (const center of [9.6,12.6]) {
    const x = s*center, y = -23.42;
    block(g,'slate',x,y,floor+.068,2.54,2.85,.136);
    for (const t of sides) {
      block(g,'oxide',x+t*1.14,y,floor+.142,.101,2.7,.012);
      block(g,'edge',x+t*.62,y+1.33,floor+.147,.56,.089,.022);
    }
    exercise(g,x,y,floor);
  }
}

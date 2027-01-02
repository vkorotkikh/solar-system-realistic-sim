import { CatmullRomCurve3, Mesh, TubeGeometry, Vector3 } from 'three';
import { block, drum, loft, material } from '../battlecruiser-precursor/forms.mjs';

// D19. The port clinic has two rolling transfer doors. The first opens
// onto the lift passage and the second faces the aisle to cold stores.
const deck = 90, center = -9.66;
const sides = [-1,1];

export function aidStation(g,{white,blue,amber}) {
  function box(paint,x,y,z,w,d,h) {
    const part = block(g,typeof paint === 'string' ? paint : 'cream',x,y,deck+z,w,d,h);
    if (typeof paint !== 'string') part.material = paint;
    return part;
  }

  // Surface hardware remains inside its parent fitting's footprint.
  function trim(...args) {
    const part = box(...args);
    part.userData.walkSurface = true;
    return part;
  }

  function cross(x,y,z,size) {
    trim(white,x,y,z,size,.014,size*.32);
    trim(white,x,y,z,size*.32,.016,size);
  }

  // Both door tracks stay above a raised stretcher. The two leaves are
  // parked behind the jambs, leaving 2.05 m clear at each threshold.
  box('slate',center,7.6,1.87,13.06,.176,3.74);
  box('plate',-16.11,4.9,3.353,.16,5.224,.774);
  box('plate',-16.11,2.746,1.483,.16,.916,2.966);
  box('plate',-16.11,6.245,1.483,.16,2.534,2.966);
  box('plate',-3.21,6.104,1.87,.16,2.816,3.74);
  box('plate',-3.21,2.439,1.87,.16,.17,3.74);
  box('plate',-3.21,3.61,3.102,.16,2.172,1.276);
  box('plate',center,2.278,3.102,13.06,.16,1.276);
  box('slate',center,2.191,2.746,2.47,.048,.45);
  for (const s of sides) {
    box('plate',center+s*3.812,2.278,1.232,5.436,.16,2.464);
    box(white,center+s*3.812,2.19,1.191,5.412,.026,2.382);
    box(blue,center+s*3.812,2.159,1.066,5.412,.04,.251);
    box('steel',center+s*1.105,2.278,1.231,.16,.281,2.462);
    box('ion',center+s*1.105,2.131,1.443,.045,.022,1.507);
    box('steel',-3.21,3.61+s*1.105,1.231,.281,.16,2.462);
    box('ion',-3.066,3.61+s*1.105,1.443,.022,.045,1.507);
    const u = center+s*1.814;
    box('steel',u,2.145,1.228,1.15,.086,2.456);
    trim(blue,u,2.081,1.311,1.044,.058,2.173);
    cross(u,2.046,1.568,.726);
    trim('slate',u-s*.389,2.039,.929,.084,.035,.417);
    trim('edge',u-s*.389,2.017,.929,.044,.033,.241);
    trim('lamp',u,2.039,2.248,.768,.034,.041);
    for (let n=0; n<3; n++) trim('steel',u,2.038,.422+n*.068,.691,.032,.028);
    box('plate',center+s*4.271,2.389,1.214,4.283,.08,2.428);
    trim(blue,center+s*4.271,2.436,1.143,4.283,.017,.18);
    box('steel',center+s*3.751,3.152,.014,4.842,.058,.028);
  }
  box('steel',center,2.279,3.245,12.775,.309,.428);
  for (let i=-2; i<=2; i++) {
    const x = center+i*2.48;
    trim('slate',x,2.109,3.245,2.419,.049,.272);
    trim('lamp',x,2.079,3.245,2.147,.018,.071);
  }
  box('steel',center,4.546,.014,12.35,.058,.028);
  box(blue,center,3.653,.017,1.371,1.371,.034);
  box(white,center,3.653,.04,.342,1.058,.012);
  box(white,center,3.653,.043,1.058,.342,.014);
  box('slate',center,3.644,3.598,12.71,.788,.284);
  for (const s of sides) box('lamp',center,3.644+s*.274,3.448,12.41,.093,.026);

  // The out-facing emergency supply cabinet can be reached from stores
  // even when a stretcher is coming through the inboard door.
  box('slate',-2.58,6.32,1.24,1.1,2.23,2.48);
  box('steel',-1.948,6.32,1.264,.164,2.186,2.316);
  trim('lamp',-1.862,6.32,2.331,.014,1.98,.063);
  for (const s of sides) {
    const y = 6.32+s*.537;
    trim(blue,-1.854,y,1.202,.026,1.028,2.034);
    trim(white,-1.838,y,1.6,.008,.586,.181);
    trim(white,-1.837,y,1.6,.01,.181,.586);
    trim('edge',-1.823,y-s*.394,1.08,.039,.073,.328);
  }

  // Filtered air returns at the end of the litter lane. The grille
  // remains reachable without crossing either of the open thresholds.
  box('slate',-16.155,4.091,1.483,.07,1.774,2.966);
  box(white,-16.099,4.091,1.524,.044,1.636,2.626);
  trim(blue,-16.066,4.091,1.522,.041,1.642,.736);
  trim(white,-16.041,4.091,1.522,.018,.528,.179);
  trim(white,-16.04,4.091,1.522,.018,.179,.528);
  for (const s of sides) {
    const h = 1.522+s*.846;
    trim('black',-16.071,4.091,h,.027,1.387,.532);
    for (let n=-2; n<=2; n++) {
      trim('edge',-16.049,4.091,h+n*.096,.055,1.359,.048).rotation.y = -.31;
    }
    trim('ion',-16.064,4.091+s*.773,1.522,.045,.037,2.406);
  }

  // The battery cabinet and the local gas rack share a protected tray.
  // Keep the valves and two restraint bands accessible from the aisle.
  box('slate',-14.047,2.675,1.109,1.177,.468,2.218);
  box('slate',-15.231,2.536,1.109,1.191,.214,2.218);
  box('steel',-15.231,2.751,2.122,1.18,.49,.192);
  for (const s of sides) box('edge',-15.231+s*.541,2.771,1.069,.063,.366,1.978);
  for (const s of sides) {
    const x = -15.231+s*.273;
    box('edge',x,2.846,1.95,.055,.055,.178);
    box('black',x,2.846,1.998,.106,.106,.064);
    drum(g,'plate',x,2.846,deck+.848,.197,1.412,12);
    drum(g,'edge',x,2.846,deck+1.641,.197,.174,12,.082);
    drum(g,'steel',x,2.846,deck+1.783,.056,.116,8);
    box(s>0?'oxide':blue,x,2.846,1.85,.184,.079,.044);
    for (const z of [.433,1.268]) {
      drum(g,'black',x,2.846,deck+z,.207,.073,12);
      box('black',x,2.658,z,.212,.099,.073);
      trim('edge',x,3.048,z,.107,.018,.093);
    }
  }
  box('steel',-15.231,2.742,.071,1.175,.615,.142);
  for (const h of [.454,1.424]) {
    box('steel',-14.047,2.935,h+.062,.989,.154,.92);
    trim('black',-14.047,3.014,h+.137,.833,.024,.544);
    for (const s of sides) {
      trim(white,-14.047+s*.19,3.035,h+.143,.326,.038,.442);
      trim('ion',-14.047+s*.19,3.057,h+.248,.149,.012,.038);
    }
    trim('edge',-14.047,3.027,h-.296,.453,.045,.058);
  }

  // An emergency chest and a washstand with sealed dressing drawers
  // flank the entrance. Latches hold the supply cases above them.
  for (const x of [-12.232,-7.031]) {
    box('slate',x,2.711,.119,1.652,.531,.238);
    box(white,x,2.691,.632,1.823,.604,.788);
    box('edge',x,2.721,1.061,1.875,.686,.074);
    for (const side of sides) {
      const u = x+side*.441;
      for (const h of [.39,.633,.876]) {
        trim('slate',u,3.004,h,.85,.04,.228);
        trim('edge',u,3.029,h+.022,.553,.046,.042);
        trim(h>.7?amber:blue,u+.34,3.032,h,.059,.023,.127);
      }
    }
    box('steel',x,2.612,2.106,1.911,.381,.095);
    trim('lamp',x,2.704,2.049,1.692,.123,.022);
  }
  const sink = -7.031;
  box('slate',sink,2.798,1.101,1.416,.413,.014);
  for (const s of sides) {
    trim(white,sink+s*.689,2.81,1.139,.047,.471,.096);
    trim(white,sink,2.81+s*.219,1.139,1.341,.043,.096);
  }
  box('steel',sink,2.519,1.271,.072,.072,.381);
  box('edge',sink,2.677,1.469,.072,.381,.069);
  box('steel',sink,2.836,1.418,.072,.072,.091);
  for (const s of sides) {
    const x = sink+s*.602;
    box(white,x,2.518,1.724,.251,.178,.384);
    trim(blue,x,2.616,1.748,.151,.029,.14);
    box('slate',x,2.569,1.523,.067,.056,.054);
  }
  for (const x of [-12.666,-11.798,-5.162,-4.256]) {
    const h = x < -9 ? 1.506 : .943;
    box(blue,x,2.659,h,.806,.492,.691);
    trim('slate',x,2.922,h,.72,.054,.565);
    cross(x,2.953,h+.065,.29);
    trim('edge',x,2.969,h-.162,.379,.048,.043);
  }
  box('steel',-4.709,2.697,.288,1.873,.539,.576);
  box('steel',-4.709,2.694,1.328,1.873,.546,.094);
  box(white,-4.709,2.583,1.855,1.844,.34,.96);
  for (const s of sides) {
    const u = -4.709+s*.451;
    trim('plate',u,2.758,1.855,.871,.052,.893);
    trim('edge',u-s*.341,2.808,1.75,.049,.055,.328);
    for (let i=0; i<3; i++) trim('black',u,2.793,2.045+i*.069,.589,.021,.029);
  }

  // Independent headwalls carry a task light, patient monitor, gas
  // outlets and paired syringe pumps above each stretcher coupling.
  function headwall(x) {
    box(white,x,7.425,1.4,1.955,.174,2.142);
    trim(blue,x,7.329,1.243,1.952,.021,.216);
    const bezel = loft(g,'steel',[[-.07,0,0,.426,.266,.035],[.07,0,0,.426,.266,.035]]);
    bezel.position.set(x,7.27,deck+1.762);
    bezel.rotation.x = Math.PI/2;
    trim('black',x,7.198,1.762,.786,.006,.465);
    box('slate',x,6.928,2.456,1.962,1.168,.132);
    trim(white,x,6.353,2.455,1.956,.056,.113);
    trim('lamp',x,6.482,2.377,1.649,.171,.032);
    for (const s of sides) {
      const u = x+s*.67;
      box('steel',u,7.242,1.74,.356,.192,.636);
      for (const t of sides) {
        const h = 1.75+t*.137;
        trim(white,u,7.123,h,.322,.069,.228);
        trim('black',u-.041,7.083,h,.188,.023,.132);
        trim(s*t<0 ? 'ion':'hot',u-.066,7.068,h+.02,.111,.011,.025);
        trim('plate',u+.104,7.074,h,.053,.046,.134);
      }
      // Park the patient leads in clips outboard of the head cushion.
      const path = new CatmullRomCurve3([
        new Vector3(u,7.201,deck+1.45),new Vector3(u,7.164,deck+1.149),
        new Vector3(u,7.189,deck+.942),new Vector3(u,7.349,deck+.881),
      ]);
      const lead = new Mesh(new TubeGeometry(path,7,.016,5),material('black'));
      lead.userData.walkSurface = true;
      g.add(lead);
      const port = x+s*.256;
      drum(g,'steel',port,7.298,deck+1.243,.078,.086,8).rotation.x = Math.PI/2;
      trim(s<0?'ion':amber,port,7.245,1.243,.076,.021,.076);
    }
  }

  // A flat transfer deck locks into a recessed pedestal. The side
  // rails pivot below it for loading. Each harness clips to both edges.
  function stretcher(x) {
    const y = 6.01;
    loft(g,'slate',[[0,0,0,.525,1.084,.148],[.139,0,0,.525,1.084,.148],
      [.23,0,0,.431,.961,.126]]).position.set(x,y,deck);
    for (const s of sides) {
      box('steel',x,y+s*.554,.383,.597,.359,.308);
      box('edge',x,y+s*.554,.588,.473,.257,.211);
    }
    loft(g,'steel',[[.633,0,0,.472,1.043,.133],[.73,0,0,.577,1.17,.106]])
      .position.set(x,y,deck);
    box(white,x,y,.79,1.16,2.342,.12);
    box('plate',x,y,.93,1.04,2.19,.16);
    loft(g,'cream',[[1.01,0,0,.404,.246,.065],[1.117,0,0,.368,.208,.073]])
      .position.set(x,y+.776,deck);
    for (const s of sides) {
      const rail = x+s*.546;
      for (const end of sides) {
        box('steel',rail,y+end*.553,.948,.051,.055,.35).rotation.x = -end*.417;
        trim('black',x+s*.533,y+end*.38,.933,.026,.098,.196);
      }
      box(white,rail,y,1.115,.058,1.38,.073);
      trim(blue,rail,y,1.115,.069,.693,.079);
      trim('black',x,y+s*.38,1.019,1.073,.099,.018);
      trim('edge',x+.207,y+s*.38,1.037,.142,.119,.02);
      trim(amber,x+.207,y+s*.38,1.053,.063,.058,.016);
      box('steel',x+s*.398,4.878,.973,.079,.061,.382).rotation.y = -s*.198;
      trim('oxide',x+s*.35,4.942,.132,.141,.137,.066);
      trim('edge',x+s*.35,4.879,.139,.088,.043,.027);
      trim('black',rail,y,1.115,.071,.477,.081);
    }
    box(blue,x,4.878,1.166,.801,.079,.082);
    trim(white,x,4.878,1.166,.429,.085,.087);
    box('steel',x,4.832,.798,.695,.057,.167);
    trim('black',x,4.8,.798,.58,.012,.132);
  }

  for (let i=0; i<6; i++) {
    const x = center+(i-2.5)*2.04;
    headwall(x);
    stretcher(x);
  }
}

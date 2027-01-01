import { CatmullRomCurve3, Group, Mesh, TubeGeometry, Vector3 } from 'three';
import { block, drum, loft, material } from '../battlecruiser-precursor/forms.mjs';
import { batch } from '../battlecruiser-precursor/model.mjs';
import { magBoot } from './goliath/boot.mjs';
import { helmet } from './goliath/helmet.mjs';

const sides = [-1,1];

function gauge(g,x,angle) {
  const dial = (paint,y,r,h) => {
    drum(g,paint,x,y,1.681,r,h,20).rotation.x = Math.PI/2;
  };
  dial('edge',-.018,.152,.073);
  dial('black',-.058,.136,.016);
  dial('cream',-.07,.112,.011);
  for (let i=-3;i<=3;i++) {
    const a = i*.61;
    block(g,i===3?'oxide':'slate',x+Math.sin(a)*.098,-.078,1.681+Math.cos(a)*.098,
      .009,.006,.022).rotation.y = a;
  }
  block(g,'oxide',x+.032*Math.sin(angle),-.086,1.681+.032*Math.cos(angle),
    .013,.009,.126).rotation.y = angle;
  dial('steel',-.095,.026,.027);
}

// The pressure collar takes the same Mk II helmet as the racks across the
// deck. Route supply and return hoses down to the sides of the mandrel.
function sealCheck(g,parts) {
  helmet(parts,'rack');
  drum(g,'slate',0,-.065,1.069,.249,.138,16);
  drum(g,'oxide',0,-.065,1.144,.208,.034,16);
  drum(g,'edge',0,-.065,1.19,.164,.066,16,.126);
  for (const s of sides) {
    const x = s*.936;
    drum(g,'steel',x,.084,1.41,.132,.82,12);
    drum(g,'edge',x,.084,1.861,.132,.082,12,.055);
    for (const z of [1.16,1.72]) block(g,'slate',x,.091,z,.314,.338,.082);
    block(g,'oxide',x,.084,1.919,.173,.066,.047);
    drum(g,'edge',s*.801,.084,1.862,.029,.27,10).rotation.y = Math.PI/2;
    block(g,'black',s*.667,.117,1.397,.269,.259,.347);
    block(g,'plate',s*.667,.046,1.69,.353,.089,.446);
    gauge(g,s*.667,s*.58);
    block(g,'oxide',s*.667,-.023,1.334,.158,.089,.107);
    const hose = new CatmullRomCurve3([
      [s*.667,-.039,1.334],[s*.672,-.222,1.307],[s*.521,-.244,1.097],
      [s*.366,-.112,1.07],[s*.231,-.065,1.07],
    ].map(p => new Vector3(...p)));
    g.add(new Mesh(new TubeGeometry(hose,16,.023,6),material(s>0?'oxide':'black')));
    drum(g,'edge',s*.25,-.065,1.07,.044,.066,8).rotation.y = Math.PI/2;
  }
  return 1.223-1.8;
}

// Independent steel pads let the pair of overhead rams pull against the
// magnetic soles. The two load traces sit outboard of the lifting bridge.
function bootCheck(g,parts) {
  block(g,'oxide',0,-.033,1.877,1.264,.208,.174);
  for (const s of sides) {
    magBoot(parts,s,false);
    const x = s*.2;
    block(g,'steel',x,-.065,1.039,.354,.537,.078);
    block(g,'edge',x,-.065,1.089,.331,.503,.022);
    block(g,'slate',s*.534,-.033,1.403,.128,.182,.806);
    block(g,'edge',s*.534,-.131,1.399,.049,.026,.731);
    drum(g,'black',x,-.016,1.701,.082,.292,12);
    drum(g,'edge',x,-.016,1.467,.049,.217,10);
    drum(g,'oxide',x,-.016,1.354,.076,.059,10);
    const panel = s*.963;
    block(g,'slate',panel,.162,1.598,.587,.159,.953);
    block(g,'black',panel,.072,1.699,.517,.033,.633);
    for (let i=0;i<7;i++) {
      const h = .146+.29*Math.sin(.42*i+s*.23)**2;
      block(g,i===6?'hot':'ion',panel-.18+i*.06,.049,1.473+h/2,.031,.015,h);
    }
    for (const t of sides) {
      block(g,t>0?'oxide':'edge',panel+t*.108,.053,1.252,.147,.097,.086);
    }
  }
  return 1.1;
}

// The two stations face the prep lanes (−Y). Stow service tools below
// each end of the test bed, leaving the central heel bar clear.
export function testBench(starboard) {
  const g = new Group();
  block(g,'slate',0,.293,1.143,2.794,.125,2.286);
  block(g,'steel',0,.217,1.554,2.674,.061,1.177);
  block(g,'black',0,.039,2.191,2.803,.605,.146);
  block(g,starboard?'oxide':'plate',0,-.274,2.191,2.803,.041,.146);
  // The fascia carries the test name in Walk.
  block(g,'black',0,-.292,2.191,2.617,.008,.136);
  block(g,'lamp',0,-.187,2.105,2.52,.084,.033);
  loft(g,'edge',[[.894,0,0,1.417,.374,.067],[.976,0,0,1.417,.374,.067]]);
  block(g,'black',0,-.065,.988,2.684,.559,.024);
  drum(g,'edge',0,-.192,.194,.043,1.283,10).rotation.y = Math.PI/2;
  for (const s of sides) {
    const x = s*.97;
    block(g,'slate',x,0,.447,.777,.631,.894);
    for (const z of [.25,.619]) {
      block(g,'plate',x,-.322,z,.714,.062,.331);
      block(g,'black',x,-.355,z+.056,.389,.022,.092);
      block(g,'edge',x,-.368,z+.064,.31,.028,.03);
      block(g,starboard?'hot':'ion',x+s*.286,-.358,z+.056,.063,.016,.037);
    }
  }
  // Bake the boot subassemblies before installation to preserve their
  // millimetre-to-metre transforms and keep every deck child a single mesh.
  const parts = new Group();
  const dz = starboard ? sealCheck(g,parts) : bootCheck(g,parts);
  batch(parts);
  for (const piece of [...parts.children]) {
    piece.position.set(0,-.065,dz);
    g.add(piece);
  }
  return g;
}

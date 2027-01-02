import { CatmullRomCurve3, Vector3 } from 'three';
import { fitting, panel, surface } from './helmetTools.mjs';
import { nameplate } from './browPlate.mjs';

export function dome(g,s,hero) {
  // The lower rim follows the dogleg in the lens seal. Continue its raised
  // edge around the temple, leaving a narrow stripe on the front bevel.
  const lip = [
    [45,-210,2152],[68,-195,2128],[77,-186,2119],[89,-175,2116],[106,-145,2112],
    [115,-111,2110],[121,-67,2111],[123,-33,2113],[119,5,2127],[104,43,2141],
    [77,76,2153],[42,90,2160],
  ];
  const ledge = (height,inset) => lip.map(([x,y,z]) =>
    [x*(1-inset),y-(y+44)*inset,z+height]);
  const upper = ledge(13,.018);
  panel(g,s,hero,[
    upper,
    [[47,-195,2181],[61,-188,2169],[72,-178,2160],[83,-165,2155],[99,-141,2150],
     [107,-109,2149],[113,-66,2150],[114,-32,2151],[109,4,2158],[98,41,2168],
     [73,72,2176],[42,83,2180]],
    [[45,-179,2199],[55,-170,2192],[63,-161,2188],[72,-148,2185],[85,-128,2182],
     [91,-103,2178],[97,-65,2179],[98,-32,2180],[93,3,2184],[82,37,2188],
     [63,60,2196],[42,70,2198]],
    [[42,-155,2206],[49,-149,2203],[54,-142,2201],[60,-132,2199],[65,-116,2198],
     [69,-96,2199],[73,-64,2200],[74,-32,2201],[70,3,2202],[62,28,2202],
     [53,39,2206],[42,44,2210]],
    [[42,-139,2210],[42,-128,2212],[42,-117,2214],[42,-104,2216],[42,-89,2218],
     [42,-69,2219],[42,-43,2220],[42,-20,2219],[42,1,2218],[42,15,2217],
     [42,25,2215],[42,35,2213]],
  ]);
  // Subdivide each rail exactly as the adjoining panel edge.
  const rail = row => hero ? new CatmullRomCurve3(row.map(p => new Vector3(...p)))
    .getPoints((lip.length-1)*3).map(p => p.toArray()) : row;
  const edge = rail(lip), bevel = hero ? rail(ledge(2,-.004)) : edge;
  const stripe = rail(ledge(5,0)), border = rail(ledge(9,.005));
  surface(g,s,'shadow',[rail(ledge(-3,.21)),edge]);
  if (hero) surface(g,s,'edge',[edge,bevel]);
  surface(g,s,'plate',[bevel,stripe]);
  surface(g,s,hero ? 'oxide' : 'copper',[stripe,border]);
  surface(g,s,'plate',[border,rail(upper)]);
  if (!hero) return;
  // Louvered air intakes sit on the shoulders of the central crest.
  const vent = fitting(g,s,[59,-102,2204.5],[.68,-.14,1]);
  vent.plate('plate',[[-24,-17],[24,-17],[24,17],[-24,17]],2.4,6,1);
  vent.plate('shadow',[[-19,-14],[19,-14],[19,14],[-19,14]],2.7,1);
  for (let u=-15; u<=15; u+=6) {
    vent.plate('plate',[[u-1,-13],[u+2,-13],[u+2,13],[u-1,13]],3.5,1,.4);
  }
}

function releaseCatch(g,s) {
  // Two folded legs meet at a mitred corner on the sloping rail.
  const tab = fitting(g,s,[29,-146,2214],[.145,-.407,.9]);
  tab.plate('edge',[[-7,9],[8,0],[12,5],[-5,16],[-7,14]],5,9,1);
  tab.plate('edge',[[0,-25],[3,-26],[5,-23],[12,5],[8,0]],5,10,.8);
  tab.disc('rubber',-1,9.5,1.3,5.3,1,8);
  tab.disc('rubber',3,7,1.3,5.3,1,8);
}

export function crest(g,hero) {
  // y, z, half-width and the angle of the outward normal. Preserve a flat
  // landing on the back of the helmet for the circular disconnect.
  const spine = [
    [-220,2157,48,-1.107],[-213,2171,51,-1.107],[-208,2181,52,-1.107],
    [-199.5,2198,48,-.95],[-187,2206,45,-.55],[-165,2213,42,-.4],
    [-134,2222,42,-.28],[-85,2236,42,-.14],[-47,2240,42,0],
    [-14,2239,42,.09],[13,2232,42,.31],[42,2218,42,.61],
    [75,2190,40,.99],[94,2156,41,1.27],[104,2124,42,1.51],
    [105,2086,42,1.57],[105,2044,42,1.57],[103,2037,38,1.69],
  ];
  const arc = hero ? new CatmullRomCurve3(spine.map(([y,z]) => new Vector3(0,y,z)))
    .getPoints((spine.length-1)*3) : null;
  // Keep the top of the arched rail exactly on the standing-height datum.
  const stations = arc ? arc.map(({y,z},i) => {
    const j = Math.min(Math.floor(i/3),spine.length-2), t = i/3-j;
    const blend = k => (1-t)*spine[j][k]+t*spine[j+1][k];
    return [y,Math.min(2240,z),blend(2),blend(3)];
  }) : spine;
  function strip(finish, profile) {
    const rows = stations.map(([y,z,w,a]) => profile.map(([t,d]) => [
      t*w, y-d*Math.sin(a), z-d*Math.cos(a),
    ]));
    surface(g,1,finish,rows);
    return rows[0];
  }
  strip('shadow',[[-1.21,37],[-1.035,8],[-.9,6],[.9,6],[1.035,8],[1.21,37]]);
  const front = strip('plate',hero
    ? [[-1,8],[-.97,5.5],[-.9,4],[-.65,2.1],[-.35,.6],[0,0],
       [.35,.6],[.65,2.1],[.9,4],[.97,5.5],[1,8]]
    : [[-1,7],[-.55,1.5],[0,0],[.55,1.5],[1,7]]);
  // Wrap the gasket round the screws, matching the leading edge of the rail.
  function gasket(width,y,z,bend,rise) {
    return front.map(([x]) => {
      const t = x/spine[0][2];
      return [width*t,y+bend*t*t,z+rise*Math.max(0,(Math.abs(t)-.65)/.35)];
    });
  }
  const seat = [
    gasket(54,-195,2131,20,9),gasket(54,-215,2133,16,10),
    gasket(50,-216,2143,13,5),front,
  ];
  surface(g,1,'shadow',seat);
  // Turn both ends into the dome to close the corners under the peak.
  for (const s of [-1,1]) {
    surface(g,s,'shadow',seat.map(row => {
      const [x,y,z] = row.at(-1);
      return [[x,y,z],[x+6,y+14,z+22]];
    }));
    if (hero) {
      releaseCatch(g,s);
      const screw = fitting(g,s,[34,-211,2148],[.17,-.92,-.35]);
      screw.bolt(0,0,2,4.2);
    }
  }
  nameplate(g,hero);
}

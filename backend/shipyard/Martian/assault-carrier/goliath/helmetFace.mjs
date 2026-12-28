import { CatmullRomCurve3, Vector3 } from 'three';
import { fitting, panel, surface } from './helmetTools.mjs';

export function mandible(g,s,hero) {
  // The red line is part of the curved shell. Share its edges with the
  // chin and the underside, all the way up under the cheek guards.
  function arc(row) {
    if (!hero) return row;
    return new CatmullRomCurve3(row.map(p => new Vector3(...p)))
      .getPoints((row.length-1)*3).map(p => p.toArray());
  }
  const jaw = [
    arc([[0,-108,1947],[16,-108,1947],[28,-95,1951],[43,-85,1958],
      [56,-78,1966],[69,-58,1976],[77,-42,1986],[83,-23,1995],[82,-2,2005]]),
    arc([[0,-116,1914],[18,-114,1914],[33,-109,1917],[51,-100,1924],
      [67,-88,1933],[76,-72,1943],[84,-49,1957],[89,-26,1967],[87,-2,1974]]),
    arc([[0,-157,1900],[19,-155,1900],[37,-150,1901],[57,-135,1906],
      [77,-112,1919],[93,-88,1936],[103,-60,1950],[108,-32,1961],[103,0,1969]]),
    arc([[0,-189,1898],[20,-186,1899],[40,-177,1905],[61,-157,1917],
      [81,-136,1931],[99,-113,1949],[112,-85,1961],[121,-53,1971],[118,-6,1986]]),
    arc([[0,-198,1900],[20,-196,1901],[39,-188,1908],[60,-171,1926],
      [78,-153,1949],[94,-134,1976],[111,-106,1987],[122,-62,2001],[119,-10,2015]]),
    arc([[0,-200,1903],[20,-198,1904],[38,-191,1911],[59,-174,1929],
      [77,-156,1952],[93,-137,1979],[111,-108,1991],[122,-62,2005],[119,-10,2019]]),
    arc([[0,-201,1909],[21,-199,1911],[40,-191,1919],[58,-177,1937],
      [74,-162,1959],[89,-144,1986],[112,-114,1999],[124,-63,2011],[121,-12,2026]]),
    arc([[0,-196,1915],[21,-194,1920],[39,-186,1932],[55,-176,1946],
      [68,-166,1966],[82,-153,1992],[107,-111,2014],[122,-58,2027],[117,-10,2040]]),
    arc([[0,-176,1922],[20,-173,1928],[38,-165,1940],[54,-154,1954],
      [64,-144,1977],[78,-133,2002],[101,-87,2022],[111,-55,2030],[105,-10,2040]]),
  ];
  surface(g,s,'rubber',jaw.slice(0,3));
  surface(g,s,'shadow',jaw.slice(2,5));
  surface(g,s,hero ? 'oxide' : 'copper',jaw.slice(4,6));
  surface(g,s,'shadow',jaw.slice(5));
  const rear = jaw.map(row => row.at(-1));
  surface(g,s,'rubber',[rear.map(([x,y,z]) => [.72*x,y-18,z+16]),rear],true);
}

function optics(g,s,hero) {
  const lamp = fitting(g,s,[103,-150,1999],[.26,-1,.12]);
  lamp.plate('rubber',[[-14,-10],[7,-13],[12,-6],[12,11],[-8,10]],3,9,hero ? 1.5 : 0);
  if (!hero) {
    lamp.disc('gold',0,0,6.4,4,2,8);
    return;
  }
  // Turn the reflector back inside its retaining ring. Keep the diode
  // behind the lip so the light disappears from a grazing angle.
  function ring(radius,depth) {
    return Array.from({length:25},(_,i) => {
      const angle = i*Math.PI/12, x = radius*Math.cos(angle), z = radius*Math.sin(angle);
      return [104+x,-150-depth+.26*x+.12*z,1999.5+z];
    });
  }
  surface(g,s,'shadow',[ring(8.8,2),ring(8.4,5),ring(7.5,5.6)]);
  surface(g,s,'steel',[ring(7.5,5.6),ring(6.7,6.1)]);
  surface(g,s,'light',[ring(6.7,6.1),ring(5.8,5.9)]);
  surface(g,s,'steel',[ring(5.8,5.9),ring(5,4.7)],true);
  surface(g,s,'light',[ring(5,4.7),ring(3.3,4)],true);
  surface(g,s,'edge',[ring(3.3,4),ring(2.3,3.7)]);
  surface(g,s,'gold',[ring(2.6,3.5),ring(2.2,4.7),ring(1.1,5.1)]);
  lamp.disc('gold',0,0,1.4,5.1,1.5,12);

  const stud = fitting(g,s,[110,-144,2038],[.35,-1,.14]);
  stud.plate('shadow',[[-14,-6],[4,-9],[8,-6],[8,5],[4,9],[-9,13]],3,10,1.5);
  stud.bolt(0,0,4.5,5);
  stud.plate('rubber',[[-3,-.3],[3,-.8],[3,.3],[-3,.8]],5.5,1);
}

export function cheek(g,s,hero) {
  // The flat landing for the lamp rolls sharply into the filter fairing.
  panel(g,s,hero,[
    [[80,-156,1985],[101,-151,1980],[110,-146,1977],[116,-130,1974],[119,-103,1977],[120,-80,1981]],
    [[88,-152,2008],[104,-149,2006],[116,-144,2004],[122,-127,2001],[128,-101,1997],[131,-74,1994]],
    [[94,-148,2030],[107,-145,2027],[117,-141,2025],[122,-126,2022],[125,-100,2017],[129,-70,2012]],
    [[98,-145,2050],[109,-142,2047],[118,-138,2044],[121,-123,2040],[123,-95,2030],[127,-71,2019]],
    [[102,-142,2070],[111,-139,2067],[117,-135,2064],[119,-119,2056],[122,-94,2040],[125,-74,2024]],
  ],'shadow','plate',2);
  optics(g,s,hero);
  // Replaceable slotted cartridge with a canted leading edge.
  const filter = fitting(g,s,[125,-35,2002],[1,-.07,-.18]);
  filter.plate('shadow',[[-24,-25],[19,-15],[35,-6],[37,15],[29,26],[9,26],[-38,13]],4,17);
  if (!hero) return;
  filter.plate('rubber',[[-21,-21],[17,-12],[32,-4],[33,13],[27,22],[10,22],[-34,11]],5,3);
  for (let i=0; i<6; i++) {
    const x = i*8-17;
    filter.plate('shadow',[[x,-13+i*2],[x+3,-12+i*2],[x-5,12+i*1.3],[x-8,11+i*1.3]],6,2);
  }
  filter.plate('plate',[[-11,-18],[-6,-17],[-19,15],[-24,14]],7,3,1);

  // Follow the split between the temple and the removable cheek plate.
  const seam = [[101,-145,2062],[111,-142,2059],[118,-137,2056],
    [121,-120,2048],[124,-94,2033],[127,-75,2020]];
  const offset = (dz,d=0) => seam.map(([x,y,z]) => [x-d,y+d,z+dz]);
  surface(g,s,'plate',[offset(-3,4),offset(-2),seam]);
  surface(g,s,'oxide',[seam,offset(1.5)]);
  surface(g,s,'plate',[offset(1.5),offset(3.5),offset(4,4)]);

  // Cam rail under the brim and the two exposed pivots for its latch.
  const rail = fitting(g,s,[117,-74,2086],[.94,-.27,.25]);
  rail.plate('shadow',[[-36,-12],[-30,-17],[31,10],[34,16],[28,22],[-35,-4]],2,14,1);
  rail.plate('edge',[[-27,-12],[24,9],[25,13],[-28,-9]],3,2);
  rail.plate('rubber',[[-24,-10],[21,9],[21,11],[-24,-8]],3.6,1);
  rail.bolt(-29,-10,4,4.5);
  rail.bolt(27,14,4,4.5);
  rail.bolt(-30,5,1,4);

  const jaw = fitting(g,s,[75,-155.5,1942],[.78,-.62,-.1]);
  jaw.plate('shadow',[[-20,-12],[-14,-17],[24,8],[20,14]],2,11);
  jaw.plate('plate',[[-17,-12],[-14,-15],[21,8],[18,12]],3,2);
  jaw.plate('rubber',[[-13,-11],[-11,-12],[17,7],[16,9]],3.8,2);
  jaw.bolt(-24,-14,2,5);

  // Retaining clips sit just below the enamel on the visor seal.
  for (const center of [[48,-185,1930],[65,-171,1953],[80,-155,1976]]) {
    const clip = fitting(g,s,center,[.67,-.71,.08]);
    clip.plate('shadow',[[-8,-5],[-5,-7],[8,5],[5,7]],1.5,7,.8);
    clip.plate('plate',[[-5,-4],[-3,-5],[5,4],[3,5]],2,1);
  }
}

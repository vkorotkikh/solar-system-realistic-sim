import { CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import layout from '../../../../../backend/shipyard/Martian/assault-carrier/layout.json' with { type: 'json' };

// A still for the panoramic wall on D05. Paint once at boarding, without
// fetching media or spending any of the flight render loop on the display.
function canyon() {
  const art = document.createElement('canvas');
  const w = art.width = 2196, h = art.height = 612;
  const p = art.getContext('2d')!;
  let seed = 3205;
  const random = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;

  const sky = p.createLinearGradient(0,0,0,h);
  sky.addColorStop(0,'#142539');
  sky.addColorStop(.24,'#6a6374');
  sky.addColorStop(.43,'#e18767');
  sky.addColorStop(.59,'#ffc482');
  sky.addColorStop(1,'#92392d');
  p.fillStyle = sky;
  p.fillRect(0,0,w,h);
  for (let i = 0; i < 580; i++) {
    const y = random() ** 2 * 179, size = .5 + random() ** 4 * 2;
    p.fillStyle = 'rgba(235,248,255,' + (.78 - y/224) + ')';
    p.fillRect(random()*w,y,size,size);
  }

  function mist(y: number, spread: number, count: number, tint: string) {
    p.fillStyle = tint;
    for (let i = 0; i < count; i++) {
      p.beginPath();
      p.ellipse(random()*w, y + random()*spread, 60 + random()*306, 2 + random()*9,
        (random()-.6)*.15, 0, Math.PI*2);
      p.fill();
    }
  }
  mist(131,224,176,'#ffbea80b');
  const sun = 1305;
  function halo(radius: number, center: string, rim: string) {
    const glow = p.createRadialGradient(sun,275,0,sun,275,radius);
    glow.addColorStop(0,center);
    glow.addColorStop(.34,rim);
    glow.addColorStop(1,'#feb39500');
    p.fillStyle = glow;
    p.fillRect(0,0,w,h);
  }
  halo(629,'#e7faff','#babedda0');
  halo(145,'#ffffff','#ffebca9c');
  p.beginPath();
  p.arc(sun,275,29,0,Math.PI*2);
  p.fillStyle = '#fffde9';
  p.fill();

  // Break up each skyline at several scales. Project strata down from the
  // lip, picking out ribs toward the light. Dust softens the base of the cliff.
  function escarpment(points: number[][], rough: number, shadow: string, light: string, base: number) {
    const noise = new Float32Array(w);
    for (const span of [128,54,27,13,5,2]) {
      let a = 0;
      for (let i = 0; i < w; i += span) {
        const b = (random()-.5) * Math.sqrt(span) * rough;
        for (let j = 0; j < span && i+j < w; j++) noise[i+j] += a + (b-a)*j/span;
        a = b;
      }
    }
    const top: number[] = [];
    p.beginPath();
    p.moveTo(0,h);
    for (let x = 0, k = 1; x < w; x++) {
      while (points[k][0] < x) k++;
      const [u,a] = points[k-1], [v,b] = points[k];
      const y = top[x] = a + (b-a)*(x-u)/(v-u) + noise[x];
      p.lineTo(x,y);
    }
    p.lineTo(w,h);
    p.save();
    p.clip();
    const gradient = p.createLinearGradient(0,base-137,0,base+103);
    gradient.addColorStop(0,shadow);
    gradient.addColorStop(1,light);
    p.fillStyle = gradient;
    p.fillRect(0,0,w,h);
    p.fillStyle = light;
    for (let x = 1; x < w-1; x++) {
      const slope = (top[x+1]-top[x-1]) * Math.sign(sun-x);
      const y = top[x];
      p.globalAlpha = Math.min(.72, Math.max(.02,slope*.14) + random()*.11);
      const end = y + (base-y) * (.25+random());
      p.beginPath();
      p.moveTo(x,y);
      p.lineTo(x+2.5,y);
      p.lineTo(x+Math.sign(sun-x)*(end-y)*.19,end);
      p.fill();
      p.globalAlpha = .73;
      p.fillRect(x,y,1,1+random()*3);
    }
    for (let i=0; i<1540; i++) {
      p.globalAlpha = .02 + random()*.12;
      p.fillStyle = i%3 ? shadow : light;
      p.fillRect(random()*w,base-random()*441,4+random()*120,.45+random()*2);
    }
    p.restore();
  }
  escarpment([[0,290],[810,288],[940,335],[1135,302],[1240,329],[1400,311],
    [1610,268],[w,282]], 2.6,'#b4685e','#ffbb83',371);
  mist(335,55,75,'#ffd6ab1e');
  escarpment([[0,222],[646,198],[691,265],[818,301],[845,346],[1138,397],
    [1410,371],[1543,314],[1581,242],[1681,220],[1714,177],[w,152]],
    2.8,'#804354','#f28a5f',410);
  mist(395,71,98,'#ffac801a');
  escarpment([[0,135],[386,97],[414,167],[534,177],[560,241],[598,266],[647,363],
    [846,448],[1234,530],[1598,407],[1801,286],[1842,195],[1911,171],[1943,108],[w,103]],
    3.4,'#402437','#d66c48',495);
  mist(483,59,48,'#eb92651d');
  halo(420,'#ffe2c9a6','#ffae7730');
  escarpment([[0,160],[171,224],[229,364],[391,435],[823,586],[1134,644],[1460,626],
    [1679,562],[1933,469],[2078,307],[w,239]], 3,'#131826','#854139',649);

  const pixels = p.getImageData(0,0,w,h);
  for (let i=0; i<pixels.data.length; i+=4) {
    const grain = (random()-.5)*12;
    for (let j=i; j<i+3; j++) pixels.data[j] += grain;
  }
  p.putImageData(pixels,0,0);
  return art;
}

export function cinemaScreen(): Mesh<PlaneGeometry, MeshBasicMaterial> {
  const map = new CanvasTexture(canyon());
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  const wall = new Mesh(new PlaneGeometry(9.76,2.72),new MeshBasicMaterial({ map, toneMapped:false }));
  // In ship coordinates +Z is up and the audience is on the +Y side.
  wall.rotation.set(Math.PI/2,0,Math.PI,'ZXY');
  wall.position.set(10,-14.05,layout.loungeDeck+2);
  return wall;
}

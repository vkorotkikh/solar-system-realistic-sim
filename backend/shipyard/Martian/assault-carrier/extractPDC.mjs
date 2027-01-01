// Share Hyperion's actual casting without embedding a second ship in the
// offline viewer. The skiff supplies its own telescoping pedestal.
import { writeFileSync } from 'node:fs';
import { BufferGeometry, Float32BufferAttribute, Color } from 'three';
import { readOfflineShip } from '../battlecruiser-heavy-v3/range/offlineShip.mjs';
import { finishMount } from '../battlecruiser-heavy-v3/pdcFinish.mjs';

const { pdc, parts } = readOfflineShip();
const { v, f } = parts.find(p => p.key === 'pdc-bow');
const geometry = new BufferGeometry();
geometry.setAttribute('position',new Float32BufferAttribute(v,3));
const triangles = geometry.setIndex(f).toNonIndexed();
finishMount(triangles,pdc,false);
const { position, color } = triangles.attributes;
const surfaces = {
  '414753':'slate', 'ffffff':'plate', '0b0c10':'black', '343a42':'steel',
  'a5b3bd':'edge', '202631':'black',
};
const faces = {};
for (let i=0; i<f.length; i+=3) {
  // The four yoke legs start on the top surface of the old foot.
  if ([i,i+1,i+2].every(j=>position.getX(j)<=pdc.baseTopM+.0001)) continue;
  const paint = surfaces[new Color().fromBufferAttribute(color,i).getHexString()];
  if (!paint) throw new Error('Unknown Hyperion PDC finish');
  (faces[paint] ??= []).push(...f.slice(i,i+3));
}
writeFileSync(new URL('hyperionPDC.json',import.meta.url),JSON.stringify({pdc,v,faces})+'\n');

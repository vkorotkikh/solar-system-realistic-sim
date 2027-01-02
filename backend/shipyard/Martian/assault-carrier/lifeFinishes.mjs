import { material } from '../battlecruiser-precursor/forms.mjs';

const finishes = { air:0x167f7f, water:0x2372b0, ceramic:0xbbccd1, reject:0xcf872b };
for (const [name,rgb] of Object.entries(finishes)) {
  const paint = material('plate').clone();
  paint.name = 'ECLSS ' + name;
  paint.color.setHex(rgb);
  paint.roughness = .45;
  finishes[name] = paint;
}
export const supportPaint = name => finishes[name] ?? material(name);

// One transparent batch for the inspection panes along both trains.
export const lifeGlass = material('plate').clone();
lifeGlass.name = 'Life support safety glass';
lifeGlass.color.setHex(0x94c8d1);
Object.assign(lifeGlass, { transparent:true, opacity:.21, depthWrite:false, roughness:.16, metalness:.08 });

import { CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { paintInstrument, type Instrument } from './kiteScreens';

export type Graphic = { geometry: PlaneGeometry; text: string; instrument?: Instrument };

/** The close-up room kit shares a single printed sheet across all its signs and screens. */
export function cabinGraphics(parts: Graphic[]) {
  const screens = [...new Set(parts.flatMap(part => part.instrument ? [part.instrument] : []))];
  const labels = [...new Set(parts.filter(part => !part.instrument).map(part => part.text))];
  const width = screens.length > 4 || labels.length > 64 ? 2048 : 1024;
  const base = Math.ceil(screens.length / (width / 512)) * 320;
  const height = base + Math.ceil(labels.length / (width / 256)) * 48;
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  const ctx = canvas?.getContext('2d');
  const texture = canvas && ctx ? new CanvasTexture(canvas) : null;
  if (texture && canvas && ctx) {
    canvas.width = width;
    canvas.height = height;
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 4;
    screens.forEach((kind, i) => {
      ctx.save();
      ctx.translate(i * 512 % width, Math.floor(i * 512 / width) * 320);
      ctx.beginPath();
      ctx.rect(0, 0, 512, 320);
      ctx.clip();
      paintInstrument(ctx, kind);
      ctx.restore();
    });
    ctx.fillStyle = '#e4eef0';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 40px Arial, sans-serif';
    labels.forEach((label, i) => {
      ctx.save();
      ctx.translate(i * 256 % width + 128, base + Math.floor(i * 256 / width) * 48 + 26);
      ctx.scale(244 / Math.max(1, ctx.measureText(label).width), 1);
      ctx.fillText(label, 0, 0);
      ctx.restore();
    });
  }
  for (const { geometry, text, instrument } of parts) {
    const col = instrument ? screens.indexOf(instrument) : labels.indexOf(text);
    const w = instrument ? 512 : 256, h = instrument ? 320 : 48;
    const x = col * w % width, y = Math.floor(col * w / width) * h + (instrument ? 0 : base);
    const uv = geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, (x + 2 + (w - 4) * uv.getX(i)) / width, 1 - (y + 2 + (h - 4) * (1 - uv.getY(i))) / height);
    }
  }
  const mesh = new Mesh(mergeGeometries(parts.map(part => part.geometry)), new MeshBasicMaterial({
    map: texture, alphaTest: .35, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  }));
  mesh.name = 'Cabin stencils and displays';
  return mesh;
}

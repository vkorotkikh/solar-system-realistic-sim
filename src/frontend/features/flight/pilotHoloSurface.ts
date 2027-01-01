import { MathUtils, Quaternion, Triangle, Vector3 } from 'three';
import { pilotHoloModel } from './pilotHoloModel';
import { plumeLength } from './pilotHoloEmitter';
import type { FlightVehicle } from './vehicles';

type Paint = CanvasRenderingContext2D;
const light = new Vector3(-.35, .8, .48).normalize();
const shades = [
  '#032436cd', '#053d55c4', '#065975ba', '#0f7c96b5', '#139eb5b8',
  '#35c7d8bd', '#68e8edc4', '#a0f9fad4', '#cdffffef',
];
const offset = { inset: 0, hull: 1, detail: 2, armor: 3 };
const extent = 102;

/** A cached transparent miniature. Tracking the ship usually leaves the hull
 * fixed in this frame even as the jets, bank and velocity change. */
export function makeHull(vehicle: FlightVehicle, resolution: number) {
  const model = pilotHoloModel(vehicle);
  const scale = 181 / vehicle.lengthM;
  // Use the widest radius so the stern stays the same size through a roll.
  const transverse = Math.max(...model.points.map(p => Math.hypot(p.x, p.y))) * scale;
  const points = model.points.map(() => new Vector3());
  const faces = model.faces.map(({ indices, tone }) => ({
    corners: indices.map(i => points[i]), tone, normal: new Vector3(), depth: 0,
  }));
  const visible: typeof faces = [];
  const pose = new Quaternion(0, 0, 0, 0);
  const layer = document.createElement('canvas');
  layer.width = layer.height = 2 * extent * resolution;
  const paint = layer.getContext('2d');
  paint?.setTransform(resolution, 0, 0, resolution, layer.width / 2, layer.height / 2);

  // Reserve a full main plume even while coasting, so burning never resizes
  // the model. Reverse jets originate near the midpoint and stay inside it.
  const exits = vehicle.nozzles.map(([x, y]) => new Vector3(x * scale, y * scale,
    ((vehicle.nozzleStationM ?? 0) - vehicle.lengthM / 2) * scale - plumeLength(1)));
  const tip = new Vector3();
  let fit = 1;

  function paintPanels(ctx: Paint) {
    ctx.lineJoin = 'round';
    // One glow for the whole silhouette keeps the fine fittings sharp.
    ctx.save();
    ctx.beginPath();
    for (const { corners } of visible) {
      ctx.moveTo(corners[0].x, -corners[0].y);
      for (let i = 1; i < corners.length; i++) ctx.lineTo(corners[i].x, -corners[i].y);
      ctx.closePath();
    }
    ctx.shadowColor = '#46edffcc';
    ctx.shadowBlur = 4 * resolution;
    ctx.fillStyle = '#31c7ff67';
    ctx.fill();
    ctx.restore();

    for (const { corners, tone, normal } of visible) {
      const aperture = tone === 'drive';
      if (tone === 'glass') ctx.fillStyle = '#ecffff';
      else if (tone === 'drive') ctx.fillStyle = '#001728ee';
      else {
        const diffuse = Math.max(0, normal.dot(light));
        const rim = (1 - normal.z) ** 3;
        ctx.fillStyle = shades[offset[tone] + Math.round(4 * diffuse + rim)];
      }
      ctx.beginPath();
      for (const p of corners) ctx.lineTo(p.x, -p.y);
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = aperture ? 1.1 : .55;
      ctx.strokeStyle = aperture ? '#a1ffff' : '#97f7fd8f';
      ctx.stroke();
    }
  }

  let lastStroke = 0;
  function project(attitude: Quaternion, defence = 1) {
    // Match the carriage travel in rigKiteDefence. The deployed envelope
    // above keeps the projection scale steady while the batteries fold.
    const stroke = model.stowed.length ? MathUtils.smoothstep(1 - defence, .22, .76) : 0;
    if (stroke === lastStroke && Math.abs(pose.dot(attitude)) > 1 - 1e-12) return fit;
    lastStroke = stroke;
    pose.copy(attitude);
    let halfHeight = transverse, halfWidth = 0;
    model.points.forEach((p, i) => {
      points[i].copy(p);
      if (stroke && model.stowed[i]) points[i].lerp(model.stowed[i], stroke);
      points[i].applyQuaternion(attitude).multiplyScalar(scale);
      halfWidth = Math.max(halfWidth, Math.abs(points[i].x));
      halfHeight = Math.max(halfHeight, Math.abs(points[i].y));
    });
    fit = Math.min(extent / halfWidth, 54 / halfHeight);
    for (const exit of exits) {
      tip.copy(exit).applyQuaternion(attitude);
      fit = Math.min(fit, 120 / Math.abs(tip.x), 58 / Math.abs(tip.y));
    }

    visible.length = 0;
    for (const face of faces) {
      const { corners, normal } = face;
      Triangle.getNormal(corners[0], corners[1], corners[2], normal);
      if (normal.z <= 0) continue;
      face.depth = corners.reduce((sum, p) => sum + p.z, 0) / corners.length;
      visible.push(face);
    }
    visible.sort((a, b) => a.depth - b.depth);
    if (paint) {
      paint.clearRect(-extent, -extent, extent * 2, extent * 2);
      paintPanels(paint);
    }
    return fit;
  }

  function draw(ctx: Paint) {
    if (paint) ctx.drawImage(layer, -extent, -extent, extent * 2, extent * 2);
    else paintPanels(ctx);
  }
  return { project, draw, vehicle, scale };
}

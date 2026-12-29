import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { MarsFlight } from '../marsFlight';
import { ice, type Pen } from './glassPrimitives';
import { orbitalPlot } from './navigationGlass';

const mars = { name:'Mars', centre:new Vector3(), radius:3389500, mu:4.282837362e13 };
const earth = {
  name:'Earth', centre:new Vector3(8e10,3e10,0), radius:6371000, mu:3.986e14,
  velocity:new Vector3(29000,-20000,0),
};

// Inspect the actual dashed prediction and the solid track, both in plot pixels.
function plot(f: MarsFlight, frame: 'command' | 'flight' = 'flight') {
  type Point = [number,number];
  let path: Point[] = [], coast: Point[] = [], track: Point[] = [], dashed = false;
  const noop = () => {};
  const pen = {
    arc:noop, ellipse:noop, moveTo:noop, fill:noop, fillRect:noop, fillText:noop, clip:noop,
    save:noop, restore:noop, rotate:noop, translate:noop,
    createRadialGradient:() => ({ addColorStop:noop }),
    beginPath() { path = []; },
    lineTo(x: number,y: number) { path.push([x,y]); },
    setLineDash(dash: number[]) { dashed = !!dash.length; },
    strokeStyle:'',
    stroke() {
      if (dashed) coast = path;
      if (this.strokeStyle === ice && path.length) track = path;
    },
  };
  const orbit = orbitalPlot(pen as unknown as Pen,f,frame);
  return { coast, track, orbit };
}

it('projects the inclined coast and flown track in the selected moving frame even after manual takeover', () => {
  const f = new MarsFlight(0,() => [mars,earth]);
  const initial = plot(f);
  expect(initial.coast.length).toBeGreaterThan(0);
  expect(initial.coast[0][0]).toBeCloseTo(initial.track[0][0]);
  f.startNavigation('Earth','brake');
  f.stopNavigation();
  const radius = 1e7, speed = Math.sqrt(earth.mu/radius);
  f.position.set(radius,0,0).add(earth.centre);
  f.velocity.set(0,.6*speed,.8*speed).add(earth.velocity);
  f.pilot!.trail.push(new Vector3(0,-.6*radius,-.8*radius));
  const { coast, track, orbit } = plot(f);
  expect(orbit?.period).toBeCloseTo(2*Math.PI*radius/speed,5);
  expect(orbit?.apoapsisAltitude).toBeCloseTo(radius-earth.radius,5);
  const extent = track[1][0];
  expect(extent).toBeGreaterThan(0);
  expect(track[0][1]).toBeCloseTo(extent*.6);
  expect(Math.max(...coast.map(([x]) => x))).toBeCloseTo(extent);
  expect(Math.max(...coast.map(([,y]) => y))).toBeCloseTo(extent*.6);
  expect(plot(f,'command').coast).toHaveLength(0);
  expect(f.position.x).toBe(earth.centre.x+radius);
  expect(f.velocity.x).toBe(earth.velocity.x);
});

it('offsets the centre of an eccentric orbit to keep the body at the focus', () => {
  const f = new MarsFlight(0,() => [mars]);
  const e = .25;
  f.velocity.multiplyScalar(Math.sqrt(1+e));
  const { coast, track, orbit } = plot(f);
  const axis = f.position.length()/(1-e);
  expect(orbit?.period).toBeCloseTo(2*Math.PI*Math.sqrt(axis**3/mars.mu),5);
  expect(orbit?.apoapsisAltitude).toBeCloseTo(axis*(1+e)-mars.radius,5);
  const periapsis = track[0][0];
  expect(Math.max(...coast.map(([x]) => x))).toBeCloseTo(periapsis);
  expect(Math.min(...coast.map(([x]) => x))).toBeCloseTo(-periapsis*(1+e)/(1-e));
});

it('omits a coast on escape, surface crossing, invalid data and impact', () => {
  const f = new MarsFlight(0,() => [mars]);
  const { circularSpeed, escapeSpeed } = f.navigation;
  for (const speed of [escapeSpeed,2*escapeSpeed,circularSpeed/2,0,NaN]) {
    f.velocity.set(0,speed,0);
    expect(plot(f)).toMatchObject({coast:[],orbit:undefined});
  }
  f.velocity.set(0,circularSpeed,0);
  f.impact = 'Mars';
  expect(plot(f)).toMatchObject({coast:[],orbit:undefined});
});

import { missionTime } from '../missionTime';
import { Box3, type InstancedMesh, Matrix4, type Mesh, type MeshBasicMaterial, type PlaneGeometry, Vector3 } from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { damagePresets } from '../../../../../backend/shipyard/Martian/assault-carrier/damage.mjs';
import { hullScale } from '../../../../../backend/shipyard/Martian/assault-carrier/scale.mjs';
import { J2000_JD } from '../../../../constants';
import { MarsFlight } from '../marsFlight';
import { scirocco } from '../vehicles';
import { bridgeDisplays, flightDeckDisplays } from './carrierInstruments';
import { manifoldDisplays } from './carrierManifold';
import { engineeringProjectors } from './carrierProjectors';
import { speed } from './glassPrimitives';

type Panel = InstancedMesh<PlaneGeometry, MeshBasicMaterial>;

// Capture each plot at drawImage time. The same canvas can be repainted in
// another reference frame before the GPU receives the instrument textures.
class RecordingCanvas {
  width = 0;
  height = 0;
  text = '';
  plot = '';

  getContext() {
    const draw = (...values: unknown[]) => {
      if (values.some(v => typeof v === 'number' && !Number.isFinite(v))) throw Error('Invalid canvas coordinate');
    };
    const rect = (x: number, y: number, w: number, h: number) => {
      draw(x,y,w,h);
      if (w === this.width && h === this.height) this.text = this.plot = '';
    };
    return {
      canvas: this, beginPath: draw, closePath: draw, stroke: draw, fill: draw, clip: draw,
      moveTo: draw, lineTo: draw, arc: draw, ellipse: draw, roundRect: draw, strokeRect: draw, setLineDash: draw,
      save: draw, restore: draw, translate: draw, rotate: draw, scale: draw,
      createRadialGradient: () => ({ addColorStop: draw }),
      fillRect: rect, clearRect: rect,
      fillText: (value: string, ...args: number[]) => {
        draw(...args);
        this.text += value + ' ';
      },
      drawImage: (source: RecordingCanvas, x: number, y: number, w: number, h: number) => {
        draw(x,y,w,h);
        expect(w / h).toBeCloseTo(source.width / source.height, 3);
        this.plot = source.text;
      },
    };
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function carrier(mu = 4.282837362e13) {
  vi.stubGlobal('document', { createElement: () => new RecordingCanvas() });
  return new MarsFlight(J2000_JD, () => [
    { name:'Mars', centre:new Vector3(), radius:3389500, mu },
    { name:'Earth', centre:new Vector3(9e10,0,0), radius:6371000, mu:3.986e14, velocity:new Vector3(18000,4000,0) },
  ], scirocco);
}

function instruments(mu?: number) {
  let now = 0;
  vi.spyOn(performance,'now').mockImplementation(() => now);
  const flight = carrier(mu);
  const bridge = bridgeDisplays(flight);
  const mounts = [-2,2,0].map(x => new Vector3(x,1,1));
  const deck = flightDeckDisplays(mounts, flight);
  const meshes = (set: typeof bridge) => set.screens.children as Panel[];
  const panels = [...meshes(bridge),...meshes(deck)];
  const canvas = (mesh: Panel) => mesh.material.map!.image as RecordingCanvas;
  // Identify stations by their mounting points, independent of scene graph order.
  const stations = mounts.map(point => {
    const matrix = new Matrix4();
    const panel = meshes(deck).find(mesh => {
      mesh.getMatrixAt(0,matrix);
      return point.distanceTo(new Vector3().setFromMatrixPosition(matrix)) < .1;
    });
    if (!panel) throw Error('Missing screen at ' + point.toArray());
    return canvas(panel);
  });
  function update() {
    now += 1000;
    bridge.update();
    deck.update();
  }
  return {
    flight, update, stations, panels, screens:panels.map(canvas),
    dispose() { bridge.dispose(); deck.dispose(); },
  };
}

it('shows both banks on D20 and limits the four local pumps to their share of feed', () => {
  const flight = carrier();
  const clock = vi.spyOn(performance,'now').mockReturnValue(0);
  flight.demand = 8;
  const watch = manifoldDisplays(flight);
  watch.update();
  const screens = watch.screens.children as Mesh<PlaneGeometry,MeshBasicMaterial>[];
  const panels = screens.map(mesh => mesh.material.map!.image as RecordingCanvas);
  const wall = panels.find(p => p.text.includes('PLANT WATCH'))!;
  const supply = panels.find(p => p.text.includes('CO₂ SUPPLY'))!;
  const pumps = panels.filter(p => p.text.includes('CO₂ FEED'));
  expect(pumps).toHaveLength(4);
  expect(pumps.map(p => screens[panels.indexOf(p)].position.toArray())).toEqual([
    [9,7.34,88.31],[-9,7.34,88.31],[-9,-7.34,88.31],[9,-7.34,88.31],
  ]);
  for (const panel of [wall,supply]) {
    expect(panel.text.match(/[TN]0\d/g)).toEqual(['T01','T02','T03','T04','N01','N02','N03','N04']);
  }
  expect(wall.text).toMatch(/T01 6851\.2.*N01 1141\.9/);
  expect(supply.text).toContain('PER NACELLE '+(flight.propellantFlow/28).toFixed(2)+' kg/s');
  pumps.forEach((pump,i) => {
    expect(pump.text).toContain('T0'+(i+1));
    expect(pump.text).toContain('FLOW '+(flight.propellantFlow*6/28).toFixed(2)+' kg/s');
  });
  flight.simulateHit({ ...damagePresets[0], kind:'rail' });
  clock.mockReturnValue(1000);
  watch.update();
  expect(supply.text).toContain('VENT LOSS '+flight.leakKgS.toFixed(2)+' kg/s');
  for (const pump of pumps) {
    expect(pump.text).not.toContain('DAMAGED');
    expect(pump.text).toContain('FLOW '+(flight.propellantFlow*6/28).toFixed(2)+' kg/s');
  }
  watch.dispose();
});

it('anchors D20 fluid at each aft face and isolates buffer damage from the main bank', () => {
  const flight = carrier();
  const plots = engineeringProjectors(flight);
  const model = plots.screens.children.find(o => o.position.x > 0)!.children[0];
  const banks = model.children.filter(o => o.children.length);
  expect(banks).toHaveLength(2);
  const red = () => banks.map(bank => (bank.children[0] as Mesh).geometry.attributes.color.getX(0));
  const healthy = red();
  flight.propellant /= 2;
  flight.simulateHit({ ...damagePresets[0], kind:'rail' });
  plots.update();
  banks.forEach((bank,i) => {
    const bounds = new Box3().setFromObject(bank.clone(),true);
    const tank = scirocco.tanks[i*4];
    expect(bounds.min.z*hullScale).toBeCloseTo(tank.aftEndM[2]);
    expect((bounds.max.z-bounds.min.z)*hullScale).toBeCloseTo(tank.lengthM/2);
  });
  expect(red()[0]).toBe(healthy[0]);
  expect(red()[1]).toBeGreaterThan(healthy[1]);
  flight.repairDamage();
  flight.propellant = 0;
  plots.update();
  expect(red()).toEqual(healthy);
  expect(banks.every(bank => !bank.visible)).toBe(true);
  plots.dispose();
});

it('updates crew stations in the selected frame and keeps command and operations relative to Mars', () => {
  const { flight, update, stations, screens, dispose } = instruments();
  const [pilot, navigator, director] = stations;
  update();
  expect(pilot.text).toMatch(/PILOT.*BODY RATES/);
  expect(navigator.text).toMatch(/NAVIGATOR.*PERIAPSIS/);
  expect(director.text).toMatch(/FLIGHT DIRECTOR.*AVAILABLE ΔV/);
  expect(navigator.plot).toContain('MARS');
  flight.startNavigation('Earth','brake');
  const reference = flight.navigation;
  update();
  expect(flight.navigation).toEqual(reference);
  for (const screen of stations) expect(screen.text).toMatch(/EARTH.*AUTO TURN/);
  expect(director.text).toContain(speed(flight.remainingDv));
  expect(navigator.plot).toContain('EARTH');
  expect(navigator.plot).not.toContain('MARS');
  const plots = screens.filter(s => s.plot);
  expect(plots).toHaveLength(5);
  for (const screen of plots) {
    const command = /COMMAND|OPERATIONS/.test(screen.text);
    const body = command ? 'MARS' : 'EARTH';
    expect(screen.plot).toContain(body);
    expect(screen.text).toContain(body);
    expect(screen.text).toContain(speed(command ? flight.velocity.length() : reference.speed));
  }
  flight.stopNavigation();
  flight.nudge(23 * Math.PI / 180,0);
  update();
  expect(pilot.text).toMatch(/23(\.0+)?°/);
  expect(director.text).not.toContain('AUTO TURN');
  expect(navigator.plot).toContain('EARTH');
  dispose();
});

it('keeps the bridge and raised navigator on the plotted coast and clears both on escape or impact', () => {
  const { flight, update, screens, dispose } = instruments();
  update();
  const navigators = screens.filter(p => p.text.includes('NAVIGATOR'));
  expect(navigators).toHaveLength(2);
  for (const p of navigators) expect(p.text).toContain('APOAPSIS ALTITUDE 1000.00 km PERIOD 02:27:09');
  flight.startNavigation('Earth','brake');
  update();
  for (const p of navigators) expect(p.text).toContain('APOAPSIS ALTITUDE — PERIOD —');
  flight.stopNavigation();
  const earth = flight.pilot!.target;
  flight.position.copy(earth.centre).add(new Vector3(earth.radius+500000,0,0));
  flight.velocity.copy(earth.velocity).add(new Vector3(0,flight.navigation.circularSpeed,0));
  update();
  for (const p of navigators) expect(p.text).toContain('APOAPSIS ALTITUDE 500.00 km PERIOD 01:');
  flight.impact = 'Earth';
  update();
  for (const p of navigators) expect(p.text).toContain('APOAPSIS ALTITUDE — PERIOD —');
  dispose();
});

it('handles unavailable orbital data at rest and replaces active guidance on impact', () => {
  const { flight, update, stations, screens, dispose } = instruments(0);
  expect(flight.navigation.periapsisAltitude).toBeNull();
  expect(flight.endurance).toBe(Infinity);
  for (const vx of [0,NaN]) {
    flight.velocity.x = vx;
    update();
    expect(stations[1].text).toContain('UNAVAILABLE');
    for (const panel of screens) expect(panel.text + panel.plot).not.toMatch(/NaN|Infinity|undefined|null/i);
  }
  flight.position.setLength(flight.marsRadius + 1);
  flight.velocity.set(-10,0,0);
  flight.startNavigation('Earth','brake');
  update();
  expect(stations[2].text).toContain('AUTO TURN');
  flight.advance(1);
  expect(flight.impact).toBe('Mars');
  update();
  // Command, operations, wall and director must agree even with fuel remaining.
  expect(screens.filter(s => s.text.includes('AVAILABLE ΔV ' + speed(0)))).toHaveLength(4);
  for (const screen of stations) {
    expect(screen.text).toMatch(/IMPACT.*MARS/);
    expect(screen.text).not.toContain('AUTO TURN');
  }
  dispose();
});

it('keeps command and drop control in sync as berth statuses change', () => {
  const { flight, update, screens, dispose } = instruments();
  const states = ['disabled','damaged','destroyed'] as const;
  const damage = vi.spyOn(flight,'dropDamage').mockImplementation(i => states[i]);
  update();
  const stations = screens.filter(s => s.text.includes('DISABLED'));
  expect(stations).toHaveLength(2);
  for (const station of stations) expect(station.text).toMatch(/DISABLED.*DAMAGED.*DESTROYED/);
  damage.mockRestore();
  update();
  for (const station of stations) expect(station.text.match(/DOCKED/g)).toHaveLength(3);
  expect(flight.launchDrop(0)).toBeUndefined();
  update();
  for (const station of stations) expect(station.text).toMatch(/EGRESS.*DOCKED.*DOCKED/);
  dispose();
});

it('maintains square pixels, marks every texture for upload and releases each GPU resource', () => {
  const { panels, update, dispose } = instruments();
  const resources = panels.flatMap(m => [m, m.geometry, m.material, m.material.map!]);
  const released = resources.map((r: { dispose(): void }) => vi.spyOn(r,'dispose'));
  for (const mesh of panels) {
    const { width, height } = mesh.geometry.parameters;
    const canvas = mesh.material.map!.image as RecordingCanvas;
    expect(Math.abs(canvas.width - canvas.height * width / height)).toBeLessThan(1);
  }
  const versions = panels.map(mesh => mesh.material.map!.version);
  update();
  panels.forEach((mesh,i) => expect(mesh.material.map!.version).toBeGreaterThan(versions[i]));
  dispose();
  for (const release of released) expect(release).toHaveBeenCalledOnce();
});

it('keeps the crew clock aligned at rounded minute and hour boundaries', () => {
  expect(missionTime(59.999999999999986)).toBe('00:01:00');
  expect(missionTime(3599.99)).toBe('00:59:59');
  expect(missionTime(3600-1e-10)).toBe('01:00:00');
});

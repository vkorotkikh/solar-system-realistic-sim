import { Group, Mesh, ShaderMaterial, Vector3, type BufferGeometry } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { DAY_SECONDS } from '../../../constants';
import { SOLAR_RADIUS_AU } from './solarDisplayScale';
import { solarFrameToEclipticMatrix } from './solarFrame';
import type { ThermalEvent } from './solarThermalClient';
import { createSolarThermalLayer } from './solarThermalLayer';
import { sampleThermalEvent } from './solarThermalSampling';

// Selected knots from eruption_window(2460584.884262587). EUV decreases as this
// region heats and the nonzero quiet continuum outlives the transient.
const event: ThermalEvent = {
  event_id: 'ar-036@2460560.618778007', start_jd_tdb: 2460584.884262587,
  duration_s: 200, energy_j: 7.018794335780313e22, rotation_rad_day: 0.25119451310440905,
  negative: [-0.9194001272932287, -0.10294910162368348, 0.37961149667531313],
  positive: [-0.9111959414666299, -0.26175395243458055, 0.3181302007663176],
  samples: [
    { age_s: 0, temperature_k: 1e6, thermal_excess_j: 0, xray_w: 1.1738e9, euv_w: 4.6819e16 },
    { age_s: 200, temperature_k: 11.4496e6, thermal_excess_j: 6.2416e22, xray_w: 5.339e16, euv_w: 2.6814e16 },
    { age_s: 6400, temperature_k: 2.8348e6, thermal_excess_j: 1.0959e22, xray_w: 2.2449e14, euv_w: 4.3948e16 },
    { age_s: 259200, temperature_k: 1.0022e6, thermal_excess_j: 1.288e19, xray_w: 1.176e9, euv_w: 4.5094e16 }
  ]
};
const at = (age: number) => event.start_jd_tdb + age / DAY_SECONDS;
const active = (age: number) => ({ event, sample: sampleThermalEvent(event, at(age))! });
type Ribbon = Mesh<BufferGeometry, ShaderMaterial>;

describe('thermal arcade in the solar inertial frame', () => {
  it.each([SOLAR_RADIUS_AU, 0.246])('carries both true feet and the central strand once at radius %s', radius => {
    const layer = createSolarThermalLayer();
    const parent = new Group();
    parent.position.set(2, 0.2, -1);
    parent.add(layer.group);
    const jd = at(6400);
    layer.update([active(6400)], jd, radius);
    parent.updateMatrixWorld(true);
    const mesh = layer.group.children[0] as Ribbon;
    const position = mesh.geometry.attributes.position;
    const frame = solarFrameToEclipticMatrix('SOLAR_EQUATORIAL_J2000', jd);
    for (const [i, direction] of [event.negative, event.positive].entries()) {
      const expected = new Vector3(...direction)
        .applyAxisAngle(new Vector3(0, 0, 1), event.rotation_rad_day * 6400 / DAY_SECONDS)
        .applyMatrix4(frame).multiplyScalar(radius).add(parent.position);
      expect(mesh.children[i].getWorldPosition(new Vector3()).distanceTo(expected)).toBeLessThan(1e-10);
      const strandLength = position.count / Number(mesh.material.defines.ARCADE_STRANDS);
      const endpoint = (position.count - strandLength) / 2 + i * (strandLength - 2);
      const point = mesh.localToWorld(new Vector3().fromBufferAttribute(position, endpoint));
      expect(point.distanceTo(expected)).toBeLessThan(1e-7 * radius);
    }
    layer.dispose();
  });

  it('replays one heat budget exactly on pause, duplicate delivery, cooling, reverse and seek', () => {
    const layer = createSolarThermalLayer();
    const original = structuredClone(event);
    const draw = (age: number) => {
      const region = active(age);
      layer.update([region, structuredClone(region)], at(age), SOLAR_RADIUS_AU);
      return layer.group.children[0] as Ribbon;
    };
    expect(draw(0)).toBeUndefined();
    const mesh = draw(200);
    const peak = mesh.material.uniforms.uIntensity.value;
    expect(peak).toBe(event.samples[1].thermal_excess_j / event.energy_j);
    expect(layer.group.children).toHaveLength(1);
    const heat = mesh.material.uniforms.uHeat.value;
    const rotation = mesh.rotation.z;
    expect(draw(200)).toBe(mesh);
    expect(mesh.material.uniforms.uIntensity.value).toBe(peak);
    expect(draw(6400)).toBe(mesh);
    expect(mesh.material.uniforms.uIntensity.value).toBeGreaterThan(0);
    expect(mesh.material.uniforms.uIntensity.value).toBeLessThan(peak);
    expect(mesh.material.uniforms.uHeat.value).toBeLessThan(heat);
    for (const foot of mesh.children as Ribbon[]) {
      expect(foot.material.uniforms.uIntensity.value).toBe(mesh.material.uniforms.uIntensity.value);
    }
    expect(draw(200).rotation.z).toBe(rotation);
    expect(mesh.material.uniforms.uIntensity.value).toBe(peak);
    expect(draw(259200)).toBeUndefined();
    expect(draw(200).material.uniforms.uIntensity.value).toBe(peak);
    expect(event).toEqual(original);
    layer.dispose();
  });

  it('keeps geometry independent of energy and retires shared and per-event GPU resources once', () => {
    const layer = createSolarThermalLayer();
    const parent = new Group().add(layer.group);
    const first = active(200);
    const second = structuredClone(first);
    second.event.event_id = 'ar-016@2460560';
    second.event.energy_j *= 2;
    layer.update([first, second], at(200), 0.246);
    const [a, b] = layer.group.children as Ribbon[];
    expect(a.geometry.attributes.position.array).toEqual(b.geometry.attributes.position.array);
    expect(a.material.uniforms.uIntensity.value).toBe(2 * b.material.uniforms.uIntensity.value);
    const foot = a.children[0] as Ribbon;
    const releases = [a.geometry, a.material, foot.material].map(resource => vi.spyOn(resource, 'dispose'));
    const patch = vi.spyOn(foot.geometry, 'dispose');
    const remaining = vi.spyOn(b.geometry, 'dispose');
    layer.update([second], at(200), SOLAR_RADIUS_AU);
    expect(layer.group.children).toEqual([b]);
    expect(b.scale.x).toBe(SOLAR_RADIUS_AU);
    expect(patch).not.toHaveBeenCalled();
    expect(remaining).not.toHaveBeenCalled();
    layer.dispose();
    layer.dispose();
    layer.update([first], at(200), SOLAR_RADIUS_AU);
    expect(layer.group.children).toHaveLength(0);
    expect(parent.children).toHaveLength(0);
    for (const release of [...releases, patch, remaining]) expect(release).toHaveBeenCalledTimes(1);
  });
});

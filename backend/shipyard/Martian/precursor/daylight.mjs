// World space, +Y up. Keep the visible disc, shadows and small-scale terrain shading aligned.
const west = [-1.75, 1.35, .75];
const distance = Math.hypot(...west);
export const sunDirection = west.map(v => v / distance);
export const horizonColor = 0xe0b193;

export function daylight({sun, sky, bounce, scene, renderer, fog}) {
  // Expose for sunlit regolith. Warm the indirect light so white paint stays readable.
  renderer.toneMappingExposure = .83;
  scene.environmentIntensity = .13;
  sun.color.setHex(0xfff9ee);
  sun.intensity = 3.13;
  sky.color.setHex(0xfff1ed);
  sky.groundColor.setHex(0xc6a08c);
  sky.intensity = .48;
  bounce.color.setHex(0xffdbc5);
  bounce.intensity = .12;

  // The nearby field stays clear. The far escarpment fades into the sky at 184 m.
  fog.color.setHex(horizonColor);
  fog.near = 18;
  fog.far = 184;
  scene.fog = fog;
}

import * as T from 'three';

export function starField() {
  let seed = 37;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const sky = [];
  for (let i = 0; i < 4650; i++) {
    const p = new T.Vector3().setFromSphericalCoords(3900, Math.acos(2 * rand() - 1), rand() * Math.PI * 2);
    sky.push(p.x, p.y, p.z);
  }
  return new T.Points(
    new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(sky, 3)),
    new T.PointsMaterial({ color: 0xadc4df, size: 1.3, transparent: true, opacity: .65, sizeAttenuation: false }),
  );
}

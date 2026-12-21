// Section annotation in the ascent scene only. No physical mass or hot-gas performance credit.
// Model-space +z is up. Each diagnostic cone follows the actual placement of its own exit bell.
function departureEnvelope({ THREE, D, parts, clip }) {
  const { radius, lip, angle, travel } = D.detail.jet;
  const length = travel + lip;
  const endRadius = radius + length * Math.tan(THREE.MathUtils.degToRad(angle));
  const shell = new THREE.CylinderGeometry(radius, endRadius, length, 48, 1, true);
  shell.rotateX(Math.PI / 2);
  shell.translate(0, 0, lip - length / 2);
  const tint = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, clipping: true, clippingPlanes: [clip],
    side: THREE.DoubleSide, forceSinglePass: true,
    vertexShader: `
      #include <clipping_planes_pars_vertex>
      varying vec2 tex;
      varying float facing;
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
        tex = uv;
        facing = abs(dot(normalize(normalMatrix * normal), normalize(-mvPosition.xyz)));
        gl_Position = projectionMatrix * mvPosition;
        #include <clipping_planes_vertex>
      }`,
    fragmentShader: `
      #include <clipping_planes_pars_fragment>
      varying vec2 tex;
      varying float facing;
      void main() {
        #include <clipping_planes_fragment>
        float edge = pow(1. - facing, 4.);
        float pitch = abs(fract(tex.y * 16. + .5) - .5);
        float rule = 1. - smoothstep(.008, .034, pitch);
        vec3 col = mix(vec3(1., .38, .085), vec3(.48, .86, 1.), smoothstep(.22, .95, tex.y));
        gl_FragColor = vec4(col, .09 + .38 * edge + .22 * rule);
        #include <colorspace_fragment>
      }`
  });
  const bells = parts.filter(p => p.key.split('--')[0] === 'cr-up-bell');
  const cones = bells.flatMap(p => p.pool.map(c => {
    const mesh = new THREE.Mesh(shell, tint);
    mesh.visible = false;
    mesh.renderOrder = 11000;
    c.group.add(mesh);
    return mesh;
  }));
  return state => {
    const shown = state.mission === 'ascent' && state.view === 'plume' && state.colour === 'material';
    for (const mesh of cones) mesh.visible = shown;
  };
}

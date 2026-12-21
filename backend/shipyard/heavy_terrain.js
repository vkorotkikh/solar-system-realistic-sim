// The site is a closed, selectable reference solid. This layer only changes
// its finish and the light in surface views. All coordinates are in metres.
function landingSite({ THREE, scene, camera, renderer, parts, stats }) {
  const ground = parts.find(p => p.key === 'site-ground');
  if (!ground) return;

  // One repeatable, mipmapped texture. R is a random field for larger dunes.
  // G is albedo and BA encode the two horizontal slopes of gravel and fines.
  function gravel() {
    let seed = 61937;
    const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
    const n = 512, pixels = new Uint8ClampedArray(n * n * 4);
    for (let i = 0; i < pixels.length; i += 4) {
      pixels[i] = rand() * 255;
      pixels[i+1] = 156 + (rand() - .5) * 66;
      pixels[i+2] = 128 + (rand() - .5) * 46;
      pixels[i+3] = 128 + (rand() - .5) * 46;
    }
    for (let i = 0; i < 3200; i++) {
      const r = 1 + 6 * rand() ** 6, aspect = .52 + .48 * rand();
      const phi = rand() * Math.PI, c = Math.cos(phi), s = Math.sin(phi);
      const x = n * rand(), y = n * rand(), light = 52 + 130 * rand();
      for (let j = Math.floor(y-r); j <= y+r; j++) for (let k = Math.floor(x-r); k <= x+r; k++) {
        const u = ((k-x)*c + (j-y)*s) / r, v = ((j-y)*c - (k-x)*s) / (r*aspect);
        const d = u*u + v*v;
        if (d > 1) continue;
        const ix = 4 * (((j+n) % n) * n + (k+n) % n);
        pixels[ix+1] = (light + 36*rand()) * (1 - .45*d);
        pixels[ix+2] = 128 + 124 * (u*c - v*s);
        pixels[ix+3] = 128 + 124 * (u*s + v*c);
      }
    }
    const map = new THREE.DataTexture(new Uint8Array(pixels.buffer), n, n);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.magFilter = THREE.LinearFilter;
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.generateMipmaps = map.needsUpdate = true;
    map.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    return map;
  }

  const field = { value: null };
  const haze = new THREE.Color(0xe8c4a9);

  // Dusty horizon, with a muted gradient towards the zenith. Infinite depth
  // keeps this one background quad behind even a high departing cabin.
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { horizon: { value: haze } },
    depthWrite: false,
    vertexShader: `
      varying vec3 ray;
      void main() {
        vec2 f = vec2(projectionMatrix[0][0], projectionMatrix[1][1]);
        ray = vec3(position.xy / f, -1.) * mat3(viewMatrix);
        gl_Position = vec4(position.xy, 1., 1.);
      }`,
    fragmentShader: `
      varying vec3 ray;
      uniform vec3 horizon;
      void main() {
        vec3 d = normalize(ray);
        float h = 1. - exp(-3.*max(0., d.x - .05));
        vec3 zenith = vec3(.26,.183,.158);
        gl_FragColor = vec4(mix(horizon, zenith, h), 1.);
        #include <colorspace_fragment>
      }`
  }));
  sky.frustumCulled = sky.visible = false;
  sky.renderOrder = 21000;
  scene.add(sky);

  const paint = ground.paint;
  paint.metalness = 0;
  paint.roughness = .95;
  paint.customProgramCacheKey = () => 'site-regolith';
  paint.onBeforeCompile = shader => {
    field.value ??= gravel(); // pay for the texture only on the first surface view
    shader.uniforms.dustField = field;
    shader.uniforms.footprint = contacts;
    shader.uniforms.occlusion = strength;
    shader.uniforms.horizon = { value: haze };
    shader.vertexShader = 'varying vec3 site;\n' + shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n  site = position;');
    shader.fragmentShader = `
      varying vec3 site;
      uniform sampler2D dustField, footprint;
      uniform float occlusion;
      uniform vec3 horizon;
      float fleck(vec2 p) { return texture2D(dustField, p/512.0).r - 0.5; }
      ` + shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        vec2 m = site.xy;
        mat2 turn = mat2(.8,.6,-.6,.8);
        float dune = fleck(turn*m*.16) + .5*fleck(m*.36);
        vec2 wind = turn*m*vec2(.9,3.2) + vec2(dune*.32,dune*.88);
        float streak = fleck(wind) + .6*fleck(wind*2.1);
        float ripple = sin((wind.y + .3*streak)*7.0) * smoothstep(-.35,.4,dune);
        vec4 chips = texture2D(dustField, (m + .04*streak)/8.3);
        vec4 grains = texture2D(dustField, turn*m/1.65);
        float tone = .97 + .43*dune + .23*streak + .047*ripple
                   + .15*fleck(m*10.) + .19*fleck(turn*m*40.);
        tone *= (.5 + .83*chips.g) * (.38 + 1.01*grains.g);
        tone *= 1. - occlusion*texture2D(footprint, (m-vec2(8.5,0.))/40. + .5).r;
        tone *= 1. - .28*smoothstep(.45,3.,site.z);
        diffuseColor.rgb *= max(.15,tone) * vec3(1., 1.+.08*dune, 1.+.15*dune);
        vec2 slopes = 1.2*(chips.ba - .5) + (grains.ba - .5)*turn;
      `).replace('#include <normal_fragment_maps>', `
        #include <normal_fragment_maps>
        // The viewer turns the model about +Y, sending model X to world -Z.
        normal = normalize(normal + mat3(viewMatrix)*vec3(0., slopes.y, -slopes.x));
      `).replace('#include <colorspace_fragment>', `
        float rim = smoothstep(41., 116., length(site.xy-vec2(8.5,0.)));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, horizon, rim);
        #include <colorspace_fragment>
      `);
  };

  const sun = scene.children.find(o => o.isDirectionalLight);
  const hemi = scene.children.find(o => o.isHemisphereLight);
  const eye = camera.children.find(o => o.isPointLight);
  const old = { sky: scene.background, sun: sun.position.clone(), hemi: hemi.position.clone(),
    ground: hemi.groundColor.clone(), sunIntensity: sun.intensity, hemiIntensity: hemi.intensity, eyeIntensity: eye.intensity };
  const landers = parts.filter(p => p.group.startsWith('cr-') || p.group.startsWith('fr-'));
  for (const p of landers) for (const c of p.pool) {
    c.mesh.receiveShadow = true;
    c.mesh.castShadow = p.opacity >= 1;
  }
  for (const c of ground.pool) c.mesh.receiveShadow = true;

  // Approximate indirect-light occlusion once per pose. Broad shadows follow
  // the low hardware's bounds. Smaller marks use its actual contact vertices
  // so all six tyres, even in a merged assembly, can shade the ground.
  const contacts = { value: null }, strength = { value: 0 };
  function contactShade() {
    const n = 1024, scale = n/40;
    if (!contacts.value) {
      const t = new THREE.DataTexture(new Uint8Array(n*n), n, n, THREE.RedFormat);
      t.minFilter = t.magFilter = THREE.LinearFilter;
      contacts.value = t;
    }
    const data = contacts.value.image.data;
    data.fill(0);
    function stamp(x, y, a, b, opacity) {
      x = (x + 11.5)*scale - .5;
      y = (y + 20)*scale - .5;
      a *= scale;
      b *= scale;
      for (let j = Math.max(0, Math.ceil(y-b)); j < Math.min(n, y+b); j++) {
        const dy = (j-y)/b;
        for (let i = Math.max(0, Math.ceil(x-a)); i < Math.min(n, x+a); i++) {
          const dx = (i-x)/a, f = Math.max(0, 1-dx*dx-dy*dy);
          data[j*n+i] = Math.max(data[j*n+i], opacity*f*f);
        }
      }
    }
    for (const p of landers) for (const c of p.copies) {
      const h = c.bounds.min.x; // model +Z maps to world +X
      if (!c.retained || h >= 2.35) continue;
      const spread = .14 + .65*h;
      stamp(-c.centre.z, c.centre.y, spread+.86*c.size.z, spread+.86*c.size.y, 166/(1+.56*h));
      if (h > .1) continue;
      const v = p.position, m = c.group.matrix.elements;
      for (let i = 0; i < v.length; i += 3) {
        const z = m[14] + v[i+2]; // landed copies rotate only about Z
        if (z > .1) continue;
        stamp(m[12] + m[0]*v[i] + m[4]*v[i+1], m[13] + m[1]*v[i] + m[5]*v[i+1],
              .24, .24, 185 - 1200*z);
      }
    }
    contacts.value.needsUpdate = true;
  }

  // One static sunlight depth map covering both vehicles and the rover.
  // Rebuild for a new pose or visibility change, never just for a new camera.
  Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 20, far: 95 });
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -.00007;
  sun.shadow.normalBias = .016;
  sun.shadow.radius = 1.65;
  sun.shadow.autoUpdate = false;
  const shown = new Uint8Array(landers.length);
  let lastMission, active = false;
  renderer.domElement.addEventListener('webglcontextrestored', () => { lastMission = undefined; });
  return state => {
    const surface = ground.visible && ground.copies.length > 0;
    if (!surface && !active) return;
    if (surface !== active) {
      active = surface;
      scene.background = active ? haze : old.sky;
      if (active) {
        sun.position.set(36, 32, -24);
        hemi.position.set(1, 0, 0);
        hemi.groundColor.set(0xad7152);
      } else {
        sun.position.copy(old.sun);
        hemi.position.copy(old.hemi);
        hemi.groundColor.copy(old.ground);
      }
      sun.intensity = active ? 3.1 : old.sunIntensity;
      hemi.intensity = active ? .78 : old.hemiIntensity;
    }
    sky.visible = active && state.cut === 'none';
    eye.intensity = active && state.cut === 'none' ? .35 : old.eyeIntensity;
    const shadows = active && state.cut === 'none' && !(stats.software && stats.moving);
    renderer.shadowMap.enabled = sun.castShadow = shadows;
    strength.value = shadows ? 1 : 0;
    if (!shadows) return;
    let dirty = !sun.shadow.map || lastMission !== state.mission;
    lastMission = state.mission;
    for (let i = 0; i < landers.length; i++) {
      const on = Number(landers[i].visible);
      if (shown[i] !== on) dirty = true;
      shown[i] = on;
    }
    if (dirty) {
      contactShade();
      sun.shadow.needsUpdate = true;
    }
  };
}

import {
  DoubleSide, ExtrudeGeometry, Matrix4, Mesh, Path, ShaderMaterial, Shape, ShapeGeometry, Vector2,
} from 'three';
import { box, loft, material, rod } from './kit.mjs';

const y = -145, z = 220;
export const reticleCenter = [0,y/1000,z/1000];

const path = points => points.map(([x,h]) => new Vector2(x,h));

// Offset the same clipped corners for the gasket, hood and combiner glass.
function outline(offset) {
  const w = 30+offset, h = 24+offset, d = offset/2;
  return path([
    [-25-d,-h],[25+d,-h],[w,-19-d],[w,14+d],
    [20+d,h],[-20-d,h],[-w,14+d],[-w,-19-d],
  ]);
}

export function buildOptic(g) {
  // Short runs of exposed rail either side of the flared mount.
  box(g,'shadow',0,-204,168,28,262,7,2);
  for (let i=0;i<22;i++) {
    const at = -330+i*12;
    if (at < -202 || at > -88) box(g,'plate',0,at,172,32,8,4);
  }
  box(g,'shadow',0,y,175,43,106,10,3);
  box(g,'plate',0,y,183,49,93,11,3);
  box(g,'rubber',0,y,189,52,62,7,2);
  // Recessed brightness controls and a narrow battery cover on the
  // operator-facing shelf. These marks are cut into the hardware.
  box(g,'rubber',0,y+46,183,42,2.5,9,1);
  box(g,'shadow',0,y+48,183,16,2,7);
  box(g,'orange',0,y+49.2,183,8,1,1.6);
  for (const s of [-1,1]) {
    box(g,'plate',s*14,y+48,183,9,3,7,1);
    box(g,'steel',s*14,y+49.7,183,5,.7,.95);
    if (s<0) box(g,'steel',s*14,y+49.7,183,.95,.7,5);
  }

  // A shallow swept brow and a thin inner return leave the whole opening
  // clear, including the distant front of the rail.
  function bezel(finish,outer,inner,depth,bevel,offset) {
    const shape = new Shape(outline(outer));
    shape.holes.push(new Path(outline(inner)));
    const frame = new ExtrudeGeometry(shape,{
      depth, bevelThickness:bevel, bevelSize:bevel, bevelSegments:1,
    });
    frame.translate(0,0,-depth/2).rotateX(Math.PI/2)
      .applyMatrix4(new Matrix4().makeShear(0,0,0,0,0,.16));
    g.add(new Mesh(frame.translate(0,y+offset,z),material(finish)));
  }
  bezel('shadow',4.6,1.3,20,.9,0);
  bezel('edge',2.4,.3,2,.35,11);
  bezel('rubber',5.9,3.1,3,.55,10);

  // An indexed elevation wheel sits to one side, clear of the window.
  // Both the washer and the scalloped cap share the hood's batches.
  const dial = (finish,x,end,r,n) =>
    rod(g,finish,[x,y-1,z-4],[end,y-1,z-4],r,n);
  dial('rubber',-34,-37,11,20);
  dial('edge',-37,-38,9.6,20);
  dial('shadow',-38,-44,9.2,20);
  dial('plate',-44,-45,7,16);
  box(g,'rubber',-45.1,y-1,z-4,.55,10,1.6).rotation.x = -.47;
  for (let i=0;i<16;i++) {
    const a = Math.PI*i/8;
    box(g,i ? 'plate' : 'orange',-41,y-1+9*Math.sin(a),z-4+9*Math.cos(a),5,1.3,1)
      .rotation.x = -a;
  }

  for (const s of [-1,1]) {
    loft(g,'plate',[
      [z-40,5.8,28,27*s,y-13,.26],[z-37,6.1,31,27.9*s,y-13,.25],
      [z-27,5,24,29*s,y-5,.27],[z-21,2.8,18,31.2*s,y-2,.28],
      [z-13,2,12,32*s,y,.30],
    ],16);
    box(g,'orange',s*34,y-21,z-30,1.4,16,3,.4).rotation.x = .55;
    rod(g,'shadow',[s*33,y+4,z-30],[s*35,y+4,z-30],5.5);
    rod(g,'edge',[s*35,y+4,z-30],[s*36,y+4,z-30],3,6);
    for (const at of [y-34,y+34]) {
      rod(g,'rubber',[s*21,at,175],[s*23,at,175],4);
      rod(g,'steel',[s*23,at,175],[s*24,at,175],2,6);
    }
    // Captive screws face back under the eye shield.
    const x = s*29.5;
    rod(g,'shadow',[x,y+9,z-23],[x,y+14,z-23],5.2);
    rod(g,'edge',[x,y+14,z-23],[x,y+15,z-23],3.3,10);
    rod(g,'rubber',[x,y+15,z-23],[x,y+15.5,z-23],1.7,6);
  }
}

// The glass and projected marks share a single transparent pass. Work in
// local millimetres so the reticle tracks the pane through every pose.
export function addHologram(g) {
  const pane = new ShapeGeometry(new Shape(outline(1.5)));
  pane.rotateX(Math.PI/2).scale(.001,.001,.001);
  const projection = new ShaderMaterial({
    name:'Holographic glass', transparent:true, depthWrite:false, toneMapped:false,
    uniforms:{power:{value:1}},
    side:DoubleSide, forceSinglePass:true,
    vertexShader:`
      varying vec2 p;
      varying vec3 eye;
      void main() {
        p = position.xz*1000.;
        eye = normalize(-modelViewMatrix[3].xyz * mat3(modelViewMatrix));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 p;
      varying vec3 eye;
      uniform float power;
      void main() {
        float facing = eye.y;
        vec2 a = abs(p);
        float radius = length(p);
        // Antialias a broken ring, three index strokes and the hot centre.
        float pixel = clamp(max(length(dFdx(p)),length(dFdy(p))),.12,1.35);
        float ring = max(abs(radius-8.5),2.2-min(a.x,a.y));
        float bar = max(abs(a.x-13.)-3.,a.y);
        float post = max(abs(p.y+12.)-2.,a.x);
        float stroke = min(ring,min(bar,post))-max(.42,.47*pixel);
        float dist = min(radius-1.07,stroke);
        float line = 1.-smoothstep(-.55*pixel,.55*pixel,dist);
        // Cool phosphor contrasts with the warm target rings. A narrow
        // backing keeps the fine marks legible over bright hangar lights.
        float glow = .28*exp(-1.22*max(dist,0.));
        float facingEye = power*smoothstep(.975,.996,facing);
        float mark = facingEye*max(line,glow);
        vec3 phosphor = mix(vec3(.004,.95,.5),vec3(.045,1.,.63),line);
        phosphor += vec3(.48,0.,.3)*(1.-smoothstep(.38,1.22,radius));
        // Reflection rolls across the combiner as the stock rises.
        // Keep the centre clear even against the dark side of a doorway.
        float lip = max(max(a.x-30.,a.y-24.),(a.x+p.y-44.)*.707);
        float edge = smoothstep(-7.,.5,lip);
        float band = p.y+.34*p.x+eye.z*61.-eye.x*20.-22.;
        float glint = 1.-smoothstep(.3,4.8,abs(band));
        float grazing = 1.-abs(facing);
        float film = .046+.155*edge+.28*grazing*grazing+.09*glint;
        float shade = .48*facingEye*(1.-smoothstep(.25*pixel,1.45*pixel,dist));
        float alpha = max(film,shade)*(1.-mark)+mark;
        vec3 tint = mix(vec3(.018,.067,.093),vec3(.025,.28,.32),edge);
        vec3 coating = mix(tint+.38*glint,vec3(.001,.012,.015),smoothstep(0.,.4,shade));
        gl_FragColor = vec4(mix(coating,phosphor,mark/alpha),alpha);
        #include <colorspace_fragment>
      }`,
  });
  const reticle = new Mesh(pane,projection);
  reticle.name = 'Rifle reticle';
  reticle.position.fromArray(reticleCenter);
  reticle.renderOrder = 1;
  g.add(reticle);
}
